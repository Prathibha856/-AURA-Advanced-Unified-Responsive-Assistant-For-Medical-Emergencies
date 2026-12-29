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
        "classes": ["Anemia", "Healthy", "Night Blindness", "Rickets / Osteomalacia", "Scurvy"],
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
_SYMPTOM_CACHE = None

CLINICAL_GUIDANCE = {
    "diabetes_pima": {
        "positive_desc": "Elevated Type 2 Diabetes risk profile driven by fasting/plasma glucose, BMI, insulin resistance, and age indicators.",
        "negative_desc": "Low statistical risk for Type 2 Diabetes based on the entered metabolic and glucose parameters.",
        "positive_precautions": [
            "Schedule a confirmatory HbA1c and fasting blood glucose test with your physician.",
            "Adopt a low-glycemic, balanced diet limiting refined sugars and simple carbohydrates.",
            "Aim for at least 150 minutes of moderate aerobic activity per week.",
            "Monitor blood glucose and blood pressure regularly.",
        ],
        "negative_precautions": [
            "Maintain a balanced whole-food diet and healthy body weight.",
            "Stay physically active and complete routine annual preventive glucose screenings.",
        ],
    },
    "heart": {
        "positive_desc": "Elevated cardiovascular risk profile indicating potential coronary or hemodynamic strain based on blood pressure, cholesterol, ECG, and heart rate metrics.",
        "negative_desc": "Low cardiovascular disease risk profile across the entered blood pressure, lipid, and cardiac metrics.",
        "positive_precautions": [
            "Consult a cardiologist or primary physician for formal ECG, lipid panel, and stress evaluation.",
            "Reduce dietary sodium, saturated fats, and trans fats.",
            "Monitor blood pressure daily and adhere strictly to any prescribed medications.",
            "Seek urgent medical care immediately if chest pain, shortness of breath, or radiating arm/jaw discomfort occurs.",
        ],
        "negative_precautions": [
            "Maintain heart-healthy nutrition, regular cardiovascular exercise, and stress management.",
            "Avoid tobacco exposure and recheck blood pressure and lipids annually.",
        ],
    },
    "liver": {
        "positive_desc": "Elevated hepatic dysfunction risk profile based on serum bilirubin, liver transaminases (ALT/AST), alkaline phosphatase, and protein/albumin ratios.",
        "negative_desc": "Low hepatic risk profile across the entered liver function test (LFT) enzymes and protein markers.",
        "positive_precautions": [
            "Consult a physician or hepatologist for repeat LFTs, viral hepatitis screening, and liver ultrasound.",
            "Strictly avoid alcohol and unnecessary hepatotoxic over-the-counter painkillers (e.g., high-dose acetaminophen).",
            "Maintain hydration and eat a balanced diet avoiding heavy fried or high-fat foods.",
        ],
        "negative_precautions": [
            "Limit alcohol intake, stay hydrated, and maintain a balanced diet.",
            "Avoid self-medicating with unverified herbal supplements or excess analgesics.",
        ],
    },
    "ckd": {
        "positive_desc": "Elevated Chronic Kidney Disease (CKD) risk profile derived from blood pressure, urine specific gravity, albuminuria, electrolytes, and hemoglobin markers.",
        "negative_desc": "Low Chronic Kidney Disease risk profile based on the entered renal, urine, and hematologic parameters.",
        "positive_precautions": [
            "Consult a nephrologist or primary physician for serum creatinine, eGFR, and urine albumin-to-creatinine ratio testing.",
            "Control blood pressure and blood sugar closely to slow renal strain.",
            "Avoid NSAID painkillers (e.g., ibuprofen, naproxen) unless approved by a doctor.",
            "Follow clinician guidance on dietary sodium, potassium, and protein intake.",
        ],
        "negative_precautions": [
            "Stay well hydrated and keep blood pressure within healthy target ranges.",
            "Avoid unnecessary long-term NSAID use and continue periodic renal checkups.",
        ],
    },
    "thyroid": {
        "Normal": {
            "description": "Euthyroid (Normal) profile: total thyroxine (TT4) and clinical thyroid indicators fall within expected reference patterns.",
            "precautions": [
                "Maintain balanced dietary iodine and selenium intake.",
                "Recheck thyroid panel (TSH/FT4) if new fatigue, weight changes, or palpitations develop.",
            ],
        },
        "Hypothyroid": {
            "description": "Hypothyroid risk profile suggesting reduced thyroid hormone output (low TT4 / metabolic slowing).",
            "precautions": [
                "Request confirmatory serum TSH and Free T4 testing with an endocrinologist or primary doctor.",
                "Discuss thyroid hormone replacement therapy (Levothyroxine) if clinically confirmed.",
                "Monitor fatigue, cold intolerance, and weight changes, and get adequate sleep.",
            ],
        },
        "Hyperthyroid": {
            "description": "Hyperthyroid risk profile suggesting excessive thyroid hormone activity (elevated TT4 / hypermetabolic state).",
            "precautions": [
                "Seek prompt medical evaluation with TSH, Free T4, Free T3, and thyroid antibody testing.",
                "Avoid excess iodine supplements or stimulants such as high-dose caffeine.",
                "Seek urgent care if rapid palpitations, severe tremor, or high fever occur.",
            ],
        },
        "Subclinical": {
            "description": "Subclinical thyroid pattern indicating mild or borderline thyroid dysfunction requiring laboratory confirmation.",
            "precautions": [
                "Follow up with a clinician for full TSH, Free T4, and anti-TPO antibody panel.",
                "Repeat thyroid labs in 6–12 weeks to track progression before starting treatment.",
            ],
        },
    },
    "vitamin_deficiency": {
        "Healthy": {
            "description": "Balanced nutritional profile with low likelihood of severe vitamin or mineral deficiency.",
            "precautions": [
                "Continue a varied diet rich in leafy greens, fortified foods, vitamin C, and lean protein.",
                "Maintain safe sunlight exposure and regular health checkups.",
            ],
        },
        "Anemia": {
            "description": "Nutritional anemia risk profile linked to low hemoglobin, iron/B12/folate intake, fatigue, or pallor symptoms.",
            "precautions": [
                "Get a Complete Blood Count (CBC), serum ferritin, vitamin B12, and folate evaluation.",
                "Increase dietary iron (spinach, legumes, lean meats) paired with vitamin C for absorption.",
                "Consult a doctor before starting high-dose iron or B12 supplementation.",
            ],
        },
        "Night Blindness": {
            "description": "Vitamin A deficiency risk profile associated with reduced vitamin A reserves and visual/night-vision symptoms.",
            "precautions": [
                "Consult a physician or ophthalmologist for serum retinol evaluation.",
                "Include beta-carotene and vitamin A rich foods (carrots, sweet potatoes, dark greens, eggs).",
                "Avoid unmonitored mega-dose vitamin A supplements without medical supervision.",
            ],
        },
        "Rickets / Osteomalacia": {
            "description": "Vitamin D / calcium deficiency risk profile associated with bone pain, muscle weakness, and low sun/vitamin D levels.",
            "precautions": [
                "Check serum 25-hydroxyvitamin D, calcium, and phosphorus levels with your physician.",
                "Increase safe midday sun exposure and consume vitamin D/calcium-fortified foods.",
                "Discuss clinically dosed vitamin D3 supplementation with your doctor.",
            ],
        },
        "Scurvy": {
            "description": "Vitamin C (ascorbic acid) deficiency risk profile associated with low vitamin C intake and bleeding gums/fatigue.",
            "precautions": [
                "Consult a clinician for nutritional assessment and targeted vitamin C supplementation.",
                "Consume fresh citrus fruits, bell peppers, berries, and tomatoes daily.",
                "Schedule dental hygiene care if gum bleeding persists.",
            ],
        },
    },
}


def _compute_prediction_summary(disease: str, clf, X) -> Dict[str, Any]:
    """Compute prediction label, calibrated disease risk %, confidence %, class probabilities, and guidance."""
    pred = int(clf.predict(X)[0])
    has_proba = hasattr(clf, "predict_proba")
    classes = clf.classes_.tolist() if hasattr(clf, "classes_") else [0, 1]
    meta_classes = MODEL_METADATA[disease].get("classes")

    if has_proba:
        proba = clf.predict_proba(X)[0]
        if len(classes) == 2:
            # UCI ILPD liver dataset uses 1=Liver Patient (Positive), 2=Non-Liver Patient (Negative)
            if disease == "liver" and 1 in classes and 2 in classes:
                pos_idx = classes.index(1)
                risk_pct = round(float(proba[pos_idx]) * 100, 2)
                label = "Positive" if pred == 1 else "Negative"
                class_prob_dict = {
                    "Negative": round(float(proba[classes.index(2)]) * 100, 2),
                    "Positive": round(float(proba[pos_idx]) * 100, 2),
                }
            else:
                pos_idx = classes.index(1) if 1 in classes else 1
                neg_idx = 1 - pos_idx
                risk_pct = round(float(proba[pos_idx]) * 100, 2)
                label = "Positive" if pred == 1 else "Negative"
                class_prob_dict = {
                    "Negative": round(float(proba[neg_idx]) * 100, 2),
                    "Positive": round(float(proba[pos_idx]) * 100, 2),
                }
            confidence_pct = round(float(max(proba)) * 100, 2)
        else:
            if meta_classes and 0 <= pred < len(meta_classes):
                label = meta_classes[pred]
            else:
                label = f"Class {pred}"
            confidence_pct = round(float(max(proba)) * 100, 2)
            # For multi-class models with a Healthy/Normal baseline class, report total non-healthy risk
            if disease == "thyroid" and 0 in classes:
                risk_pct = round((1.0 - float(proba[classes.index(0)])) * 100, 2)
            elif disease == "vitamin_deficiency" and 1 in classes:
                risk_pct = round((1.0 - float(proba[classes.index(1)])) * 100, 2)
            else:
                risk_pct = confidence_pct

            class_prob_dict = {}
            for c, p in zip(classes, proba):
                c_name = meta_classes[c] if (meta_classes and isinstance(c, int) and 0 <= c < len(meta_classes)) else str(c)
                class_prob_dict[c_name] = round(float(p) * 100, 2)
    else:
        risk_pct = 100.0 if pred == 1 else 0.0
        confidence_pct = 100.0
        label = "Positive" if pred == 1 else "Negative"
        class_prob_dict = None

    guidance = CLINICAL_GUIDANCE.get(disease, {})
    if isinstance(guidance, dict) and label in guidance:
        description = guidance[label]["description"]
        precautions = guidance[label]["precautions"]
    elif "positive_desc" in guidance:
        is_pos = label == "Positive"
        description = guidance["positive_desc"] if is_pos else guidance["negative_desc"]
        precautions = guidance["positive_precautions"] if is_pos else guidance["negative_precautions"]
    else:
        description = MODEL_METADATA[disease]["description"]
        precautions = ["Consult a qualified healthcare professional for clinical confirmation."]

    return {
        "prediction": label,
        "class_index": pred,
        "risk_percentage": risk_pct,
        "confidence_percentage": confidence_pct,
        "class_probabilities": class_prob_dict,
        "description": description,
        "precautions": precautions,
    }


def get_symptom_model_components():
    """Lazily load and cache the Symptom-to-Disease ML model, features catalog, and disease metadata."""
    global _SYMPTOM_CACHE
    if _SYMPTOM_CACHE is not None:
        return _SYMPTOM_CACHE

    sym_dir = SERVICES / "modules" / "symptom_disease" / "models"
    model_file = sym_dir / "symptom_disease_model.pkl"
    features_file = sym_dir / "symptom_disease_features.json"
    meta_file = sym_dir / "symptom_disease_metadata.json"

    if not (model_file.exists() and features_file.exists() and meta_file.exists()):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Symptom disease model artifacts are not available on the server.",
        )

    clf = joblib.load(model_file)
    with open(features_file, "r", encoding="utf-8") as f:
        catalog = json.load(f)
    with open(meta_file, "r", encoding="utf-8") as f:
        disease_meta = json.load(f)

    _SYMPTOM_CACHE = (clf, catalog, disease_meta)
    return _SYMPTOM_CACHE


class SymptomPredictRequest(BaseModel):
    symptoms: List[str] = Field(..., min_length=1, description="List of symptom keys or labels")
    top_k: int = Field(5, ge=1, le=10, description="Number of top differential conditions to return")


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

        summary = _compute_prediction_summary(disease, clf, X)

        return {
            "disease": disease,
            "model": disease,
            **summary,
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

            summary = _compute_prediction_summary(disease, clf, X)

            results.append({
                "disease": disease,
                **summary,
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


@app.get("/symptoms/catalog")
def get_symptom_catalog():
    """Return all canonical symptoms supported by the Symptom-to-Disease ML classifier."""
    _, catalog, disease_meta = get_symptom_model_components()
    return {
        "status": "success",
        "total_symptoms": len(catalog),
        "total_diseases": len(disease_meta),
        "symptoms": catalog,
    }


@app.post("/predict/symptoms")
def predict_from_symptoms(req: SymptomPredictRequest):
    """Predict likely diseases, probabilities, descriptions, and precautions from selected symptoms."""
    clf, catalog, disease_meta = get_symptom_model_components()

    feature_keys = [item["key"] for item in catalog]
    norm_lookup = {}
    for item in catalog:
        k = item["key"]
        lbl = item["label"]
        norm_lookup[k.lower()] = k
        norm_lookup[lbl.lower()] = k
        norm_lookup[k.lower().replace("_", " ").replace("  ", " ").strip()] = k

    matched_keys = []
    unrecognized = []
    for raw in req.symptoms:
        norm = " ".join(str(raw).strip().lower().replace("_", " ").split())
        raw_low = str(raw).strip().lower()
        found = norm_lookup.get(raw_low) or norm_lookup.get(norm)
        if found:
            if found not in matched_keys:
                matched_keys.append(found)
        else:
            unrecognized.append(raw)

    if not matched_keys:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Please select at least one valid clinical symptom from the catalog.",
        )

    label_map = {item["key"]: item["label"] for item in catalog}
    vector = np.array([[1 if k in matched_keys else 0 for k in feature_keys]])
    proba = clf.predict_proba(vector)[0]
    classes = [str(c) for c in clf.classes_]

    ranked = sorted(zip(classes, proba), key=lambda pair: pair[1], reverse=True)[: req.top_k]
    predictions = []
    for disease_name, prob in ranked:
        pct = round(float(prob) * 100, 2)
        risk_level = "High" if pct >= 60 else ("Moderate" if pct >= 25 else "Low")
        info = disease_meta.get(disease_name, {})
        predictions.append({
            "disease": disease_name,
            "probability": pct,
            "risk_level": risk_level,
            "description": info.get("description", ""),
            "precautions": info.get("precautions", []),
        })

    return {
        "status": "success",
        "model": "symptom_disease",
        "matched_symptoms": [
            {"key": k, "label": label_map.get(k, k)} for k in matched_keys
        ],
        "unrecognized_symptoms": unrecognized,
        "symptom_count": len(matched_keys),
        "top_prediction": predictions[0],
        "predictions": predictions,
        "disclaimer": "AURA symptom predictions are statistical ML estimates for triage support only and do not constitute a medical diagnosis. Consult a licensed physician.",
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