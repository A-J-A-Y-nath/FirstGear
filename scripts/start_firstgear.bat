@echo off
setlocal
cd /d "%~dp0.."
echo Starting FirstGear on http://localhost:3000 (LAN access enabled on port 3000)...
start "FirstGear Server" cmd /c "npm run dev"
timeout /t 3 /nobreak >nul
start "" http://localhost:3000
echo FirstGear is running. Use scripts\stop_firstgear.bat to stop it.
endlocal
