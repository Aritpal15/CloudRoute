import json
from decimal import Decimal

import pytest

from app import pricing


def _product(family: str, attributes: dict[str, str]) -> dict[str, object]:
    return {"productFamily": family, "attributes": {"location": "US East (N. Virginia)", **attributes}}


def _term(unit: str, price: str) -> dict[str, object]:
    return {
        "effectiveDate": "2026-11-01",
        "priceDimensions": {"rate": {"beginRange": "0", "unit": unit, "pricePerUnit": {"USD": price}}},
    }


@pytest.mark.parametrize(
    ("service", "products", "prices", "expected"),
    [
        (
            "fargate",
            {
                "cpu": _product("Compute", {"usagetype": "Fargate-vCPU-Hours", "operatingSystem": "Linux", "cpuArchitecture": "X86_64"}),
                "memory": _product("Compute", {"usagetype": "Fargate-memory-GB-Hours", "operatingSystem": "Linux", "cpuArchitecture": "X86_64"}),
                "arm": _product("Compute", {"usagetype": "Fargate-ARM-vCPU-Hours", "operatingSystem": "Linux", "cpuArchitecture": "ARM64"}),
            },
            {"cpu": _term("vCPU-Hours", "0.04"), "memory": _term("GB-Hours", "0.004"), "arm": _term("vCPU-Hours", "0.02")},
            {"vcpu_hour": Decimal("0.04"), "gb_hour": Decimal("0.004")},
        ),
        (
            "s3",
            {"s3": _product("Storage", {"usagetype": "TimedStorage-ByteHrs", "storageClass": "General Purpose", "volumeType": "Standard"})},
            {"s3": _term("GB-Mo", "0.023")},
            {"gb_month": Decimal("0.023")},
        ),
        (
            "ec2",
            {"ec2": _product("Compute Instance", {"instanceType": "t3.micro", "operatingSystem": "Linux", "tenancy": "Shared", "preInstalledSw": "NA", "licenseModel": "No License required", "capacitystatus": "Used"})},
            {"ec2": _term("Hrs", "0.0104")},
            {"instance_hour": Decimal("0.0104")},
        ),
        (
            "ebs",
            {"ebs": _product("Storage", {"usagetype": "EBS:VolumeUsage.gp3"})},
            {"ebs": _term("GB-Mo", "0.08")},
            {"gb_month": Decimal("0.08")},
        ),
        (
            "rds",
            {
                "instance": _product("Database Instance", {"databaseEngine": "PostgreSQL", "deploymentOption": "Single-AZ", "instanceType": "db.m5.large"}),
                "storage": _product("Database Storage", {"databaseEngine": "PostgreSQL", "deploymentOption": "Single-AZ", "volumeType": "General Purpose-GP3"}),
                "mysql": _product("Database Instance", {"databaseEngine": "MySQL", "deploymentOption": "Single-AZ", "instanceType": "db.m5.large"}),
            },
            {"instance": _term("Hrs", "0.12"), "storage": _term("GB-Mo", "0.115"), "mysql": _term("Hrs", "0.10")},
            {"instance_hour": Decimal("0.12"), "storage_gb_month": Decimal("0.115")},
        ),
    ],
)
def test_service_rate_filters_match_only_supported_profile(
    monkeypatch: pytest.MonkeyPatch,
    service: str,
    products: dict[str, dict[str, object]],
    prices: dict[str, dict[str, object]],
    expected: dict[str, Decimal],
) -> None:
    offer = {
        "publicationDate": "2026-11-01",
        "products": products,
        "terms": {"OnDemand": {sku: {"term": term} for sku, term in prices.items()}},
    }
    monkeypatch.setattr(pricing, "_service_file", lambda *_: (offer, "https://pricing.example/offer.json", "fetched"))

    rates, effective, source, fetched = pricing._first_tier_rates(service, "us-east-1", "db.m5.large" if service == "rds" else "t3.micro")

    assert rates == expected
    assert effective == "2026-11-01"
    assert source.endswith("offer.json")
    assert fetched == "fetched"


def test_lambda_annualizes_breakdown(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(
        pricing,
        "lambda_rates",
        lambda _region: pricing.LambdaRates(Decimal("0.20"), Decimal("0.000002"), "2026-11-01", "https://pricing.example/lambda.json", "fetched"),
    )
    monkeypatch.setattr(pricing, "usd_to_inr_rate", lambda: (Decimal("80"), "2026-11-01", "https://fx.example/rate", False))

    result = pricing.estimate_lambda(region="us-east-1", monthly_requests=1_000_000, memory_mb=512, average_duration_ms=100)

    assert result["annual_usd"] == "3.600000"
    assert result["annual_inr"] == "288.00"
    assert [line["annual_usd"] for line in result["line_items"]] == ["2.400000", "1.200000"]


def test_lambda_price_source_extracts_x86_first_tier(monkeypatch: pytest.MonkeyPatch) -> None:
    offer = {
        "publicationDate": "2026-11-01",
        "products": {
            "requests": _product("AWS Lambda", {"usagetype": "Lambda-Requests"}),
            "duration": _product("AWS Lambda", {"usagetype": "Lambda-GB-Second"}),
            "arm": _product("AWS Lambda", {"usagetype": "Lambda-GB-Second-ARM"}),
        },
        "terms": {"OnDemand": {
            "requests": {"term": _term("Requests", "0.0000002")},
            "duration": {"term": _term("GB-Second", "0.0000166667")},
            "arm": {"term": _term("GB-Second", "0.0000133334")},
        }},
    }
    monkeypatch.setattr(pricing, "_read_source", lambda _url: (json.dumps(offer).encode(), False, "fetched"))

    rates = pricing.lambda_rates("us-east-1")

    assert rates.requests_per_million_usd == Decimal("0.2000000")
    assert rates.gb_seconds_usd == Decimal("0.0000166667")
    assert rates.effective_date == "2026-11-01"


def test_ambiguous_service_rates_fail_closed(monkeypatch: pytest.MonkeyPatch) -> None:
    products = {
        "first": _product("Database Instance", {"databaseEngine": "PostgreSQL", "deploymentOption": "Single-AZ", "instanceType": "db.m5.large"}),
        "duplicate": _product("Database Instance", {"databaseEngine": "PostgreSQL", "deploymentOption": "Single-AZ", "instanceType": "db.m5.large"}),
        "storage": _product("Database Storage", {"databaseEngine": "PostgreSQL", "deploymentOption": "Single-AZ", "volumeType": "General Purpose-GP3"}),
    }
    terms = {
        "OnDemand": {
            "first": {"term": _term("Hrs", "0.12")},
            "duplicate": {"term": _term("Hrs", "0.13")},
            "storage": {"term": _term("GB-Mo", "0.115")},
        }
    }
    offer = {"products": products, "terms": terms}
    monkeypatch.setattr(pricing, "_service_file", lambda *_: (offer, "source", "fetched"))

    with pytest.raises(ValueError, match="ambiguous"):
        pricing._first_tier_rates("rds", "us-east-1", "db.m5.large")


def test_rds_estimate_has_compute_storage_and_annual_totals(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(
        pricing,
        "_first_tier_rates",
        lambda *_: ({"instance_hour": Decimal("0.10"), "storage_gb_month": Decimal("0.12")}, "2026-11-01", "https://pricing.example/rds.json", "fetched"),
    )
    monkeypatch.setattr(pricing, "usd_to_inr_rate", lambda: (Decimal("80"), "2026-11-01", "https://fx.example/rate", False))

    result = pricing.estimate_service(service="rds", region="us-east-1", db_instance_class="db.m5.large", hours_per_month=730, instance_count=1, storage_gb=100)

    assert result["monthly_usd"] == "85.000000"
    assert result["annual_usd"] == "1020.000000"
    assert [line["monthly_usd"] for line in result["line_items"]] == ["73.000000", "12.000000"]
    assert [line["annual_usd"] for line in result["line_items"]] == ["876.000000", "144.000000"]
