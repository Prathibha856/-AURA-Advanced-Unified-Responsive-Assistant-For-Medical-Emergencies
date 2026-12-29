@echo off
echo ========================================================
echo   Starting AURA Disease Risk Prediction API (FastAPI)
echo ========================================================
cd /d "%~dp0ai-services\chatbot"
if exist venv\Scripts\activate.bat (
    call venv\Scripts\activate.bat
)
echo Running AURA Predict Service on http://127.0.0.1:8001 ...
python -m uvicorn predict_api:app --host 127.0.0.1 --port 8001
