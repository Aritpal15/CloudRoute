import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.main import AssessmentInput, MAX_ASSESSMENT_BYTES, app, inspect_configuration

client = TestClient(app)


def assessment_payload(**overrides: object) -> dict[str, object]:
    payload: dict[str, object] = {
        "application_name": "sample-app",
        "stack": "Python",
        "hosting": "Containers",
        "compute": "Docker",
        "database": "PostgreSQL",
        "database_size_gb": None,
        "storage_gb": None,
        "monthly_requests": None,
        "availability_target": "",
        "security_requirements": "",
        "compliance": "",
        "current_monthly_cost_usd": None,
    }
    payload.update(overrides)
    return payload


def inspect(filename: str, content: bytes) -> dict[str, object]:
    return inspect_configuration(filename, content)


def test_assessment_rejects_unknown_fields() -> None:
    with pytest.raises(ValidationError):
        AssessmentInput.model_validate(assessment_payload(unexpected_secret="do-not-echo"))


def test_assessment_rejects_out_of_range_values() -> None:
    with pytest.raises(ValidationError):
        AssessmentInput.model_validate(assessment_payload(database_size_gb=-1))


def test_import_rejects_path_like_unsupported_filename() -> None:
    with pytest.raises(HTTPException) as error:
        inspect("../../outside.yaml.txt", b"services: {}")

    assert error.value.status_code == 415


def test_import_rejects_non_utf8_and_empty_bodies() -> None:
    for content in (b"\xff", b""):
        with pytest.raises(HTTPException) as error:
            inspect("config.yaml", content)
        assert error.value.status_code == 400


def test_import_rejects_yaml_aliases_and_anchors() -> None:
    with pytest.raises(HTTPException) as error:
        inspect("config.yaml", b"defaults: &defaults {image: app}\nservices: *defaults\n")

    assert error.value.status_code == 400
    assert error.value.detail == "Configuration could not be parsed safely"


def test_import_rejects_python_object_tags_without_execution() -> None:
    source = b"!!python/object/apply:os.system ['echo unsafe']"
    with pytest.raises(HTTPException) as error:
        inspect("config.yaml", source)

    assert error.value.status_code == 400
    assert error.value.detail == "Configuration could not be parsed safely"


def test_import_rejects_yaml_token_bomb_before_loading() -> None:
    with pytest.raises(HTTPException) as error:
        inspect("config.yaml", b"- item\n" * 10_001)

    assert error.value.status_code == 400
    assert error.value.detail == "Configuration could not be parsed safely"


def test_import_rejects_deeply_nested_yaml_before_loading() -> None:
    source = ("[" * 101 + "0" + "]" * 101).encode()
    with pytest.raises(HTTPException) as error:
        inspect("config.yaml", source)

    assert error.value.status_code == 400
    assert error.value.detail == "Configuration could not be parsed safely"


def test_import_rejects_too_many_yaml_documents() -> None:
    with pytest.raises(HTTPException) as error:
        inspect("config.yaml", b"---\nkind: Pod\n" * 101)

    assert error.value.status_code == 400


def test_import_summarizes_valid_yaml_without_echoing_source() -> None:
    result = inspect("compose.yaml", b"services:\n  web:\n    image: example\n")

    assert result == {"format": "yaml", "services": ["web"], "kinds": [], "executed": False}


def test_import_summarizes_terraform_without_executing_it() -> None:
    result = inspect("main.tf", b'resource "aws_s3_bucket" "data" { bucket = "example" }')

    assert result == {"format": "terraform", "resources": 1, "executed": False}


def test_import_rejects_oversized_body() -> None:
    with pytest.raises(HTTPException) as error:
        inspect("config.yaml", b"a" * 1_000_001)

    assert error.value.status_code == 413


def test_assessment_endpoint_validates_and_returns_recommendations() -> None:
    response = client.post("/assessment/recommendations", json=assessment_payload())

    assert response.status_code == 200
    assert response.json()["recommendations"][0]["option"] == "Amazon ECS on AWS Fargate"


def test_assessment_endpoint_rejects_unknown_fields_without_echoing_values() -> None:
    response = client.post(
        "/assessment/validate",
        json=assessment_payload(unexpected_secret="do-not-echo"),
    )

    assert response.status_code == 422
    assert "do-not-echo" not in response.text


def test_assessment_endpoint_caps_chunked_body() -> None:
    response = client.post(
        "/assessment/validate",
        headers={"Content-Type": "application/json"},
        content=iter([b" " * MAX_ASSESSMENT_BYTES, b" "]),
    )

    assert response.status_code == 413


def test_import_endpoint_streams_and_summarizes_valid_yaml() -> None:
    response = client.post(
        "/imports/inspect",
        headers={"X-Filename": "compose.yaml", "Content-Type": "application/octet-stream"},
        content=b"services:\n  web:\n    image: example\n",
    )

    assert response.status_code == 200
    assert response.json()["services"] == ["web"]


def test_import_endpoint_rejects_oversized_declared_body() -> None:
    response = client.post(
        "/imports/inspect",
        headers={"X-Filename": "config.yaml", "Content-Length": "1000001"},
        content=b"tiny",
    )

    assert response.status_code == 413


def test_import_endpoint_caps_streamed_body_without_content_length() -> None:
    response = client.post(
        "/imports/inspect",
        headers={"X-Filename": "config.yaml", "Content-Type": "application/octet-stream"},
        content=iter([b"a" * 600_000, b"a" * 400_001]),
    )

    assert response.status_code == 413
