#!/usr/bin/env bash
set -euo pipefail

# ============================================================
# vllm_setup.sh  — install & run vLLM (OpenAI-compatible API)
# Works well on Amazon Linux 2023 Deep Learning AMI.
#
# Examples:
#   ./vllm_setup.sh \
#     --model meta-llama/Llama-3.2-3B-Instruct \
#     --served-model-name gwrg-llama3.2-3b \
#     --host 0.0.0.0 --port 8000 \
#     --start-now
#
#   ./vllm_setup.sh --restart
#   ./vllm_setup.sh --no-service --run-now \
#     --model TinyLlama/TinyLlama-1.1B-Chat-v1.0 --host 0.0.0.0 --port 8000
# ============================================================

# ---------- defaults (override with flags) ----------
MODEL="${MODEL:-TinyLlama/TinyLlama-1.1B-Chat-v1.0}"  # open model for smoke tests
SERVED_NAME="${SERVED_NAME:-}"         # optional served alias
HOST="${HOST:-0.0.0.0}"
PORT="${PORT:-8000}"
GPU_MEM_UTIL="${GPU_MEM_UTIL:-0.80}"
MAX_MODEL_LEN="${MAX_MODEL_LEN:-1536}"
MAX_NUM_SEQS="${MAX_NUM_SEQS:-12}"
VENV_DIR="${VENV_DIR:-$HOME/vllm-venv}"
PYTHON_BIN="${PYTHON_BIN:-}"           # if empty: auto-detect (prefers python3.11)
CACHE_DIR="${CACHE_DIR:-/opt/hf-cache}"
ENV_FILE="${ENV_FILE:-/etc/vllm.env}"  # holds HF_TOKEN, HF_HOME, etc.
SERVICE_NAME="${SERVICE_NAME:-vllm-qa}"
USER_NAME="${USER_NAME:-$USER}"
GROUP_NAME="${GROUP_NAME:-$USER}"
VLLM_VERSION="${VLLM_VERSION:-0.6.2}"  # override with --vllm-version
GUIDED_BACKEND="${GUIDED_BACKEND:-none}"  # none|lm-format-enforcer|outlines
START_NOW=0
RESTART=0
NO_SERVICE=0
RUN_NOW=0
HEALTH_TIMEOUT="${HEALTH_TIMEOUT:-120}"  # seconds

usage() {
  cat <<EOF
Usage: $0 [flags]

Main flags:
  --model ID|PATH            HF repo or local path (default: ${MODEL})
  --served-model-name NAME   Optional served alias
  --host HOST                (default: ${HOST})
  --port N                   (default: ${PORT})
  --gpu-mem-util F           (default: ${GPU_MEM_UTIL})
  --max-model-len N          (default: ${MAX_MODEL_LEN})
  --max-num-seqs N           (default: ${MAX_NUM_SEQS})
  --guided-backend NAME      Guided decoding backend:
                             none|lm-format-enforcer|outlines (default: ${GUIDED_BACKEND})

Install/runtime flags:
  --venv DIR                 (default: ${VENV_DIR})
  --python /path/python      Use specific python for venv (default: auto)
  --cache-dir DIR            (default: ${CACHE_DIR})
  --env-file PATH            (default: ${ENV_FILE})
  --service-name NAME        (default: ${SERVICE_NAME})
  --service-user NAME        (default: ${USER_NAME})
  --service-group NAME       (default: ${GROUP_NAME})
  --vllm-version VER         (default: ${VLLM_VERSION})
  --start-now                Start the systemd service after creating/updating
  --restart                  Reload systemd and restart the service
  --no-service               Do NOT create/update systemd unit
  --run-now                  (with --no-service) run server in foreground
  --health-timeout SEC       (default: ${HEALTH_TIMEOUT})

Examples:
  $0 --model meta-llama/Llama-3.2-3B-Instruct --served-model-name gwrg-llama3.2-3b --start-now
  $0 --guided-backend lm-format-enforcer --start-now
  $0 --guided-backend outlines --start-now
  $0 --restart
  $0 --no-service --run-now --model Qwen/Qwen2.5-0.5B-Instruct --host 0.0.0.0 --port 8000
EOF
}

# ---------- parse flags ----------
while [[ $# -gt 0 ]]; do
  case "$1" in
    --model) MODEL="$2"; shift 2 ;;
    --served-model-name) SERVED_NAME="$2"; shift 2 ;;
    --host) HOST="$2"; shift 2 ;;
    --port) PORT="$2"; shift 2 ;;
    --gpu-mem-util) GPU_MEM_UTIL="$2"; shift 2 ;;
    --max-model-len) MAX_MODEL_LEN="$2"; shift 2 ;;
    --max-num-seqs) MAX_NUM_SEQS="$2"; shift 2 ;;
    --venv) VENV_DIR="$2"; shift 2 ;;
    --python) PYTHON_BIN="$2"; shift 2 ;;
    --cache-dir) CACHE_DIR="$2"; shift 2 ;;
    --env-file) ENV_FILE="$2"; shift 2 ;;
    --service-name) SERVICE_NAME="$2"; shift 2 ;;
    --service-user) USER_NAME="$2"; shift 2 ;;
    --service-group) GROUP_NAME="$2"; shift 2 ;;
    --vllm-version) VLLM_VERSION="$2"; shift 2 ;;
    --guided-backend) GUIDED_BACKEND="$2"; shift 2 ;;
    --start-now) START_NOW=1; shift ;;
    --restart) RESTART=1; shift ;;
    --no-service) NO_SERVICE=1; shift ;;
    --run-now) RUN_NOW=1; shift ;;
    --health-timeout) HEALTH_TIMEOUT="$2"; shift 2 ;;
    -h|--help) usage; exit 0 ;;
    *) echo "Unknown flag: $1"; usage; exit 1 ;;
  esac
done

# ---------- helpers ----------
need() { command -v "$1" >/dev/null 2>&1 || { echo "[!] Missing: $1"; exit 1; }; }

health_check() {
  local url="http://127.0.0.1:${PORT}/v1/models"
  local end=$((SECONDS + HEALTH_TIMEOUT))
  echo "[*] Waiting for health at ${url} ..."
  while (( SECONDS < end )); do
    if curl -fsS "$url" >/dev/null 2>&1; then
      echo "[✓] vLLM READY at ${url}"
      return 0
    fi
    sleep 2
  done
  echo "[!] vLLM not ready after ${HEALTH_TIMEOUT}s (${url})"
  return 1
}

# ---------- system prep ----------
echo "[*] Ensuring base tools ..."
sudo dnf -y install python3 python3-pip git jq >/dev/null

if [[ -z "${PYTHON_BIN}" ]]; then
  if command -v python3.11 >/dev/null 2>&1; then
    PYTHON_BIN="$(command -v python3.11)"
  else
    PYTHON_BIN="$(command -v python3)"
  fi
fi
echo "[*] Using python: ${PYTHON_BIN}"

# ---------- venv + vLLM install ----------
if [[ ! -d "${VENV_DIR}" ]]; then
  echo "[*] Creating venv at ${VENV_DIR} ..."
  "${PYTHON_BIN}" -m venv "${VENV_DIR}"
fi
# shellcheck disable=SC1090
source "${VENV_DIR}/bin/activate"
python -m pip install --upgrade pip wheel setuptools >/dev/null

echo "[*] Installing hf_transfer for fast Hugging Face downloads ..."
pip install "huggingface_hub>=0.23" hf_transfer

echo "[*] Installing vllm==${VLLM_VERSION} (this can take a while) ..."
pip install "vllm==${VLLM_VERSION}" >/dev/null

# ---------- guided-decoding dependencies ----------
verify_python_import() {
  local mod="$1"
  "${VENV_DIR}/bin/python" - <<PY
try:
    __import__("${mod}")
    print("[✓] python import ok:", "${mod}")
except Exception as e:
    print("[!] python import failed for ${mod}:", e)
    raise
PY
}

case "${GUIDED_BACKEND}" in
  "none")
    echo "[*] Guided decoding: disabled (no extra deps)."
    ;;
  "lm-format-enforcer")
    echo "[*] Guided decoding: lm-format-enforcer — installing pinned deps..."
    # Pins that behave well with vLLM 0.6.x + LME
    pip install -U \
      "lm-format-enforcer==0.10.6" \
      "transformers[torch]==4.45.2" \
      "tokenizers==0.20.1"
    # Verify the exact import path LME uses at runtime
    "${VENV_DIR}/bin/python" - <<'PY'
from lmformatenforcer.integrations.transformers import build_token_enforcer_tokenizer_data  # noqa: F401
import transformers, platform
print(f"[✓] LME+transformers OK: transformers={transformers.__version__} python={platform.python_version()}")
PY
    ;;
  "outlines")
    echo "[*] Guided decoding: outlines — pinning to vLLM 0.6.x-compatible stack..."
    # vLLM 0.6.x expects outlines < 0.1
    pip install "outlines==0.0.46" "pyairports==0.0.1"
    verify_python_import outlines
    # sanity import of the legacy types module
    "${VENV_DIR}/bin/python" - <<'PY'
import importlib
importlib.import_module("outlines.types.airports")
print("[✓] outlines legacy types OK")
PY
    ;;
  *)
    echo "[!] Unknown guided backend '${GUIDED_BACKEND}'. Using 'none'."
    GUIDED_BACKEND="none"
    ;;
esac


# ---------- cache directory ----------
echo "[*] Preparing cache at ${CACHE_DIR} ..."
sudo mkdir -p "${CACHE_DIR}"
sudo chown -R "${USER_NAME}:${GROUP_NAME}" "${CACHE_DIR}"

# ---------- environment file for the service ----------
if [[ ! -f "${ENV_FILE}" ]]; then
  echo "[*] Creating env file at ${ENV_FILE} ..."
  sudo bash -c "cat > ${ENV_FILE}" <<EOF
# Add your Hugging Face token(s) here if the model is gated:
# HF_TOKEN=hf_********************************
# HUGGING_FACE_HUB_TOKEN=hf_********************************

# Where to cache models:
HF_HOME=${CACHE_DIR}

# Faster downloads (uses hf_transfer if available)
HF_HUB_ENABLE_HF_TRANSFER=1
EOF
  sudo chown root:root "${ENV_FILE}"
  sudo chmod 600 "${ENV_FILE}"
else
  echo "[*] Using existing env file: ${ENV_FILE}"
fi

# ---------- verify hf_transfer availability; fallback if missing ----------
if ! "${VENV_DIR}/bin/python" -c 'import hf_transfer' >/dev/null 2>&1; then
  echo "[!] hf_transfer not importable; disabling HF_HUB_ENABLE_HF_TRANSFER to avoid startup errors."
  if grep -q '^HF_HUB_ENABLE_HF_TRANSFER=1' "${ENV_FILE}"; then
    sudo sed -i 's/^HF_HUB_ENABLE_HF_TRANSFER=1/HF_HUB_ENABLE_HF_TRANSFER=0/' "${ENV_FILE}"
  else
    echo "HF_HUB_ENABLE_HF_TRANSFER=0" | sudo tee -a "${ENV_FILE}" >/dev/null
  fi
else
  echo "[✓] hf_transfer available; fast downloads enabled."
fi

# ---------- build the vLLM command ----------
CMD=( "${VENV_DIR}/bin/python" -m vllm.entrypoints.openai.api_server
      --model "${MODEL}"
      --host "${HOST}" --port "${PORT}"
      --max-model-len "${MAX_MODEL_LEN}"
      --max-num-seqs "${MAX_NUM_SEQS}"
      --gpu-memory-utilization "${GPU_MEM_UTIL}"
      --dtype auto
      --enforce-eager )

# Only add guided-decoding flag if not "none"
if [[ "${GUIDED_BACKEND}" != "none" ]]; then
  CMD+=( --guided-decoding-backend "${GUIDED_BACKEND}" )
fi

[[ -n "${SERVED_NAME}" ]] && CMD+=( --served-model-name "${SERVED_NAME}" )

echo -n "[*] Exec command: "; printf '%q ' "${CMD[@]}"; echo

# ---------- systemd unit (unless --no-service) ----------
if (( NO_SERVICE == 0 )); then
  UNIT_PATH="/etc/systemd/system/${SERVICE_NAME}.service"
  echo "[*] Writing systemd unit: ${UNIT_PATH}"
  sudo bash -c "cat > ${UNIT_PATH}" <<EOF
[Unit]
Description=vLLM (OpenAI-compatible) API
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=${USER_NAME}
Group=${GROUP_NAME}
EnvironmentFile=${ENV_FILE}
WorkingDirectory=${HOME}

# Kill any stale vLLM API process (non-fatal if none)
ExecStartPre=/usr/bin/bash -lc 'pkill -f "vllm\.entrypoints\.openai\.api_server" || true'

# Fail fast if the port is already taken (change port if you override --port)
ExecStartPre=/usr/bin/bash -lc '! ss -ltn "( sport = :${PORT} )" | grep -q LISTEN'

# Launch vLLM
ExecStart=$(printf '%q ' "${CMD[@]}")

# Resilience + predictable logs
Restart=always
RestartSec=5
TimeoutStartSec=600
OOMScoreAdjust=-500
LimitNOFILE=65535
Environment=PYTHONUNBUFFERED=1
StandardOutput=journal
StandardError=journal

# Light hardening
NoNewPrivileges=yes
PrivateTmp=yes
ProtectSystem=full
ProtectHome=read-only

[Install]
WantedBy=multi-user.target
EOF

  echo "[*] Enabling service ..."
  sudo systemctl daemon-reload
  sudo systemctl enable "${SERVICE_NAME}"

  if (( START_NOW )); then
    echo "[*] Starting service ${SERVICE_NAME} ..."
    sudo systemctl restart "${SERVICE_NAME}"
    sleep 2
    sudo systemctl --no-pager -l status "${SERVICE_NAME}" || true
    health_check || true
  fi

  if (( RESTART )); then
    echo "[*] Restarting service ${SERVICE_NAME} ..."
    sudo systemctl daemon-reload
    sudo systemctl restart "${SERVICE_NAME}"
    sleep 2
    sudo systemctl --no-pager -l status "${SERVICE_NAME}" || true
    health_check || true
  fi
else
  echo "[*] --no-service set: not creating/updating systemd unit."
  if (( RUN_NOW )); then
    echo "[*] Running in foreground..."
    echo "    (Press Ctrl-C to stop)"
    echo
    exec "${CMD[@]}"
  else
    echo "[i] To run manually now:"
    echo "    $(printf '%q ' "${CMD[@]}")"
  fi
fi

echo
echo "=============================================================="
echo " Done."
echo
echo " If model is GATED, edit ${ENV_FILE} and add your HF token(s):"
echo "   sudo sh -c 'echo HF_TOKEN=hf_******************************** >> ${ENV_FILE}'"
echo "   sudo sh -c 'echo HUGGING_FACE_HUB_TOKEN=hf_**************** >> ${ENV_FILE}'"
echo "   sudo systemctl restart ${SERVICE_NAME}"
echo
echo " Test locally on the AI box:"
echo "   curl -s http://${HOST}:${PORT}/v1/models | jq ."
echo
if (( NO_SERVICE == 0 )); then
  echo " Logs:"
  echo "   journalctl -u ${SERVICE_NAME} -f"
fi
echo
echo " Backend integration hints:"
echo "   QA_BASE_URL=http://<VLLM_PRIVATE_IP>:${PORT}"
echo "   QA_MODEL=${SERVED_NAME:-${MODEL}}"
echo "   QA_API_KEY=dummy"
echo "=============================================================="