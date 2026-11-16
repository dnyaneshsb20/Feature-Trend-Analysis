@echo off
title Feature Trend Analysis Backend API
echo Starting Feature Trend Analysis Backend on http://127.0.0.1:8000 ...
cd /d "%~dp0"
python -m uvicorn main:app --host 127.0.0.1 --port 8000 --reload
pause
