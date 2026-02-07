from flask import Blueprint, jsonify, request, g
from services import AuthService
from services.deck_service import DeckService
from services.classroom_service import ClassroomService
from typing import Tuple, Dict, Any

class DeckController:
    def __init__(self, svc: DeckService, auth: AuthService):
        self.svc = svc
        self.auth = auth
        self._bp = Blueprint("deck", __name__)
        self._wire_routes()

    def get_bp(self) -> Blueprint:
        return self._bp

    def _wire_routes(self):
        bp = self._bp
        require_auth = self.auth.require_auth

        # Decks
        bp.add_url_rule("/decks", view_func=require_auth(self.create_deck), methods=["POST"])
        bp.add_url_rule("/decks", view_func=require_auth(self.get_all_decks), methods=["GET"])
        bp.add_url_rule("/decks/mine", view_func=require_auth(self.get_my_decks), methods=["GET"])
        bp.add_url_rule("/decks/available",view_func=require_auth(self.get_available_decks),methods=["GET"])
        bp.add_url_rule("/decks/<string:deck_id>", view_func=require_auth(self.get_deck), methods=["GET"])
        bp.add_url_rule("/decks/<string:deck_id>", view_func=require_auth(self.delete_deck), methods=["DELETE"])
        bp.add_url_rule("/decks/<string:deck_id>", view_func=require_auth(self.update_deck), methods=["PATCH"])
        bp.add_url_rule("/classrooms/<string:classroom_id>/decks",view_func=require_auth(self.list_classroom_decks),methods=["GET"])
        bp.add_url_rule("/classrooms/<string:classroom_id>/decks/<string:deck_id>/attach",view_func=require_auth(self.attach_to_classroom), methods=["POST"])

        # Cards
        bp.add_url_rule("/decks/<string:deck_id>/cards", view_func=require_auth(self.list_cards), methods=["GET"])
        bp.add_url_rule("/decks/<string:deck_id>/cards", view_func=require_auth(self.remove_all_cards), methods=["DELETE"])
        bp.add_url_rule("/decks/<string:deck_id>/cards", view_func=require_auth(self.add_card), methods=["POST"])
        bp.add_url_rule("/decks/<string:deck_id>/cards/bulk", view_func=require_auth(self.bulk_add_cards), methods=["POST"])
        bp.add_url_rule("/decks/<string:deck_id>/cards/<string:card_id>", view_func=require_auth(self.get_card), methods=["GET"])
        bp.add_url_rule("/decks/<string:deck_id>/cards/<string:card_id>", view_func=require_auth(self.remove_card), methods=["DELETE"])
        bp.add_url_rule("/decks/<string:deck_id>/cards/<string:card_id>", view_func=require_auth(self.edit_card), methods=["PATCH"])

    # Handlers
    def get_deck(self, deck_id: str):
        out, status = self.svc.get(deck_id)
        print(deck_id)
        return jsonify(out), status

    def get_all_decks(self):
        out, status = self.svc.list()
        return jsonify(out), status

    def create_deck(self):
        out, status = self.svc.create(request.get_json(silent=True) or {})
        return jsonify(out), status

    def delete_deck(self, deck_id: str):
        user_id = g.user["uid"]
        out, status = self.svc.delete(deck_id, user_id=user_id)
        return ("", 204) if status == 204 else (jsonify(out), status)

    def list_cards(self, deck_id: str):
        out, status = self.svc.list_cards(deck_id)
        return jsonify(out), status

    def get_card(self, deck_id: str, card_id: str):
        out, status = self.svc.get_card(deck_id, card_id)
        return jsonify(out), status

    def add_card(self, deck_id: str):
        user_id = g.user["uid"]
        out, status = self.svc.add_card(deck_id, request.get_json(silent=True) or {}, user_id=user_id)
        return jsonify(out), status

    def remove_card(self, deck_id: str, card_id: str):
        user_id = g.user["uid"]
        out, status = self.svc.remove_card(deck_id, card_id, user_id=user_id)
        return ("", 204) if status == 204 else (jsonify(out), status)

    def remove_all_cards(self, deck_id: str):
        user_id = g.user["uid"]
        out, status = self.svc.remove_all_cards(deck_id, user_id=user_id)
        return ("", 204) if status == 204 else (jsonify(out), status)

    def edit_card(self, deck_id: str, card_id: str):
        user_id = g.user["uid"]
        out, status = self.svc.edit_card(deck_id, card_id, request.get_json(silent=True) or {}, user_id=user_id)
        return jsonify(out), status

    def update_deck(self, deck_id: str):
        user_id = g.user["uid"]
        out, status = self.svc.update(deck_id, request.get_json(silent=True) or {}, user_id=user_id)
        return jsonify(out), status

    def get_my_decks(self):
        out, status = self.svc.list_mine()
        return jsonify(out), status

    def upload_icon(self, deck_id: str, card_id: str):
        if 'icon' not in request.files:
            return jsonify({"error": "No icon file provided"}), 400
        
        file = request.files['icon']
        if file.filename == '':
            return jsonify({"error": "No file selected"}), 400
        
        # Read file and convert to base64 data URL
        import base64
        file_data = file.read()
        file_type = file.content_type or 'image/png'
        base64_data = base64.b64encode(file_data).decode('utf-8')
        data_url = f"data:{file_type};base64,{base64_data}"
        
        # Update card with icon data
        out, status = self.svc.edit_card(deck_id, card_id, {"icon": data_url})
        return jsonify(out), status
    
    def bulk_add_cards(self, deck_id: str):
        user_id = g.user["uid"]
        data = request.get_json(silent=True) or {}
        cards = data.get("cards", [])
        out, status = self.svc.bulk_add_cards(deck_id, cards, user_id=user_id)
        return jsonify(out), status
    
    def attach_to_classroom(self, classroom_id: str, deck_id: str):
        out, status = self.svc.attach_to_classroom(classroom_id, deck_id)
        return jsonify(out), status

    def list_classroom_decks(self, classroom_id: str):
        out, status = self.svc.list_classroom_decks(classroom_id)
        return jsonify(out), status
    
    def get_available_decks(self):
        user_id = g.user["uid"]
        repo = self.svc.repo  
        deck_service = DeckService(repo)
        classroom_service = ClassroomService(repo)

        # Get personal decks
        my_decks, _ = deck_service.list_mine()
        # Get decks from classrooms the user is enrolled in
        enrolled_decks, _ = classroom_service.get_enrolled_classroom_decks(user_id)
        # Merge and deduplicate by deck ID
        all_decks = {d["id"]: d for d in (my_decks + enrolled_decks)}.values()

        return jsonify(list(all_decks)), 200