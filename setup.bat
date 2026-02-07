@echo off
setlocal EnableExtensions EnableDelayedExpansion

set LOCK_FILE=requirements-windows.txt

echo ==========================
echo Initializing Backend Setup
echo ==========================

rem Go to backend
pushd backend
if errorlevel 1 (
    call :fail "[!] Failed to enter backend directory."
    goto :END
)

rem Create venv if missing
if not exist "venv\Scripts\python.exe" (
    echo [+] Creating virtual environment...
    python -m venv venv
    if errorlevel 1 (
        popd
        call :fail "[!] Failed to create virtual environment."
        goto :END
    )
) else (
    echo [=] Virtual environment already exists, skipping creation...
)

rem Activate venv
echo [+] Activating virtual environment...
call venv\Scripts\activate
if errorlevel 1 (
    popd
    call :fail "[!] Failed to activate virtual environment."
    goto :END
)

rem Upgrade pip and ensure pip-tools available
echo [+] Ensuring pip and pip-tools...
python -m pip install -U pip pip-tools
if errorlevel 1 (
    popd
    call :fail "[!] Failed to install/upgrade pip-tools."
    goto :END
)

rem ===============================
rem Python deps via lock on Windows (robust label style)
rem ===============================
set "LOCK_FILE=requirements-windows.txt"
set "REQ_IN=requirements.in"
set "PY=venv\Scripts\python.exe"

echo [TRACE] CWD: %CD%
dir /b "%REQ_IN%" "%LOCK_FILE%" requirements.txt 2>nul

rem ensure pip + pip-tools in THIS venv
"%PY%" -m pip install -U pip pip-tools
if errorlevel 1 goto :piptools_fail

rem decide which path to take
if exist "%REQ_IN%" goto :compile_requirements
if exist "%LOCK_FILE%" goto :install_lock
if exist "requirements.txt" goto :install_plain
echo [!] No "%REQ_IN%", "%LOCK_FILE%", or requirements.txt found. Skipping Python deps.
goto :deps_done

:compile_requirements
echo [+] Compiling "%LOCK_FILE%" from "%REQ_IN%"... (This can take a while, please be patient)
rem capture full output for debugging
del /q pip-compile.log 2>nul
"%PY%" -m piptools compile --generate-hashes -o "%LOCK_FILE%" "%REQ_IN%" 1>pip-compile.log 2>&1
set "EC=%ERRORLEVEL%"
type pip-compile.log
if NOT "%EC%"=="0" goto :compile_fail
if not exist "%LOCK_FILE%" goto :compile_no_lock

echo [+] Installing from "%LOCK_FILE%" with hash verification...
"%PY%" -m pip install --no-cache-dir --require-hashes -r "%LOCK_FILE%" || goto :install_fail
goto :deps_done

:install_lock
echo [=] Using existing "%LOCK_FILE%"...
"%PY%" -m pip install --no-cache-dir --require-hashes -r "%LOCK_FILE%" || goto :install_fail
goto :deps_done

:install_plain
echo [!] Falling back to requirements.txt (no hashes)...
"%PY%" -m pip install -r requirements.txt || goto :install_fail
goto :deps_done

:piptools_fail
call :fail "[!] Failed to install/upgrade pip-tools in venv."
goto :END

:compile_fail
call :fail "[!] pip-compile failed (see pip-compile.log above). Try running: venv\Scripts\python -m piptools compile -o %LOCK_FILE% %REQ_IN%"
goto :END

:compile_no_lock
call :fail "[!] pip-compile returned success but %LOCK_FILE% not found."
goto :END

:install_fail
call :fail "[!] Failed to install packages. See messages above."
goto :END

:deps_done

echo [+] Showing pinned top-level packages...
setlocal DisableDelayedExpansion
for %%p in (
  Flask
  flask-cors
  python-dotenv
  Flask-SocketIO
  python-socketio
  python-engineio
  simple-websocket
  redis
  firebase-admin
  numpy
  transformers
  huggingface_hub
  torch
  accelerate
  sentencepiece
  fastjsonschema
  googleapis-common-protos
  google-cloud-firestore
  google-api-core
  protobuf
  gevent
  gevent-websocket
) do (
  echo === %%p ===
  python -m pip show %%p 2^>nul ^| findstr /C:"Name:" /C:"Version:" /C:"Location:"
)
endlocal & setlocal EnableDelayedExpansion


rem ==========================
rem Ensure backend .env exists
rem ==========================
if not exist ".env" (
    if exist ".env.example" (
        copy ".env.example" ".env" >nul
        echo [+] Created .env from template.
    ) else (
        echo [!] .env.example not found. Please add one to the repo.
    )
) else (
    echo [=] .env already exists.
)

echo [+] Python backend setup complete.
popd

echo ==========================
echo Checking Node.js setup
echo ==========================
where node >nul 2>nul
if errorlevel 1 (
    call :fail "[!] Node.js not found. Please install from https://nodejs.org/"
    goto :END
)
where npm >nul 2>nul
if errorlevel 1 (
    call :fail "[!] npm not found. Please reinstall Node.js."
    goto :END
)
echo [+] Node.js and npm found.

echo ======================================
echo Ensuring Firebase CLI (firebase-tools)
echo ======================================
where firebase >nul 2>nul
if errorlevel 1 (
    echo [+] Installing firebase-tools globally...
    call npm i -g firebase-tools
    if errorlevel 1 (
        call :fail "[!] Failed to install firebase-tools (global). Try running in an elevated shell or install manually: npm i -g firebase-tools"
        goto :END
    )
) else (
    echo [=] firebase-tools already installed.
)

echo ==========================
echo Setup frontend
echo ==========================
if not exist "frontend" (
    echo [+] Creating Vite React + TS app...
    call npm create vite@latest frontend -- --template react-ts --yes
    if errorlevel 1 (
        call :fail "[!] Failed to create Vite app."
        goto :END
    )
) else (
    echo [=] 'frontend' directory already exists...
)

pushd frontend
if errorlevel 1 (
    call :fail "[!] Could not enter frontend directory."
    goto :END
)

rem Detect Vite project (vite.config.ts present)
if exist "vite.config.ts" (
    echo [=] Vite project detected.
) else (
    echo [!] vite.config.ts not found. If this is a CRA app, migrate to Vite or delete 'frontend' and rerun.
)

echo [+] Installing npm packages...
call npm install
if errorlevel 1 (
    popd
    call :fail "[!] npm install failed."
    goto :END
)

rem Ensure Bootstrap is installed
call npm ls bootstrap >nul 2>nul
if errorlevel 1 (
    echo [+] Installing Bootstrap...
    call npm i bootstrap
    if errorlevel 1 (
        popd
        call :fail "[!] Failed to install Bootstrap."
        goto :END
    )
) else (
    echo [=] Bootstrap already installed.
)

rem Ensure TailwindCSS and PostCSS are installed
call npm ls tailwindcss >nul 2>nul
if errorlevel 1 (
    echo [+] Installing TailwindCSS, PostCSS, Autoprefixer.
    call npm i -D tailwindcss postcss autoprefixer
    if errorlevel 1 (
        popd
        call :fail "[!] Failed to install TailwindCSS/PostCSS."
        goto :END
    )
    echo [+] Initializing Tailwind config...
    call npx tailwindcss init -p
) else (
    echo [=] TailwindCSS already installed.
)

rem Ensure lucide-react (icon set) is installed
call npm ls lucide-react >nul 2>nul
if errorlevel 1 (
    echo [+] Installing lucide-react
    call npm i lucide-react
    if errorlevel 1 (
        popd
        call :fail "[!] Failed to install lucide-react."
        goto :END
    )
) else (
    echo [=] lucide-react already installed.
)

rem Ensure framer-motion is installed
call npm ls framer-motion >nul 2>nul
if errorlevel 1 (
    echo [+] Installing framer-motion...
    call npm i framer-motion
    if errorlevel 1 (
        popd
        call :fail "[!] Failed to install framer-motion."
        goto :END
    )
) else (
    echo [=] framer-motion already installed.
)

rem Ensure React Router is installed
call npm ls react-router-dom >nul 2>nul
if errorlevel 1 (
    echo [+] Installing React Router...
    call npm i react-router-dom
    if errorlevel 1 (
        popd
        call :fail "[!] Failed to install React Router."
        goto :END
    )
) else (
    echo [=] React Router already installed.
)

rem SOCKET.IO: force v4 and remove legacy typings
echo [+] Ensuring socket.io-client v4...
call npm i socket.io-client@^4
if errorlevel 1 (
    popd
    call :fail "[!] Failed to install socket.io-client."
    goto :END
)

call npm ls @types/socket.io-client >nul 2>nul
if not errorlevel 1 (
    echo [+] Removing legacy @types/socket.io-client...
    call npm uninstall @types/socket.io-client
) else (
    echo [=] No legacy @types/socket.io-client installed.
)

rem Ensure Firebase Web SDK is installed
call npm ls firebase >nul 2>nul
if errorlevel 1 (
    echo [+] Installing Firebase Web SDK...
    call npm i firebase
    if errorlevel 1 (
        popd
        call :fail "[!] Failed to install Firebase Web SDK."
        goto :END
    )
) else (
    echo [=] Firebase Web SDK already installed.
)

rem Ensure react-firebase-hooks is installed
call npm ls react-firebase-hooks >nul 2>nul
if errorlevel 1 (
    echo [+] Installing react-firebase-hooks...
    call npm i react-firebase-hooks
    if errorlevel 1 (
        popd
        call :fail "[!] Failed to install react-firebase-hooks."
        goto :END
    )
) else (
    echo [=] react-firebase-hooks already installed.
)

rem Ensure axios is installed
call npm ls axios >nul 2>nul
if errorlevel 1 (
    echo [+] Installing axios...
    call npm i axios
    if errorlevel 1 (
        popd
        call :fail "[!] Failed to install axios."
        goto :END
    )
) else (
    echo [=] axios already installed.
)

rem Create env with API URL if missing
if not exist ".env.local" (
    echo VITE_API_URL=http://localhost:5000> ".env.local"
    echo [+] Wrote .env.local with VITE_API_URL
) else (
    echo [=] .env.local already exists.
)

echo [+] Frontend setup complete.
popd

echo ==========================
echo ALL SETUP COMPLETE!
echo ==========================
goto :END

:fail
echo.
echo ================== SETUP FAILED ==================
echo %~1
echo ==================================================
echo.
goto :EOF

:END
pause