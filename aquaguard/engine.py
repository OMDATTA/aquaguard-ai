"""Core analytics for AquaGuard AI.

The built-in training data is synthetic and intended only for demonstrating the
workflow. It is not a validated drinking-water potability model.
"""
from __future__ import annotations

from typing import Any
import numpy as np
import pandas as pd
from sklearn.ensemble import IsolationForest, RandomForestClassifier
from sklearn.metrics import accuracy_score, f1_score, precision_score, recall_score
from sklearn.model_selection import train_test_split

WATER_FEATURES = ["ph", "turbidity_ntu"]
FLOW_FEATURES = ["inlet_flow_lpm", "outlet_flow_lpm", "flow_delta_lpm", "flow_ratio"]


def generate_demo_reading(mode: str = "normal", rng: np.random.Generator | None = None) -> dict[str, Any]:
    rng = rng or np.random.default_rng()
    ph = float(np.clip(rng.normal(7.25, 0.22), 6.6, 8.2))
    turbidity = float(np.clip(rng.normal(0.65, 0.18), 0.08, 1.2))
    temperature = float(np.clip(rng.normal(24.0, 1.7), 18, 31))
    inlet = float(np.clip(rng.normal(5.5, 0.65), 1.5, 9.5))
    outlet = float(np.clip(inlet - abs(rng.normal(0.10, 0.07)), 0, 10))

    if mode == "quality_warning":
        ph = float(rng.choice([rng.uniform(5.7, 6.4), rng.uniform(8.6, 9.4)]))
        turbidity = float(rng.uniform(2.0, 7.5))
    elif mode == "leak":
        inlet = float(rng.uniform(5.0, 9.0))
        outlet = float(max(0.0, inlet - rng.uniform(1.8, 3.2)))
    elif mode == "severe_quality":
        ph = float(rng.choice([rng.uniform(4.8, 6.0), rng.uniform(9.0, 10.0)]))
        turbidity = float(rng.uniform(6.0, 18.0))

    return {
        "timestamp": pd.Timestamp.now().floor("s"),
        "device_id": "AQUAGUARD-DEMO-01",
        "ph": round(ph, 2),
        "turbidity_ntu": round(turbidity, 2),
        "temperature_c": round(temperature, 2),
        "inlet_flow_lpm": round(inlet, 2),
        "outlet_flow_lpm": round(outlet, 2),
    }


def generate_demo_history(n: int = 48, seed: int = 24) -> pd.DataFrame:
    rng = np.random.default_rng(seed)
    rows = []
    end = pd.Timestamp.now().floor("min")
    for i in range(n):
        # Sprinkle a few clearly-labelled demonstration events into the timeline.
        mode = "normal"
        if i in {15, 16}:
            mode = "quality_warning"
        elif i in {31, 32, 33}:
            mode = "leak"
        row = generate_demo_reading(mode, rng)
        row["timestamp"] = end - pd.Timedelta(minutes=5 * (n - 1 - i))
        rows.append(row)
    return pd.DataFrame(rows)


def _canonical_column(name: str) -> str:
    key = "".join(ch for ch in str(name).strip().lower() if ch.isalnum())
    aliases = {
        "ph": "ph", "phvalue": "ph",
        "turbidity": "turbidity_ntu", "turbidityntu": "turbidity_ntu", "ntu": "turbidity_ntu",
        "temperature": "temperature_c", "temperaturec": "temperature_c", "tempc": "temperature_c",
        "inletflow": "inlet_flow_lpm", "inletflowlpm": "inlet_flow_lpm", "upstreamflow": "inlet_flow_lpm",
        "outletflow": "outlet_flow_lpm", "outletflowlpm": "outlet_flow_lpm", "downstreamflow": "outlet_flow_lpm",
        "flowrate": "flow_rate_lpm", "flowratelpm": "flow_rate_lpm",
        "timestamp": "timestamp", "datetime": "timestamp", "date": "timestamp", "time": "timestamp",
        "deviceid": "device_id", "potability": "potability", "risklabel": "risk_label", "qualitylabel": "quality_label",
    }
    return aliases.get(key, str(name).strip())


def normalize_sensor_frame(frame: pd.DataFrame) -> pd.DataFrame:
    df = frame.copy()
    df.columns = [_canonical_column(c) for c in df.columns]
    for col in ["ph", "turbidity_ntu", "temperature_c", "inlet_flow_lpm", "outlet_flow_lpm", "flow_rate_lpm"]:
        if col in df.columns:
            df[col] = pd.to_numeric(df[col], errors="coerce")
    if "timestamp" in df.columns:
        raw_ts = df["timestamp"]
        if pd.api.types.is_numeric_dtype(raw_ts):
            # ESP32 publishes Unix seconds; numeric timestamps should not be parsed as nanoseconds.
            unit = "s" if raw_ts.dropna().abs().median() > 1_000_000_000 else "ms"
            df["timestamp"] = pd.to_datetime(raw_ts, unit=unit, errors="coerce")
        else:
            df["timestamp"] = pd.to_datetime(raw_ts, errors="coerce")
    else:
        df["timestamp"] = pd.date_range(end=pd.Timestamp.now(), periods=len(df), freq="5min")
    if "inlet_flow_lpm" not in df.columns and "flow_rate_lpm" in df.columns:
        df["inlet_flow_lpm"] = df["flow_rate_lpm"]
    if "outlet_flow_lpm" not in df.columns and "inlet_flow_lpm" in df.columns:
        # A single flow meter is useful for monitoring, but cannot establish a leak by itself.
        df["outlet_flow_lpm"] = np.nan
    return df


def generate_synthetic_training_data(n: int = 4500, seed: int = 42) -> pd.DataFrame:
    """Create transparent demo labels from illustrative pH/turbidity rules."""
    rng = np.random.default_rng(seed)
    ph = np.clip(rng.normal(7.2, 1.0, n), 4.5, 10.5)
    turbidity = np.clip(rng.gamma(1.6, 1.5, n), 0.05, 18)
    # Labels only represent an illustrative parameter-screening flag.
    abnormal_ph = (ph < 6.5) | (ph > 8.5)
    elevated_turbidity = turbidity > 1.0
    risk_probability = np.clip(
        0.06 + 0.66 * abnormal_ph.astype(float) + 0.30 * (turbidity > 5).astype(float)
        + 0.16 * ((turbidity > 1) & (turbidity <= 5)).astype(float), 0.02, 0.98
    )
    risk = (rng.random(n) < risk_probability).astype(int)
    # Keep both classes represented even if a future random seed changes the mix.
    return pd.DataFrame({"ph": ph, "turbidity_ntu": turbidity, "risk_label": risk})


def _binary_risk_labels(values: pd.Series, label_col: str) -> pd.Series:
    series = values.copy()
    if pd.api.types.is_numeric_dtype(series):
        numeric = pd.to_numeric(series, errors="coerce")
        unique = set(numeric.dropna().unique().tolist())
        if unique.issubset({0, 1}):
            if label_col.lower() == "potability":
                return (1 - numeric).astype("Int64")
            return numeric.astype("Int64")
    normalized = series.astype(str).str.strip().str.lower()
    safe_words = {"safe", "potable", "good", "normal", "0", "false"}
    risk_words = {"unsafe", "not potable", "not_potable", "poor", "contaminated", "risk", "1", "true"}
    mapped = normalized.map(lambda x: 0 if x in safe_words else (1 if x in risk_words else np.nan))
    return mapped.astype("Int64")


def train_water_model(training_frame: pd.DataFrame | None = None) -> tuple[RandomForestClassifier, dict[str, float], str]:
    """Train an illustrative RF model; an uploaded labelled file can replace demo data."""
    source = "Synthetic demonstration data"
    if training_frame is None:
        df = generate_synthetic_training_data()
        y = df["risk_label"].astype(int)
    else:
        df = normalize_sensor_frame(training_frame)
        label_col = next((c for c in ["risk_label", "quality_label", "potability"] if c in df.columns), None)
        if label_col is None:
            raise ValueError("Training CSV needs a label column named risk_label, quality_label, or Potability.")
        missing = [c for c in WATER_FEATURES if c not in df.columns]
        if missing:
            raise ValueError("Training CSV must include pH and turbidity columns (e.g. ph, Turbidity).")
        y = _binary_risk_labels(df[label_col], label_col)
        df = df.loc[y.notna()].copy()
        y = y.loc[y.notna()].astype(int)
        if y.nunique() < 2 or len(df) < 30:
            raise ValueError("Provide at least 30 labelled rows containing both safe and risk classes.")
        source = f"Uploaded labelled dataset ({len(df):,} rows)"

    X = df[WATER_FEATURES].replace([np.inf, -np.inf], np.nan)
    valid = X.notna().all(axis=1)
    X, y = X.loc[valid], y.loc[valid]
    if y.nunique() < 2:
        raise ValueError("The training data must contain both classes.")
    stratify = y if y.value_counts().min() >= 2 else None
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.22, random_state=42, stratify=stratify
    )
    model = RandomForestClassifier(
        n_estimators=180, max_depth=8, min_samples_leaf=3,
        class_weight="balanced", random_state=42, n_jobs=-1
    )
    model.fit(X_train, y_train)
    pred = model.predict(X_test)
    metrics = {
        "accuracy": float(accuracy_score(y_test, pred)),
        "precision": float(precision_score(y_test, pred, zero_division=0)),
        "recall": float(recall_score(y_test, pred, zero_division=0)),
        "f1": float(f1_score(y_test, pred, zero_division=0)),
        "train_rows": float(len(X_train)),
        "test_rows": float(len(X_test)),
    }
    return model, metrics, source


def predict_water_risk(model: RandomForestClassifier, reading: dict[str, Any]) -> dict[str, Any]:
    features = pd.DataFrame([{
        "ph": float(reading["ph"]),
        "turbidity_ntu": float(reading["turbidity_ntu"]),
    }])
    proba = model.predict_proba(features)[0]
    classes = list(model.classes_)
    risk_probability = float(proba[classes.index(1)]) if 1 in classes else 0.0
    return {"risk_probability": risk_probability, "model_flag": risk_probability >= 0.5}


def _fallback_fuzzy_score(ph: float, turbidity: float) -> float:
    """Simple monotonic fallback used only when scikit-fuzzy is unavailable."""
    ph_deviation = max(0.0, 6.5 - ph, ph - 8.5)
    ph_risk = min(100.0, ph_deviation * 35.0)
    turbidity_risk = float(np.interp(turbidity, [0, 1, 5, 12, 20], [5, 12, 48, 82, 100]))
    return round(float(max(ph_risk, turbidity_risk)), 1)


def fuzzy_water_risk(ph: float, turbidity: float) -> tuple[float, str, str]:
    """Mamdani-style fuzzy inference with scikit-fuzzy; safe fallback if absent."""
    try:
        import skfuzzy as fuzz
        from skfuzzy import control as ctrl

        ph_var = ctrl.Antecedent(np.arange(0, 14.1, 0.1), "ph")
        turb_var = ctrl.Antecedent(np.arange(0, 20.1, 0.1), "turbidity")
        risk_var = ctrl.Consequent(np.arange(0, 101, 1), "risk")

        ph_var["acidic"] = fuzz.trapmf(ph_var.universe, [0, 0, 6.0, 6.5])
        ph_var["balanced"] = fuzz.trimf(ph_var.universe, [6.3, 7.45, 8.5])
        ph_var["alkaline"] = fuzz.trapmf(ph_var.universe, [8.5, 9.0, 14, 14])
        turb_var["clear"] = fuzz.trapmf(turb_var.universe, [0, 0, 0.5, 1.0])
        turb_var["raised"] = fuzz.trimf(turb_var.universe, [0.7, 3.0, 5.5])
        turb_var["high"] = fuzz.trapmf(turb_var.universe, [4.0, 5.5, 20, 20])
        risk_var["low"] = fuzz.trapmf(risk_var.universe, [0, 0, 15, 35])
        risk_var["medium"] = fuzz.trimf(risk_var.universe, [20, 50, 78])
        risk_var["high"] = fuzz.trapmf(risk_var.universe, [60, 78, 100, 100])

        rules = [
            ctrl.Rule(ph_var["acidic"] | ph_var["alkaline"] | turb_var["high"], risk_var["high"]),
            ctrl.Rule(ph_var["balanced"] & turb_var["clear"], risk_var["low"]),
            ctrl.Rule(ph_var["balanced"] & turb_var["raised"], risk_var["medium"]),
            ctrl.Rule(ph_var["acidic"] | ph_var["alkaline"], risk_var["high"]),
        ]
        system = ctrl.ControlSystem(rules)
        simulation = ctrl.ControlSystemSimulation(system)
        simulation.input["ph"] = float(np.clip(ph, 0, 14))
        simulation.input["turbidity"] = float(np.clip(turbidity, 0, 20))
        simulation.compute()
        score = float(simulation.output["risk"])
        method = "Scikit-Fuzzy Mamdani inference"
    except Exception:
        score = _fallback_fuzzy_score(ph, turbidity)
        method = "Fallback fuzzy-style scoring (install scikit-fuzzy for Mamdani inference)"

    band = "Low" if score < 35 else ("Moderate" if score < 65 else "High")
    return round(score, 1), band, method


def _flow_matrix(frame: pd.DataFrame) -> pd.DataFrame:
    df = normalize_sensor_frame(frame)
    if not {"inlet_flow_lpm", "outlet_flow_lpm"}.issubset(df.columns):
        return pd.DataFrame(columns=FLOW_FEATURES, index=df.index)
    inlet = df["inlet_flow_lpm"].astype(float)
    outlet = df["outlet_flow_lpm"].astype(float)
    delta = (inlet - outlet).clip(lower=0)
    ratio = delta / inlet.clip(lower=0.2)
    return pd.DataFrame({
        "inlet_flow_lpm": inlet,
        "outlet_flow_lpm": outlet,
        "flow_delta_lpm": delta,
        "flow_ratio": ratio,
    }, index=df.index).replace([np.inf, -np.inf], np.nan).fillna(0)


def train_leak_model(seed: int = 17) -> IsolationForest:
    rng = np.random.default_rng(seed)
    inlet = rng.uniform(1.0, 10.0, 2500)
    delta = np.abs(rng.normal(0.10, 0.07, len(inlet)))
    outlet = np.maximum(0, inlet - delta)
    frame = pd.DataFrame({"inlet_flow_lpm": inlet, "outlet_flow_lpm": outlet})
    X = _flow_matrix(frame)
    model = IsolationForest(n_estimators=150, contamination=0.025, random_state=42)
    model.fit(X[FLOW_FEATURES])
    return model


def detect_leakage(model: IsolationForest, frame: pd.DataFrame) -> pd.DataFrame:
    df = normalize_sensor_frame(frame)
    if not {"inlet_flow_lpm", "outlet_flow_lpm"}.issubset(df.columns):
        out = df.copy()
        out["flow_delta_lpm"] = np.nan
        out["flow_ratio"] = np.nan
        out["leak_anomaly"] = False
        out["leak_status"] = "Needs two flow readings"
        return out
    X = _flow_matrix(df)
    predictions = model.predict(X[FLOW_FEATURES])
    inlet = X["inlet_flow_lpm"]
    delta = X["flow_delta_lpm"]
    ratio = X["flow_ratio"]
    # Rules are intentionally conservative and should be calibrated for each pipe.
    rule_flag = (delta > np.maximum(0.8, inlet * 0.20)) & (inlet > 1.0)
    ml_flag = predictions == -1
    combined = rule_flag | ml_flag
    out = df.copy()
    out["flow_delta_lpm"] = delta
    out["flow_ratio"] = ratio
    out["leak_anomaly"] = combined
    out["leak_status"] = np.where(combined, "Possible imbalance", "No strong imbalance detected")
    return out


def analyze_reading(model: RandomForestClassifier, reading: dict[str, Any]) -> dict[str, Any]:
    ml = predict_water_risk(model, reading)
    fuzzy_score, fuzzy_band, fuzzy_method = fuzzy_water_risk(
        float(reading["ph"]), float(reading["turbidity_ntu"])
    )
    # Combined advisory indicator; not a regulatory or health-based probability.
    combined = round(0.55 * (ml["risk_probability"] * 100) + 0.45 * fuzzy_score, 1)
    if combined >= 70:
        status = "High attention"
    elif combined >= 38:
        status = "Review recommended"
    else:
        status = "No elevated indicator"
    return {
        **ml,
        "fuzzy_score": fuzzy_score,
        "fuzzy_band": fuzzy_band,
        "fuzzy_method": fuzzy_method,
        "combined_score": combined,
        "status": status,
    }
