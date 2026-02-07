#!/usr/bin/env bash
set -euo pipefail

# -------- defaults (provisioning only) --------
APP_DIR="${APP_DIR:-$HOME/capstone-project-s2-2025-team-50/backend}"
PROJECT_ID="guesswhich-dev"
ORIGINS="http://localhost:5173,https://app.gwresearchgame.xyz"
PORT="5000"
SA_SRC_PATH=""              # --service-account /path/to/file.json
INSTALL_DEPS="true"         # --no-install to skip venv+pip
INSTALL_REDIS="false"       # --install-redis to install on this host
SET_REDIS_URL="auto"        # "auto" -> set if not present; "true" -> force set; "false" -> never set
LOCK_FILE="${LOCK_FILE:-requirements-linux.txt}"            # --lock-file PATH
COMPILE_LOCK="${COMPILE_LOCK:-auto}"                        # --compile-lock {auto|true|false}
PYTHON_VERSION="${PYTHON_VERSION:-3.11}"                    # --python-version MAJOR.MINOR (e.g. 3.11)
PYTHON_BIN="${PYTHON_BIN:-}"                                # --python-bin /usr/bin/python3.11 (optional explicit path)
PIP_VERSION_PIN="${PIP_VERSION_PIN:-~=24.0}"                # --pip-version SPEC (e.g., "==23.3.2" or "~=24.0")
PIPTOOLS_VERSION_PIN="${PIPTOOLS_VERSION_PIN:->=7.4.1}"     # --pip-tools SPEC
CLICK_VERSION_PIN="${CLICK_VERSION_PIN:-<9}"                # --click-version SPEC
ENV_RESET="false"                                           # --env-reset to force copy .env.example -> .env

usage() {
  cat <<USAGE
Usage: $0 [--app-dir DIR] [--project-id ID] [--origins CSV] [--port N]
          [--service-account /path/to/file.json] [--no-install]
          [--install-redis] [--set-redis-url {auto|true|false}]
          [--lock-file PATH] [--compile-lock {auto|true|false}]
          [--python-version MAJOR.MINOR] [--python-bin /path/to/python]
          [--pip-version SPEC] [--pip-tools SPEC] [--click-version SPEC]
          [--env-reset]
USAGE
}

# ---- parse args ----
while [[ $# -gt 0 ]]; do
  case "$1" in
    --app-dir)          APP_DIR="$2"; shift 2 ;;
    --project-id)       PROJECT_ID="$2"; shift 2 ;;
    --origins)          ORIGINS="$2"; shift 2 ;;
    --port)             PORT="$2"; shift 2 ;;
    --service-account)  SA_SRC_PATH="$2"; shift 2 ;;
    --no-install)       INSTALL_DEPS="false"; shift ;;
    --install-redis)    INSTALL_REDIS="true"; shift ;;
    --set-redis-url)    SET_REDIS_URL="$2"; shift 2 ;;
    --lock-file)        LOCK_FILE="$2"; shift 2 ;;
    --compile-lock)     COMPILE_LOCK="$2"; shift 2 ;;
    --python-version)   PYTHON_VERSION="$2"; shift 2 ;;
    --python-bin)       PYTHON_BIN="$2"; shift 2 ;;
    --pip-version)      PIP_VERSION_PIN="$2"; shift 2 ;;
    --pip-tools)        PIPTOOLS_VERSION_PIN="$2"; shift 2 ;;
    --click-version)    CLICK_VERSION_PIN="$2"; shift 2 ;;
    --env-reset)        ENV_RESET="true"; shift ;;
    -h|--help)          usage; exit 0 ;;
    *) echo "Unknown arg: $1"; usage; exit 1 ;;
  esac
done || true

die() { echo "ERROR: $*" >&2; exit 1; }

# Spinner for long steps
start_spinner() {
  local msg="$1"
  echo -e "\n[*] $msg"
  echo "    This can take a while (Torch/Transformers hash resolution). Please be patient; do not abort."
  local sp='|/-\' ; local i=0
  (
    while :; do
      i=$(( (i+1) %4 ))
      printf "\r    Working %s" "${sp:$i:1}"
      sleep 0.2
    done
  ) & SPINNER_PID=$!; disown "$SPINNER_PID" 2>/dev/null || true
}
stop_spinner(){ if [[ -n "${SPINNER_PID:-}" ]]; then kill "$SPINNER_PID" 2>/dev/null || true; unset SPINNER_PID; printf "\r"; fi; }

# Helpers
set_env() {
  local key="$1" val="$2" file="$3"
  if grep -qE "^${key}=" "$file" 2>/dev/null; then
    sed -i "s|^${key}=.*|${key}=${val}|" "$file"
  else
    echo "${key}=${val}" >> "$file"
  fi
}
ensure_line_absent() { sed -i "/^$1=/d" "$2" 2>/dev/null || true; }

find_python() {
  if [[ -n "$PYTHON_BIN" ]]; then
    [[ -x "$PYTHON_BIN" ]] || die "Requested --python-bin not executable: $PYTHON_BIN"
    echo "$PYTHON_BIN"; return
  fi
  local cand="python${PYTHON_VERSION}"
  if command -v "$cand" >/dev/null 2>&1; then echo "$(command -v "$cand")"; return; fi
  if command -v python3 >/dev/null 2>&1; then echo "$(command -v python3)"; return; fi
  if command -v python  >/dev/null 2>&1; then echo "$(command -v python)";  return; fi
  die "No Python interpreter found."
}

py_minor() { "$1" -c 'import sys;print(f"{sys.version_info.major}.{sys.version_info.minor}")'; }

install_redis_local() {
  if command -v redis-server >/dev/null 2>&1; then
    echo "[=] redis-server already installed."
  else
    echo "[*] Installing Redis (requires sudo)..."
    sudo apt-get update
    sudo apt-get install -y redis-server
  fi
  local conf="/etc/redis/redis.conf"
  if [[ -f "$conf" ]]; then
    echo "[*] Configuring Redis at $conf"
    sudo sed -i 's/^#* *bind .*/bind 127.0.0.1 ::1/' "$conf"
    sudo sed -i 's/^#* *protected-mode .*/protected-mode yes/' "$conf"
    sudo sed -i 's/^#* *appendonly .*/appendonly yes/' "$conf"
  else
    echo "[!] Redis config not found at $conf; skipping hardening."
  fi
  echo "[*] Enabling & restarting Redis..."
  sudo systemctl enable redis-server
  sudo systemctl restart redis-server || sudo systemctl restart redis
  echo -n "[*] Verifying Redis ping... "
  if redis-cli ping >/dev/null 2>&1; then echo "PONG"; else echo "FAILED"; die "Redis did not respond to PING. See: sudo journalctl -u redis-server --no-pager"; fi
}

echo "[*] Using APP_DIR=$APP_DIR"
mkdir -p "$APP_DIR"
cd "$APP_DIR" || die "App dir not found: $APP_DIR"

# 0) Optional: local Redis install
if [[ "$INSTALL_REDIS" == "true" ]]; then
  install_redis_local
fi

# 1) Service account (provision only)
if [[ -n "$SA_SRC_PATH" ]]; then
  [[ -f "$SA_SRC_PATH" ]] || die "Service account not found at $SA_SRC_PATH"
  cp -f "$SA_SRC_PATH" "$APP_DIR/service-account.json"
  chmod 600 "$APP_DIR/service-account.json"
  echo "[+] Copied service account -> ./service-account.json"
else
  [[ -f "$APP_DIR/service-account.json" ]] \
    && echo "[=] service-account.json present." \
    || echo "[!] service-account.json not found. Provide via --service-account or set FIREBASE_SERVICE_ACCOUNT_JSON"
fi

# 2) .env handling
# Always back up current .env if present
if [[ -f .env ]]; then
  ts="$(date -u +%Y%m%d-%H%M%S)"
  cp -f .env ".env.bak.${ts}"
  echo "[*] Backed up .env -> .env.bak.${ts}"
fi

if [[ "$ENV_RESET" == "true" ]]; then
  # Force reset from .env.example (or create minimal if example absent)
  if [[ -f .env.example ]]; then
    cp -f .env.example .env
    echo "[+] Seeded .env from .env.example (requested by --env-reset)"
  else
    echo "[!] .env.example not found; writing minimal .env"
    cat > .env <<'MINENV'
# --- Firebase / GCP ---
FIREBASE_PROJECT_ID=
GOOGLE_APPLICATION_CREDENTIALS=./service-account.json
# FIREBASE_SERVICE_ACCOUNT_JSON=   # (optional) inline JSON instead of file

# --- Web server ---
PORT=5000
ALLOWED_ORIGINS=http://localhost:5173

# --- Socket.IO ---
SOCKET_PATH=/ws
SOCKET_PING_INTERVAL=20
SOCKET_PING_TIMEOUT=15
SOCKET_ENGINEIO_DEBUG=false

# --- Redis (optional; required if >1 worker/instance) ---
# REDIS_URL=redis://localhost:6379/0

# --- Runtime ---
PYTHONUNBUFFERED=1
FLASK_ENV=production

# --- Moderator's NLP ---
MOD_MODEL_NAME=MoritzLaurer/DeBERTa-v3-large-mnli-fever-anli-ling-wanli
MOD_MAX_LEN=512
MOD_USE_QUANT=0
MOD_TEMP=1.0
MINENV
    echo "[+] Wrote minimal .env"
  fi
else
  # Preserve existing .env (default). If none exists, seed from example/minimal.
  if [[ -f .env ]]; then
    echo "[=] Preserving existing .env (use --env-reset to regenerate from .env.example)."
  else
    if [[ -f .env.example ]]; then
      cp -f .env.example .env
      echo "[+] Seeded .env from .env.example"
    else
      echo "[!] .env.example not found; writing minimal .env"
      cat > .env <<'MINENV'
# --- Firebase / GCP ---
FIREBASE_PROJECT_ID=
GOOGLE_APPLICATION_CREDENTIALS=./service-account.json
# FIREBASE_SERVICE_ACCOUNT_JSON=   # (optional) inline JSON instead of file

# --- Web server ---
PORT=5000
ALLOWED_ORIGINS=http://localhost:5173

# --- Socket.IO ---
SOCKET_PATH=/ws
SOCKET_PING_INTERVAL=20
SOCKET_PING_TIMEOUT=15
SOCKET_ENGINEIO_DEBUG=false

# --- Redis (optional; required if >1 worker/instance) ---
# REDIS_URL=redis://localhost:6379/0

# --- Runtime ---
PYTHONUNBUFFERED=1
FLASK_ENV=production

# --- Moderator's NLP ---
MOD_MODEL_NAME=MoritzLaurer/DeBERTa-v3-large-mnli-fever-anli-ling-wanli
MOD_MAX_LEN=512
MOD_USE_QUANT=0
MOD_TEMP=1.0
MINENV
      echo "[+] Wrote minimal .env"
    fi
  fi
fi

# Apply the values requested for this host
set_env FIREBASE_PROJECT_ID "$PROJECT_ID" .env
set_env GOOGLE_APPLICATION_CREDENTIALS "./service-account.json" .env
set_env PORT "$PORT" .env
set_env ALLOWED_ORIGINS "$ORIGINS" .env
set_env GOOGLE_API_USE_GRPC_FOR_FIRESTORE "false" .env

# Optionally set REDIS_URL if Redis is local (future work)
if [[ "$SET_REDIS_URL" == "true" ]] || { [[ "$SET_REDIS_URL" == "auto" ]] && ! grep -qE '^REDIS_URL=' .env ; }; then
  if command -v redis-server >/div/null 2>&1 || redis-cli ping >/dev/null 2>&1; then
    set_env REDIS_URL "redis://localhost:6379/0" .env
    echo "[+] Set REDIS_URL=redis://localhost:6379/0"
  else
    echo "[=] Redis not detected; leaving REDIS_URL unset."
  fi
fi

chmod 600 .env
echo "[*] .env now (selected keys):"
grep -E '^(FIREBASE_PROJECT_ID|GOOGLE_APPLICATION_CREDENTIALS|PORT|ALLOWED_ORIGINS|SOCKET_PATH|REDIS_URL)=' .env || true

ensure_python() {
  if command -v "python${PYTHON_VERSION}" >/dev/null 2>&1; then
    return
  fi
  echo "[*] Python ${PYTHON_VERSION} not found; installing..."
  if command -v dnf >/dev/null 2>&1; then
    sudo dnf install -y "python${PYTHON_VERSION}" "python${PYTHON_VERSION}-devel"
  elif command -v apt-get >/dev/null 2>&1; then
    sudo apt-get update
    sudo apt-get install -y "python${PYTHON_VERSION}" "python${PYTHON_VERSION}-venv"
  else
    echo "[!] Could not install Python ${PYTHON_VERSION}. Install it manually or pass --python-bin."
  fi
}

# Ensuring python version:
ensure_python
PY_BIN="$(find_python)"

# --- ensure compatible pip / pip-tools / click in the venv
ensure_tooling() {
  local venv_py="$1"
  local pip_spec="$2"
  local piptools_spec="$3"
  local click_spec="$4"

  "$venv_py" -m pip install -U "pip${pip_spec}" setuptools wheel
  "$venv_py" -m pip install -U "click${click_spec}" "pip-tools${piptools_spec}"

  echo "[*] Tooling versions:"
  "$venv_py" - <<'PY'
import sys
def ver(m):
  try:
    mod=__import__(m)
    print(f"{m:10s}", getattr(mod,'__version__','?'))
  except Exception as e:
    print(f"{m:10s}", "ERROR", e)
print("python   ", sys.version.split()[0])
for m in ["pip","piptools","click"]:
  ver(m)
PY
}

# 3) venv + deps (provision only; no app start)
if [[ "$INSTALL_DEPS" == "true" ]]; then
  VENV="$APP_DIR/venv"

  # 3a) choose Python and (re)create venv if needed
  HAVE="${PYTHON_VERSION}"
  CURR=""
  if [[ -x "$VENV/bin/python" ]]; then
    CURR="$("$VENV/bin/python" -c 'import sys;print(f"{sys.version_info.major}.{sys.version_info.minor}")')"
  fi
  if [[ ! -x "$VENV/bin/python" || "$CURR" != "$HAVE" ]]; then
    [[ -x "$VENV/bin/python" ]] && echo "[*] Venv Python $CURR != requested $HAVE -> recreating venv..."
    echo "[*] Creating venv at $VENV with $PY_BIN (Python $HAVE)"
    rm -rf "$VENV"
    "$PY_BIN" -m venv "$VENV" || die "Failed to create venv with $PY_BIN"
  else
    echo "[=] Venv already uses Python $CURR"
  fi

  # --- install safe tooling pins first
  ensure_tooling "$VENV/bin/python" "$PIP_VERSION_PIN" "$PIPTOOLS_VERSION_PIN" "$CLICK_VERSION_PIN"

  # 3b) Optionally (re)compile lock from requirements.in
  if [[ "$COMPILE_LOCK" == "true" || ( "$COMPILE_LOCK" == "auto" && ! -f "$LOCK_FILE" && -f requirements.in ) ]]; then
    start_spinner "Compiling $LOCK_FILE from requirements.in"
    echo -e "\n------------------------------------------------------------"
    echo "[*] Running: $VENV/bin/python -m piptools compile --generate-hashes -o $LOCK_FILE requirements.in"
    echo "------------------------------------------------------------"
    set +e
    "$VENV/bin/python" -m piptools compile --generate-hashes -o "$LOCK_FILE" requirements.in 2>compile.err | tee compile.log
    EC=$?
    set -e
    stop_spinner

    if [[ $EC -ne 0 || ! -f "$LOCK_FILE" ]]; then
      echo
      echo "[!] pip-compile failed (exit $EC). Last lines:"
      tail -n 40 compile.err || true

      # --- targeted fallback for 'use_pep517' API break
      if grep -q "use_pep517" compile.err; then
        echo "[!] Detected pip API mismatch ('use_pep517'). Retrying with pip==23.3.2 for compatibility..."
        "$VENV/bin/python" -m pip install -U "pip==23.3.2"
        set +e
        "$VENV/bin/python" -m piptools compile --generate-hashes -o "$LOCK_FILE" requirements.in 2>compile.err | tee -a compile.log
        EC=$?
        set -e
        if [[ $EC -ne 0 || ! -f "$LOCK_FILE" ]]; then
          echo "[!] Fallback compile also failed. Tail:"
          tail -n 60 compile.err || true
          die "Lock compilation failed after fallback."
        fi
      else
        die "Lock compilation failed."
      fi
    fi
    echo "[+] Wrote $LOCK_FILE"
  else
    if [[ "$COMPILE_LOCK" == "false" ]]; then
      echo "[=] Skipping lock compilation (--compile-lock=false)."
    elif [[ -f "$LOCK_FILE" ]]; then
      echo "[=] Using existing lock: $LOCK_FILE"
    else
      echo "[=] No lock present and requirements.in missing; skipping compile."
    fi
  fi

  # 3c) Install dependencies
  if [[ -f "$LOCK_FILE" ]]; then
    echo "[*] Installing from lock: $LOCK_FILE"
    "$VENV/bin/pip" install --no-cache-dir --require-hashes -r "$LOCK_FILE"
  elif [[ -f requirements.txt ]]; then
    echo "[*] Installing from requirements.txt (no hashes)"
    "$VENV/bin/pip" install --no-cache-dir -r requirements.txt
  else
    echo "[!] No lock/requirements file found; skipping pip install"
  fi

  echo "[*] pip check..."
  "$VENV/bin/pip" check || true

  echo "[*] Verifying versions against $LOCK_FILE..."
  "$VENV/bin/python" - "$LOCK_FILE" <<'PY'
import sys, re
from packaging.requirements import Requirement
from importlib import metadata

lock = sys.argv[1] if len(sys.argv)>1 else "requirements-linux.txt"
try:
    with open(lock,"r",encoding="utf-8") as f:
        lines=[re.sub(r"\s*--hash=.*$","",ln.strip()) for ln in f
               if ln.strip() and not ln.startswith(("#","-e"))]
except FileNotFoundError:
    print(f"[=] Lock file {lock} not found; skipping strict verification."); sys.exit(0)

def iv(name):
    try: return metadata.version(name)
    except metadata.PackageNotFoundError: return None

bad=0
for raw in lines:
    try: r=Requirement(raw)
    except Exception: print(f"[UNPARSED] {raw}"); continue
    name=r.name; ver=iv(name)
    if ver is None:
        print(f"[MISS] {name:30s} required {r.specifier or '(any)'}  -> NOT INSTALLED"); bad+=1; continue
    if r.specifier and ver not in r.specifier:
        print(f"[MISMATCH] {name:30s} {ver:12s} !~ {str(r.specifier)}"); bad+=1
    else:
        print(f"[OK] {name:30s} {ver}")
if bad: print(f"\n[!] {bad} package(s) mismatched/missing.", file=sys.stderr); sys.exit(1)
PY

  echo "[*] Quick runtime import smoke test..."
  "$VENV/bin/python" - <<'PY'
import sys
try:
    import gevent, flask_socketio, socketio, engineio
    import geventwebsocket.gunicorn.workers
    try: import redis
    except Exception: pass
    print("[OK] socket stack imported")
except Exception as e:
    print("[FAIL] import test:", e); sys.exit(1)
PY

else
  echo "[=] Skipping dependency install (--no-install)"
fi

echo "[✓] host_setup.sh done. Use ./host.sh start (or your supervisor unit) to run the server."