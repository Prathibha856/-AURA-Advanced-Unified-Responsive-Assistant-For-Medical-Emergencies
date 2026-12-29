@echo off
echo ========================================================
echo   Starting AURA Frontend (React / Vite)
echo ========================================================
cd /d "%~dp0frontend"
echo Running Vite dev server on http://localhost:5173 ...
npm run dev
