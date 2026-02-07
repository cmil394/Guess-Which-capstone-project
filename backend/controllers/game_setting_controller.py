from flask import Blueprint, jsonify, request
from services import AuthService
from services.game_setting_service import GameSettingService

# TODO: WORK IN PROGRESS, THIS IS NOT COMPLETE
class GameSettingController:
    def __init__(self, svc: GameSettingService, auth: AuthService):
        self.svc = svc
        self.auth = auth
        self._bp = Blueprint("game_settings", __name__)
        self._wire_routes()

    def get_bp(self) -> Blueprint:
        return self._bp

    def _wire_routes(self):
        bp = self._bp
        require_auth = self.auth.require_auth

        bp.add_url_rule("/game_settings/<string:gs_id>", view_func=require_auth(self.get_setting), methods=["GET"])
        bp.add_url_rule("/game_settings/<string:gs_id>", view_func=require_auth(self.edit_setting), methods=["PATCH"])
        bp.add_url_rule("/game_settings/<string:gs_id>", view_func=require_auth(self.delete_setting), methods=["DELETE"])

    def get_setting(self, gs_id: str):
        out, status = self.svc.get(gs_id)
        return jsonify(out), status

    def edit_setting(self, gs_id: str):
        out, status = self.svc.edit(gs_id, request.get_json(silent=True) or {})
        return jsonify(out), status

    def delete_setting(self, gs_id: str):
        out, status = self.svc.delete(gs_id)
        return ("", 204) if status == 204 else (jsonify(out), status)
