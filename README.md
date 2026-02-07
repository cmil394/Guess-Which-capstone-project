# GuessWhich

## Table of Contents

- [Overview](#overview)
- [Deployed Build](#deployed-build)
- [Tech Stack](#tech-stack)
- [Firebase Projects](#firebase-projects)
- [Development Environment](#development-environment)
- [Production Environment](#production-environment)
- [Usage Example](#usage-example)
- [Future Plans](#future-plans)
- [Acknowledgements](#acknowledgements)

## Overview

**GuessWhich** is a real‑time educational game inspired by the classic “Guess Who?” format, tailored for **research education**. Players ask strategic questions to identify academic concepts (paradigms, methodologies, key theories), eliminating options and racing to the answer.

The platform features:

- **Real-time gameplay** powered by WebSockets
- **AI-assisted moderation** for fair and context-aware responses
- **Scalable cloud hosting** to support classrooms, workshops, and academic events

**Project Management Tool:** [GitHub Projects — GuessWhich](https://github.com/orgs/uoa-compsci399-s2-2025/projects/28/views/2)

## Deployed Build

| Component                 | URL                            |
| ------------------------- | ------------------------------ |
| **Frontend (Production)** | https://app.gwresearchgame.xyz |
| **Backend API**           | https://api.gwresearchgame.xyz |

---

## Tech Stack

### **Overview**

| Layer                | Technologies                                                                                                                                                     |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Frontend**         | React (19.x) + TypeScript (5.8) + Vite (7.x), Tailwind CSS + Bootstrap (5.3), Framer Motion, Lucide-React icons, Socket.IO Client (4.8), Firebase Web SDK (12.x) |
| **Backend**          | Python 3.11 / 3.12 (Flask + Flask-SocketIO + Gunicorn + gevent + Redis + eventlet), Firebase Admin SDK, google-cloud-firestore                                   |
| **Database & Auth**  | Google Firebase (Auth, Firestore NoSQL Database)                                                                                                                 |
| **AI Moderation**    | vLLM (OpenAI-compatible API) + DeBERTa-v3 NLI model (Hugging Face Transformers + PyTorch)                                                                        |
| **Infrastructure**   | AWS EC2 (Amazon Linux 2023), Nginx + Let’s Encrypt TLS, AWS Amplify + CloudFront CDN (for frontend)                                                              |
| **DevOps & Tooling** | Bash setup scripts (`host_setup.sh`, `vllm_setup.sh`, `run_dev.bat`), `.env`-based configuration, ESLint + TypeScript-ESLint + Vite build pipeline               |

---

### **Frontend**

- **Frameworks & Core Libraries:**
  React (19.x), React-DOM (19.x), TypeScript (5.8), Vite (7.x)
  → Enables a fast, modular single-page app with async components and hot-module reloading.
- **UI & Styling:**
  Bootstrap (5.3), Tailwind CSS (3.x), Framer Motion (12.x), Lucide-React
  → Combines Bootstrap’s layout utilities with Tailwind’s utility-first design; Framer Motion powers smooth page transitions and micro-interactions.
- **Realtime & Data:**
  Firebase Web SDK (12.x), React Firebase Hooks (5.x), Socket.IO Client (4.8)
  → Handles authentication, Firestore queries, and live gameplay state updates.
- **Routing & Networking:**
  React Router DOM (7.x), Axios (1.11)
  → Provides declarative routing, data loaders, and centralized REST/HTTP requests via `lib/http.ts`.

---

### **Backend**

- **Core Stack:**
  Python 3.11 / 3.12, Flask (3.1), Flask-SocketIO (5.5)
  → Powers REST endpoints and WebSocket gameplay channels.
- **Concurrency & Deployment:**
  Gunicorn (21.2), gevent (24.2), eventlet (0.36), Redis (5.0)
  → Handles asynchronous workloads, pub/sub events, and scalable deployment behind Nginx.
- **Realtime Processing:**
  Integrated Socket.IO namespace for gameplay and lobby synchronization.

---

### **Database & Authentication**

- **Firebase Firestore** for scalable document storage (player profiles, sessions, lobbies).
- **Firebase Authentication** for secure sign-in (Email/Password + Google OAuth).
- **Firebase Admin SDK** and `google-cloud-firestore` for backend server operations.

---

### **AI Moderation**

- **vLLM (OpenAI-compatible API)** — deployed on GPU EC2 instance.
- **DeBERTa-v3 NLI model** (Transformers 4.57 + Torch 2.8)
  → Evaluates player questions using natural-language inference to ensure fairness.
- **Micro-batching & Concurrency:** Custom batching system built for low-latency moderation.

---

### **Infrastructure & Hosting**

- **AWS EC2 (Amazon Linux 2023)** — hosts backend and vLLM service.
- **Nginx + Let’s Encrypt TLS** — provides secure HTTPS reverse proxy and WebSocket forwarding.
- **AWS Amplify + CloudFront CDN** — globally serves static frontend build for minimal latency.

---

### **DevOps & Tooling**

- **Automation Scripts:**
  `host_setup.sh`, `vllm_setup.sh`, and `run_dev.bat` — automate environment setup and service startup.
- **Configuration:**
  `.env`-based variables for API keys, model endpoints, and deployment flags.
- **Quality & Build Tools:**
  ESLint 9 + typescript-eslint 8, PostCSS 8, Autoprefixer 10 → consistent linting and cross-browser styling.

---

### **Summary**

We chose a **modern React + Flask + Firebase stack** to balance speed, scalability, and developer ergonomics.

- **React + Socket.IO** ensures instant updates between players.
- **Firebase** secures user data and simplifies real-time persistence.
- **vLLM + NLI** adds AI-based fairness moderation.
- **AWS EC2 + Amplify** provides reliable and global deployment.
- **Vite + TypeScript + ESLint** guarantee long-term maintainability.
- **Tailwind + Framer Motion** create a responsive and polished experience.

---

## Firebase Projects

Create **two Firebase projects**:

| Environment | Example Project ID |
| ----------- | ------------------ |
| Development | guesswhich-dev     |
| Production  | guesswhich-prod    |

In the **Firebase Console**:

1. Go to **Project settings** → **General** → **Your apps** → **Web app**.
2. Copy the **SDK config** values (apiKey, authDomain, projectId, appId, etc.).
3. Paste these values into the **frontend environment files** as described below.
4. Navigate to **Authentication** → **Settings** → **Authorized Domains** → **Add Domain**.
5. Enter your domain name (e.g., `app.gwresearchgame.xyz`) and click **Add**.

> For greater flexibility with account creation and fewer restrictions on email verification, consider upgrading to the Firebase Blaze plan.

---

## Development Environment

### 1. **Clone the repository**

```bash
 git clone <repo_url>
 cd capstone-project-s2-2025-team-50
```

### 2. **Run setup**

**Double-click** `setup.bat` or run the following command on:

```powershell
./setup.bat
```

This script will:

- Create and activate a Python virtual environment (backend/venv)
- Upgrade pip and install pip‑tools
- Compile requirements‑windows.txt if needed and install deps
- Verify Node.js and npm; install frontend deps
- Scaffold React + TypeScript (if missing)
- Install common frontend libraries:

```
  bootstrap, tailwindcss, postcss, autoprefixer
  lucide-react, framer-motion, react-router-dom
  socket.io-client@^4, firebase, react-firebase-hooks, axios
```

- Create a default frontend/.env.local with:

  VITE_API_URL=http://localhost:5000

- Install the Firebase CLI globally (firebase-tools)

### 3. **Add Frontend Environment Files**

**Development** — create `frontend/.env.local` with your **guesswhich-dev** values:

    VITE_API_URL=http://localhost:5000
    VITE_FIREBASE_API_KEY=...
    VITE_FIREBASE_AUTH_DOMAIN=guesswhich-dev.firebaseapp.com
    VITE_FIREBASE_PROJECT_ID=guesswhich-dev
    VITE_FIREBASE_APP_ID=1:...:web:...
    VITE_FIREBASE_MEASUREMENT_ID=G-...
    VITE_FIREBASE_STORAGE_BUCKET=guesswhich-dev.appspot.com
    VITE_USE_EMULATORS=0

**Production** — create `frontend/.env.production` with **guesswhich-prod** values:

    VITE_API_URL=https://api.gwresearchgame.xyz
    VITE_FIREBASE_API_KEY=...
    VITE_FIREBASE_AUTH_DOMAIN=guesswhich-prod.firebaseapp.com
    VITE_FIREBASE_PROJECT_ID=guesswhich-prod
    VITE_FIREBASE_APP_ID=1:...:web:...
    VITE_FIREBASE_MEASUREMENT_ID=G-...
    VITE_FIREBASE_STORAGE_BUCKET=guesswhich-prod.appspot.com
    VITE_USE_EMULATORS=0

### 4. **Add Backend Firebase Credentials (Service Account)**

- Firebase Console → **Project settings** → **Service accounts**
- **Generate new private key** (for guesswhich-dev)
- Save as `backend/service-account.json` (already .gitignored)

### 5. **SSH Tunnel to vLLM (Windows via PuTTY)**

> This step assumes that vLLM has already been setup. If not, complete **C) vLLM — GPU Model Server (OpenAI‑Compatible API)** and return to this step.

Create a local tunnel so your laptop can call the private vLLM on EC2 box.

**Create and save a PuTTY session**

- Session → Host Name: `ec2-user@<EC2_PUBLIC_IP>`; Port: 22; Type: SSH
- Connection → Data: Auto‑login username = `ec2-user`
- Connection → SSH → Auth → Credentials: select your `.ppk` key
- Back to Session → save as `vllm-ec2`

**Add a local port forward**

- Connection → SSH → Tunnels
- Source port: 8000
- Destination: 127.0.0.1:8000
- Type: Local → **Add**
- Save the session again, then **Open** it and keep it running

**Verify from Windows**

    curl -s http://127.0.0.1:8000/v1/models

You should see the served model (e.g., `llama3.2-3b`).

**Point the backend at the tunnel**

    MOD_QA_PROVIDER=openai_compatible
    MOD_QA_MODEL=llama3.2-3b
    MOD_QA_BASE_URL=http://127.0.0.1:8000/v1
    MOD_QA_API_KEY=

> Keep the PuTTY window open while testing; it maintains the tunnel.

### 6. **Running Locally**

**One‑shot (recommended)**

    :: real dev project
    .\run_dev.bat

    :: with Firebase emulators (Auth + Firestore + Emulator UI on 4000)
    .\run_dev.bat --emu

    :: backend only
    .\run_dev.bat --back

**Manual start**

    # Backend
    cd backend
    venv\Scripts\activate
    python app.py  # http://localhost:5000/

    # Frontend
    cd frontend
    npm run dev    # http://localhost:5173/

---

## Production Environment

Deploy **GuessWhich** to production using three coordinated components:

- **Backend:** Hosted on **AWS EC2** — Flask + Socket.IO served via **Gunicorn** behind **Nginx** with **Let’s Encrypt** for TLS
- **Frontend:** Deployed through **AWS Amplify** — React + Vite build with a **custom domain**
- **vLLM Service:** Runs on a dedicated **AWS EC2 GPU instance** exposing an **OpenAI‑compatible API**

> **Decoupled architecture:**
>
> - EC2 handles API and real‑time gameplay traffic
> - Amplify serves the static frontend globally via CloudFront CDN
> - vLLM powers QA‑based moderation privately over a secure tunnel (dev) or internal network (prod)

### A) Backend — EC2 + Nginx + TLS

---

### Prerequisites

| Resource                     | Details                                                                                   |
| ---------------------------- | ----------------------------------------------------------------------------------------- |
| **Recommended AMI**          | Deep Learning OSS Nvidia Driver AMI (PyTorch 2.8, Amazon Linux 2023, x86_64)              |
| **EC2 Instance**             | g4dn.xlarge (GPU T4). For CPU‑only workloads, t3.medium+ works.                           |
| **Elastic IP**               | Required for persistent DNS mapping.                                                      |
| **Security Group (Inbound)** | Open ports: 22/TCP (SSH), 80/TCP (HTTP), 443/TCP (HTTPS), 5000/TCP (API), 8000/TCP (vLLM) |
| **Domain (DNS)**             | Point an A record (e.g., `api.gwresearchgame.xyz`) to your Elastic IP.                    |
| **Repository Access**        | `uoa-compsci399-s2-2025/capstone-project-s2-2025-team-50`                                 |
| **Firebase Service Account** | Production key JSON (downloaded from Firebase Console, see above).                        |

> If you already have a `.ppk` (PuTTY) or `.pem` key, attach it when launching the instance.  
> Otherwise, AWS will prompt you to create and download a new key pair during setup. Keep this file safe as it cannot be retrieved later.

---

### 1) Launch & Connect

**If using a PEM key (Linux/macOS):**

    ssh -i ~/your-key.pem ec2-user@<ELASTIC_IP>

**If using PuTTY (Windows):**

1. If you only have a `.pem` file, convert it to `.ppk` using PuTTYgen
   - PuTTYgen → Load your `.pem` → Save private key → choose a `.ppk` name
2. PuTTY → Session
   - Host: `ec2-user@<ELASTIC_IP>`
   - Port: 22
   - Connection type: SSH
3. Connection → SSH → Auth → Credentials → select your `.ppk` key
4. Save session (e.g., `guesswhich-ec2`) → **Open**
5. login as: `ec2-user`

---

### 2) Configure Git SSH and Clone

Generate a key and add to GitHub (Settings → SSH and GPG Keys).

    ssh-keygen -t ed25519 -C "ec2-<hostname>-github" -f ~/.ssh/github_ed25519 -N ""
    eval "$(ssh-agent -s)"
    ssh-add ~/.ssh/github_ed25519
    ssh-keyscan github.com >> ~/.ssh/known_hosts
    cat ~/.ssh/github_ed25519.pub

Configure SSH and clone the repo:

    cat <<'CFG' >> ~/.ssh/config
    Host github.com
      User git
      IdentityFile ~/.ssh/github_ed25519
      IdentitiesOnly yes
    CFG
    chmod 600 ~/.ssh/config

    sudo mkdir -p /opt/apps && cd /opt/apps
    git clone git@github.com:uoa-compsci399-s2-2025/capstone-project-s2-2025-team-50.git

---

### 3) Backend Setup using host_setup.sh

Example command to prepare the backend host:

    cd ~/capstone-project-s2-2025-team-50/backend
    chmod +x host_setup.sh host.sh

    ./host_setup.sh \
      --project-id guesswhich-prod \
      --origins "http://localhost:5173,https://app.gwresearchgame.xyz" \
      --port 5000 \
      --compile-lock true

**What this does**

- Creates or refreshes a Python virtual environment
- Compiles requirements‑linux.txt from requirements.in using pip‑tools and installs deps
- Writes or updates `.env` (backs up old versions), using `.env.example` or a minimal default
- Copies the Firebase service account file to `backend/service-account.json`
- Pins versions of pip, pip‑tools, and click for consistent builds
- Performs sanity checks (versions, lock‑file validation, import tests)

**Common flags**

- `--project-id <id>` (e.g., guesswhich-prod)
- `--origins <csv>` (CORS)
- `--port <number>` (default 5000)
- `--service-account <path>`
- `--no-install` (skip venv/deps)
- `--install-redis` and `--set-redis-url {auto|true|false}`
- `--lock-file <path>` and `--compile-lock {auto|true|false}`
- `--python-version <x.y>` and `--python-bin <path>`
- `--pip-version <spec>`, `--pip-tools <spec>`, `--click-version <spec>`
- `--env-reset` (force overwrite `.env` from example)

**Typical usage (prod):**

    ./host_setup.sh --project-id guesswhich-prod --origins "https://app.gwresearchgame.xyz"

---

### 4) Add Firebase Service Account

From Windows (PuTTY PSCP example):

    "C:\Program Files\PuTTY\pscp.exe" -i "path\to\key\<key>.ppk" ^
      "C:\Users\<user>\Downloads\service-account.json" ^
      ec2-user@<ELASTIC_IP>:/home/ec2-user/

On EC2:

    mv ~/service-account.json ~/capstone-project-s2-2025-team-50/backend/
    chmod 600 ~/capstone-project-s2-2025-team-50/backend/service-account.json

Update `.env` (examples):

    FIREBASE_PROJECT_ID=guesswhich-prod
    GOOGLE_APPLICATION_CREDENTIALS=./service-account.json
    ALLOWED_ORIGINS=http://localhost:5173,https://app.gwresearchgame.xyz
    PORT=5000

---

### 5) Install Nginx + Let’s Encrypt (Certbot)

    sudo dnf -y install nginx certbot python3-certbot-nginx
    sudo systemctl enable --now nginx
    sudo mkdir -p /usr/share/nginx/html/.well-known/acme-challenge

Temporary HTTP vhost for ACME challenge:

    sudo tee /etc/nginx/conf.d/api-http.conf >/dev/null <<'EOF'
    server {
      listen 80;
      server_name api.gwresearchgame.xyz;
      location /.well-known/acme-challenge/ { root /usr/share/nginx/html; }
      location / { return 200 'ok'; add_header Content-Type text/plain; }
    }
    EOF
    sudo nginx -t && sudo systemctl reload nginx

Issue the certificate:

    sudo certbot certonly --webroot -w /usr/share/nginx/html \
      -d api.gwresearchgame.xyz \
      -m <YOUR_EMAIL> --agree-tos -n

Final HTTPS reverse proxy (WebSocket‑safe):

    sudo tee /etc/nginx/conf.d/api-ssl.conf >/dev/null <<'EOF'
    map $http_upgrade $connection_upgrade { default upgrade; '' close; }

    server {
      listen 443 ssl;
      http2 on;
      server_name api.gwresearchgame.xyz;

      ssl_certificate     /etc/letsencrypt/live/api.gwresearchgame.xyz/fullchain.pem;
      ssl_certificate_key /etc/letsencrypt/live/api.gwresearchgame.xyz/privkey.pem;

      location /.well-known/acme-challenge/ { root /usr/share/nginx/html; }

      location /ws {
        proxy_pass http://127.0.0.1:5000;
        include proxy_params;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection $connection_upgrade;
        proxy_read_timeout 3600s;
        proxy_send_timeout 3600s;
      }

      location / {
        proxy_pass http://127.0.0.1:5000;
        include proxy_params;
        proxy_read_timeout 120s;
        proxy_send_timeout 120s;
      }
    }

    server {
      listen 80;
      server_name api.gwresearchgame.xyz;
      location /.well-known/acme-challenge/ { root /usr/share/nginx/html; }
      return 301 https://$host$request_uri;
    }
    EOF

    sudo rm -f /etc/nginx/conf.d/api-http.conf
    sudo nginx -t && sudo systemctl reload nginx

---

### 6) Production Environment Variables

Open the file:

    sudo nano .env

Update the following:

- **Async backend (prod must use gevent)**  
  Change: `ASYNC_MODE=threading` → `ASYNC_MODE=gevent`

- **Hugging Face token**  
  Create a free account at huggingface.co → Settings → Access Tokens → New token (read)  
  Then set in `.env`:

  `HF_TOKEN=<paste_your_hf_token_here>`

- **vLLM base URL**  
  Set the private IP of your **vLLM box** (AWS EC2 → instance → Private IPv4), port **8000**, path **/v1**

  `MOD_QA_BASE_URL=http://<VLLM_PRIVATE_IP>:8000/v1`

Everything else is provided in `.env.example` (e.g., `MOD_QA_PROVIDER=openai_compatible`, `MOD_QA_MODEL=llama3.2-3b`, `GOOGLE_API_USE_GRPC_FOR_FIRESTORE=false`, CORS origins, etc.).

**Save** (Ctrl+O, Enter) and **exit** (Ctrl+X).

---

### 7) Start Backend App

    cd ~/capstone-project-s2-2025-team-50/backend
    ./host.sh start
    ./host.sh logs

---

### 8) Verification

**TLS check**

    curl -I https://api.gwresearchgame.xyz/

**WebSocket upgrade (Engine.IO v4 handshake)**

    curl -vk --http1.1 -H "Connection: Upgrade" -H "Upgrade: websocket" \
      "https://api.gwresearchgame.xyz/ws/?EIO=4&transport=websocket"

---

### 9) SSL Auto‑Renewal

    systemctl list-timers | grep certbot

Auto‑reload Nginx after renewals:

    sudo mkdir -p /etc/letsencrypt/renewal-hooks/deploy
    sudo tee /etc/letsencrypt/renewal-hooks/deploy/reload-nginx.sh >/dev/null <<'EOF'
    #!/usr/bin/env bash
    /usr/bin/systemctl reload nginx
    EOF
    sudo chmod +x /etc/letsencrypt/renewal-hooks/deploy/reload-nginx.sh

---

### 10) Troubleshooting

- **ACME 404**  
  Ensure DNS A record points to Elastic IP; port 80 open; temporary api-http.conf loaded

- **401 Unauthorized**  
  Frontend must send `Authorization: Bearer <Firebase_ID_Token>`

- **CORS blocked**  
  `ALLOWED_ORIGINS` must include `https://app.gwresearchgame.xyz`

- **TLS fails**  
  Check `/etc/letsencrypt/live/api.gwresearchgame.xyz/`

- **GPU not detected**  
  Use Deep Learning OSS AMI; `nvidia-smi` shows T4

---

## B) Frontend — AWS Amplify with Custom Domain

### 1) Connect the GitHub Repo

- AWS Amplify → New App → Host Web App
- Select GitHub repo + branch
- Build command for Vite:

  `npm ci && npm run build`

### 2) Set Environment Variables (Amplify → Build settings → Environment variables)

    VITE_API_URL=https://api.gwresearchgame.xyz
    VITE_FIREBASE_API_KEY=...
    VITE_FIREBASE_AUTH_DOMAIN=guesswhich-prod.firebaseapp.com
    VITE_FIREBASE_PROJECT_ID=guesswhich-prod
    VITE_FIREBASE_APP_ID=...
    VITE_FIREBASE_MEASUREMENT_ID=...
    VITE_FIREBASE_STORAGE_BUCKET=guesswhich-prod.appspot.com
    VITE_USE_EMULATORS=0

Re‑deploy after saving.

### 3) Add Custom Domain

- Amplify → Domain management → Add domain → `app.gwresearchgame.xyz`
- If using an external registrar: create two CNAMEs shown by Amplify
  - Host: `app` → Value: `<cloudfront>.cloudfront.net`
  - Host: `_validation.app` → Value: `_acm-validation.aws`
- Wait for DNS propagation; SSL cert will be provisioned automatically.

### 4) SPA Routing (Rewrites and Redirects)

Serve index.html for deep links:

    Source:       /<*>
    Target:       /index.html
    Type:         200
    Apply to all: true

### 5) Validate

- Open https://app.gwresearchgame.xyz
- DevTools → Network
  - API calls to `https://api.gwresearchgame.xyz` return 200
  - WebSocket (wss) connects to `/ws`

---

## C) vLLM — GPU Model Server (OpenAI‑Compatible API)

**Security Group & Networking:**  
Use the **same security group (SG) as the backend EC2** to keep traffic private. Deploy vLLM in the **same VPC and subnet** as the backend, and set port 8000’s source to the shared security group for secure internal communication.

### 1) Launch vLLM Instance

**Recommended configuration:**

| Resource       | Details                                                              |
| -------------- | -------------------------------------------------------------------- |
| AMI            | Deep Learning OSS Nvidia Driver AMI (PyTorch 2.8, Amazon Linux 2023) |
| Instance       | g6.xlarge (T4 GPU) or higher                                         |
| Storage        | 100 GB gp3 (minimum)                                                 |
| Security Group | Shared with backend (private port 8000)                              |
| Networking     | Same VPC and subnet as backend (private IPv4)                        |

SSH and clone:

    ssh -i ~/.ssh/your-key.pem ec2-user@<VLLM_PRIVATE_OR_PUBLIC_IP>
    git clone git@github.com:uoa-compsci399-s2-2025/capstone-project-s2-2025-team-50.git
    cd capstone-project-s2-2025-team-50/backend

### 2) Verify Hugging Face Access

Create or reuse a token with **read** permission and model access (e.g., meta-llama/Llama-3.2-3B-Instruct).

Check:

    curl -fsSL -H "Authorization: Bearer $HF_TOKEN" https://huggingface.co/api/whoami-v2 && echo OK

If you get 401, verify the token and model permissions.

### 3) Run Setup Script

    ./vllm_setup.sh \
      --model meta-llama/Llama-3.2-3B-Instruct \
      --served-model-name llama3.2-3b \
      --guided-backend lm-format-enforcer \
      --host 0.0.0.0 \
      --port 8000 \
      --start-now

This will:

- Create `~/vllm-venv` (Python 3.11)
- Install vllm, huggingface_hub, hf_transfer, and guided decoding libs
- Write `/etc/vllm.env` with HF tokens and cache settings
- Create `/etc/systemd/system/vllm-qa.service`
- Start the model server on port 8000

### 4) Validate Service

    curl -s http://127.0.0.1:8000/v1/models

Expected output includes an entry like `llama3.2-3b`.  
If it fails, check logs:

    sudo journalctl -u vllm-qa -f

### 5) Backend Integration (Main EC2)

Edit `backend/.env`:

    MOD_QA_PROVIDER=openai_compatible
    MOD_QA_BASE_URL=http://<VLLM_PRIVATE_IP>:8000/v1
    MOD_QA_MODEL=llama3.2-3b
    MOD_QA_API_KEY=dummy

Restart backend:

    cd ~/capstone-project-s2-2025-team-50/backend
    ./host.sh restart

### 6) Testing Guided Decoding

    curl -sS http://127.0.0.1:8000/v1/chat/completions \
      -H "Content-Type: application/json" \
      -d '{
        "model": "llama3.2-3b",
        "messages": [
          {"role": "system", "content": "FORMAT: <TOKEN> :: RULE=<A|B|C> :: <≤30 words>"},
          {"role": "user", "content": "Is your card a qualitative method?"}
        ],
        "guided_regex": "(YES|NO|UNCERTAIN) :: RULE=(A|B|C) :: (?:[^\\s:\\\\]+(?:\\s+[^\\s:\\\\]+){0,29})",
        "temperature": 0,
        "max_tokens": 64,
        "stop": ["\\n"]
      }'

### 7) Common Fixes

- Port 8000 busy → `sudo systemctl stop vllm-qa && pkill -f api_server`
- 401 Unauthorized → update HF token (e.g., reset via service env)
- Model not found → ensure `MOD_QA_MODEL` matches `/v1/models` ID
- GPU not detected → use Deep Learning AMI; check `nvidia-smi`
- Escaped regex output → remove start/end anchors; use non‑capturing groups

---

## Usage Example

Visit [https://app.gwresearchgame.xyz](https://app.gwresearchgame.xyz), create or join a lobby, and challenge another player in real-time using research-themed deck (default deck).

---

## Future Plans

Our next development milestones focus on **intelligent moderation**, **classroom integration**, and **scalability**. This would extend GuessWhich from a functional prototype to a full-featured educational platform.

### **AI & Moderation Enhancements**

- **RAG-Assisted Moderator with Citation Grounding**

  Integrate retrieval-augmented generation so the moderator can reference specific cards, decks, or credible external sources when justifying its decisions.
  This would make moderation **explainable**, **transparent**, and **auditable** for classroom assessment scenarios.

- **Moderation Challenge System**

  Implement a **post-game review mode** where players can challenge or appeal moderator decisions.
  These challenges would be logged, analyzed, and optionally reviewed by instructors, helping to improve model accuracy and foster discussion around ambiguous or debatable academic cases.

### **Educational Features**

- **Classroom Leaderboard & Analytics Dashboard**

  Introduce a live leaderboard for classroom events and an instructor dashboard to visualize student performance, participation, and progress over time. The goal is to help educators assess critical-thinking skills and engagement metrics.

- **Teacher Report Generation**

  Automatically summarize classroom sessions into concise reports, highlighting common misconceptions, strong reasoning patterns, and areas of improvement. The goal is to reduce administrative overhead for instructors while providing targeted feedback for students.

### **Content Expansion**

- **Expansion of Default Decks**

  Add new research-themed decks (e.g., _AI Ethics_, _Methods in Practice_, _Statistical Modelling_) to broaden applicability across postgraduate disciplines.

- **Automated Deck Generation**

  Develop a semi-automated pipeline using NLP techniques to generate draft decks from academic corpora or uploaded course material, allowing instructors to rapidly create custom learning sets.

### **Competitive Play**

- **Tournament Mode**

  Build structured competitive formats (brackets, round-robins, timed events) suitable for workshops, conferences, and educational outreach.The goal is to foster engagement through competition while maintaining the platform’s educational focus.

---

## Acknowledgements

This project would not have been possible without the **support, patience, and open-mindedness** of our supervisors and mentors:

- **Brenda San German Bravo** — for consistent guidance, constructive feedback, and encouragement during weekly check-ups.
- **Asma Shakil** — for patience, project support, and for helping us stay aligned with pedagogical objectives.
- **Tracy Maniapoto** — for inspiring the project’s inception and championing our team’s creative direction; your openness to experimentation shaped GuessWhich into what it is today.

---

2025 GuessWhich — Team 50, University of Auckland
