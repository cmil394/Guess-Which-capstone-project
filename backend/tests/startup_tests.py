#!/usr/bin/env python3
# tests/startup_tests.py
import os, sys, time, json, argparse

# 0) Load .env before anything else so flags take effect
try:
    from dotenv import load_dotenv, find_dotenv
    load_dotenv(find_dotenv(), override=False)
except Exception:
    print("\n.env could not be loaded, using process env.\n")

t0 = time.perf_counter()
def tick(msg):
    dt = time.perf_counter() - tick.last
    print(f"[{time.strftime('%H:%M:%S')}] +{dt:6.2f}s {msg}", flush=True)
    tick.last = time.perf_counter()
tick.last = t0

# ------------------ Args ------------------
parser = argparse.ArgumentParser(description="Startup smoke test")
parser.add_argument("--model", type=int, default=0,
                    help="1 = import torch/transformers (no weights load)")
parser.add_argument("--firestore", action="store_true",
                    help="touch Firestore (list collections once)")
parser.add_argument("--async-mode", default=os.getenv("ASYNC_MODE", "gevent"),
                    choices=["gevent","eventlet","threading"],
                    help="async backend for Flask-SocketIO")
parser.add_argument("--transport", default="auto", choices=["auto","rest","grpc"],
                    help="Firestore transport override (default = REST unless you force gRPC)")
# Back-compat: allow --use-eventlet
parser.add_argument("--use-eventlet", default=None, choices=[None,"auto","0","1"],
                    help=argparse.SUPPRESS)
args = parser.parse_args()

# ------------------ Async backend selection ------------------
# If legacy --use-eventlet was provided, map it to async-mode
if args.use_eventlet is not None and args.use_eventlet != "auto":
    args.async_mode = "eventlet" if args.use_eventlet == "1" else "threading"

ASYNC_MODE = (args.async_mode or "gevent").lower()

# ------------------ Firestore transport policy ------------------
# Default to REST to avoid grpc wheels and green-thread issues.
if args.transport == "rest":
    os.environ["GOOGLE_API_USE_GRPC_FOR_FIRESTORE"] = "false"
elif args.transport == "grpc":
    os.environ["GOOGLE_API_USE_GRPC_FOR_FIRESTORE"] = "true"
else:
    # auto -> default REST unless user had explicitly set true in env
    os.environ.setdefault("GOOGLE_API_USE_GRPC_FOR_FIRESTORE", "false")

# ------------------ Early monkey patching ------------------
if ASYNC_MODE == "eventlet":
    os.environ.setdefault("EVENTLET_NO_GREENDNS", "true")
    try:
        import eventlet
        eventlet.monkey_patch(os=True, time=True, select=True, socket=True, thread=True, subprocess=True)
        tick("eventlet.monkey_patch()")
    except Exception as e:
        print("[EVENTLET] FAIL:", repr(e)); sys.exit(1)
elif ASYNC_MODE == "gevent":
    # Can not run gevent well in windows, just for testing
    # try:
    #     from gevent import monkey
    #     monkey.patch_all()
    #     tick("gevent.monkey.patch_all()")
    # except Exception as e:
    #     print("[GEVENT] FAIL:", repr(e)); sys.exit(1)
    pass
else:
    print("[ASYNC] threading (no monkey patch)")

# ------------------ Show env summary ------------------
print("=== SETTINGS ===")
print(f"ASYNC_MODE={ASYNC_MODE}")
print(f"GOOGLE_API_USE_GRPC_FOR_FIRESTORE={os.getenv('GOOGLE_API_USE_GRPC_FOR_FIRESTORE')}")
print(f"EVENTLET_NO_GREENDNS={os.getenv('EVENTLET_NO_GREENDNS')}")
print("=== ENV SUMMARY ===")
for k in ["PORT","ALLOWED_ORIGINS","SOCKET_PATH","FIREBASE_PROJECT_ID","GOOGLE_APPLICATION_CREDENTIALS","REDIS_URL"]:
    print(f"{k}={os.getenv(k)}")
tick("printed key env vars")

def touch_firestore_via_rest_gapic():
    """
    Make a tiny Firestore call using the Gapic client with explicit REST
    transport. We ask for the first doc of a dummy collection; empty is OK.
    """
    import json, os
    from google.oauth2 import service_account
    import google.auth
    from google.cloud.firestore_v1.services.firestore import FirestoreClient
    from google.cloud.firestore_v1.services.firestore.transports.rest import FirestoreRestTransport

    project_id = (
        os.getenv("FIREBASE_PROJECT_ID")
        or os.getenv("GOOGLE_CLOUD_PROJECT")
        or os.getenv("GCLOUD_PROJECT")
    )

    creds = None
    saj = os.getenv("FIREBASE_SERVICE_ACCOUNT_JSON")
    if saj:
        info = json.loads(saj)
        creds = service_account.Credentials.from_service_account_info(
            info, scopes=["https://www.googleapis.com/auth/datastore"]
        )
        project_id = project_id or info.get("project_id")
    elif os.path.exists("service-account.json"):
        creds = service_account.Credentials.from_service_account_file(
            "service-account.json", scopes=["https://www.googleapis.com/auth/datastore"]
        )
        if not project_id:
            with open("service-account.json", "r", encoding="utf-8") as f:
                project_id = json.load(f).get("project_id", project_id)
    if creds is None:
        creds, adc_project = google.auth.default(
            scopes=["https://www.googleapis.com/auth/datastore"]
        )
        project_id = project_id or adc_project

    # Explicit REST transport
    transport = FirestoreRestTransport(credentials=creds, host="firestore.googleapis.com")
    client = FirestoreClient(transport=transport)

    # Parent is the database root; collection_id must be non-empty.
    parent = f"projects/{project_id}/databases/(default)/documents"
    dummy_collection = "decks"
    

    pager = client.list_documents(
        request={
            "parent": parent,
            "collection_id": dummy_collection,
            "page_size": 1,
        }
    )
    _ = next(iter(pager), None)  # consume one page (may be empty)

    print("[FIRESTORE] transport class:", type(client.transport).__name__)
    print("[FIRESTORE] host:", getattr(client.transport, "_host", getattr(client.transport, "host", None)))

# ---- 1. Minimal Flask + Socket.IO wiring (no blueprints) ----
try:
    from flask import Flask
    from flask_socketio import SocketIO
    app = Flask(__name__)
    allowed = [o.strip() for o in (os.getenv("ALLOWED_ORIGINS") or "http://localhost:5173").split(",") if o.strip()]
    sio = SocketIO(
        app,
        async_mode=ASYNC_MODE,
        cors_allowed_origins=allowed,
        path=os.getenv("SOCKET_PATH","/ws")
    )
    tick("flask + socketio constructed")
except Exception as e:
    print("[FLASK/SIO] FAIL:", repr(e)); sys.exit(1)

# ---- 2. Firebase Admin init (no network yet) ----
fb_app = None
try:
    import firebase_admin
    from firebase_admin import credentials, firestore as admin_fs
    cred = None
    if os.getenv("FIREBASE_SERVICE_ACCOUNT_JSON"):
        cred = credentials.Certificate(json.loads(os.getenv("FIREBASE_SERVICE_ACCOUNT_JSON")))
    elif os.path.exists("service-account.json"):
        cred = credentials.Certificate("service-account.json")
    else:
        cred = credentials.ApplicationDefault()
    opts = {}
    if os.getenv("FIREBASE_PROJECT_ID"): opts["projectId"] = os.getenv("FIREBASE_PROJECT_ID")
    fb_app = firebase_admin.initialize_app(cred, opts)
    tick("firebase_admin.initialize_app()")
except Exception as e:
    print("[FIREBASE INIT] FAIL:", repr(e)); sys.exit(1)

# ---- 2b. Optional Firestore touch ----
if args.firestore:
    try:
        touch_firestore_via_rest_gapic()
        tick("firestore REST gapic touch")
    except Exception as e:
        print("[FIRESTORE] FAIL:", repr(e))

# ---- 3. Optional model stack (imports only; no downloads) ----
if args.model:
    try:
        import torch
        tick(f"import torch (cuda={torch.cuda.is_available()})")
        import transformers
        from transformers import AutoTokenizer, AutoModel
        tick("import transformers + symbols")
        print("[HF] Skipping weights download in smoke test.")
    except Exception as e:
        print("[HF/TORCH] FAIL:", repr(e))

# ---- 4. Done ----
print("=== DONE ===")
print(f"Total: {time.perf_counter() - t0:0.2f}s")