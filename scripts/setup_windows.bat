@echo off
setlocal
cd /d "%~dp0.."
echo === FirstGear Windows Setup ===

where node >nul 2>&1 || (
  echo [ERROR] Node.js is not installed. Download Node.js LTS from https://nodejs.org/
  exit /b 1
)

if not exist ".env" (
  copy ".env.example" ".env" >nul
  echo Created .env from .env.example. Edit .env with your settings before production use.
)

echo Installing frontend/Node dependencies...
call npm install || exit /b 1

if exist "backend\requirements.txt" (
  where python >nul 2>&1 && (
    if not exist "backend\.venv" python -m venv "backend\.venv"
    echo Installing optional Python FastAPI backend dependencies...
    call "backend\.venv\Scripts\pip.exe" install -r "backend\requirements.txt"
  )
)

echo Building frontend bundle...
call npm run build || exit /b 1

echo Setup complete. Run scripts\start_firstgear.bat to start FirstGear.
endlocal
