"""
modules/symptom_disease/train.py

Trains a multi-class Symptom-to-Disease classifier on the Disease-Symptom dataset
(Training.csv / Testing.csv) and bundles clean clinical descriptions and precautions
from symptom_Description.csv and symptom_precaution.csv.
"""
import csv
import difflib
import json
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier, VotingClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, f1_score
from sklearn.naive_bayes import MultinomialNB

HERE = Path(__file__).resolve().parent
SERVICES = HERE.parent.parent
RAW_DIR = SERVICES / "datasets" / "raw" / "symptom_disease"
MODELS_DIR = HERE / "models"


def _clean_symptom_label(key: str) -> str:
    """Convert raw snake_case symptom key into clean human-readable label."""
    cleaned = " ".join(key.replace("_", " ").split())
    return cleaned.title()


def _normalize_disease_key(name: str) -> str:
    """Normalize disease name for fuzzy lookup across description/precaution CSVs."""
    return " ".join(str(name).strip().lower().split())


def _load_symptom_dataframe(csv_path: Path) -> pd.DataFrame:
    """Load Training/Testing CSV, drop trailing unnamed cols, merge duplicate symptoms."""
    df = pd.read_csv(csv_path)
    unnamed_cols = [c for c in df.columns if str(c).startswith("Unnamed")]
    if unnamed_cols:
        df = df.drop(columns=unnamed_cols)

    df.columns = [" ".join(str(c).strip().split()) for c in df.columns]
    if "prognosis" not in df.columns:
        raise ValueError(f"'prognosis' column missing from {csv_path}")

    df["prognosis"] = df["prognosis"].astype(str).str.strip()

    # Merge pandas-deduplicated columns such as fluid_overload / fluid_overload.1
    feature_cols = [c for c in df.columns if c != "prognosis"]
    merged_features = {}
    for col in feature_cols:
        base = col.rsplit(".", 1)[0] if "." in col and col.rsplit(".", 1)[1].isdigit() else col
        series = pd.to_numeric(df[col], errors="coerce").fillna(0).astype(int)
        if base in merged_features:
            merged_features[base] = np.maximum(merged_features[base], series)
        else:
            merged_features[base] = series

    clean_df = pd.DataFrame(merged_features)
    clean_df["prognosis"] = df["prognosis"].values
    return clean_df


def _load_descriptions(path: Path) -> dict:
    descriptions = {}
    with open(path, "r", encoding="utf-8", newline="") as f:
        reader = csv.reader(f)
        for row in reader:
            if not row or len(row) < 2:
                continue
            disease = row[0].strip()
            desc = ",".join(row[1:]).strip()
            if disease.lower() == "disease" and desc.lower() == "description":
                continue
            descriptions[disease] = desc
    return descriptions


def _load_precautions(path: Path) -> dict:
    precautions = {}
    with open(path, "r", encoding="utf-8", newline="") as f:
        reader = csv.reader(f)
        for row in reader:
            if not row:
                continue
            disease = row[0].strip()
            if disease.lower() == "disease":
                continue
            items = [p.strip() for p in row[1:] if p and p.strip()]
            # Capitalize cleanly for clinical display
            formatted = [item[0].upper() + item[1:] if item else item for item in items]
            precautions[disease] = formatted
    return precautions


def _lookup_disease_entry(disease: str, mapping: dict, default):
    if disease in mapping:
        return mapping[disease]
    norm_target = _normalize_disease_key(disease)
    norm_map = {_normalize_disease_key(k): v for k, v in mapping.items()}
    if norm_target in norm_map:
        return norm_map[norm_target]
    matches = difflib.get_close_matches(norm_target, list(norm_map.keys()), n=1, cutoff=0.75)
    if matches:
        return norm_map[matches[0]]
    return default


def train_symptom_model():
    train_path = RAW_DIR / "Training.csv"
    test_path = RAW_DIR / "Testing.csv"
    desc_path = RAW_DIR / "symptom_Description.csv"
    prec_path = RAW_DIR / "symptom_precaution.csv"

    train_df = _load_symptom_dataframe(train_path)
    test_df = _load_symptom_dataframe(test_path)

    feature_names = [c for c in train_df.columns if c != "prognosis"]
    X_train = train_df[feature_names].values
    y_train = train_df["prognosis"].values

    X_test = test_df[feature_names].values
    y_test = test_df["prognosis"].values

    # Soft voting ensemble gives both top accuracy and smooth top-K probabilities on partial symptoms
    rf = RandomForestClassifier(n_estimators=200, random_state=42, n_jobs=-1)
    nb = MultinomialNB(alpha=0.5)
    lr = LogisticRegression(max_iter=1000, C=2.0, random_state=42)

    clf = VotingClassifier(
        estimators=[("rf", rf), ("nb", nb), ("lr", lr)],
        voting="soft",
        weights=[2, 1, 2],
    )
    clf.fit(X_train, y_train)

    y_pred = clf.predict(X_test)
    acc = float(accuracy_score(y_test, y_pred))
    f1 = float(f1_score(y_test, y_pred, average="weighted"))

    descriptions = _load_descriptions(desc_path)
    precautions = _load_precautions(prec_path)

    classes = [str(c) for c in clf.classes_]
    disease_metadata = {}
    for disease in classes:
        desc = _lookup_disease_entry(
            disease,
            descriptions,
            f"{disease} is a clinical condition identified from symptom patterns. Please consult a healthcare professional for confirmation.",
        )
        precs = _lookup_disease_entry(
            disease,
            precautions,
            [
                "Consult a qualified healthcare professional for clinical evaluation",
                "Monitor symptoms closely and avoid self-medication",
                "Stay hydrated and get adequate rest",
            ],
        )
        disease_metadata[disease] = {
            "description": desc,
            "precautions": precs,
        }

    symptom_catalog = [
        {"key": feat, "label": _clean_symptom_label(feat)}
        for feat in feature_names
    ]

    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    joblib.dump(clf, MODELS_DIR / "symptom_disease_model.pkl")

    with open(MODELS_DIR / "symptom_disease_features.json", "w", encoding="utf-8") as f:
        json.dump(symptom_catalog, f, indent=2)

    with open(MODELS_DIR / "symptom_disease_metadata.json", "w", encoding="utf-8") as f:
        json.dump(disease_metadata, f, indent=2)

    metrics = {
        "model": "symptom_disease",
        "test_accuracy": round(acc, 4),
        "test_f1_weighted": round(f1, 4),
        "n_train": int(len(X_train)),
        "n_test": int(len(X_test)),
        "n_features": int(len(feature_names)),
        "n_classes": int(len(classes)),
    }
    with open(MODELS_DIR / "symptom_disease_metrics.json", "w", encoding="utf-8") as f:
        json.dump(metrics, f, indent=2)

    print(f"[OK] Trained symptom_disease model: {metrics}")
    return metrics


if __name__ == "__main__":
    train_symptom_model()
