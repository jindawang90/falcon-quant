@echo off
chcp 65001 >nul
title FalconQuant

set "NODE=%USERPROFILE%\.workbuddy\binaries\node\versions\22.22.2\node.exe"
if not exist "%NODE%" set "NODE=node"

cd /d "%~dp0"

echo.
echo ======================================
echo Falcon Quant v1.0
echo ======================================
echo.

if not exist "public\lib\" mkdir public\lib 2>nul
if exist "lib\echarts.min.js" copy /Y "lib\echarts.min.js" "public\lib\" >nul 2>&1

echo [1/2] Initializing database...
"%NODE%" server\db\database.js --init
if errorlevel 1 (
    echo Database init failed
    pause
    exit /b 1
)

echo [2/2] Starting server...
echo.
echo   Local:  http://localhost:3456
for /f "tokens=2 delims=:" %%a in ('ipconfig ^| findstr /c:"IPv4"') do (
    set ip=%%a
    set ip=!ip:~1!
    if not "!ip!"=="127.0.0.1" echo   Mobile: http://!ip!:3456
)
echo.
start http://localhost:3456
start "" "%NODE%" server.js

echo Server: http://localhost:3456
echo Add firewall rule if mobile cannot access
echo You can close this window now
echo.
pause
