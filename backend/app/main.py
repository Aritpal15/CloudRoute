"""CloudRoute API foundation: settings, database model, and health endpoint."""

from __future__ import annotations

import json
import logging
import os
import sys
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Iterator, Literal
from urllib.parse import urlsplit
from uuid import uuid4

from fastapi import FastAPI, Header, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field, ValidationError
from sqlalchemy import JSON, DateTime, Engine, String, create_engine, event, text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column, sessionmaker
import hcl2
import yaml
from app.pricing import estimate_lambda, estimate_service


def _csv_env(name: str, default: str) -> tuple[str, ...]:
    raw = os.getenv(name, default)
    return tuple(value.strip().rstrip("/") for value in raw.split(",") if value.strip())


@dataclass(frozen=True)
class Settings:
    """Environment-backed settings with safe local defaults."""

    environment: str
    database_url: str
    cors_origins: tuple[str, ...]

    @classmethod
    def from_environment(cls) -> Settings:
        environment = os.getenv("CLOUDROUTE_ENV", "development").strip().lower()
        database_url = os.getenv("DATABASE_URL", "sqlite:///./cloudroute.db").strip()
        if database_url.startswith("postgresql://"):
            database_url = database_url.replace("postgresql://", "postgresql+psycopg://", 1)
        elif database_url.startswith("postgres://"):
            database_url = database_url.replace("postgres://", "postgresql+psycopg://", 1)
        default_origins = "http://localhost:3000" if environment != "production" else ""
        cors_origins = _csv_env("CORS_ORIGINS", default_origins)

        if environment not in {"development", "test", "production"}:
            raise ValueError("CLOUDROUTE_ENV must be development, test, or production")
        if not database_url:
            raise ValueError("DATABASE_URL must not be empty")
        for origin in cors_origins:
            parsed_origin = urlsplit(origin)
            if (
                parsed_origin.scheme not in {"http", "https"}
                or not parsed_origin.netloc
                or parsed_origin.path
                or parsed_origin.query
                or parsed_origin.fragment
                or parsed_origin.username
                or parsed_origin.password
            ):
                raise ValueError("CORS_ORIGINS must contain origin URLs without paths or credentials")
        if environment == "production":
            if not database_url.startswith("postgresql+psycopg://"):
                raise ValueError("Production requires a PostgreSQL DATABASE_URL")
            if not cors_origins or "*" in cors_origins:
                raise ValueError("Production requires explicit CORS_ORIGINS")
            if not all(origin.startswith("https://") for origin in cors_origins):
                raise ValueError("Production CORS_ORIGINS must use HTTPS")

        return cls(environment, database_url, cors_origins)


settings = Settings.from_environment()


class JsonLogFormatter(logging.Formatter):
    """Emit compact structured logs without request bodies or configuration values."""

    def format(self, record: logging.LogRecord) -> str:
        entry: dict[str, str] = {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "level": record.levelname.lower(),
            "logger": record.name,
            "message": record.getMessage(),
        }
        error_type = getattr(record, "error_type", None)
        if error_type:
            entry["error_type"] = error_type
        return json.dumps(entry, separators=(",", ":"))


logger = logging.getLogger("cloudroute")
logger.setLevel(logging.INFO)
logger.propagate = False
if not logger.handlers:
    handler = logging.StreamHandler(sys.stdout)
    handler.setFormatter(JsonLogFormatter())
    logger.addHandler(handler)


class Base(DeclarativeBase):
    pass


class Project(Base):
    """A saved migration project; the JSON document remains schema portable."""

    __tablename__ = "projects"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid4()))
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    data: Mapped[dict[str, object]] = mapped_column(JSON, nullable=False, default=dict)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc)
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )


def build_engine(database_url: str) -> Engine:
    connect_args = {"check_same_thread": False} if database_url.startswith("sqlite") else {}
    engine = create_engine(database_url, pool_pre_ping=True, connect_args=connect_args)

    if database_url.startswith("sqlite"):
        @event.listens_for(engine, "connect")
        def enable_sqlite_foreign_keys(dbapi_connection: object, _: object) -> None:
            cursor = dbapi_connection.cursor()  # type: ignore[attr-defined]
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.close()

    return engine


engine = build_engine(settings.database_url)
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


def get_session() -> Iterator[Session]:
    """Yield a database session for future API routes."""
    session = SessionLocal()
    try:
        yield session
    finally:
        session.close()


app = FastAPI(
    title="CloudRoute API",
    version="0.1.0",
    docs_url=None if settings.environment == "production" else "/docs",
    redoc_url=None if settings.environment == "production" else "/redoc",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=list(settings.cors_origins),
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization", "X-Filename"],
)


class AssessmentInput(BaseModel):
    """Bounded answers used by the guided infrastructure assessment."""

    model_config = ConfigDict(extra="forbid")

    application_name: str = Field(min_length=1, max_length=120)
    stack: str = Field(default="", max_length=240)
    hosting: str = Field(default="", max_length=160)
    compute: str = Field(default="", max_length=160)
    database: str = Field(default="", max_length=160)
    database_size_gb: float | None = Field(default=None, ge=0, le=10_000_000)
    storage_gb: float | None = Field(default=None, ge=0, le=10_000_000)
    monthly_requests: int | None = Field(default=None, ge=0, le=10_000_000_000)
    availability_target: str = Field(default="", max_length=80)
    security_requirements: str = Field(default="", max_length=2000)
    compliance: str = Field(default="", max_length=500)
    current_monthly_cost_usd: float | None = Field(default=None, ge=0, le=100_000_000)


MAX_IMPORT_BYTES = 1_000_000
MAX_ASSESSMENT_BYTES = 32_000
MAX_YAML_TOKENS = 20_000
MAX_YAML_NESTING = 100


class LambdaEstimateInput(BaseModel):
    """Monthly usage assumptions for a bounded AWS Lambda estimate."""

    model_config = ConfigDict(extra="forbid")

    region: str = Field(min_length=3, max_length=30)
    monthly_requests: int = Field(ge=0, le=100_000_000_000)
    memory_mb: int = Field(ge=128, le=10_240)
    average_duration_ms: int = Field(ge=1, le=900_000)


class ServiceEstimateInput(BaseModel):
    """Bounded usage assumptions for supported published-rate estimators."""

    model_config = ConfigDict(extra="forbid")

    service: Literal["lambda", "fargate", "s3", "ec2", "ebs", "rds"]
    region: str = Field(min_length=3, max_length=30)
    monthly_requests: int = Field(default=0, ge=0, le=100_000_000_000)
    memory_mb: int = Field(default=512, ge=128, le=10_240)
    average_duration_ms: int = Field(default=200, ge=1, le=900_000)
    vcpus: float = Field(default=1, ge=0.25, le=16)
    memory_gb: float = Field(default=2, ge=0.5, le=120)
    task_count: int = Field(default=1, ge=1, le=100_000)
    hours_per_month: float = Field(default=730, ge=0, le=744)
    storage_gb: float = Field(default=0, ge=0, le=50_000)
    instance_type: str = Field(default="t3.micro", min_length=3, max_length=30, pattern=r"^[a-z][a-z0-9-]*\.[a-z0-9]+$")
    instance_count: int = Field(default=1, ge=1, le=100_000)
    db_instance_class: str = Field(default="db.m5.large", min_length=6, max_length=30, pattern=r"^db\.[a-z0-9-]+(?:\.[a-z0-9-]+)?$")


@app.post("/pricing/lambda-estimate", tags=["pricing"])
def get_lambda_estimate(assumptions: LambdaEstimateInput) -> dict[str, object]:
    """Return an explainable AWS published-price estimate with sourced FX conversion."""
    try:
        return estimate_lambda(
            region=assumptions.region,
            monthly_requests=assumptions.monthly_requests,
            memory_mb=assumptions.memory_mb,
            average_duration_ms=assumptions.average_duration_ms,
        )
    except ValueError as exc:
        detail = str(exc)
        status = 422 if detail == "Choose one of the supported AWS Regions" else 503
        raise HTTPException(status_code=status, detail=detail) from None


@app.post("/pricing/estimate", tags=["pricing"])
def get_service_estimate(assumptions: ServiceEstimateInput) -> dict[str, object]:
    """Calculate one bounded service profile using cached public On-Demand files."""
    try:
        return estimate_service(**assumptions.model_dump())
    except ValueError as exc:
        detail = str(exc)
        status = 422 if detail.startswith("Choose ") else 503
        raise HTTPException(status_code=status, detail=detail) from None


@app.post("/assessment/validate", tags=["assessment"])
async def validate_assessment(request: Request) -> dict[str, object]:
    """Validate a single assessment step and report fields the user can still add."""
    answers = await read_assessment(request)
    values = answers.model_dump()
    missing = [key for key, value in values.items() if value is None or value == ""]
    return {"valid": True, "completed": len(values) - len(missing), "total": len(values), "open_fields": missing}


@app.post("/assessment/recommendations", tags=["assessment"])
async def get_assessment_recommendations(request: Request) -> dict[str, object]:
    """Return explainable options to investigate, based only on supplied answers."""
    answers = await read_assessment(request)
    recommendations: list[dict[str, str]] = []
    compute_context = f"{answers.compute} {answers.hosting} {answers.stack}".lower()
    database_context = answers.database.lower()

    if any(term in compute_context for term in ("docker", "container", "compose")):
        recommendations.append({
            "title": "Compare a managed container path",
            "option": "Amazon ECS on AWS Fargate",
            "reason": "Your hosting or stack mentions containers, so a managed container runtime may reduce host maintenance.",
            "next_step": "Check required ports, persistent volumes, background jobs, and whether Kubernetes features are actually needed.",
        })
    elif answers.compute or answers.hosting:
        recommendations.append({
            "title": "Map the current runtime before choosing compute",
            "option": "Compare AWS App Runner and Amazon ECS on AWS Fargate",
            "reason": "Your current hosting or compute details can be mapped to a managed runtime once deployment and scaling needs are clear.",
            "next_step": "Record runtime version, CPU and memory use, process model, and scaling pattern.",
        })
    else:
        recommendations.append({
            "title": "Identify the runtime and workload shape",
            "option": "Compute choice remains open",
            "reason": "No current hosting or compute details were supplied, so a responsible target cannot be selected yet.",
            "next_step": "Add the runtime, deployment method, steady and peak load, and any background workers.",
        })

    if answers.database:
        if "nosql" not in database_context and any(term in database_context for term in ("postgres", "mysql", "maria", "sql", "oracle")):
            option = "Compare Amazon RDS and Amazon Aurora"
            reason = "The database description appears relational; verify engine compatibility, extensions, and version support before selecting a target."
        else:
            option = "Assess managed database options for the current engine"
            reason = "Keep the current data model and access patterns central to the comparison; the supplied engine name may need clarification."
        recommendations.append({"title": "Plan the database move", "option": option, "reason": reason,
                                "next_step": "Capture engine and version, storage growth, peak connections, backup needs, and acceptable downtime."})
    else:
        recommendations.append({"title": "Clarify the data layer", "option": "Database target remains open",
                                "reason": "The source engine is needed to assess compatibility and migration effort.",
                                "next_step": "Add the database engine and version, or state that the application has no database."})

    if answers.availability_target:
        recommendations.append({"title": "Translate availability needs into a design", "option": "Review multi-AZ and recovery requirements",
                                "reason": "You provided an availability or performance target; validate it against a measured recovery objective.",
                                "next_step": "Specify acceptable recovery time and data loss, then confirm whether a single-AZ design is acceptable."})
    if answers.security_requirements or answers.compliance:
        recommendations.append({"title": "Carry security constraints into the target", "option": "Review identity, encryption, and audit controls",
                                "reason": "Security or compliance needs can change service eligibility and operational design.",
                                "next_step": "List data sensitivity, required regions, retention rules, and audit evidence before selecting services."})

    return {"recommendations": recommendations,
            "note": "These are options to investigate, not a readiness score or final architecture. Confirm service fit and regional availability before planning."}


async def read_assessment(request: Request) -> AssessmentInput:
    """Read an assessment JSON body with a hard bound before Pydantic parsing."""
    media_type = request.headers.get("content-type", "").split(";", 1)[0].strip().lower()
    if media_type != "application/json":
        raise HTTPException(status_code=415, detail="Assessment answers must use application/json")
    declared_size = request.headers.get("content-length")
    if declared_size and (not declared_size.isdigit() or int(declared_size) > MAX_ASSESSMENT_BYTES):
        raise HTTPException(status_code=413, detail="Assessment body exceeds the size limit")
    chunks: list[bytes] = []
    total_bytes = 0
    async for chunk in request.stream():
        total_bytes += len(chunk)
        if total_bytes > MAX_ASSESSMENT_BYTES:
            raise HTTPException(status_code=413, detail="Assessment body exceeds the size limit")
        chunks.append(chunk)
    try:
        return AssessmentInput.model_validate_json(b"".join(chunks))
    except ValidationError as exc:
        raise RequestValidationError(exc.errors()) from None


def inspect_configuration(filename: str, content: bytes) -> dict[str, object]:
    """Parse bounded configuration bytes without executing or storing them."""
    filename = filename.strip()
    suffix = filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
    if suffix not in {"yml", "yaml", "tf"}:
        raise HTTPException(status_code=415, detail="Use a .yml, .yaml, or .tf file")
    if len(content) > MAX_IMPORT_BYTES:
        raise HTTPException(status_code=413, detail="Import exceeds the 1 MB limit")
    if not content:
        raise HTTPException(status_code=400, detail="Import must contain at most 1 MB of text")
    try:
        source = content.decode("utf-8-sig")
    except UnicodeDecodeError:
        raise HTTPException(status_code=400, detail="Import must be UTF-8 text") from None
    if "\x00" in source:
        raise HTTPException(status_code=400, detail="Import contains invalid text")
    try:
        if suffix == "tf":
            parsed = hcl2.loads(source)
            resources = parsed.get("resource", []) if isinstance(parsed, dict) else []
            count = sum(len(block) for block in resources if isinstance(block, dict))
            return {"format": "terraform", "resources": count, "executed": False}
        token_count = 0
        nesting = 0
        for token in yaml.scan(source, Loader=yaml.SafeLoader):
            token_count += 1
            if token_count > MAX_YAML_TOKENS:
                raise ValueError("YAML token limit exceeded")
            if isinstance(token, (yaml.tokens.AliasToken, yaml.tokens.AnchorToken)):
                raise ValueError("YAML aliases and anchors are not supported")
            if isinstance(token, (yaml.tokens.BlockMappingStartToken, yaml.tokens.BlockSequenceStartToken,
                                  yaml.tokens.FlowMappingStartToken, yaml.tokens.FlowSequenceStartToken)):
                nesting += 1
                if nesting > MAX_YAML_NESTING:
                    raise ValueError("YAML nesting limit exceeded")
            elif isinstance(token, (yaml.tokens.BlockEndToken, yaml.tokens.FlowMappingEndToken,
                                    yaml.tokens.FlowSequenceEndToken)):
                nesting = max(0, nesting - 1)
        services: set[str] = set()
        kinds: set[str] = set()
        document_count = 0
        for document in yaml.safe_load_all(source):
            document_count += 1
            if document_count > 100:
                raise ValueError("Too many YAML documents")
            if isinstance(document, dict):
                if isinstance(document.get("services"), dict):
                    services.update(str(name)[:120] for name in document["services"])
                if isinstance(document.get("kind"), str):
                    kinds.add(document["kind"][:80])
        return {"format": "yaml", "services": sorted(services)[:50], "kinds": sorted(kinds)[:50], "executed": False}
    except Exception as exc:
        logger.info("Import rejected", extra={"error_type": type(exc).__name__})
        raise HTTPException(status_code=400, detail="Configuration could not be parsed safely") from None
    raise HTTPException(status_code=400, detail="Configuration could not be parsed safely")


@app.post("/imports/inspect", tags=["assessment"])
async def inspect_import(request: Request, x_filename: str = Header(default="")) -> dict[str, object]:
    """Safely inspect supported configuration text without executing or storing it."""
    filename = x_filename.strip()
    suffix = filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
    if suffix not in {"yml", "yaml", "tf"}:
        raise HTTPException(status_code=415, detail="Use a .yml, .yaml, or .tf file")
    declared_size = request.headers.get("content-length")
    if declared_size and (not declared_size.isdigit() or int(declared_size) > MAX_IMPORT_BYTES):
        raise HTTPException(status_code=413, detail="Import exceeds the 1 MB limit")
    chunks: list[bytes] = []
    total_bytes = 0
    async for chunk in request.stream():
        total_bytes += len(chunk)
        if total_bytes > MAX_IMPORT_BYTES:
            raise HTTPException(status_code=413, detail="Import exceeds the 1 MB limit")
        chunks.append(chunk)
    return inspect_configuration(filename, b"".join(chunks))


@app.exception_handler(RequestValidationError)
async def validation_error_handler(_: Request, exc: RequestValidationError) -> JSONResponse:
    """Return validation locations without echoing submitted values."""
    issues = [
        {
            "loc": list(error.get("loc", ())),
            "msg": error.get("msg", "Invalid value"),
            "type": error.get("type", "value_error"),
        }
        for error in exc.errors()
    ]
    return JSONResponse(status_code=422, content={"detail": issues})


@app.exception_handler(Exception)
async def unhandled_error_handler(_: Request, exc: Exception) -> JSONResponse:
    logger.error("Unhandled request error", extra={"error_type": type(exc).__name__})
    return JSONResponse(status_code=500, content={"detail": "An unexpected server error occurred"})


@app.get("/health", tags=["health"])
def health() -> dict[str, str]:
    """Check API and database availability without exposing connection details."""
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
    except SQLAlchemyError as exc:
        logger.error("Database health check failed", extra={"error_type": type(exc).__name__})
        raise HTTPException(status_code=503, detail="Service unavailable") from None
    return {"status": "ok", "database": "ok"}
