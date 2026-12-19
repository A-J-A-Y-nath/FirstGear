@echo off
setlocal
cd /d "%~dp0.."
echo Starting FirstGear React frontend on 0.0.0.0:3000 ...
call npm run dev
endlocal
