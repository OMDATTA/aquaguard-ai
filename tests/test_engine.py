import pandas as pd

from aquaguard.engine import (
    analyze_reading,
    detect_leakage,
    generate_demo_history,
    generate_demo_reading,
    train_leak_model,
    train_water_model,
)


def test_demo_history_has_expected_sensor_columns():
    frame = generate_demo_history(12)
    expected = {"timestamp", "ph", "turbidity_ntu", "temperature_c", "inlet_flow_lpm", "outlet_flow_lpm"}
    assert expected.issubset(frame.columns)
    assert len(frame) == 12


def test_demo_model_returns_bounded_risk_probability():
    model, _, _ = train_water_model()
    reading = generate_demo_reading("normal")
    result = analyze_reading(model, reading)
    assert 0 <= result["risk_probability"] <= 1
    assert 0 <= result["fuzzy_score"] <= 100
    assert 0 <= result["combined_score"] <= 100


def test_leak_detector_flags_simulated_flow_imbalance():
    model = train_leak_model()
    frame = pd.DataFrame([
        {"timestamp": "2026-12-08T10:00:00", "inlet_flow_lpm": 7.0, "outlet_flow_lpm": 6.9},
        {"timestamp": "2026-12-08T10:05:00", "inlet_flow_lpm": 7.0, "outlet_flow_lpm": 3.5},
    ])
    result = detect_leakage(model, frame)
    assert bool(result.iloc[1]["leak_anomaly"])
