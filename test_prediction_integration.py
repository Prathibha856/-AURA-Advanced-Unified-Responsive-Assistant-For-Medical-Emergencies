import requests
import json
import sys

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

print('=' * 70)
print('AURA PREDICTION INTEGRATION VERIFICATION SUITE')
print('=' * 70)

# Step 1: System Status
r1 = requests.get('http://127.0.0.1:8082/api/system/status')
assert r1.status_code == 200, f"Expected 200, got {r1.status_code}"
print('[1] System Status: OK (200)')

# Step 2: Spring Boot Predict Health
r2 = requests.get('http://127.0.0.1:8082/api/predict/health')
assert r2.status_code == 200, f"Expected 200, got {r2.status_code}"
assert r2.json()['status'] == 'UP'
print('[2] Spring Boot Predict Health Probe: OK (200) -> status: UP')

# Step 3: Auth enforcement on /api/predict and /api/predict/diabetes
r3_no_auth = requests.post('http://127.0.0.1:8082/api/predict', json={'disease': 'diabetes_pima', 'inputs': {'Glucose': 180, 'BMI': 35.0, 'Age': 50}})
assert r3_no_auth.status_code in (401, 403), f"Expected 401/403, got {r3_no_auth.status_code}"
r3_bad_auth = requests.post(
    'http://127.0.0.1:8082/api/predict',
    headers={'Authorization': 'Bearer bad.token.here'},
    json={'disease': 'diabetes_pima', 'inputs': {'Glucose': 180, 'BMI': 35.0, 'Age': 50}}
)
assert r3_bad_auth.status_code in (401, 403), f"Expected 401/403, got {r3_bad_auth.status_code}"
print('[3] Authentication Enforced (401/403 without valid JWT): OK')

# Step 4: Login to obtain JWT
r4 = requests.post('http://127.0.0.1:8082/api/auth/login', json={'principal': 'aura_test_patient', 'password': 'TestPassword@123'})
assert r4.status_code == 200, f"Expected 200, got {r4.status_code}"
token = r4.json()['token']
auth_headers = {'Authorization': f'Bearer {token}'}
print('[4] Authenticated as aura_test_patient: OK (JWT obtained)')

# Step 5: High-Risk Diabetes Inference (Direct route)
high_diab = {'Pregnancies': 6, 'Glucose': 185, 'BloodPressure': 85, 'SkinThickness': 35, 'Insulin': 200, 'BMI': 38.0, 'DiabetesPedigreeFunction': 0.85, 'Age': 55}
r5 = requests.post('http://127.0.0.1:8082/api/predict/diabetes', headers=auth_headers, json=high_diab)
assert r5.status_code == 200, f"Expected 200, got {r5.status_code}"
res5 = r5.json()
assert res5['model'] == 'diabetes_pima'
assert res5['prediction'] == 'Positive'
assert res5['class_index'] == 1
assert res5['risk_percentage'] > 70.0
print(f"[5] High-Risk Diabetes Inference: OK -> Prediction: {res5['prediction']}, Risk: {res5['risk_percentage']}%, Model: {res5['model']}")

# Step 6: Low-Risk Diabetes Inference
low_diab = {'Pregnancies': 1, 'Glucose': 85, 'BloodPressure': 66, 'SkinThickness': 20, 'Insulin': 60, 'BMI': 22.5, 'DiabetesPedigreeFunction': 0.25, 'Age': 24}
r6 = requests.post('http://127.0.0.1:8082/api/predict/diabetes', headers=auth_headers, json=low_diab)
assert r6.status_code == 200, f"Expected 200, got {r6.status_code}"
res6 = r6.json()
assert res6['prediction'] == 'Negative'
assert res6['class_index'] == 0
assert res6['risk_percentage'] < 30.0
print(f"[6] Low-Risk Diabetes Inference: OK -> Prediction: {res6['prediction']}, Risk: {res6['risk_percentage']}%, Model: {res6['model']}")

# Step 7: Heart Disease Inference (Cleveland Model)
heart_data = {'age': 62, 'sex': 1, 'trestbps': 155, 'chol': 290, 'fbs': 1, 'restecg': 1, 'thalach': 120}
r7 = requests.post('http://127.0.0.1:8082/api/predict/heart', headers=auth_headers, json=heart_data)
assert r7.status_code == 200, f"Expected 200, got {r7.status_code}"
res7 = r7.json()
assert res7['model'] == 'heart'
print(f"[7] Heart Disease Inference: OK -> Prediction: {res7['prediction']}, Risk: {res7['risk_percentage']}%, Model: {res7['model']}")

# Step 8: Input Validation Guard
bad_input = {'disease': 'diabetes_pima', 'inputs': {}}
r8 = requests.post('http://127.0.0.1:8082/api/predict', headers=auth_headers, json=bad_input)
assert r8.status_code == 400, f"Expected 400, got {r8.status_code}"
print('[8] Input Validation Guard: OK (400 Bad Request on empty inputs)')

# Step 9: Unified Prediction Endpoint - Diabetes
r9 = requests.post(
    'http://127.0.0.1:8082/api/predict',
    headers=auth_headers,
    json={'disease': 'diabetes_pima', 'inputs': high_diab}
)
assert r9.status_code == 200, f"Expected 200, got {r9.status_code}"
assert r9.json()['prediction'] == 'Positive'
print(f"[9] Unified Prediction /api/predict (Diabetes): OK -> {r9.json()['prediction']} ({r9.json()['risk_percentage']}%)")

# Step 10: Unified Prediction Endpoint - Heart
r10 = requests.post(
    'http://127.0.0.1:8082/api/predict',
    headers=auth_headers,
    json={'disease': 'heart', 'inputs': heart_data}
)
assert r10.status_code == 200, f"Expected 200, got {r10.status_code}"
assert r10.json()['model'] == 'heart'
print(f"[10] Unified Prediction /api/predict (Heart): OK -> {r10.json()['prediction']} ({r10.json()['risk_percentage']}%)")

print('=' * 70)
print('ALL 10 INTEGRATION VERIFICATION CHECKS PASSED!')
print('=' * 70)
