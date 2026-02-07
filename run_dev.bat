@echo off
setlocal EnableExtensions

:: Usage:
::   run_dev.bat                   -> backend + frontend
::   run_dev.bat --emu             -> emulators + backend + frontend
::   run_dev.bat --back            -> backend only
::   run_dev.bat --emu --back      -> emulators + backend only

set "USE_EMU=0"
set "ONLY_BACK=0"

:parse_args
if "%~1"=="" goto after_parse
if /i "%~1"=="--emu"  set "USE_EMU=1"
if /i "%~1"=="--back" set "ONLY_BACK=1"
shift
goto parse_args

:after_parse

if "%USE_EMU%"=="1" (
  echo ===========================
  echo Starting Firebase Emulators
  echo ===========================
  if exist "firebase.json" (
    echo [+] Launching Firebase Emulators...
    start "Firebase Emulators" cmd /k "npx firebase-tools emulators:start --import=emulator-data --export-on-exit"
  ) else (
    echo [!] No firebase.json found. Emulators need a config.
    echo     run: npx firebase-tools init emulators
    echo     Continuing without emulators...
    set "USE_EMU=0"
  )
)

echo ================
echo Starting Backend
echo ================
if "%USE_EMU%"=="1" (
  REM Point Admin SDK to the Auth emulator so token verification works
  start "Backend" cmd /k "cd backend && set FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 && venv\Scripts\python.exe app.py"
) else (
  start "Backend" cmd /k "cd backend && venv\Scripts\python.exe app.py"
)

if "%ONLY_BACK%"=="1" (
  echo [i] Backend-only mode. Frontend will not be started.
  goto :eof
)

REM Small delay so the backend window opens first
timeout /t 2 /nobreak >NUL

echo =================
echo Starting Frontend
echo =================
if "%USE_EMU%"=="1" (
  REM Tell Vite to use the emulators for Auth/Firestore (your code checks this flag)
  start "Frontend" cmd /k "cd frontend && set VITE_USE_EMULATORS=1 && npm run dev"
) else (
  start "Frontend" cmd /k "cd frontend && set VITE_USE_EMULATORS=0 && npm run dev"
)

endlocal