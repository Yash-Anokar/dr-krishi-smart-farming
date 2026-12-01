"""Fertilizer-action inference from soil NPK + environment."""
import os
import threading
import warnings

import joblib
import pandas as pd
import sklearn

import train_fertilizer

BUNDLE_PATH = train_fertilizer.BUNDLE
_bundle = None
_lock = threading.Lock()

# What each predicted action means for the N / P / K relays
ACTION_TO_NUTRIENTS = {
    "High_Nitrogen": ["nitrogen"],
    "High_Phosphorus": ["phosphorus"],
    "High_Potassium": ["potassium"],
    "High_Phosphorus_Potassium": ["phosphorus", "potassium"],
    "Balanced_NPK": ["nitrogen", "phosphorus", "potassium"],
    "Micronutrient_Other": [],
}

ADVICE = {
    "High_Nitrogen": "Nitrogen-rich fertilizer (e.g. Urea / Ammonium Sulphate).",
    "High_Phosphorus": "Phosphorus-rich fertilizer (e.g. DAP / SSP).",
    "High_Potassium": "Potassium-rich fertilizer (e.g. MOP / Potash).",
    "High_Phosphorus_Potassium": "Phosphorus + Potassium blend (e.g. 10:26:26, 12:32:16).",
    "Balanced_NPK": "Balanced NPK (e.g. 19:19:19 or 20:20:20).",
    "Micronutrient_Other": "Micronutrient / soil-conditioner need (Mg, Fe, S or lime). No N-P-K dosing; apply by hand.",
}


def _load():
    """Load the model bundle; retrain from the CSV if missing/incompatible."""
    global _bundle
    with _lock:
        if _bundle is not None:
            return _bundle
        bundle = None
        if os.path.exists(BUNDLE_PATH):
            try:
                with warnings.catch_warnings():
                    warnings.simplefilter("error")  # version mismatch -> retrain
                    bundle = joblib.load(BUNDLE_PATH)
                if bundle.get("sklearn_version") != sklearn.__version__:
                    bundle = None
            except Exception as exc:  # noqa: BLE001
                print(f"[fertilizer] saved model unusable ({type(exc).__name__}); retraining...")
                bundle = None
        if bundle is None:
            bundle = train_fertilizer.train(verbose=True)
        _bundle = bundle
        return _bundle


def warm_up():
    _load()


def options() -> dict:
    b = _load()
    return {
        "crops": [str(c) for c in b["encoders"]["Crop"].classes_],
        "soil_colors": [str(c) for c in b["encoders"]["Soil_color"].classes_],
        "cv_accuracy": round(b["cv_accuracy"] * 100, 1),
    }


def _encode(le, value: str, default: str) -> int:
    value = str(value).strip()
    if value not in le.classes_:
        value = default if default in le.classes_ else le.classes_[0]
    return int(le.transform([value])[0])


def predict(nitrogen, phosphorus, potassium, ph, temperature, crop, soil_color) -> dict:
    b = _load()
    enc = b["encoders"]
    row = {
        "Nitrogen": float(nitrogen),
        "Phosphorus": float(phosphorus),
        "Potassium": float(potassium),
        "pH": float(ph),
        "Temperature": float(temperature),
        "Soil_color": _encode(enc["Soil_color"], soil_color, "Black"),
        "Crop": _encode(enc["Crop"], crop, "Cotton"),
    }
    df = pd.DataFrame([row], columns=b["features"])
    model = b["model"]
    probs = model.predict_proba(df)[0]
    idx = int(probs.argmax())
    action = str(b["target_encoder"].inverse_transform([idx])[0])
    return {
        "action": action,
        "confidence": round(float(probs[idx]) * 100, 1),
        "nutrients": ACTION_TO_NUTRIENTS.get(action, []),
        "advice": ADVICE.get(action, ""),
        "probabilities": {
            str(c): round(float(p) * 100, 1)
            for c, p in zip(b["target_encoder"].classes_, probs)
        },
    }
