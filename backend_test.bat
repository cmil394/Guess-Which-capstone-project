@echo off
setlocal EnableExtensions EnableDelayedExpansion

:: backend_test.bat --<script_name> [args...]

:: ---- Resolve paths relative to this .bat ----
set "ROOT=%~dp0"
set "BACKEND=%ROOT%backend"
set "VENVPY=%BACKEND%\venv\Scripts\python.exe"

:: ---- Parse script flag ----
if "%~1"=="" goto :usage

set "FLAG=%~1"
if /i "%FLAG:~0,2%"=="--" ( set "NAME=%FLAG:~2%" ) else ( set "NAME=%FLAG%" )
set "SCRIPTNAME=%NAME%.py"

shift
set "PYARGS="
:collect
if "%~1"=="" goto :afterCollect
set "PYARGS=%PYARGS% %1"
shift
goto :collect
:afterCollect

pushd "%BACKEND%" >nul 2>&1 || ( echo [ERROR] cd "%BACKEND%" & exit /b 1 )

set "SCRIPTPATH=tests\%SCRIPTNAME%"
if not exist "%SCRIPTPATH%" set "SCRIPTPATH=%SCRIPTNAME%"
if not exist "%SCRIPTPATH%" (
  echo [ERROR] Could not find "%SCRIPTNAME%" in tests/ or backend/
  popd >nul & exit /b 1
)

if exist "%VENVPY%" ( set "PYEXE=%VENVPY%" ) else ( set "PYEXE=python" )

:: ==================================================================
:: QA env for tests (loads .env if present, then sets safe defaults)
:: ==================================================================

:: 1) Load env from file(s) if they exist (lines like KEY=VALUE; '#' comments ok)
if exist "%BACKEND%\.env"           call :load_env "%BACKEND%\.env"
if exist "%BACKEND%\.env.test.local" call :load_env "%BACKEND%\.env.test.local"

:: 2) Provide defaults ONLY IF not already set
if not defined MOD_QA_ENABLED   set "MOD_QA_ENABLED=true"
if not defined MOD_QA_PROVIDER  set "MOD_QA_PROVIDER=openai_compatible"
if not defined MOD_QA_BASE_URL  set "MOD_QA_BASE_URL=http://127.0.0.1:8000/v1"
if not defined MOD_QA_MODEL     set "MOD_QA_MODEL=meta-llama/Llama-3.2-3B-Instruct"
if not defined MOD_QA_TEMP      set "MOD_QA_TEMP=0"
if not defined MOD_QA_TOP_P     set "MOD_QA_TOP_P=0.1"
if not defined MOD_QA_MAX_TOKENS set "MOD_QA_MAX_TOKENS=2"

:: (Optional) micro-batching knobs your code reads
if not defined MB_ENABLED       set "MB_ENABLED=true"
if not defined MB_TIMEOUT_SEC   set "MB_TIMEOUT_SEC=2.0"

:: ==================================================================

echo ==========================
echo Running: %SCRIPTPATH%
echo With:    %PYARGS%
echo Python:  %PYEXE%
echo CWD:     %CD%
echo QA_URL:  %MOD_QA_BASE_URL%
echo QA_MOD:  %MOD_QA_MODEL%
echo ==========================

set "PYTHONPATH=%BACKEND%;%PYTHONPATH%"
"%PYEXE%" "%SCRIPTPATH%" %PYARGS%
set "CODE=%ERRORLEVEL%"

popd >nul
exit /b %CODE%

:usage
echo Usage:   backend_test.bat --^<script_name^> [args...]
echo Example: backend_test.bat --default_mod_tests -n 20
exit /b 2

:: ---------- helpers ----------
:load_env
:: load KEY=VALUE lines, ignore blanks/comments
for /f "usebackq tokens=1,* delims== eol=#" %%A in ("%~1") do (
  if not "%%~A"=="" set "%%~A=%%~B"
)
exit /b