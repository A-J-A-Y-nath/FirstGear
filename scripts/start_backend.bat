@echo off
setlocal
cd /d "%~dp0.."
if exist "backend\.venv\Scripts\uvicorn.exe" (
  echo Starting FirstGear FastAPI backend on 0.0.0.0:8000 ...
  "backend\.venv\Scripts\uvicorn.exe" app.main:app --app-dir backend --host 0.0.0.0 --port 8000
) else (
  echo Starting FirstGear unified Node/Express server on 0.0.0.0:3000 ...
  call npm run start
)
endlocal
