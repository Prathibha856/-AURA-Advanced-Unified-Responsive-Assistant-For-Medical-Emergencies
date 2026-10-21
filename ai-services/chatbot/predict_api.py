"""
chatbot/predict_api.py

AURA Unified Disease Risk Prediction API (port 8001).
Mounts 3 clinical module routers:
- /blood     -> blood_nutrition
- /thyroid   -> thyroid_metabolic
- /cardio    -> cardio_kidney

Unified Endpoints:
- POST /predict              -> Unified prediction for a single specified disease
- POST /predict/analyze-all  -> Multi-model unified analysis across all available diseases
- GET  /health               -> Detailed health report for all models and module routers
- GET  /predict/health       -> Health endpoint alias
"""
import sys
import json
from pathlib import Path
from typing import Dict, Any, List, Optional
import numpy as np
import pandas as pd
import joblib
import uvicorn
from fastapi import FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

HERE = Path(__file__).resolve().parent
SERVICES = HERE.parent
if str(SERVICES) not in sys.path:
    sys.path.insert(0, str(SERVICES))

from modules.blood_nutrition.api import router as blood_router
from modules.thyroid_metabolic.api import router as thyroid_router
from modules.cardio_kidney.api import router as cardio_router

app = FastAPI(
    title="AURA Unified Disease Risk Prediction API",
    description="Production ML disease risk estimation microservice for AURA Medical Emergencies",
    version="3.3.0",
)

ALLOWED_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:8082",
    "http://127.0.0.1:8082",
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount existing module routers for compatibility
app.include_router(blood_router)
app.include_router(thyroid_router)
app.include_router(cardio_router)

# Model definitions & directory paths for the 9 supported models
MODEL_METADATA = {
    "anemia_kaggle": {
        "module": "blood_nutrition",
        "dir": SERVICES / "modules" / "blood_nutrition" / "models",
        "description": "Anemia Risk Classification (Kaggle Dataset)",
        "classes": ["Negative", "Positive"],
    },
    "anemia_mendeley": {
        "module": "blood_nutrition",
        "dir": SERVICES / "modules" / "blood_nutrition" / "models",
        "description": "Anemia Risk Classification (Mendeley Dataset)",
        "classes": ["Negative", "Positive"],
    },
    "vitamin_deficiency": {
        "module": "blood_nutrition",
        "dir": SERVICES / "modules" / "blood_nutrition" / "models",
        "description": "Multi-Class Vitamin & Nutritional Deficiency",
        "classes": None,
    },
    "thyroid": {
        "module": "thyroid_metabolic",
        "dir": SERVICES / "modules" / "thyroid_metabolic" / "models",
        "description": "Thyroid Dysfunction (4-Class)",
        "classes": ["Normal", "Hypothyroid", "Hyperthyroid", "Subclinical"],
    },
    "diabetes_pima": {
        "module": "thyroid_metabolic",
        "dir": SERVICES / "modules" / "thyroid_metabolic" / "models",
        "description": "Type 2 Diabetes Risk (Pima Indian Cohort)",
        "classes": ["Negative", "Positive"],
    },
    "diabetes_brfss": {
        "module": "thyroid_metabolic",
        "dir": SERVICES / "modules" / "thyroid_metabolic" / "models",
        "description": "Diabetes Assessment (BRFSS Population Cohort)",
        "classes": ["No Diabetes", "Pre-Diabetes", "Diabetes"],
    },
    "liver": {
        "module": "cardio_kidney",
        "dir": SERVICES / "modules" / "cardio_kidney" / "models",
        "description": "Liver Disease Risk (Indian Liver Patient Dataset)",
        "classes": ["Negative", "Positive"],
    },
    "heart": {
        "module": "cardio_kidney",
        "dir": SERVICES / "modules" / "cardio_kidney" / "models",
        "description": "Cardiovascular Heart Disease Risk (Cleveland Cohort)",
        "classes": ["Negative", "Positive"],
    },
    "ckd": {
        "module": "cardio_kidney",
        "dir": SERVICES / "modules" / "cardio_kidney" / "models",
        "description": "Chronic Kidney Disease Risk Assessment",
        "classes": ["Negative", "Positive"],
    },
}

ALLOWED_DISEASES = list(MODEL_METADATA.keys())

# Clinical feature synonyms and normalization mappings
FEATURE_ALIASES = {
    "bloodpressure": ["bloodpressure", "bp", "trestbps", "diastolic_blood_pressure", "resting_blood_pressure"],
    "trestbps": ["trestbps", "bloodpressure", "bp", "resting_blood_pressure"],
    "bp": ["bp", "bloodpressure", "trestbps"],
    "glucose": ["glucose", "plasma_glucose", "fbs", "fasting_blood_sugar"],
    "fbs": ["fbs", "glucose", "plasma_glucose", "fasting_blood_sugar"],
    "chol": ["chol", "cholesterol", "serum_cholesterol", "total_cholesterol"],
    "highchol": ["highchol", "chol", "cholesterol"],
    "highbp": ["highbp", "bloodpressure", "bp", "hypertension", "htn"],
    "htn": ["htn", "highbp", "hypertension"],
    "sex": ["sex", "gender", "biological_sex"],
    "gender": ["gender", "sex", "biological_sex"],
    "age": ["age", "patient_age"],
    "bmi": ["bmi", "body_mass_index"],
    "insulin": ["insulin", "serum_insulin"],
    "skinthickness": ["skinthickness", "triceps_skinfold"],
    "pregnancies": ["pregnancies", "pregnancy_count"],
    "diabetespedigreefunction": ["diabetespedigreefunction", "pedigree_function", "dpf"],
    "thalach": ["thalach", "max_heart_rate", "heart_rate", "max_hr"],
    "restecg": ["restecg", "ecg", "resting_ecg"],
    "tt4": ["tt4", "total_thyroxine", "thyroxine"],
    "hemo": ["hemo", "hemoglobin", "hb"],
    "hemoglobin": ["hemoglobin", "hemo", "hb"],
    "total_bilirubin": ["total_bilirubin", "bilirubin", "totalbilirubin"],
    "direct_bilirubin": ["direct_bilirubin", "directbilirubin"],
}

# Essential signature clinical markers for each condition
SIGNATURE_FEATURES = {
    "diabetes_pima": ["glucose", "insulin", "diabetespedigreefunction"],
    "diabetes_brfss": ["highbp", "highchol", "glucose"],
    "heart": ["chol", "trestbps", "thalach", "restecg", "cp", "exang", "oldpeak"],
    "thyroid": ["tt4", "query_hyperthyroid", "goitre", "hypopituitary"],
    "liver": ["total_bilirubin", "direct_bilirubin", "alamine_aminotransferase", "aspartate_aminotransferase", "alkaline_phosphotase"],
    "ckd": ["sg", "al", "su", "sod", "pot", "hemo", "pcv", "htn"],
    "vitamin_deficiency": ["serum_vitamin_d", "serum_vitamin_b12", "serum_folate", "vitamin_a", "vitamin_c", "vitamin_d", "vitamin_e", "calcium", "iron"],
    "anemia_kaggle": ["gender", "anemia", "hemoglobin"],
    "anemia_mendeley": ["age", "anemia", "hemoglobin"],
}

_CACHE = {}


def _find_feature_value(feat_name: str, norm_map: Dict[str, float]) -> Optional[float]:
    """Helper to match clinical feature names across case differences and common clinical synonyms."""
    if feat_name in norm_map:
        return norm_map[feat_name]
    low = feat_name.lower()
    if low in norm_map:
        return norm_map[low]
    strip = low.replace("_", "").replace("-", "").replace(" ", "")
    if strip in norm_map:
        return norm_map[strip]
    for target, aliases in FEATURE_ALIASES.items():
        if strip == target or low in aliases:
            for a in aliases:
                a_strip = a.replace("_", "").replace("-", "").replace(" ", "")
                if a_strip in norm_map:
                    return norm_map[a_strip]
    return None


def get_model_components(disease: str):
    if disease not in MODEL_METADATA:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Unsupported disease identifier '{disease}'. Supported: {ALLOWED_DISEASES}",
        )
    if disease in _CACHE:
        return _CACHE[disease]

    meta = MODEL_METADATA[disease]
    models_dir = meta["dir"]
    model_file = models_dir / f"{disease}_model.pkl"
    scaler_file = models_dir / f"{disease}_scaler.pkl"
    imputer_file = models_dir / f"{disease}_imputer.pkl"
    features_file = models_dir / f"{disease}_features.json"

    missing = []
    if not model_file.exists():
        missing.append(f"{disease}_model.pkl")
    if not scaler_file.exists():
        missing.append(f"{disease}_scaler.pkl")
    if not imputer_file.exists():
        missing.append(f"{disease}_imputer.pkl")
    if not features_file.exists():
        missing.append(f"{disease}_features.json")

    if missing:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Model artifacts for '{disease}' are not available on the server. Missing: {missing}",
        )

    try:
        clf = joblib.load(model_file)
        scaler = joblib.load(scaler_file)
        imputer = joblib.load(imputer_file)
        with open(features_file, "r") as f:
            features = json.load(f)
        _CACHE[disease] = (clf, scaler, imputer, features)
        return _CACHE[disease]
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed loading model artifacts for '{disease}': {str(e)}",
        )


class UnifiedPredictRequest(BaseModel):
    model_config = {"extra": "allow"}

    disease: Optional[str] = Field(None, description="Target disease model identifier (e.g. 'diabetes_pima')")
    inputs: Optional[Dict[str, Any]] = Field(None, description="Key-value mapping of clinical parameters")


@app.get("/")
def root():
    return {
        "service": "AURA Disease Risk Prediction API",
        "version": "3.3.0",
        "endpoints": {
            "unified_predict": "/predict",
            "analyze_all": "/predict/analyze-all",
            "health": "/health",
            "docs": "/docs",
        },
        "supported_diseases": ALLOWED_DISEASES,
    }


@app.get("/health")
@app.get("/predict/health")
def health_check():
    models_status = {}
    for name, meta in MODEL_METADATA.items():
        models_dir = meta["dir"]
        has_model = (models_dir / f"{name}_model.pkl").exists()
        has_scaler = (models_dir / f"{name}_scaler.pkl").exists()
        has_imputer = (models_dir / f"{name}_imputer.pkl").exists()
        has_features = (models_dir / f"{name}_features.json").exists()
        available = has_model and has_scaler and has_imputer and has_features

        missing = []
        if not has_model:
            missing.append(f"{name}_model.pkl")
        if not has_scaler:
            missing.append(f"{name}_scaler.pkl")
        if not has_imputer:
            missing.append(f"{name}_imputer.pkl")
        if not has_features:
            missing.append(f"{name}_features.json")

        models_status[name] = {
            "available": available,
            "module": meta["module"],
            "description": meta["description"],
            "missing_artifacts": missing,
        }

    return {
        "status": "UP",
        "service": "AURA Disease Risk Prediction API",
        "version": "3.3.0",
        "supported_diseases": ALLOWED_DISEASES,
        "models": models_status,
        "modules": {
            "blood": "/blood/health",
            "thyroid": "/thyroid/health",
            "cardio": "/cardio/health",
        },
    }


@app.post("/predict")
def predict_unified(req: UnifiedPredictRequest):
    """Single disease prediction endpoint. Expects 'disease' and 'inputs'."""
    if not req.disease:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Field 'disease' is required for single model inference. Supported: {ALLOWED_DISEASES}. For multi-model evaluation across all conditions, call POST /predict/analyze-all.",
        )

    disease = req.disease.strip().lower()
    if disease not in MODEL_METADATA:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Unsupported disease '{req.disease}'. Supported: {ALLOWED_DISEASES}",
        )

    # Resolve inputs dictionary (supports both req.inputs and extra payload fields)
    inputs_dict = req.inputs if req.inputs is not None else {k: v for k, v in req.model_dump().items() if k not in ("disease", "inputs")}
    if not inputs_dict:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Clinical inputs map cannot be empty.",
        )

    clf, scaler, imputer, expected_features = get_model_components(disease)

    # Validate required inputs
    missing_fields = [f for f in expected_features if f not in inputs_dict or inputs_dict[f] is None]
    if missing_fields:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Missing required clinical parameters for '{disease}': {missing_fields}",
        )

    # Validate numeric types and construct row in exact expected_features order
    row = {}
    for f in expected_features:
        val = inputs_dict[f]
        try:
            row[f] = float(val)
        except (ValueError, TypeError):
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"Invalid numeric value for field '{f}': {val}",
            )

    try:
        X = pd.DataFrame([row]).replace([np.inf, -np.inf], np.nan)
        if imputer is not None:
            X = imputer.transform(X)
        if scaler is not None:
            X = scaler.transform(X)

        pred = int(clf.predict(X)[0])
        has_proba = hasattr(clf, "predict_proba")
        classes = clf.classes_.tolist() if hasattr(clf, "classes_") else [0, 1]

        if has_proba:
            proba = clf.predict_proba(X)[0]
            if len(classes) == 2:
                risk_pct = round(float(proba[1]) * 100, 2)
                label = "Positive" if pred == 1 else "Negative"
            else:
                risk_pct = round(float(max(proba)) * 100, 2)
                meta_classes = MODEL_METADATA[disease].get("classes")
                if meta_classes and 0 <= pred < len(meta_classes):
                    label = meta_classes[pred]
                else:
                    label = f"Class {pred}"
            class_prob_dict = {str(c): round(float(p) * 100, 2) for c, p in zip(classes, proba)}
        else:
            risk_pct = 100.0 if pred == 1 else 0.0
            label = "Positive" if pred == 1 else "Negative"
            class_prob_dict = None

        return {
            "disease": disease,
            "model": disease,
            "prediction": label,
            "class_index": pred,
            "risk_percentage": risk_pct,
            "class_probabilities": class_prob_dict,
            "disclaimer": "AURA produces statistical clinical risk estimates for triage and decision support. Predictions do NOT constitute a definitive medical diagnosis. Consult a licensed clinician.",
        }
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Inference execution failed for '{disease}': {str(e)}",
        )


@app.post("/predict/analyze-all")
@app.post("/analyze-all")
def analyze_all_diseases(req: UnifiedPredictRequest):
    """
    Unified Multi-Model Clinical Risk Analysis:
    Accepts arbitrary clinical parameters (Age, BMI, Glucose, TT4, Hemoglobin, etc.),
    iterates through all available models that have trained .pkl artifacts,
    determines if sufficient data is present to invoke each model,
    executes inference, and returns ranked risk results in descending order.
    """
    # 1. Extract and normalize all clinical inputs
    raw_payload = req.model_dump()
    user_inputs = {}
    if isinstance(raw_payload.get("inputs"), dict):
        user_inputs.update(raw_payload["inputs"])
    for k, v in raw_payload.items():
        if k not in ("disease", "inputs") and v is not None:
            user_inputs[k] = v

    normalized_user = {}
    for k, v in user_inputs.items():
        if v is None:
            continue
        try:
            fval = float(v)
            normalized_user[k] = fval
            normalized_user[k.lower()] = fval
            normalized_user[k.lower().replace("_", "").replace("-", "").replace(" ", "")] = fval
        except (ValueError, TypeError):
            continue

    if not normalized_user:
        return {
            "status": "success",
            "analyzed_models": 0,
            "results": [],
            "message": "No valid numeric clinical parameters were provided in the request payload."
        }

    results = []

    # 2. Iterate through all models in MODEL_METADATA
    for disease, meta in MODEL_METADATA.items():
        models_dir = meta["dir"]
        model_file = models_dir / f"{disease}_model.pkl"
        scaler_file = models_dir / f"{disease}_scaler.pkl"
        imputer_file = models_dir / f"{disease}_imputer.pkl"
        features_file = models_dir / f"{disease}_features.json"

        # Check which models have available .pkl files
        if not (model_file.exists() and scaler_file.exists() and imputer_file.exists() and features_file.exists()):
            continue

        try:
            clf, scaler, imputer, expected_features = get_model_components(disease)

            # Check which expected features match the incoming payload
            matched_features = {}
            for feat in expected_features:
                val = _find_feature_value(feat, normalized_user)
                if val is not None:
                    matched_features[feat] = val

            # Check if signature clinical markers for this disease are present
            sig_feats = SIGNATURE_FEATURES.get(disease, [])
            has_signature = False
            for sig in sig_feats:
                if _find_feature_value(sig, normalized_user) is not None:
                    has_signature = True
                    break

            # Clinical data sufficiency check:
            # - Must have at least 1 signature marker AND at least 2 matched features (or len(expected) <= 2)
            # - OR >= 50% of expected features present
            enough_data = False
            if has_signature and len(matched_features) >= min(2, len(expected_features)):
                enough_data = True
            elif len(expected_features) > 0 and (len(matched_features) / len(expected_features)) >= 0.5:
                enough_data = True

            if not enough_data:
                continue

            # Build inference row (with imputation for any missing auxiliary features)
            row = {f: matched_features.get(f, np.nan) for f in expected_features}
            X = pd.DataFrame([row]).replace([np.inf, -np.inf], np.nan)
            if imputer is not None:
                X = imputer.transform(X)
            if scaler is not None:
                X = scaler.transform(X)

            pred = int(clf.predict(X)[0])
            has_proba = hasattr(clf, "predict_proba")
            classes = clf.classes_.tolist() if hasattr(clf, "classes_") else [0, 1]

            if has_proba:
                proba = clf.predict_proba(X)[0]
                if len(classes) == 2:
                    risk_pct = round(float(proba[1]) * 100, 2)
                    label = "Positive" if pred == 1 else "Negative"
                else:
                    risk_pct = round(float(max(proba)) * 100, 2)
                    meta_classes = meta.get("classes")
                    if meta_classes and 0 <= pred < len(meta_classes):
                        label = meta_classes[pred]
                    else:
                        label = f"Class {pred}"
                class_prob_dict = {str(c): round(float(p) * 100, 2) for c, p in zip(classes, proba)}
            else:
                risk_pct = 100.0 if pred == 1 else 0.0
                label = "Positive" if pred == 1 else "Negative"
                class_prob_dict = None

            results.append({
                "disease": disease,
                "prediction": label,
                "risk_percentage": risk_pct,
                "class_index": pred,
                "class_probabilities": class_prob_dict,
                "disclaimer": "AURA produces statistical clinical risk estimates for triage and decision support. Predictions do NOT constitute a definitive medical diagnosis. Consult a licensed clinician.",
            })

        except Exception as e:
            # Skip any model that encounters an inference error
            continue

    # 3. Sort final results by risk_percentage in descending order
    results.sort(key=lambda r: r.get("risk_percentage", 0.0), reverse=True)

    return {
        "status": "success",
        "analyzed_models": len(results),
        "results": results,
    }


if __name__ == "__main__":
    print("\n" + "=" * 60)
    print("  AURA Unified Disease Risk Prediction API Running!")
    print("  Swagger UI:   http://127.0.0.1:8001/docs")
    print("  Health:       http://127.0.0.1:8001/health")
    print("  Single Model: POST http://127.0.0.1:8001/predict")
    print("  Analyze All:  POST http://127.0.0.1:8001/predict/analyze-all")
    print("=" * 60 + "\n")
    uvicorn.run("predict_api:app", host="127.0.0.1", port=8001, reload=True)