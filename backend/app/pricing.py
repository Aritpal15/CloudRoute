"""Bounded readers for public AWS Lambda prices and reference exchange rates."""

from __future__ import annotations

import json
import logging
import time
from dataclasses import dataclass
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation
from threading import Lock
from urllib.error import URLError
from urllib.request import Request, urlopen

logger = logging.getLogger("cloudroute.pricing")

AWS_PRICING_REGION = "us-east-1"
AWS_REGIONS = {
    "us-east-1": "US East (N. Virginia)",
    "us-west-2": "US West (Oregon)",
    "eu-west-1": "Europe (Ireland)",
    "eu-central-1": "Europe (Frankfurt)",
    "ap-south-1": "Asia Pacific (Mumbai)",
    "ap-southeast-1": "Asia Pacific (Singapore)",
}
AWS_PRICE_LOCATIONS = {
    "us-east-1": "US East (N. Virginia)",
    "us-west-2": "US West (Oregon)",
    "eu-west-1": "EU (Ireland)",
    "eu-central-1": "EU (Frankfurt)",
    "ap-south-1": "Asia Pacific (Mumbai)",
    "ap-southeast-1": "Asia Pacific (Singapore)",
}
AWS_SOURCE_TEMPLATE = (
    "https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/"
    "AWSLambda/current/{region}/index.json"
)
AWS_SERVICE_SOURCES = {
    "lambda": ("AWSLambda", "Lambda"),
    "fargate": ("AmazonECS", "Fargate"),
    "s3": ("AmazonS3", "S3 Standard"),
    "ec2": ("AmazonEC2", "EC2 Linux/x86 shared tenancy"),
    "ebs": ("AmazonEC2", "EBS gp3"),
    "rds": ("AmazonRDS", "RDS PostgreSQL Single-AZ"),
}
EC2_INSTANCE_TYPES = frozenset({"t3.micro", "t3.small", "t3.medium", "m6i.large", "m6i.xlarge"})
RDS_INSTANCE_CLASSES = frozenset({"db.t3.micro", "db.t3.small", "db.m5.large", "db.m6i.large"})
FX_SOURCE = "https://api.frankfurter.dev/v2/rates?base=USD&quotes=INR"
CACHE_SECONDS = 21_600
MAX_SOURCE_BYTES = 40_000_000


@dataclass(frozen=True)
class LambdaRates:
    requests_per_million_usd: Decimal
    gb_seconds_usd: Decimal
    effective_date: str
    source_url: str
    refreshed_at: str


_cache: dict[str, tuple[float, bytes, str]] = {}
_cache_lock = Lock()


def _read_source(url: str) -> tuple[bytes, bool, str]:
    """Read an allowlisted fixed URL, caching bounded raw source bytes in memory."""
    now = time.monotonic()
    with _cache_lock:
        cached = _cache.get(url)
        if cached and now - cached[0] < CACHE_SECONDS:
            return cached[1], True, cached[2]

    request = Request(url, headers={"User-Agent": "CloudRoute/0.1 pricing-source"})
    try:
        with urlopen(request, timeout=12) as response:  # nosec: fixed HTTPS origins only
            body = response.read(MAX_SOURCE_BYTES + 1)
    except (OSError, URLError, TimeoutError) as exc:
        logger.info("Pricing source unavailable", extra={"error_type": type(exc).__name__})
        raise ValueError("A published pricing source is temporarily unavailable") from None
    if len(body) > MAX_SOURCE_BYTES:
        raise ValueError("The published price file exceeds the supported download size")
    fetched_at = datetime.now(timezone.utc).isoformat()
    with _cache_lock:
        _cache[url] = (now, body, fetched_at)
    return body, False, fetched_at


def _usd(value: object) -> Decimal | None:
    if not isinstance(value, str):
        return None
    try:
        amount = Decimal(value)
    except InvalidOperation:
        return None
    return amount if amount.is_finite() and amount >= 0 else None


def lambda_rates(region: str) -> LambdaRates:
    """Extract the published x86 request and duration prices for one AWS Region."""
    if region not in AWS_REGIONS:
        raise ValueError("Choose one of the supported AWS Regions")
    source_url = AWS_SOURCE_TEMPLATE.format(region=region)
    body, _, fetched_at = _read_source(source_url)
    try:
        offer = json.loads(body)
    except (json.JSONDecodeError, UnicodeDecodeError):
        raise ValueError("The published price file could not be read") from None

    rates: dict[str, Decimal] = {}
    effective_dates: list[str] = []
    products = offer.get("products", {})
    ondemand = offer.get("terms", {}).get("OnDemand", {})
    if not isinstance(products, dict) or not isinstance(ondemand, dict):
        raise ValueError("The published price file has an unsupported format")

    for sku, product in products.items():
        if not isinstance(product, dict):
            continue
        attributes = product.get("attributes", {})
        if not isinstance(attributes, dict):
            continue
        if attributes.get("location") != AWS_PRICE_LOCATIONS[region]:
            continue
        usage_type = str(attributes.get("usagetype", "")).lower()
        group = str(attributes.get("group", ""))
        if "arm" in usage_type:
            continue
        for term in (ondemand.get(sku) or {}).values():
            if not isinstance(term, dict):
                continue
            effective = term.get("effectiveDate")
            if isinstance(effective, str):
                effective_dates.append(effective)
            dimensions = term.get("priceDimensions", {})
            if not isinstance(dimensions, dict):
                continue
            for dimension in dimensions.values():
                if not isinstance(dimension, dict):
                    continue
                amount = _usd(dimension.get("pricePerUnit", {}).get("USD"))
                if amount is None or str(dimension.get("beginRange", "0")) != "0":
                    continue
                unit = str(dimension.get("unit", "")).lower().replace(" ", "")
                description = str(dimension.get("description", "")).lower()
                key = None
                if (group == "AWS-Lambda-Requests" or (not group and usage_type.endswith("lambda-requests"))) and unit in {"request", "requests"}:
                    key = "requests"
                elif (group == "AWS-Lambda-Duration" or (not group and usage_type.endswith("lambda-gb-second"))) and "second" in unit and ("gb" in unit or "gb-second" in description):
                    key = "gb_seconds"
                if key:
                    if key in rates and rates[key] != amount:
                        raise ValueError("AWS returned ambiguous Lambda On-Demand rates for this Region")
                    rates[key] = amount

    if "requests" not in rates or "gb_seconds" not in rates:
        raise ValueError("AWS has no supported Lambda On-Demand rates for this Region")
    effective_date = max(effective_dates) if effective_dates else str(offer.get("publicationDate", "Unknown"))
    return LambdaRates(
        requests_per_million_usd=rates["requests"] * Decimal(1_000_000),
        gb_seconds_usd=rates["gb_seconds"],
        effective_date=effective_date,
        source_url=source_url,
        refreshed_at=fetched_at,
    )


def _service_file(service: str, region: str) -> tuple[dict[str, object], str, str]:
    if region not in AWS_REGIONS:
        raise ValueError("Choose one of the supported AWS Regions")
    service_code = AWS_SERVICE_SOURCES[service][0]
    source_url = f"https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/{service_code}/current/{region}/index.json"
    body, _, fetched_at = _read_source(source_url)
    try:
        offer = json.loads(body)
    except (json.JSONDecodeError, UnicodeDecodeError):
        raise ValueError("The published price file could not be read") from None
    if not isinstance(offer, dict):
        raise ValueError("The published price file has an unsupported format")
    return offer, source_url, fetched_at


def _first_tier_rates(service: str, region: str, instance_type: str = "") -> tuple[dict[str, Decimal], str, str, str]:
    """Extract scoped first-tier list rates for a supported service profile."""
    offer, source_url, fetched_at = _service_file(service, region)
    products = offer.get("products", {})
    ondemand = offer.get("terms", {}).get("OnDemand", {})
    if not isinstance(products, dict) or not isinstance(ondemand, dict):
        raise ValueError("The published price file has an unsupported format")
    expected_location = AWS_PRICE_LOCATIONS[region]
    rates: dict[str, Decimal] = {}
    effective_dates: list[str] = []
    for sku, product in products.items():
        if not isinstance(product, dict):
            continue
        attributes = product.get("attributes", {})
        if not isinstance(attributes, dict) or attributes.get("location") != expected_location:
            continue
        usage = str(attributes.get("usagetype", "")).lower()
        family = str(product.get("productFamily", "")).lower()
        if service == "fargate":
            os_name = str(attributes.get("operatingSystem") or "linux").lower()
            architecture = str(attributes.get("cpuArchitecture") or attributes.get("architecture") or "x86_64").lower()
            if "fargate" not in usage or "spot" in usage or "arm" in usage or os_name not in {"linux", ""} or architecture not in {"x86_64", "x86", ""}:
                continue
        elif service == "s3":
            storage_class = str(attributes.get("storageClass", "")).lower()
            volume_type = str(attributes.get("volumeType", "")).lower()
            if "timedstorage-bytehrs" not in usage or "intelligent" in usage or "express" in usage:
                continue
            if storage_class and not any(x in storage_class for x in ("general purpose", "standard")):
                continue
            if volume_type and "standard" not in volume_type:
                continue
            if family != "storage":
                continue
        elif service == "ec2":
            if family != "compute instance" or attributes.get("instanceType") != instance_type:
                continue
            if str(attributes.get("operatingSystem", "")).lower() != "linux":
                continue
            if str(attributes.get("tenancy", "shared")).lower() not in {"shared", "default"}:
                continue
            if str(attributes.get("preInstalledSw", "na")).lower() not in {"na", "none"}:
                continue
            if str(attributes.get("licenseModel", "no license required")).lower() not in {"no license required", "none"}:
                continue
            if str(attributes.get("capacitystatus", "used")).lower() not in {"used", "used capacity"}:
                continue
        elif service == "ebs":
            if family != "storage" or "volumeusage.gp3" not in usage:
                continue
        elif service == "rds":
            engine = str(attributes.get("databaseEngine", "")).lower()
            deployment = str(attributes.get("deploymentOption", "")).lower()
            volume = str(attributes.get("volumeType", "")).lower()
            if engine != "postgresql" or deployment not in {"single-az", "single az"}:
                continue
            if family == "database instance" and attributes.get("instanceType") != instance_type:
                continue
            if family == "database storage" and volume not in {"general purpose-gp3", "general purpose (ssd) gp3"}:
                continue
            if family not in {"database instance", "database storage"}:
                continue
        for term in (ondemand.get(sku) or {}).values():
            if not isinstance(term, dict):
                continue
            effective = term.get("effectiveDate")
            if isinstance(effective, str):
                effective_dates.append(effective)
            dimensions = term.get("priceDimensions", {})
            if not isinstance(dimensions, dict):
                continue
            for dimension in dimensions.values():
                if not isinstance(dimension, dict) or str(dimension.get("beginRange", "0")) != "0":
                    continue
                amount = _usd((dimension.get("pricePerUnit") or {}).get("USD"))
                if amount is None:
                    continue
                unit = str(dimension.get("unit", "")).lower().replace(" ", "")
                description = str(dimension.get("description", "")).lower()
                key = None
                if service == "fargate" and "hour" in unit:
                    if "vcpu" in unit or "vcpu" in description:
                        key = "vcpu_hour"
                    elif "memory" in description or ("gb" in unit and ("memory" in usage or "gb-hour" in description)):
                        key = "gb_hour"
                elif service == "s3" and ("gb-mo" in unit or "gb-month" in unit):
                    key = "gb_month"
                elif service == "ec2" and unit in {"hrs", "hour", "hours"}:
                    key = "instance_hour"
                elif service == "ebs" and ("gb-mo" in unit or "gb-month" in unit):
                    key = "gb_month"
                elif service == "rds" and family == "database instance" and unit in {"hrs", "hour", "hours"}:
                    key = "instance_hour"
                elif service == "rds" and family == "database storage" and ("gb-mo" in unit or "gb-month" in unit):
                    key = "storage_gb_month"
                if key:
                    if key in rates and rates[key] != amount:
                        raise ValueError(f"AWS returned ambiguous {AWS_SERVICE_SOURCES[service][1]} On-Demand rates for this Region")
                    rates[key] = amount
    required = {"fargate": {"vcpu_hour", "gb_hour"}, "s3": {"gb_month"}, "ec2": {"instance_hour"}, "ebs": {"gb_month"}, "rds": {"instance_hour", "storage_gb_month"}}[service]
    if not required.issubset(rates):
        raise ValueError(f"AWS has no supported {AWS_SERVICE_SOURCES[service][1]} On-Demand rates for this Region")
    effective_date = max(effective_dates) if effective_dates else str(offer.get("publicationDate", "Unknown"))
    return rates, effective_date, source_url, fetched_at


def estimate_service(
    *, service: str, region: str, monthly_requests: int = 0, memory_mb: int = 512,
    average_duration_ms: int = 200, vcpus: float = 1, memory_gb: float = 2,
    task_count: int = 1, hours_per_month: float = 730, storage_gb: float = 0,
    instance_type: str = "t3.micro", instance_count: int = 1,
    db_instance_class: str = "db.m5.large",
) -> dict[str, object]:
    """Estimate list-rate usage for the supported service profile."""
    if service == "lambda":
        result = estimate_lambda(region=region, monthly_requests=monthly_requests, memory_mb=memory_mb,
                                 average_duration_ms=average_duration_ms)
        result["service"] = "AWS Lambda (x86)"
        return result
    if service == "ec2" and instance_type not in EC2_INSTANCE_TYPES:
        raise ValueError("Choose a supported EC2 Linux/x86 instance type")
    if service == "rds" and db_instance_class not in RDS_INSTANCE_CLASSES:
        raise ValueError("Choose a supported RDS PostgreSQL instance class")
    if service not in {"fargate", "s3", "ec2", "ebs", "rds"}:
        raise ValueError("Choose a supported AWS service")
    rates, effective_date, source_url, fetched_at = _first_tier_rates(service, region, db_instance_class if service == "rds" else instance_type)
    fx_rate, fx_date, fx_source, fx_cached = usd_to_inr_rate()
    if service == "fargate":
        vcpu_cost = Decimal(str(vcpus)) * Decimal(str(hours_per_month)) * Decimal(task_count) * rates["vcpu_hour"]
        memory_cost = Decimal(str(memory_gb)) * Decimal(str(hours_per_month)) * Decimal(task_count) * rates["gb_hour"]
        line_items = [
            {"name": "Linux x86 vCPU", "quantity": str(Decimal(str(vcpus)) * Decimal(str(hours_per_month)) * task_count), "unit": "vCPU-hours/month", "unit_price_usd": str(rates["vcpu_hour"]), "monthly_usd": str(vcpu_cost.quantize(Decimal("0.000001")))},
            {"name": "Linux x86 memory", "quantity": str(Decimal(str(memory_gb)) * Decimal(str(hours_per_month)) * task_count), "unit": "GB-hours/month", "unit_price_usd": str(rates["gb_hour"]), "monthly_usd": str(memory_cost.quantize(Decimal("0.000001")))},
        ]
        total = vcpu_cost + memory_cost
        assumptions = ["Linux/x86 Fargate list rates; validate the requested vCPU and memory combination against ECS task sizing rules.", "Hours and task count are multiplied as supplied. Includes no ephemeral storage, operating-system license, data transfer, or related services."]
        service_name = "Amazon ECS on AWS Fargate"
    elif service in {"s3", "ebs"}:
        total = Decimal(str(storage_gb)) * rates["gb_month"]
        if service == "s3":
            line_items = [{"name": "S3 Standard storage", "quantity": storage_gb, "unit": "GB-month", "unit_price_usd": str(rates["gb_month"]), "monthly_usd": str(total.quantize(Decimal("0.000001")))}]
            assumptions = ["S3 Standard first storage tier only, capped by the request schema at 50,000 GB. Requests, retrieval, replication, and transfer are excluded."]
            service_name = "Amazon S3 Standard"
        else:
            line_items = [{"name": "EBS gp3 provisioned storage", "quantity": storage_gb, "unit": "GB-month", "unit_price_usd": str(rates["gb_month"]), "monthly_usd": str(total.quantize(Decimal("0.000001")))}]
            assumptions = ["EBS gp3 provisioned capacity is billed by GB-month. IOPS above the included baseline, throughput above the included baseline, snapshots, and data transfer are excluded."]
            service_name = "Amazon EBS gp3"
    elif service == "rds":
        compute_quantity = Decimal(str(hours_per_month)) * Decimal(instance_count)
        compute_cost = compute_quantity * rates["instance_hour"]
        storage_cost = Decimal(str(storage_gb)) * rates["storage_gb_month"]
        total = compute_cost + storage_cost
        line_items = [
            {"name": f"RDS PostgreSQL {db_instance_class} Single-AZ", "quantity": str(compute_quantity), "unit": "instance-hours/month", "unit_price_usd": str(rates["instance_hour"]), "monthly_usd": str(compute_cost.quantize(Decimal("0.000001")))},
            {"name": "RDS PostgreSQL gp3 storage", "quantity": storage_gb, "unit": "GB-month", "unit_price_usd": str(rates["storage_gb_month"]), "monthly_usd": str(storage_cost.quantize(Decimal("0.000001")))},
        ]
        assumptions = ["PostgreSQL Single-AZ On-Demand database instance and gp3 provisioned storage. Instance count, running hours, and storage are multiplied as entered.", "Multi-AZ, provisioned IOPS and throughput above included gp3 performance, backups, data transfer, Extended Support, and taxes are excluded. T-class CPU credits may add charges."]
        service_name = f"Amazon RDS for PostgreSQL ({db_instance_class}, Single-AZ)"
    else:
        quantity = Decimal(str(hours_per_month)) * Decimal(instance_count)
        total = quantity * rates["instance_hour"]
        line_items = [{"name": f"EC2 {instance_type} Linux shared tenancy", "quantity": str(quantity), "unit": "instance-hours/month", "unit_price_usd": str(rates["instance_hour"]), "monthly_usd": str(total.quantize(Decimal("0.000001")))}]
        assumptions = ["Linux/x86 shared-tenancy On-Demand instance usage at the selected instance type. Instance count is multiplied by monthly hours.", "EBS volumes, data transfer, public IPv4, taxes, and other attached services are excluded. Validate instance availability in the selected Region."]
        service_name = f"Amazon EC2 {instance_type} (Linux/x86)"
    annual_usd = (total * 12).quantize(Decimal("0.000001"))
    annual_inr = (total * 12 * fx_rate).quantize(Decimal("0.01"))
    for item in line_items:
        item_total = Decimal(str(item["monthly_usd"]))
        item["monthly_inr"] = str((item_total * fx_rate).quantize(Decimal("0.01")))
        item["annual_usd"] = str((item_total * 12).quantize(Decimal("0.000001")))
        item["annual_inr"] = str((item_total * 12 * fx_rate).quantize(Decimal("0.01")))
    return {
        "service": service_name, "region": region, "currency": "USD",
        "monthly_usd": str(total.quantize(Decimal("0.000001"))),
        "monthly_inr": str((total * fx_rate).quantize(Decimal("0.01"))),
        "annual_usd": str(annual_usd), "annual_inr": str(annual_inr),
        "line_items": line_items, "aws_price_source": source_url,
        "aws_price_effective_date": effective_date, "aws_last_published": fetched_at,
        "fx_source": fx_source, "fx_rate_date": fx_date, "usd_inr_rate": str(fx_rate), "fx_cached": fx_cached,
        "assumptions": assumptions,
    }


def usd_to_inr_rate() -> tuple[Decimal, str, str, bool]:
    """Get Frankfurter's latest published USD/INR reference rate."""
    body, cached, _ = _read_source(FX_SOURCE)
    try:
        records = json.loads(body)
        record = records[0] if isinstance(records, list) and records else records
        amount = Decimal(str(record["rate"]))
        rate_date = str(record["date"])
        if not amount.is_finite() or amount <= 0 or record.get("base") != "USD" or record.get("quote") != "INR":
            raise ValueError
    except (KeyError, TypeError, InvalidOperation, ValueError, json.JSONDecodeError):
        raise ValueError("The exchange-rate source returned an unsupported response") from None
    return amount, rate_date, FX_SOURCE, cached


def estimate_lambda(
    *, region: str, monthly_requests: int, memory_mb: int, average_duration_ms: int,
) -> dict[str, object]:
    """Estimate gross On-Demand Lambda spend before free tier, tax, and data transfer."""
    rates = lambda_rates(region)
    fx_rate, fx_date, fx_source, fx_cached = usd_to_inr_rate()
    memory_gb = Decimal(memory_mb) / Decimal(1024)
    gb_seconds = Decimal(monthly_requests) * memory_gb * Decimal(average_duration_ms) / Decimal(1000)
    requests_cost = Decimal(monthly_requests) / Decimal(1_000_000) * rates.requests_per_million_usd
    duration_cost = gb_seconds * rates.gb_seconds_usd
    total = requests_cost + duration_cost
    line_items = [
        {"name": "Requests", "quantity": monthly_requests, "unit": "requests/month", "unit_price_usd_per_million": str(rates.requests_per_million_usd), "monthly_usd": str(requests_cost.quantize(Decimal("0.000001")))},
        {"name": "Duration", "quantity_gb_seconds": str(gb_seconds), "unit": "GB-seconds/month", "unit_price_usd": str(rates.gb_seconds_usd), "monthly_usd": str(duration_cost.quantize(Decimal("0.000001")))},
    ]
    annual_usd = (total * 12).quantize(Decimal("0.000001"))
    annual_inr = (total * 12 * fx_rate).quantize(Decimal("0.01"))
    for item in line_items:
        item_total = Decimal(str(item["monthly_usd"]))
        item["monthly_inr"] = str((item_total * fx_rate).quantize(Decimal("0.01")))
        item["annual_usd"] = str((item_total * 12).quantize(Decimal("0.000001")))
        item["annual_inr"] = str((item_total * 12 * fx_rate).quantize(Decimal("0.01")))
    return {
        "service": "AWS Lambda",
        "region": region,
        "currency": "USD",
        "monthly_usd": str(total.quantize(Decimal("0.000001"))),
        "monthly_inr": str((total * fx_rate).quantize(Decimal("0.01"))),
        "annual_usd": str(annual_usd), "annual_inr": str(annual_inr),
        "line_items": line_items,
        "aws_price_source": rates.source_url,
        "aws_price_effective_date": rates.effective_date,
        "aws_last_published": rates.refreshed_at,
        "fx_source": fx_source,
        "fx_rate_date": fx_date,
        "usd_inr_rate": str(fx_rate),
        "fx_cached": fx_cached,
        "assumptions": [
            "Gross On-Demand estimate before Lambda free tier, taxes, data transfer, and other AWS services.",
            "Uses x86 Lambda prices and the first published usage tier; tiered discounts above that tier are not modeled.",
            "Monthly request count is used as the invocation count; retries and provisioned concurrency are excluded.",
        ],
    }
