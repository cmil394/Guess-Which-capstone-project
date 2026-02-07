from flask import Blueprint, jsonify, request, g

from services import AuthService, UserService

from .util import get_uid

class AccountController:
    def __init__(self, user_service: UserService, auth: AuthService):
        self.svc = user_service
        self.auth = auth
        self._bp = Blueprint("account", __name__)
        self._wire_routes()

    # --- Helpers ---
    def _wire_routes(self) -> None:
        bp = self._bp
        require_auth = self.auth.require_auth

        bp.add_url_rule("/user/signup/<string:uid>",
                        view_func=self.new_user,
                        methods=["POST"])
        bp.add_url_rule("/user/login",
                        view_func=require_auth(self.login_user),
                        methods=["POST"])
        bp.add_url_rule("/user/logout",
                        view_func=require_auth(self.logout_user),
                        methods=["POST"])
        bp.add_url_rule("/user/online",
                        view_func=require_auth(self.set_online),
                        methods=["POST"])
        bp.add_url_rule("/user/offline",
                        view_func=require_auth(self.set_offline),
                        methods=["POST"])
        bp.add_url_rule("/me",
                        view_func=require_auth(self.me),
                        methods=["GET"])
        bp.add_url_rule("/users/<string:uid>",
                        view_func=self.get_user,
                        methods=["GET"])
        
        
    
    def get_bp(self) -> Blueprint:
        return self._bp

    # --- Handlers ---
    def new_user(self, uid):
        body = request.get_json(silent=True) or {}
        name = (body.get("name") or "").strip() or None
        role = body.get("role")
        out, status = self.svc.upsert(uid=uid, name=name, role=role)

        success, err = self.auth.set_role_claim(uid, role)
        if not success:
            print("Failed to set role claim:", err)

        return jsonify(out), status

    def login_user(self):
        self.svc.login(get_uid())
        return ("", 204)

    def logout_user(self):
        self.svc.logout(get_uid())
        return ("", 204)

    def me(self):
        return jsonify(self.svc.me(g.user)), 200

    def get_user(self, uid):
        user = self.svc.get_user(uid)
        if user is None:
            return {"detail": "User not found"}, 404
        return jsonify(user), 200

    def set_online(self):
        self.svc.set_online(get_uid())
        return ("", 204)

    def set_offline(self):
        self.svc.set_offline(get_uid())
        return ("", 204)

    def register_event_listeners(self):
        @self.app.before_request
        def before_request_func():
            if not g.user:
                return
            path = request.path
            if path.startswith("/lobby") or path.startswith("/game"):
                return

            try:
                self.svc.set_online(get_uid())
            except Exception:
                pass

            @self.app.teardown_request
            def teardown_request_func(exception):
                try:
                    self.svc.set_offline(get_uid())
                except Exception:
                    pass