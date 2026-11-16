@echo off
title Feature Trend Analysis Launcher
echo ===================================================
echo Starting Feature Trend Analysis (Backend & Frontend)
echo ===================================================

echo [1/2] Starting FastAPI Backend on http://127.0.0.1:8000 ...
start "Backend API" cmd /k "cd /d %~dp0backend && python -m uvicorn main:app --host 127.0.0.1 --port 8000 --reload"

timeout /t 3 /nobreak > nul

echo [2/2] Starting React Frontend on http://localhost:5173 ...
start "Frontend UI" cmd /k "cd /d %~dp0frontend && npm run dev"

echo.
echo ===================================================
echo Applications launched successfully!
echo Backend Docs: http://127.0.0.1:8000/docs
echo Frontend UI:  http://localhost:5173
echo ===================================================
pause
