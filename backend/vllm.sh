#!/usr/bin/env bash
set -euo pipefail

# =========================================================
# vllm.sh — start/stop vLLM OpenAI-compatible server
# =========================================================

# ---------- defaults (override via flags) ----------
MODEL="${MODEL:-meta-llama/Llama-3.2-3B-Instruct}"
HOST="${HOST:-127.0.0.1}"
PORT="${PORT:-8000}"
MAX_MODEL_LEN="${MAX_MODEL_LEN:-1536}"
MAX_NUM_SEQS="${MAX_NUM_SEQS:-12}"
GPU_MEM_UTIL="${GPU_MEM_UTIL:-0.80}"
SERVED_NAME="${SERVED_NAME:-}"
VENVDIR="${VENVDIR:-$HOME/vllm-venv}"
LOGFILE="${LOGFILE:-/var/log/vllm-qa.log}"
PIDFILE="${PIDFILE:-/tmp/vllm-api.pid}"
HF_TOKEN="${HF_TOKEN:-}"
HF_HOME="${HF_HOME:-}"
DAEMON=0
HEALTH_TIMEOUT="${HEALTH_TIMEOUT:-60}"
TEE=0                 # foreground + write logs to file
FOLLOW=0              # tail -f after daemon start
LOG_LINES="${LOG_LINES:-200}"

usage() {
  cat <<EOF
Usage: $0 <start|stop|restart|status|logs> [flags]

Flags (with defaults):
  --model ID|PATH            (${MODEL})
  --host HOST                (${HOST})
  --port N                   (${PORT})
  --max-model-len N          (${MAX_MODEL_LEN})
  --max-num-seqs N           (${MAX_NUM_SEQS})
  --gpu-mem-util F           (${GPU_MEM_UTIL})
  --served-model-name NAME   (none)
  --venv DIR                 (${VENVDIR})
  --log FILE                 (${LOGFILE})
  --pid FILE                 (${PIDFILE})
  --hf-token TOKEN           (empty)
  --hf-home DIR              (env HF_HOME or empty)
  --daemon                   (off)
  --health-timeout SECONDS   (${HEALTH_TIMEOUT})
  --tee                      (foreground only: also write to log with tee)
  --follow                   (daemon only: tail -f log after start)
  --log-lines N              (${LOG_LINES}) lines for "logs" subcommand

Examples:
  $0 start --daemon --model meta-llama/Llama-3.2-3B-Instruct
  $0 start --tee --host 0.0.0.0 --port 8000
  $0 logs --log-lines 500
  $0 stop --port 8000
EOF
}

cmd="${1:-}"; shift || true

# ---------- parse flags ----------
while [[ $# -gt 0 ]]; do
  case "$1" in
    --model) MODEL="$2"; shift 2 ;;
    --host) HOST="$2"; shift 2 ;;
    --port) PORT="$2"; shift 2 ;;
    --max-model-len) MAX_MODEL_LEN="$2"; shift 2 ;;
    --max-num-seqs) MAX_NUM_SEQS="$2"; shift 2 ;;
    --gpu-mem-util) GPU_MEM_UTIL="$2"; shift 2 ;;
    --served-model-name) SERVED_NAME="$2"; shift 2 ;;
    --venv) VENVDIR="$2"; shift 2 ;;
    --log) LOGFILE="$2"; shift 2 ;;
    --pid) PIDFILE="$2"; shift 2 ;;
    --hf-token) HF_TOKEN="$2"; shift 2 ;;
    --hf-home) HF_HOME="$2"; shift 2 ;;
    --daemon) DAEMON=1; shift ;;
    --health-timeout) HEALTH_TIMEOUT="$2"; shift 2 ;;
    --tee) TEE=1; shift ;;
    --follow) FOLLOW=1; shift ;;
    --log-lines) LOG_LINES="$2"; shift 2 ;;
    -h|--help) usage; exit 0 ;;
    *) echo "Unknown flag: $1"; usage; exit 1 ;;
  esac
done

PYBIN="$VENVDIR/bin/python"

require_cmd() {
  command -v "$1" >/dev/null 2>&1 || { echo "[!] Missing dependency: $1"; exit 1; }
}

health_check() {
  local url="http://${HOST}:${PORT}/v1/models"
  local end=$((SECONDS + HEALTH_TIMEOUT))
  while (( SECONDS < end )); do
    if curl -fsS "$url" >/dev/null 2>&1; then
      echo "[✓] Ready at $url"
      return 0
    fi
    sleep 2
  done
  echo "[!] Not ready after ${HEALTH_TIMEOUT}s: $url"
  return 1
}

stop_vllm() {
  echo "[*] Stopping vLLM on port ${PORT} …"

  if [[ -f "$PIDFILE" ]]; then
    pid="$(cat "$PIDFILE" 2>/dev/null || true)"
    if [[ -n "${pid:-}" ]] && ps -p "$pid" >/dev/null 2>&1; then
      echo "    Killing PID from pidfile: $pid"
      kill -9 "$pid" 2>/dev/null || true
    fi
    rm -f "$PIDFILE"
  fi

  pids="$(sudo lsof -t -iTCP:${PORT} -sTCP:LISTEN 2>/dev/null || true)"
  if [[ -n "${pids:-}" ]]; then
    echo "    Killing port listeners: $pids"
    sudo kill -9 $pids || true
  fi

  for pat in \
    "vllm.entrypoints.openai.api_server" \
    "python.*vllm.entrypoints.openai.api_server"
  do
    pids=$(pgrep -f "$pat")
    echo "Pattern: $pat, PIDs: $pids"
    # Optionally filter out $$ (your shell's PID)
    safe_pids=$(echo "$pids" | grep -v "^$$$")
    if [[ -n "$safe_pids" ]]; then
      sudo kill -9 $safe_pids
    fi
  done

  docker rm -f vllm-qa 2>/dev/null || true

  if command -v nvidia-smi >/dev/null 2>&1; then
    gpupids="$(nvidia-smi --query-compute-apps=pid --format=csv,noheader 2>/dev/null | tr -d ' ' || true)"
    if [[ -n "${gpupids:-}" ]]; then
      echo "    Killing GPU PIDs: $gpupids"
      sudo kill -9 $gpupids || true
    fi
  fi

  echo "[✓] Stopped."
}

start_vllm() {
  echo "[*] Starting vLLM …"
  require_cmd curl
  [[ -x "$PYBIN" ]] || { echo "[!] venv not found at $VENVDIR (expected $PYBIN)"; exit 1; }

  [[ -n "$HF_TOKEN" ]] && export HF_TOKEN="$HF_TOKEN"
  [[ -n "$HF_HOME"  ]] && export HF_HOME="$HF_HOME"
  export HF_HUB_ENABLE_HF_TRANSFER=1

  cmd=( "$PYBIN" -m vllm.entrypoints.openai.api_server
        --model "$MODEL"
        --host "$HOST" --port "$PORT"
        --max-model-len "$MAX_MODEL_LEN"
        --max-num-seqs "$MAX_NUM_SEQS"
        --gpu-memory-utilization "$GPU_MEM_UTIL"
        --dtype auto
        --enforce-eager )

  [[ -n "$SERVED_NAME" ]] && cmd+=( --served-model-name "$SERVED_NAME" )

  echo -n "[*] Launch: "; printf '%q ' "${cmd[@]}"; echo

  if (( DAEMON )); then
    sudo mkdir -p "$(dirname "$LOGFILE")" >/dev/null 2>&1 || true
    nohup "${cmd[@]}" >>"$LOGFILE" 2>&1 &
    echo $! > "$PIDFILE"
    echo "[*] PID $(cat "$PIDFILE"), logs -> $LOGFILE"
    health_check || true
    if (( FOLLOW )); then
      echo "[*] Following logs (Ctrl-C to stop following): $LOGFILE"
      tail -n "$LOG_LINES" -F "$LOGFILE"
    fi
  else
    if (( TEE )); then
      sudo mkdir -p "$(dirname "$LOGFILE")" >/dev/null 2>&1 || true
      echo "[*] Foreground with tee -> $LOGFILE"
      # line-buffer stdout/err so tee is live
      stdbuf -oL -eL "${cmd[@]}" 2>&1 | tee -a "$LOGFILE"
    else
      # plain foreground
      exec "${cmd[@]}"
    fi
  fi
}

status_vllm() {
  echo "=== vLLM status (port ${PORT}) ==="
  if [[ -f "$PIDFILE" ]]; then
    pid="$(cat "$PIDFILE" 2>/dev/null || true)"
    if [[ -n "${pid:-}" ]]; then
      echo "PID file: $PIDFILE -> $pid"
      ps -o pid,cmd -p "$pid" || true
    fi
  fi
  echo "-- listeners --"
  sudo lsof -i :${PORT} || true
  if command -v nvidia-smi >/dev/null 2>&1; then
    echo "-- GPU --"
    nvidia-smi || true
  fi
}

logs_vllm() {
  sudo mkdir -p "$(dirname "$LOGFILE")" >/dev/null 2>&1 || true
  touch "$LOGFILE"
  echo "[*] Tailing $LOGFILE (last ${LOG_LINES} lines). Ctrl-C to exit."
  tail -n "$LOG_LINES" -F "$LOGFILE"
}

case "${cmd:-}" in
  start)   start_vllm ;;
  stop)    stop_vllm ;;
  restart) stop_vllm; start_vllm ;;
  status)  status_vllm ;;
  logs)    logs_vllm ;;
  *) usage; exit 1 ;;
esac