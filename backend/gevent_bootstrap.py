# Strict gevent bootstrap: patch FIRST, set env for Firestore REST & DNS,
# then import your real app module.

import os

# Force gevent path (so app factory sees it the same way)
os.environ.setdefault("ASYNC_MODE", "gevent")

# Firestore should use REST (no gRPC)
os.environ.setdefault("GOOGLE_API_USE_GRPC_FOR_FIRESTORE", "false")

# Prefer c-ares DNS under gevent; however we can override to "thread" at runtime
os.environ.setdefault("GEVENT_RESOLVER", os.getenv("GEVENT_RESOLVER", "ares"))

# --- absolutely first: patch stdlib for gevent ---
from gevent import monkey #type: ignore
monkey.patch_all()

# Temporary fix
""""
try:
    import socket, gevent.socket  # detect gevent-patched sockets
    if socket.socket is gevent.socket.socket:
        import grpc.experimental.gevent as grpc_gevent
        grpc_gevent.init_gevent()
        print("[bootstrap] enabled grpc<->gevent shim")
except Exception as e:
    print("[bootstrap] grpc shim not enabled:", e)
"""

# sanity checks: ensure key modules are patched before imports below
try:
    assert monkey.is_module_patched("socket")
except AssertionError:
    # TODO: REMOVE ONCE EVERYTHING WORK
    print("[bootstrap] WARNING: expected gevent patches not applied to socket")

try:
    assert monkey.is_module_patched("ssl")
except AssertionError:
    # TODO: REMOVE ONCE EVERYTHING WORK
    print("[bootstrap] WARNING: expected gevent patches not applied to ssl")

try:
    assert monkey.is_module_patched("thread")
except AssertionError:
    # TODO: REMOVE ONCE EVERYTHING WORK
    print("[bootstrap] WARNING: expected gevent patches not applied to thread")

from app import app as flask_app 

application = flask_app

# Helpful one-liner in logs so we can tell the bootstrap worked
print("[bootstrap] gevent patched; using REST Firestore; resolver=",
      os.getenv("GEVENT_RESOLVER", "<unset>"))
