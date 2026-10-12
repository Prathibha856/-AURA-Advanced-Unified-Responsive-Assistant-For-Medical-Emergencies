"""
test_predict_api.py

Automated integration tests for AURA Disease Risk Prediction API (port 8001).
Tests endpoints, schemas, real model inference, and validation error handling.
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
        self.assertIn("modules", data)
        self.assertIn("docs", data)

    def test_02_health_endpoint(self):
        r = requests.get(f"{BASE_URL}/health")
        self.assertEqual(r.status_code, 200)
        data = r.json()
        self.assertEqual(data.get("status"), "UP")
        self.assertIn("modules", data)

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
        self.assertIsInstance(res["risk_percentage"], (int, float))
        # Low risk expectation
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

    def test_08_validation_missing_fields_error(self):
        # Empty payload should return 422 Unprocessable Entity
        r = requests.post(f"{BASE_URL}/thyroid/predict/diabetes_pima", json={})
        self.assertEqual(r.status_code, 422)
        err = r.json()
        self.assertIn("detail", err)
        missing_fields = [d["loc"][-1] for d in err["detail"] if d.get("type") == "missing"]
        self.assertIn("Glucose", missing_fields)
        self.assertIn("BMI", missing_fields)

    def test_09_validation_invalid_type_error(self):
        payload = {
            "Pregnancies": "not_a_number",
            "Glucose": 100.0,
            "BloodPressure": 70.0,
            "SkinThickness": 20.0,
            "Insulin": 50.0,
            "BMI": 25.0,
            "DiabetesPedigreeFunction": 0.3,
            "Age": 30.0,
        }
        r = requests.post(f"{BASE_URL}/thyroid/predict/diabetes_pima", json=payload)
        self.assertEqual(r.status_code, 422)


if __name__ == "__main__":
    unittest.main()
