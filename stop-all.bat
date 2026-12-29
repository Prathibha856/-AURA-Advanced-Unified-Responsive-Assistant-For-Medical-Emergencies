@echo off
echo =======================================================================
echo          Stopping All AURA Services (Ports 8000, 8001, 8082, 5173)
echo =======================================================================

for %%p in (8000 8001 8082 5173) do (
    for /f "tokens=5" %%a in ('netstat -ano ^| findstr :%%p ^| findstr LISTENING') do (
        echo Stopping process on port %%p (PID: %%a)...
        taskkill /F /PID %%a >nul 2>&1
    )
)

echo All AURA services stopped.
