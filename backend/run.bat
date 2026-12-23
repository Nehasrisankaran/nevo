@echo off
cd /d "%~dp0"
echo Activating virtual environment...
call venv\Scripts\activate.bat
echo Starting PMAGENT Backend API on http://localhost:8000 ...
uvicorn app.main:app --reload --port 8000
pause
