from flask import Blueprint, jsonify, request, g, make_response
from .util import get_uid
from flask_socketio import join_room, SocketIO

from services import AuthService, LobbyService
from models import Lobby


class LobbyController:
    """HTTP controller for lobby lifecycle + matchmaking."""

    def __init__(self, svc: LobbyService, auth: AuthService):
        self.svc = svc
        self.auth = auth
        self._bp = Blueprint("lobby", __name__)
        self._wire_routes()

    # --- Helpers ---
    def _wire_routes(self) -> None:
        require_auth = self.auth.require_auth
        bp = self._bp

        bp.add_url_rule("/lobby/create",
                        view_func=require_auth(self.make_lobby),
                        methods=["POST"])

        bp.add_url_rule("/lobby/<string:lobby_id>",
                        view_func=require_auth(self.lobby_state),
                        methods=["GET"])

        bp.add_url_rule("/lobby/<string:lobby_id>/join",
                        view_func=require_auth(self.join_lobby),
                        methods=["POST"])

        bp.add_url_rule("/lobby/<string:lobby_id>/leave",
                        view_func=require_auth(self.leave_lobby),
                        methods=["POST"])

        bp.add_url_rule("/lobby/<string:lobby_id>/games",
                        view_func=require_auth(self.lobby_games),
                        methods=["GET"])

        bp.add_url_rule("/lobby/<string:lobby_id>/start",
                        view_func=require_auth(self.lobby_start),
                        methods=["POST"])

        bp.add_url_rule("/lobby/<string:lobby_id>/stop",
                        view_func=require_auth(self.lobby_stop),
                        methods=["POST"])

        bp.add_url_rule("/lobby/<string:lobby_id>/match",
                        view_func=require_auth(self.lobby_match),
                        methods=["POST"])
        
        bp.add_url_rule("/lobby/<string:lobby_id>/users",
                        view_func=require_auth(self.lobby_users),
                        methods=["GET"])
        
        bp.add_url_rule("/lobby/join/<string:code>",
                        view_func=require_auth(self.join_by_code),
                        methods=["POST"])

        bp.add_url_rule("/lobby/active",
                        view_func=require_auth(self.active_lobbies),
                        methods=["GET"])
        
    def get_bp(self) -> Blueprint:
        return self._bp

    # --- Handlers ---
    def make_lobby(self):
        body = request.get_json(silent=True) or {}
        out, status = self.svc.create(host_uid=get_uid(), data=body)
        return jsonify(out), status

    def lobby_state(self, lobby_id: str):
        out, status = self.svc.state(lobby_id)
        return jsonify(out), status

    def join_lobby(self, lobby_id: str):
        #print(f"\nUser {get_uid()} joining lobby {lobby_id}\n")
        out, status = self.svc.join(lobby_id, get_uid())
        return jsonify(out), status

    def leave_lobby(self, lobby_id: str):
        out, status = self.svc.leave(lobby_id, get_uid())
        if status == 204:
            return ("", 204)
        return jsonify(out), status

    def lobby_games(self, lobby_id: str):
        games, status = self.svc.get_lobby_games(lobby_id)
        return jsonify({"games": games}), status

    def lobby_start(self, lobby_id: str):
        out, status = self.svc.start_lobby(lobby_id, get_uid())
        return jsonify(out), status

    def lobby_stop(self, lobby_id: str):
        out, status = self.svc.stop_lobby(lobby_id, get_uid())
        return jsonify(out), status

    def lobby_match(self, lobby_id: str):
        out, status, headers = self.svc.match(lobby_id, get_uid())

        if status == 204:
            resp = make_response("", 204)
        else:
            resp = jsonify(out)
            resp.status_code = status

        for k, v in headers.items():
            resp.headers[k] = v
        return resp

    def lobby_users(self, lobby_id: str):
        users, status = self.svc.get_lobby_users(lobby_id)
        return jsonify({"users": users}), status

    def join_by_code(self, code: str):
        lid = Lobby.get_id_by_code(code)

        if not lid:
            return jsonify({"error": "Invalid lobby code."}), 400
        
        lobby = self.svc.repo.get_lobby(lid)
        if not lobby:
            return jsonify({"error": "Lobby does not exist."}), 404
        out, status = self.svc.join(lobby.id, get_uid())
        # Always return lobby_id for navigation
        out["lobby_id"] = lobby.id
        return jsonify(out), status

    def active_lobbies(self):
        uid = get_uid()
        out, status = self.svc.get_active_lobbies_for_user(uid)
        return jsonify(out), status