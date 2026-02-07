@echo off
setlocal EnableExtensions

REM === Config: set UPI or pass as arg ===
set "UPI=%~1"
if "%UPI%"=="" set "UPI=dsen096"

REM === Your portable Node folder ===
set "NODE_HOME=C:\Users\%UPI%\nodejs"
set "NODE=%NODE_HOME%\node.exe"
set "NPM=%NODE_HOME%\npm.cmd"

if not exist "%NODE%" (
  echo [ERROR] "%NODE%" not found.
  echo   Put the Node ZIP contents in: %NODE_HOME%
  exit /b 1
)

echo Using Node from: %NODE_HOME%
"%NODE%" -v
echo.

REM --- Starting Backend ---
start cmd /k "cd backend && venv\Scripts\python.exe app.py"

REM --- Tiny delay so logs don't mix ---
timeout /t 2 /nobreak >nul

REM --- Starting Frontend with Node.js path pinned to window ---
REM     Note %%PATH%% (double %%) passes the current PATH to the child.
start "frontend" cmd /K ^
"set PATH=%NODE_HOME%;%%PATH%% ^& cd /d "%~dp0frontend" ^& where.exe node ^& node -v ^& npm -v ^& npm run dev"