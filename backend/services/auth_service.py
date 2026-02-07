from __future__ import annotations
import os
from functools import wraps
from typing import Callable, Optional, Tuple
from flask import request, g, jsonify
from firebase_admin import auth as fb_auth

class AuthService:
    def __init__(self, auth_module=fb_auth, *, is_emulator: Optional[bool] = None):
        self._auth = auth_module
        # If using the emulator, token revocation checks should be off
        if is_emulator is None:
            is_emulator = bool(os.getenv("FIREBASE_AUTH_EMULATOR_HOST"))
        self._check_revoked = not is_emulator

    def require_auth(self, fn: Callable):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            authz = request.headers.get("Authorization", "")
            if not authz.startswith("Bearer "):
                return jsonify(detail="Missing bearer token"), 401
            token = authz.split(" ", 1)[1]
            try:
                decoded = self._auth.verify_id_token(token, check_revoked=self._check_revoked, clock_skew_seconds=60)
            except Exception:
                return jsonify(detail="Invalid or expired token"), 401
            g.user = decoded                        # per-request user
            g.role = decoded.get("role")            # custom claim (if set)
            return fn(*args, **kwargs)
        return wrapper

    def require_role(self, *allowed_roles: str):
        def deco(fn: Callable):
            @wraps(fn)
            @self.require_auth
            def wrapper(*args, **kwargs):
                if g.role not in allowed_roles:
                    return jsonify(detail="Forbidden: insufficient role"), 403
                return fn(*args, **kwargs)
            return wrapper
        return deco
    
    def set_role_claim(self, uid: str, role: Optional[str]) -> tuple[bool, Optional[str]]:
        """
        Set/clear the 'role' claim while preserving other custom claims.
        Pass role=None to remove the claim.
        """
        try:
            rec = self._auth.get_user(uid)
            claims = dict(rec.custom_claims or {})
            if role is None:
                claims.pop("role", None)
            else:
                claims["role"] = role
            self._auth.set_custom_user_claims(uid, claims or None)  # None clears all
            return True, None
        except Exception as e:
            return False, str(e)