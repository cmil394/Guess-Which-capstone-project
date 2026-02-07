from flask import Blueprint, jsonify, request
from services import AuthService
from services.game_template_service import GameTemplateService

class GameTemplateController:
    def __init__(self, svc: GameTemplateService, auth: AuthService):
        self.svc = svc
        self.auth = auth
        self._bp = Blueprint("game_templates", __name__)
        self._wire_routes()

    def get_bp(self) -> Blueprint:
        return self._bp

    def _wire_routes(self):
        bp = self._bp
        require_auth = self.auth.require_auth

        bp.add_url_rule("/templates", view_func=require_auth(self.create_template), methods=["POST"])
        bp.add_url_rule("/templates", view_func=require_auth(self.get_all_templates), methods=["GET"])
        bp.add_url_rule("/templates/mine", view_func=require_auth(self.get_my_templates), methods=["GET"])
        bp.add_url_rule("/templates/<string:template_id>", view_func=require_auth(self.get_template), methods=["GET"])
        bp.add_url_rule("/templates/<string:template_id>", view_func=require_auth(self.edit_template), methods=["PATCH"])
        bp.add_url_rule("/templates/<string:template_id>", view_func=require_auth(self.delete_template), methods=["DELETE"])

    def create_template(self):
        data = request.get_json(silent=True) or {}
        out, status = self.svc.create(data)
        return jsonify(out), status

    def get_template(self, template_id: str):
        out, status = self.svc.get(template_id)
        return jsonify(out), status
    
    def get_all_templates(self):
        out, status = self.svc.get_all()
        return jsonify(out), status

    def get_my_templates(self):
        out, status = self.svc.get_my_templates()
        return jsonify(out), status

    def edit_template(self, template_id: str):
        data = request.get_json(silent=True) or {}
        out, status = self.svc.edit(template_id, data)
        return jsonify(out), status

    def delete_template(self, template_id: str):
        out, status = self.svc.delete(template_id)
        return ("", 204) if status == 204 else (jsonify(out), status)