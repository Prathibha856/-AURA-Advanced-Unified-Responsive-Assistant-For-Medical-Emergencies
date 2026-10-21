"""
test_predict_api.py

Automated integration tests for AURA Disease Risk Prediction API (port 8001).
Tests endpoints, schemas, real model inference, unified endpoint, and validation error handling.
"""
import sys
import unittest
import requests

BASE_URL = "http://127.0.0.1:8001"


class TestPredictApi(unittest.TestCase):

    @classmethod
    def setUpClass(cls):
        try:
            r = requests.get(f"{BASE_URL}/health", timeout=3)
            if r.status_code != 200:
                raise RuntimeError(f"Service returned status {r.status_code}")
        except Exception as e:
            raise RuntimeError(f"AURA Predict API is not running on {BASE_URL}: {e}")

    def test_01_root_endpoint(self):
        r = requests.get(f"{BASE_URL}/")
        self.assertEqual(r.status_code, 200)
        data = r.json()
        self.assertIn("service", data)
        self.assertEqual(data["service"], "AURA Disease Risk Prediction API")
        self.assertIn("endpoints", data)
        self.assertIn("supported_diseases", data)

    def test_02_health_endpoint(self):
        r = requests.get(f"{BASE_URL}/health")
        self.assertEqual(r.status_code, 200)
        data = r.json()
        self.assertEqual(data.get("status"), "UP")
        self.assertIn("models", data)
        self.assertTrue(data["models"]["diabetes_pima"]["available"])
        self.assertTrue(data["models"]["heart"]["available"])
        self.assertFalse(data["models"]["thyroid"]["available"])

    def test_03_thyroid_metabolic_health(self):
        r = requests.get(f"{BASE_URL}/thyroid/health")
        self.assertEqual(r.status_code, 200)
        data = r.json()
        self.assertEqual(data.get("module"), "thyroid_metabolic")
        self.assertTrue(data["models_available"]["diabetes_pima"])

    def test_04_cardio_kidney_health(self):
        r = requests.get(f"{BASE_URL}/cardio/health")
        self.assertEqual(r.status_code, 200)
        data = r.json()
        self.assertEqual(data.get("module"), "cardio_kidney")
        self.assertTrue(data["models_available"]["heart"])

    def test_05_predict_diabetes_low_risk(self):
        payload = {
            "Pregnancies": 1.0,
            "Glucose": 85.0,
            "BloodPressure": 66.0,
            "SkinThickness": 20.0,
            "Insulin": 60.0,
            "BMI": 22.5,
            "DiabetesPedigreeFunction": 0.25,
            "Age": 24.0,
        }
        r = requests.post(f"{BASE_URL}/thyroid/predict/diabetes_pima", json=payload)
        self.assertEqual(r.status_code, 200)
        res = r.json()
        self.assertEqual(res["model"], "diabetes_pima")
        self.assertIn("prediction", res)
        self.assertIn("class_index", res)
        self.assertIn("risk_percentage", res)
        self.assertIn("class_probabilities", res)
        self.assertIn("disclaimer", res)
        self.assertEqual(res["prediction"], "Negative")
        self.assertLess(res["risk_percentage"], 30.0)

    def test_06_predict_diabetes_high_risk(self):
        payload = {
            "Pregnancies": 6.0,
            "Glucose": 185.0,
            "BloodPressure": 85.0,
            "SkinThickness": 35.0,
            "Insulin": 200.0,
            "BMI": 38.0,
            "DiabetesPedigreeFunction": 0.85,
            "Age": 55.0,
        }
        r = requests.post(f"{BASE_URL}/thyroid/predict/diabetes_pima", json=payload)
        self.assertEqual(r.status_code, 200)
        res = r.json()
        self.assertEqual(res["model"], "diabetes_pima")
        self.assertEqual(res["prediction"], "Positive")
        self.assertGreater(res["risk_percentage"], 70.0)

    def test_07_predict_heart_inference(self):
        payload = {
            "age": 55.0,
            "sex": 1.0,
            "trestbps": 130.0,
            "chol": 240.0,
            "fbs": 0.0,
            "restecg": 1.0,
            "thalach": 150.0,
        }
        r = requests.post(f"{BASE_URL}/cardio/heart", json=payload)
        self.assertEqual(r.status_code, 200)
        res = r.json()
        self.assertEqual(res["model"], "heart")
        self.assertIn("prediction", res)
        self.assertIn("risk_percentage", res)
        self.assertIn("class_probabilities", res)
        self.assertIn("disclaimer", res)

    def test_08_unified_predict_diabetes(self):
        payload = {
            "disease": "diabetes_pima",
            "inputs": {
                "Pregnancies": 6.0,
                "Glucose": 185.0,
                "BloodPressure": 85.0,
                "SkinThickness": 35.0,
                "Insulin": 200.0,
                "BMI": 38.0,
                "DiabetesPedigreeFunction": 0.85,
                "Age": 55.0,
            },
        }
        r = requests.post(f"{BASE_URL}/predict", json=payload)
        self.assertEqual(r.status_code, 200)
        res = r.json()
        self.assertEqual(res["disease"], "diabetes_pima")
        self.assertEqual(res["prediction"], "Positive")
        self.assertGreater(res["risk_percentage"], 70.0)

    def test_09_unified_predict_heart(self):
        payload = {
            "disease": "heart",
            "inputs": {
                "age": 62.0,
                "sex": 1.0,
                "trestbps": 155.0,
                "chol": 290.0,
                "fbs": 1.0,
                "restecg": 1.0,
                "thalach": 120.0,
            },
        }
        r = requests.post(f"{BASE_URL}/predict", json=payload)
        self.assertEqual(r.status_code, 200)
        res = r.json()
        self.assertEqual(res["disease"], "heart")
        self.assertIn("risk_percentage", res)
        self.assertIn("class_probabilities", res)

    def test_10_unified_predict_validation_error(self):
        # Missing required clinical parameters
        payload = {
            "disease": "diabetes_pima",
            "inputs": {"Pregnancies": 1.0},
        }
        r = requests.post(f"{BASE_URL}/predict", json=payload)
        self.assertEqual(r.status_code, 422)
        self.assertIn("Missing required clinical parameters", r.json()["detail"])

    def test_11_unified_predict_unsupported_disease(self):
        payload = {
            "disease": "unknown_disease_xyz",
            "inputs": {"some_field": 1.0},
        }
        r = requests.post(f"{BASE_URL}/predict", json=payload)
        self.assertEqual(r.status_code, 422)

    def test_12_unified_predict_unavailable_artifacts_error(self):
        # Model without .pkl artifacts should return 503
        payload = {
            "disease": "thyroid",
            "inputs": {"TT4": 100.0, "query_hyperthyroid": 0, "goitre": 0, "hypopituitary": 0},
        }
        r = requests.post(f"{BASE_URL}/predict", json=payload)
        self.assertEqual(r.status_code, 503)
        self.assertIn("not available on the server", r.json()["detail"])

    def test_13_analyze_all_multi_model(self):
        payload = {
            "Age": 55,
            "BMI": 33.0,
            "Glucose": 180,
            "chol": 270,
            "trestbps": 145,
            "thalach": 150,
        }
        r = requests.post(f"{BASE_URL}/predict/analyze-all", json=payload)
        self.assertEqual(r.status_code, 200)
        data = r.json()
        self.assertEqual(data["status"], "success")
        self.assertGreaterEqual(data["analyzed_models"], 2)
        self.assertTrue(len(data["results"]) >= 2)
        # Verify descending order of risk_percentage
        risks = [res["risk_percentage"] for res in data["results"]]
        self.assertEqual(risks, sorted(risks, reverse=True))

    def test_14_analyze_all_empty_payload(self):
        r = requests.post(f"{BASE_URL}/predict/analyze-all", json={})
        self.assertEqual(r.status_code, 200)
        data = r.json()
        self.assertEqual(data["status"], "success")
        self.assertEqual(data["analyzed_models"], 0)
        self.assertEqual(data["results"], [])


if __name__ == "__main__":
    unittest.main()

