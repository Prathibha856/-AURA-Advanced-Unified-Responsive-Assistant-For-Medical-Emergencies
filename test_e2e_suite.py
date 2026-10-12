import requests
import json
import sys

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

print('=' * 60)
print('AURA END-TO-END VERIFICATION SUITE')
print('=' * 60)

# 1. System status
r1 = requests.get('http://localhost:8082/api/system/status')
print(f'[1] System Status: HTTP {r1.status_code} -> {r1.json()}')
assert r1.status_code == 200

# 2. Invalid credentials
r2 = requests.post(
    'http://localhost:8082/api/auth/login',
    json={'principal': 'demo_patient_2026', 'password': 'WrongPassword123!'}
)
print(f"[2] Invalid Login: HTTP {r2.status_code} -> {r2.json().get('message')}")
assert r2.status_code == 401

# 3. Valid login
r3 = requests.post(
    'http://localhost:8082/api/auth/login',
    json={'principal': 'demo_patient_2026', 'password': 'Password@123'}
)
body3 = r3.json()
print(f"[3] Valid Login: HTTP {r3.status_code} -> username={body3.get('username')}, role={body3.get('role')}, token_present={bool(body3.get('token'))}")
assert r3.status_code == 200
token = body3['token']

# 4. Unauthenticated chat
r4 = requests.post('http://localhost:8082/api/chat', json={'question': 'Hello'})
print(f"[4] Missing Auth Header on /api/chat: HTTP {r4.status_code}")
assert r4.status_code == 403

# 5. Invalid token chat
r5 = requests.post(
    'http://localhost:8082/api/chat',
    headers={'Authorization': 'Bearer bogus.token'},
    json={'question': 'Hello'}
)
print(f"[5] Invalid Auth Header on /api/chat: HTTP {r5.status_code}")
assert r5.status_code == 403

# 6. Chat roundtrip - Emergency
r6 = requests.post(
    'http://localhost:8082/api/chat',
    headers={'Authorization': f'Bearer {token}'},
    json={'question': 'I have crushing chest pain and cannot breathe'}
)
body6 = r6.json()
print(f"[6] Emergency Chat via Spring Boot -> FastAPI: HTTP {r6.status_code}")
print(f"    isEmergency: {body6.get('isEmergency')}, emergency: {body6.get('emergency')}")
print(f"    response snippet: {body6.get('response')[:80]}...")
assert r6.status_code == 200
assert body6.get('isEmergency') is True

# 7. Chat roundtrip - Clinical Inquiry
r7 = requests.post(
    'http://localhost:8082/api/chat',
    headers={'Authorization': f'Bearer {token}'},
    json={'question': 'What are the common symptoms of high blood pressure?'}
)
body7 = r7.json()
print(f"[7] Clinical Inquiry via Spring Boot -> FastAPI: HTTP {r7.status_code}")
print(f"    isEmergency: {body7.get('isEmergency')}")
print(f"    response snippet: {body7.get('response')[:90]}...")
print(f"    sources count: {len(body7.get('sources', []))}")
assert r7.status_code == 200
assert len(body7.get('sources', [])) > 0

# 8. Disease Prediction - Diabetes on port 8001
r8 = requests.post('http://127.0.0.1:8001/thyroid/predict/diabetes_pima', json={
    'Pregnancies': 6, 'Glucose': 148, 'BloodPressure': 72, 'SkinThickness': 35,
    'Insulin': 0, 'BMI': 33.6, 'DiabetesPedigreeFunction': 0.627, 'Age': 50
})
print(f"[8] Disease Prediction (Diabetes) on port 8001: HTTP {r8.status_code} -> prediction={r8.json().get('prediction')}, probability={r8.json().get('probability')}")
assert r8.status_code == 200

# 9. Disease Prediction - Heart on port 8001
r9 = requests.post('http://127.0.0.1:8001/cardio/heart', json={
    'age': 63, 'sex': 1, 'cp': 3, 'trestbps': 145, 'chol': 233, 'fbs': 1,
    'restecg': 0, 'thalach': 150, 'exang': 0, 'oldpeak': 2.3, 'slope': 0, 'ca': 0, 'thal': 1
})
print(f"[9] Disease Prediction (Heart) on port 8001: HTTP {r9.status_code} -> prediction={r9.json().get('prediction')}, probability={r9.json().get('probability')}")
assert r9.status_code == 200

print('=' * 60)
print('ALL 9 INTEGRATION ASSERTIONS PASSED PERFECTLY!')
print('=' * 60)
