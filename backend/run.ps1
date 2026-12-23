# Change to script's directory
Set-Location -Path $PSScriptRoot

# Activate virtual environment
if (Test-Path ".\venv\Scripts\Activate.ps1") {
    & ".\venv\Scripts\Activate.ps1"
}

Write-Host "Starting PMAGENT Backend API on http://localhost:8000 ..." -ForegroundColor Cyan
if (Test-Path ".\venv\Scripts\python.exe") {
    $venvPy = ".\venv\Scripts\python.exe"
    & $venvPy -c "import sys" 2>$null
    if ($LASTEXITCODE -eq 0) {
        & $venvPy -m uvicorn app.main:app --reload --port 8000
        exit
    }
}
python -m uvicorn app.main:app --reload --port 8000

