#!/usr/bin/env bash
set -euo pipefail

# -------- Paths --------
APP_DIR="${APP_DIR:-$HOME/capstone-project-s2-2025-team-50/backend}"
VENV="$APP_DIR/venv"
PY="$VENV/bin/python"
PIP="$VENV/bin/pip"
GUNI="$VENV/bin/gunicorn"

LOG_DIR="$APP_DIR/logs"
ACCESS_LOG="$LOG_DIR/access.log"
ERROR_LOG="$LOG_DIR/error.log"
PID="$APP_DIR/backend.pid"

# -------- Defaults / Tunables --------
MOD_QA_MODEL="${MOD_QA_MODEL:-}"
MOD_QA_BASE_URL="${MOD_QA_BASE_URL:-}"
# PERSIST_ENV=1   # default: write to .env unless --no-persist

BIND_HOST="${BIND_HOST:-0.0.0.0}"
DEFAULT_PORT="${PORT_OVERRIDE:-${PORT:-5000}}"
GUNI_WORKERS="${GUNI_WORKERS:-1}"        # Use 1 unless REDIS_URL is set and LB is ready
GUNI_TIMEOUT="${GUNI_TIMEOUT:-90}"
GUNI_GRACEFUL="${GUNI_GRACEFUL:-30}"
GUNI_KEEPALIVE="${GUNI_KEEPALIVE:-25}"
GUNI_BACKLOG="${GUNI_BACKLOG:-2048}"

usage() {
  cat <<EOF
Usage: $0 [FLAG ...] {start|start-fg|debug|stop|restart|reload|status|logs|port|doctor}

Flags:
  --show-env                 Print effective env after loading .env and exit
  -h, --help                 Show this help

Examples:
  $0 start
  $0 --show-env
EOF
}

# --- Parse flags (stop at first non-flag = subcommand) ---
SHOW_ENV_ONLY=0
while [[ $# -gt 0 ]]; do
  case "$1" in
    --show-env)    SHOW_ENV_ONLY=1; shift ;;
    -h|--help)     usage; exit 0 ;;
    --)            shift; break ;;
    -*)
      echo "[err] Unknown flag: $1" >&2; usage; exit 2 ;;
    *)
      break ;;
  esac
done

ensure_logs() {
  mkdir -p "$LOG_DIR"
  : > "$ERROR_LOG"
  : > "$ACCESS_LOG"
  for f in "$ACCESS_LOG" "$ERROR_LOG"; do
    if [[ -f "$f" ]] && [[ $(stat -c%s "$f" 2>/dev/null || echo 0) -gt $((20*1024*1024)) ]]; then
      mv "$f" "${f}.$(date +%Y%m%d-%H%M%S).1" || true
      : > "$f"
    fi
  done
}

ensure_venv_exists() {
  if [[ ! -x "$GUNI" ]]; then
    echo "Gunicorn not found in $VENV. Run ./host_setup.sh first." >&2
    exit 1
  fi
}

load_env() {
  set -a
  [[ -f "$APP_DIR/.env" ]] && . "$APP_DIR/.env"
  set +a

  export PORT="${PORT_OVERRIDE:-${PORT:-$DEFAULT_PORT}}"
  export PYTHONUNBUFFERED=1
  export FLASK_ENV="${FLASK_ENV:-production}"
  export ASYNC_MODE="${ASYNC_MODE:-gevent}"
  export GOOGLE_API_USE_GRPC_FOR_FIRESTORE=false
}

doctor() {
  echo "=== Doctor ==="
  echo "APP_DIR=$APP_DIR"
  echo "PORT=${PORT:-$DEFAULT_PORT}"
  echo "ALLOWED_ORIGINS=${ALLOWED_ORIGINS:-<unset>}"
  echo "SOCKET_PATH=${SOCKET_PATH:-/ws}"
  echo "REDIS_URL=${REDIS_URL:-<unset>}"
  echo "Gunicorn: $GUNI"
  echo "================"
}

echo_env() {
  echo "ENV >>"
  echo "  APP_DIR          = $APP_DIR"
  echo "  PYTHON           = ${VENV:-$APP_DIR/venv}/bin/python"
  echo "  PORT             = ${PORT:-<unset>}"
  echo "  BIND_HOST        = ${BIND_HOST:-0.0.0.0}"
  echo "  SOCKET_PATH      = ${SOCKET_PATH:-/ws}"
  echo "  GUNI_WORKERS     = ${GUNI_WORKERS:-1}"
  echo "  GUNI_TIMEOUT     = ${GUNI_TIMEOUT:-300}"
  echo "  ALLOWED_ORIGINS  = ${ALLOWED_ORIGINS:-<unset>}"
  echo "  GOOGLE_APPLICATION_CREDENTIALS = ${GOOGLE_APPLICATION_CREDENTIALS:-<unset>}"
  echo "  ASYNC_MODE       = ${ASYNC_MODE:-<unset>}"
  echo "  MOD_QA_MODEL     = ${MOD_QA_MODEL:-<unset>}"
  echo "  MOD_QA_BASE_URL  = ${MOD_QA_BASE_URL:-<unset>}"
  echo "  PERSIST_ENV(.env)= $([[ $PERSIST_ENV -eq 1 ]] && echo on || echo off)"
  echo
}

start() {
  ensure_logs
  ensure_venv_exists
  load_env
  [[ $SHOW_ENV_ONLY -eq 1 ]] && { echo_env; exit 0; }
  cd "$APP_DIR"

  echo_env

  WORKER_CLASS=""
  EXTRA_ARGS=()

  case "${ASYNC_MODE:-gevent}" in
    gevent)
      WORKER_CLASS="geventwebsocket.gunicorn.workers.GeventWebSocketWorker"
      ;;
    eventlet)
      WORKER_CLASS="eventlet"
      ;;
    threading|gthread|thread)
      WORKER_CLASS="gthread"
      EXTRA_ARGS+=( --threads "${GUNI_THREADS:-8}" )
      ;;
    *)
      echo "[warn] Unknown ASYNC_MODE=${ASYNC_MODE}; defaulting to gevent"
      WORKER_CLASS="geventwebsocket.gunicorn.workers.GeventWebSocketWorker"
      ;;
  esac

  if [[ -f "$PID" ]] && ps -p "$(cat "$PID" 2>/dev/null)" >/dev/null 2>&1; then
    echo "Already running (PID $(cat "$PID"))."
    exit 0
  fi

  echo "Starting backend on ${BIND_HOST}:${PORT}"
  echo "Socket path: ${SOCKET_PATH:-/ws} | Workers: ${GUNI_WORKERS}"

  if [[ "${DEBUG_START:-0}" = "1" ]]; then
    "$GUNI" \
      -k "$WORKER_CLASS" \
      -w "$GUNI_WORKERS" \
      -b "${BIND_HOST}:${PORT}" \
      --timeout "$GUNI_TIMEOUT" \
      --graceful-timeout "$GUNI_GRACEFUL" \
      --keep-alive "$GUNI_KEEPALIVE" \
      --backlog "$GUNI_BACKLOG" \
      --access-logfile "-" \
      --error-logfile "-" \
      --preload \
      "${EXTRA_ARGS[@]}" \
      app:app
    return
  fi

  "$GUNI" \
    -k "$WORKER_CLASS" \
    -w "$GUNI_WORKERS" \
    -b "${BIND_HOST}:${PORT}" \
    --pid "$PID" \
    --access-logfile "$ACCESS_LOG" \
    --error-logfile "$ERROR_LOG" \
    --capture-output \
    --timeout "$GUNI_TIMEOUT" \
    --graceful-timeout "$GUNI_GRACEFUL" \
    --keep-alive "$GUNI_KEEPALIVE" \
    --backlog "$GUNI_BACKLOG" \
    --daemon \
    "${EXTRA_ARGS[@]}" \
    app:app

  for i in {1..20}; do
    if [[ -f "$PID" ]] && ps -p "$(cat "$PID" 2>/dev/null)" >/dev/null 2>&1; then
      echo "Started (PID $(cat "$PID")). Logs -> $ERROR_LOG"
      return
    fi
    sleep 0.5
  done

  echo "[!] Gunicorn did not create PID file. Recent error log:"
  tail -n 80 "$ERROR_LOG" || true
  exit 1
}

start_fg() { DEBUG_START=1 start; }

stop() {
  load_env
  [[ $SHOW_ENV_ONLY -eq 1 ]] && { echo_env; exit 0; }
  cd "$APP_DIR" || true
  local port="${PORT:-5000}"
  local pidfile="$PID"
  local killed=0

  echo "Stopping backend (port $port)..."

  if [[ -f "$pidfile" ]]; then
    local pid
    pid="$(cat "$pidfile" 2>/dev/null || true)"
    if [[ -n "$pid" && "$pid" =~ ^[0-9]+$ ]] && kill -0 "$pid" 2>/dev/null; then
      echo " - TERM pid from pidfile: $pid"
      kill -TERM "$pid" 2>/dev/null || true
      for i in {1..20}; do
        kill -0 "$pid" 2>/dev/null || { killed=1; break; }
        sleep 0.5
      done
      kill -KILL "$pid" 2>/dev/null || true
    else
      echo " - pidfile present but process not running"
    fi
    rm -f "$pidfile"
  else
    echo " - no pidfile; will search by port/process"
  fi

  mapfile -t pids_by_port < <(sudo ss -lptn "sport = :$port" \
    | awk -F'pid=' '/users:\(\(/{for(i=2;i<=NF;i++){split($i,a,/[),]/); if(a[1] ~ /^[0-9]+$/) print a[1]}}' \
    | sort -u)
  if ((${#pids_by_port[@]})); then
    echo " - TERM pids by port: ${pids_by_port[*]}"
    kill -TERM "${pids_by_port[@]}" 2>/dev/null || true
    sleep 1
    kill -KILL "${pids_by_port[@]}" 2>/dev/null || true
    killed=1
  fi

  mapfile -t pids_by_name < <(pgrep -f "gunicorn.*app:app" || true)
  if ((${#pids_by_name[@]})); then
    echo " - TERM pids by name: ${pids_by_name[*]}"
    kill -TERM "${pids_by_name[@]}" 2>/dev/null || true
    sleep 1
    kill -KILL "${pids_by_name[@]}" 2>/dev/null || true
    killed=1
  fi

  if sudo ss -lptn "sport = :$port" | grep -q ":$port"; then
    echo "[!] Port $port still has a listener:"
    sudo ss -lptn "sport = :$port" || true
    return 1
  fi

  if [[ $killed -eq 1 ]]; then
    echo "Stopped."
  else
    echo "Nothing to stop."
  fi
}

reload() {
  if [[ -f "$PID" ]]; then
    echo "Graceful reload (HUP) PID $(cat "$PID")"
    kill -HUP "$(cat "$PID")" || true
  else
    echo "No PID file. Starting instead."
    start
  fi
}

restart() { stop; start; }

status() {
  if [[ -f "$PID" ]] && ps -p "$(cat "$PID")" > /dev/null 2>&1; then
    echo "Running (PID $(cat "$PID"))."
  else
    echo "Not running."
  fi
}

logs() {
  ensure_logs
  echo "Tailing logs. Ctrl-C to exit."
  echo "  * Error:  $ERROR_LOG"
  echo "  * Access: $ACCESS_LOG"
  tail -n 200 -F "$ERROR_LOG" "$ACCESS_LOG"
}

port() {
  local p="${PORT:-$DEFAULT_PORT}"
  if [[ -z "${PORT:-}" && -f "$APP_DIR/.env" ]]; then
    p="$(grep -E '^PORT=' "$APP_DIR/.env" | tail -1 | cut -d= -f2- || echo "$DEFAULT_PORT")"
  fi
  echo "Listening on port $p:"
  sudo ss -lptn "sport = :$p" || true
}

case "${1:-}" in
  start) start ;;
  start-fg) start_fg ;;
  debug) start_fg ;;
  stop) stop ;;
  restart) restart ;;
  reload) reload ;;
  status) status ;;
  logs) logs ;;
  port) port ;;
  doctor) doctor ;;
  *) usage; exit 1 ;;
esac