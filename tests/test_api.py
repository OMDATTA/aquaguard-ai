import os

from fastapi.testclient import TestClient

from app import app

client = TestClient(app)


def test_root_serves_dashboard():
    response = client.get("/")
    assert response.status_code == 200
    assert "AquaGuard AI" in response.text


def test_health_endpoint():
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_analyze_endpoint_returns_quality_and_flow_results():
    response = client.post("/api/analyze", json={
        "device_id": "TEST-01",
        "ph": 7.2,
        "turbidity_ntu": 0.8,
        "temperature_c": 24.5,
        "inlet_flow_lpm": 5.4,
        "outlet_flow_lpm": 5.2,
    })
    assert response.status_code == 200
    result = response.json()
    assert "quality" in result
    assert "leakage" in result
    assert 0 <= result["quality"]["combined_score"] <= 100


def test_telemetry_endpoint_accepts_reading_without_database(monkeypatch):
    monkeypatch.delenv("UPSTASH_REDIS_REST_URL", raising=False)
    monkeypatch.delenv("UPSTASH_REDIS_REST_TOKEN", raising=False)
    monkeypatch.delenv("AQUAGUARD_DEVICE_TOKEN", raising=False)
    response = client.post("/api/telemetry", json={
        "device_id": "TEST-DEVICE",
        "ph": 7.1,
        "turbidity_ntu": 0.6,
        "temperature_c": 23.0,
        "inlet_flow_lpm": 4.8,
        "outlet_flow_lpm": 4.7,
    })
    assert response.status_code == 200
    assert response.json()["stored"] is False


def test_telemetry_endpoint_checks_optional_device_token(monkeypatch):
    monkeypatch.setenv("AQUAGUARD_DEVICE_TOKEN", "test-secret")
    monkeypatch.delenv("UPSTASH_REDIS_REST_URL", raising=False)
    monkeypatch.delenv("UPSTASH_REDIS_REST_TOKEN", raising=False)
    payload = {
        "ph": 7.0,
        "turbidity_ntu": 0.5,
        "temperature_c": 22,
        "inlet_flow_lpm": 5,
        "outlet_flow_lpm": 4.9,
    }
    denied = client.post("/api/telemetry", json=payload)
    allowed = client.post("/api/telemetry", json=payload, headers={"X-Device-Token": "test-secret"})
    assert denied.status_code == 401
    assert allowed.status_code == 200


def test_telemetry_accepts_esp32_unix_timestamp(monkeypatch):
    monkeypatch.delenv("UPSTASH_REDIS_REST_URL", raising=False)
    monkeypatch.delenv("UPSTASH_REDIS_REST_TOKEN", raising=False)
    monkeypatch.delenv("AQUAGUARD_DEVICE_TOKEN", raising=False)
    response = client.post("/api/telemetry", json={
        "device_id": "WOKWI-TEST",
        "timestamp": 1760000000,
        "ph": 7.0,
        "turbidity_ntu": 0.7,
        "temperature_c": 24,
        "inlet_flow_lpm": 5.1,
        "outlet_flow_lpm": 5.0,
    })
    assert response.status_code == 200
    assert response.json()["reading"]["timestamp"].startswith("2025-")
