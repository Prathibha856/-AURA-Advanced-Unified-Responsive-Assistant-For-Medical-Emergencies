@echo off
echo =======================================================================
echo          AURA - ADVANCED UNIFIED RESPONSIVE ASSISTANT
echo                     FULL STACK LAUNCHER
echo =======================================================================

echo [1/4] Starting AI Chatbot Service (Port 8000)...
start "AURA - AI Chatbot (8000)" cmd /k ""%~dp0start-ai-service.bat""

echo [2/4] Starting AI Prediction Service (Port 8001)...
start "AURA - AI Predictor (8001)" cmd /k ""%~dp0start-predict-service.bat""

echo [3/4] Starting Spring Boot Backend (Port 8082)...
start "AURA - Spring Boot Backend (8082)" cmd /k ""%~dp0start-backend.bat""

echo [4/4] Starting React Frontend (Port 5173)...
start "AURA - Frontend (5173)" cmd /k ""%~dp0start-frontend.bat""

echo.
echo =======================================================================
echo All services have been launched in separate terminal windows!
echo - Frontend:         http://localhost:5173
echo - Backend API:      http://localhost:8082
echo - Chatbot Service:  http://127.0.0.1:8000 (Docs: http://127.0.0.1:8000/docs)
echo - Predict Service:  http://127.0.0.1:8001 (Docs: http://127.0.0.1:8001/docs)
echo =======================================================================
