import os
import logging

logging.basicConfig(level=logging.INFO)

ASYNC_MODE = (os.getenv("ASYNC_MODE") or ("threading" if os.name == "nt" else "gevent")).lower()

# Firestore: always use REST to avoid any gRPC-async-lib issues
os.environ.setdefault("GOOGLE_API_USE_GRPC_FOR_FIRESTORE", "false")

# Patch just in case (should have been done in boostrap entry point)
if ASYNC_MODE == "gevent":
    # Make DNS non-blocking under gevent (prevents stalls on some hosts)
    os.environ.setdefault("GEVENT_RESOLVER", "ares")   # fallback: "thread"
    from gevent import monkey # type: ignore
    monkey.patch_all()
elif ASYNC_MODE == "eventlet":
    # Eventlet-specific env to avoid DNS issues
    os.environ.setdefault("EVENTLET_NO_GREENDNS", "true")
    import eventlet
    eventlet.monkey_patch(thread=True, os=True, time=True, select=True, socket=True, subprocess=True)
elif ASYNC_MODE == "threading":
    pass
else:
    raise RuntimeError(f"Unknown ASYNC_MODE={ASYNC_MODE!r} (use gevent|eventlet|threading)")

# --- Now it's safe to import everything else ---
# Load .env AFTER patching so any libs imported during load are greened
try:
    from dotenv import load_dotenv, find_dotenv
    load_dotenv(find_dotenv(), override=False)
except Exception:
    print(".env could not be loaded, using process env.")


# --- Regular imports
import json
import base64
from typing import Optional, Tuple
import firebase_admin
from flask import Flask, request, g
from flask_cors import CORS
from flask_socketio import SocketIO
from socketio import WSGIApp
from firebase_admin import credentials, firestore as admin_fs
import time


# --- Imports for building Firestore REST client 
import google.auth
from google.oauth2 import service_account
from google.cloud.firestore_v1.services.firestore import FirestoreClient
from google.cloud.firestore_v1.services.firestore.transports.rest import FirestoreRestTransport

# --- Website-specific imports
from models import Deck
from repo import Repo
from services import (
    AuthService, UserService, LobbyService, GameService, DeckService,
    GameSettingService, ClassroomService, GameTemplateService, ModerationService
)
from controllers import (
    AccountController, LobbyController, DeckController,
    GameSettingController, ClassroomController, GameTemplateController
)

PROJECT_ID = (
    os.getenv("FIREBASE_PROJECT_ID")
    or os.getenv("GOOGLE_CLOUD_PROJECT")
    or os.getenv("GCLOUD_PROJECT")
)
MOD_ENABLED = os.getenv("MOD_ENABLED", "0").lower() in ("1", "true", "yes", "y")

def _mask(v: Optional[str], *, keep=4) -> str:
    if not v:
        return "<unset>"
    if len(v) <= keep * 2:
        return v[:keep] + "…" if len(v) > keep else "…"  # short unknown
    return v[:keep] + "…" + v[-keep:]

def _print_env_snapshot(stage: str):
    try:
        saj = os.getenv('FIREBASE_SERVICE_ACCOUNT_JSON')
        lines = [
            f"[env] Snapshot ({stage})",
            f"  ASYNC_MODE                         = {os.getenv('ASYNC_MODE', '<auto>')} -> resolved: {ASYNC_MODE}",
            f"  MOD_ENABLED                        = {str(MOD_ENABLED)}",
            f"  FIREBASE_PROJECT_ID                = {os.getenv('FIREBASE_PROJECT_ID', '<unset>')}",
            f"  GOOGLE_CLOUD_PROJECT               = {os.getenv('GOOGLE_CLOUD_PROJECT', '<unset>')}",
            f"  GCLOUD_PROJECT                     = {os.getenv('GCLOUD_PROJECT', '<unset>')}",
            f"  GOOGLE_APPLICATION_CREDENTIALS     = {os.getenv('GOOGLE_APPLICATION_CREDENTIALS', '<unset>')}",
            f"  FIREBASE_SERVICE_ACCOUNT_JSON      = length {len(saj) if saj else 0} (content hidden)",
            f"  GOOGLE_API_USE_GRPC_FOR_FIRESTORE  = {os.getenv('GOOGLE_API_USE_GRPC_FOR_FIRESTORE', '<unset>')}",
            f"  SOCKET_PATH                        = {os.getenv('SOCKET_PATH', '/ws')}",
            f"  SOCKET_PING_INTERVAL               = {os.getenv('SOCKET_PING_INTERVAL', '20')}",
            f"  SOCKET_PING_TIMEOUT                = {os.getenv('SOCKET_PING_TIMEOUT', '15')}",
            f"  SOCKET_ENGINEIO_DEBUG              = {os.getenv('SOCKET_ENGINEIO_DEBUG', '0')}",
            f"  ALLOWED_ORIGINS                    = {os.getenv('ALLOWED_ORIGINS', 'http://localhost:5173')}",
            f"  PORT                               = {os.getenv('PORT', '5000')}",
        ]
        print("\n  ".join(lines))
    except Exception as e:
        print(f"[env] Snapshot error: {e}")

# After ASYNC_MODE resolution and monkey patch blocks:
print(f"[async] ASYNC_MODE resolved to '{ASYNC_MODE}'")

# --- Finding project and initialising credentials
_DISCOVERED = None
def _discover_project_and_creds() -> Tuple[google.auth.credentials.Credentials, firebase_admin.credentials.Base, str]:
    """
    Returns:
      - google.auth credentials (for REST Firestore)
      - firebase_admin credentials (for Admin SDK)
      - project_id
    """
    global _DISCOVERED

    if _DISCOVERED:
        print("[creds] Using cached credentials discovery")
        return _DISCOVERED
    
    project_id = PROJECT_ID
    google_creds: Optional[google.auth.credentials.Credentials] = None
    admin_cred: Optional[firebase_admin.credentials.Base] = None

    source = "adc"
    saj = os.getenv("FIREBASE_SERVICE_ACCOUNT_JSON")
    if saj:
        try:
            info = json.loads(saj)
            source = "env: FIREBASE_SERVICE_ACCOUNT_JSON (json)"
        except Exception:
            info = json.loads(base64.b64decode(saj).decode("utf-8"))
            source = "env: FIREBASE_SERVICE_ACCOUNT_JSON (base64)"
        google_creds = service_account.Credentials.from_service_account_info(
            info, scopes=["https://www.googleapis.com/auth/datastore"]
        )
        admin_cred = credentials.Certificate(info)
        project_id = project_id or info.get("project_id")
    elif os.path.exists("service-account.json"):
        source = "file: service-account.json"
        google_creds = service_account.Credentials.from_service_account_file(
            "service-account.json", scopes=["https://www.googleapis.com/auth/datastore"]
        )
        admin_cred = credentials.Certificate("service-account.json")
        if not project_id:
            with open("service-account.json", "r", encoding="utf-8") as f:
                project_id = json.load(f).get("project_id") or project_id
    else:
        # Application Default Credentials
        source = "ADC (google.auth.default)"
        google_creds, adc_project = google.auth.default(
            scopes=["https://www.googleapis.com/auth/datastore"]
        )
        admin_cred = credentials.ApplicationDefault()
        project_id = project_id or adc_project

    if not project_id:
        raise RuntimeError("No FIREBASE_PROJECT_ID / GOOGLE_CLOUD_PROJECT / GCLOUD_PROJECT")
    
    print(f"[creds] Discovered via {source}; project_id={project_id}")
    _DISCOVERED = google_creds, admin_cred, project_id
    return _DISCOVERED

# --- Firebase Admin init 
_fb_app = None
def _init_firebase_admin():
    """Initialize Admin SDK (supports service account file/env/ADC)."""
    global _fb_app
    if _fb_app is not None:
        return _fb_app

    _, admin_cred, project_id = _discover_project_and_creds()
    print(f"[admin] Initializing firebase_admin (project_id={project_id})")
    _fb_app = firebase_admin.initialize_app(credential=admin_cred, options={"projectId": project_id})
    print("[admin] Firebase Admin initialized")
    return _fb_app

# --- Repo wiring
_repo_singleton = None
def get_repo() -> Repo:
    global _repo_singleton
    if _repo_singleton is None:
        print("[repo] Initializing Repo singleton")
        _init_firebase_admin()
        google_creds, _, project_id = _discover_project_and_creds()
        _repo_singleton = Repo(creds=google_creds, project_id=project_id, transport="gapic")
        print("[repo] Repo initialized")
    return _repo_singleton

def ensure_default_deck():
    print("[seed] Ensuring default deck...")
    repo = get_repo()
    if not repo.get_deck("default"):
        repo.save_deck(Deck.get_default())
        print("[seed] Default deck created")
    else:
        repo.update_deck(Deck.get_default())
        print("[seed] Default deck already present")

# --- .env Helpers
def _env_list(key: str, default: str) -> list[str]:
    return [o.strip() for o in os.getenv(key, default).split(",") if o.strip()]

def _env_int(key: str, default: int) -> int:
    try:
        return int(os.getenv(key, str(default)))
    except Exception:
        return default

def _env_bool(key: str, default: bool) -> bool:
    v = os.getenv(key)
    if v is None:
        return default
    return v.lower() in ("1", "true", "yes", "y", "on")

# ------------------------- Application Factory -------------------------
def create_app():
    _print_env_snapshot("pre-app-factory")
    app = Flask(__name__)

    # CORS for REST API
    _allowed = _env_list("ALLOWED_ORIGINS", "http://localhost:5173")
    CORS(app, resources={r"/api/*": {"origins": _allowed}}, supports_credentials=True)
    print(f"[app] CORS allowed origins: {_allowed}")

    # Socket.IO
    socket_path   = os.getenv("SOCKET_PATH", "/ws")  # must match client
    ping_interval = _env_int("SOCKET_PING_INTERVAL", 20)
    ping_timeout  = _env_int("SOCKET_PING_TIMEOUT", 15)
    eng_debug     = _env_bool("SOCKET_ENGINEIO_DEBUG", False)

    socketio = SocketIO(
        app,
        cors_allowed_origins=_allowed,
        path=socket_path,
        async_mode=ASYNC_MODE,      # 'gevent' | 'eventlet' | 'threading'
        ping_interval=ping_interval,
        ping_timeout=ping_timeout,
        logger=True,
        engineio_logger=eng_debug,
        message_queue=None,
        max_http_buffer_size=10_000_000,
    )
    print(f"[socketio] Initialized (path={socket_path}, async_mode={ASYNC_MODE}, ping={ping_interval}/{ping_timeout}, engineio_debug={eng_debug})")

    # Build services
    repo = get_repo()

    auth = AuthService()
    user_svc = UserService(repo, auth)
    lobby_svc = LobbyService(repo, socketio)
    mod_svc = ModerationService() if MOD_ENABLED else None
    game_svc = GameService(repo, socketio, mod_svc)
    deck_svc = DeckService(repo)
    gs_svc = GameSettingService(repo)
    classroom_svc = ClassroomService(repo)
    gt_svc = GameTemplateService(repo, auth)

    # Socket handlers
    lobby_svc.register_socketio_handlers()
    game_svc.register_socketio_handlers()
    print("[routes] Socket handlers registered")

    app.register_blueprint(AccountController(user_svc, auth).get_bp(), url_prefix="/api")
    app.register_blueprint(LobbyController(lobby_svc, auth).get_bp(), url_prefix="/api")
    app.register_blueprint(DeckController(deck_svc, auth).get_bp(), url_prefix="/api")
    app.register_blueprint(GameSettingController(gs_svc, auth).get_bp(), url_prefix="/api")
    app.register_blueprint(ClassroomController(classroom_svc, auth).get_bp(), url_prefix="/api")
    app.register_blueprint(GameTemplateController(gt_svc, auth).get_bp(), url_prefix="/api")
    print("[routes] Blueprints registered")

    # Seed
    with app.app_context():
        ensure_default_deck()
        print("[seed] Default deck ensured")

    @app.route("/")
    def health():
        return f"Server is running (ASYNC_MODE={ASYNC_MODE})", 200
    
    @app.before_request
    def _t0():
        g._t0 = time.monotonic()
        print(f"[req] start {request.method} {request.path}")

    @app.after_request
    def _after(r):
        g._t1 = time.monotonic()
        print(f"[phase] after_request @ {g._t1 - g._t0:.3f}s status={r.status_code}")
        print(f"[req] done {request.method} {request.path} {r.status_code}")
        try:
            # how many functions are registered to run when the response is closed?
            n_close = len(getattr(r, "_on_close", []) or [])
            # whether the response is streamed
            streamed = bool(getattr(r, "is_streamed", False))
            # compute content length safely
            clen = r.calculate_content_length()
            print(f"[after] streamed={streamed} on_close={n_close} status={r.status} len={clen}")
        except Exception as e:
            print(f"[after] probe failed: {type(e).__name__}: {e}")
        return r

    @app.teardown_request
    def _teardown(exc):
        t2 = time.monotonic()
        t0 = getattr(g, "_t0", t2); t1 = getattr(g, "_t1", t2)
        print(f"[phase] teardown_request: handler={t1 - t0:.3f}s  teardown={t2 - t1:.3f}s  total={t2 - t0:.3f}s exc={exc!r}")


    _print_env_snapshot("post-app-factory")
    return app, socketio

# ---- Entrypoint ------------------------------------------------------
app, socketio = create_app()


if __name__ == "__main__":
    port = int(os.getenv("PORT", 5000))
    print(f"[run] Starting development server on http://127.0.0.1:{port} (ASYNC_MODE={ASYNC_MODE})")
    socketio.run(
        app,
        host="127.0.0.1",
        port=port,
        debug=True,
        use_reloader=False,
    )

