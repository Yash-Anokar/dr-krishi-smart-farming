"""Train the fertilizer-action model from fertilizer_data.csv.csv.

Fixes versus the original script
--------------------------------
* The old pH lookup `[c for c in cols if 'ph' in c.lower()][0]` matched
  "Phosphorus" (not "pH"), so Phosphorus was binned/dropped and the model never
  saw real P values. Columns are now selected by exact name.
* "Link" (a YouTube URL unique to each recommendation) was used as a feature.
  That leaks the label and can never be supplied by a sensor. Removed, along
  with District_Name and Rainfall which the ESP32 setup cannot measure.
* The fertilizer mapping keys ("19:19:19") never matched the CSV names
  ("19:19:19 NPK"), so everything fell back to Balanced_NPK. Mapping fixed.
* Everything is saved in a single bundle so inference can never get the
  feature order out of sync.

Usage:  python train_fertilizer.py
"""
import os
import sys

import joblib
import numpy as np
import pandas as pd
import sklearn
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import accuracy_score
from sklearn.model_selection import StratifiedKFold
from sklearn.preprocessing import LabelEncoder

HERE = os.path.dirname(os.path.abspath(__file__))
DATASET = os.path.join(HERE, "fertilizer_data.csv.csv")
BUNDLE = os.path.join(HERE, "fertilizer_model.joblib")

NUMERIC = ["Nitrogen", "Phosphorus", "Potassium", "pH", "Temperature"]
CATEGORICAL = ["Soil_color", "Crop"]
FEATURES = NUMERIC + CATEGORICAL

# Commercial fertilizer  ->  what the dosing hardware should do
ACTION_MAP = {
    "Urea": "High_Nitrogen",
    "Ammonium Sulphate": "High_Nitrogen",
    "DAP": "High_Phosphorus",
    "SSP": "High_Phosphorus",
    "18:46:00 NPK": "High_Phosphorus",
    "MOP": "High_Potassium",
    "White Potash": "High_Potassium",
    "19:19:19 NPK": "Balanced_NPK",
    "20:20:20 NPK": "Balanced_NPK",
    "10:10:10 NPK": "Balanced_NPK",
    "10:26:26 NPK": "High_Phosphorus_Potassium",
    "12:32:16 NPK": "High_Phosphorus_Potassium",
    "13:32:26 NPK": "High_Phosphorus_Potassium",
    "50:26:26 NPK": "High_Phosphorus_Potassium",
    # No N/P/K relay for these: shown as an advisory only
    "Magnesium Sulphate": "Micronutrient_Other",
    "Chilated Micronutrient": "Micronutrient_Other",
    "Ferrous Sulphate": "Micronutrient_Other",
    "Hydrated Lime": "Micronutrient_Other",
    "Sulphur": "Micronutrient_Other",
}


def load_dataframe() -> pd.DataFrame:
    df = pd.read_csv(DATASET)
    df.columns = df.columns.str.strip()
    for col in ("Soil_color", "Crop", "Fertilizer"):
        df[col] = df[col].astype(str).str.strip()  # "Red " vs "Red"
    df["Fertilizer_Action"] = df["Fertilizer"].map(ACTION_MAP)
    unmapped = sorted(df.loc[df["Fertilizer_Action"].isna(), "Fertilizer"].unique())
    if unmapped:
        raise ValueError(f"Fertilizers missing from ACTION_MAP: {unmapped}")
    return df


def train(verbose: bool = True) -> dict:
    df = load_dataframe()
    X = df[FEATURES].copy()
    y = df["Fertilizer_Action"]

    encoders = {}
    for col in CATEGORICAL:
        le = LabelEncoder()
        X[col] = le.fit_transform(X[col])
        encoders[col] = le
    target = LabelEncoder()
    y_enc = target.fit_transform(y)

    def make_model():
        return RandomForestClassifier(
            n_estimators=150, max_depth=14, min_samples_leaf=2,
            class_weight="balanced", random_state=42, n_jobs=-1,
        )

    skf = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)
    accs = []
    for tr, te in skf.split(X, y_enc):
        m = make_model().fit(X.iloc[tr], y_enc[tr])
        accs.append(accuracy_score(y_enc[te], m.predict(X.iloc[te])))
    cv = float(np.mean(accs))

    model = make_model().fit(X, y_enc)
    bundle = {
        "model": model,
        "encoders": encoders,
        "target_encoder": target,
        "features": FEATURES,
        "numeric": NUMERIC,
        "categorical": CATEGORICAL,
        "sklearn_version": sklearn.__version__,
        "cv_accuracy": cv,
    }
    joblib.dump(bundle, BUNDLE, compress=3)
    if verbose:
        print(f"Rows: {len(df)} | classes: {list(target.classes_)}")
        print(f"5-fold CV accuracy: {cv * 100:.2f}%")
        print(f"Saved -> {BUNDLE}")
    return bundle


if __name__ == "__main__":
    try:
        train()
    except Exception as exc:  # noqa: BLE001
        print(f"Training failed: {exc}", file=sys.stderr)
        sys.exit(1)
