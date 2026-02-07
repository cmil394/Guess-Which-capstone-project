from typing import Tuple, Dict, Any, List
from datetime import datetime
from flask import g
import uuid

class GameTemplateService:
    def __init__(self, repo, auth):
        self.repo = repo
        self.auth = auth

    def _get_current_user_id(self) -> str:
        if not hasattr(g, 'user') or not g.user:
            raise ValueError("No authenticated user found")
        
        if isinstance(g.user, dict):
            return g.user.get('id') or g.user.get('user_id')
        else:
            return g.user.id

    def create(self, data: Dict[str, Any]) -> Tuple[Dict[str, Any], int]:
        try:
            required_fields = [
                "name", "cap", "mode", "time_setting", "increment",
                "allow_fs", "card_num", "deck"
            ]
            missing = [f for f in required_fields if f not in data]
            if missing:
                return {"error": f"Missing required fields: {', '.join(missing)}"}, 400

            user_id = self._get_current_user_id()
            template_id = str(uuid.uuid4())

            deck_id = data["deck"]
            deck = self.repo.get_deck(deck_id)

            if not deck:
                deck_data = {"id": "default", "name": "Default Deck"}
            else:
                # Use DTO so it includes all relevant deck info (cards, etc.)
                deck_data = deck.dto() if hasattr(deck, "dto") else deck.to_dict() 

            from models import GameTemplate
            template = GameTemplate(
                id=template_id,
                user_id=user_id,
                name=data["name"],
                description=data.get("description"),
                cap=data["cap"],
                mode=data["mode"],
                time_setting=data["time_setting"],
                increment=data["increment"],
                allow_fs=data["allow_fs"],
                card_num=data["card_num"],
                deck=deck_data,
                lobby_time=data.get("lobby_time"),
                playing=data.get("playing"),
                max_pen=data.get("max_pen"),
            )

            self.repo.save_game_template(template)

            user = self.repo.get_user(user_id)
            if not user:
                return {"error": "User not found"}, 404

            user.add_template(template_id)
            self.repo.save_user(user)
            return template.to_dict(), 201

        except ValueError as e:
            return {"error": str(e)}, 401
        except Exception as e:
            import traceback
            print(f"Exception in create: {str(e)}")
            print(traceback.format_exc())
            return {"error": str(e)}, 500

    def get_all(self) -> Tuple[List[Dict[str, Any]], int]:
        try:
            user_id = self._get_current_user_id()
            templates = self.repo.list_game_templates_by_user(user_id)
            return [t.to_dict() for t in templates], 200

        except ValueError as e:
            return {"error": str(e)}, 401
        except Exception as e:
            return {"error": str(e)}, 500

    def edit(self, template_id: str, data: Dict[str, Any]) -> Tuple[Dict[str, Any], int]:
        try:
            user_id = self._get_current_user_id()
            template = self.repo.get_game_template(template_id)
            if not template:
                return {"error": "Template not found"}, 404

            if template.user_id != user_id:
                return {"error": "Unauthorized"}, 403

            allowed_fields = [
                "name",
                "description",
                "cap",
                "mode",
                "time_setting",
                "increment",
                "allow_fs",
                "card_num",
                "deck",
                "lobby_time",
                "playing",
                "max_pen"
            ]

            for field_name in allowed_fields:
                if field_name in data:
                    setattr(template, field_name, data[field_name])
            template.updated_at = datetime.utcnow()

            if "deck" in data:
                deck_id = data["deck"]
                deck = self.repo.get_deck(deck_id)
                if not deck:
                    template.deck = {"id": "default", "name": "Default Deck"}
                else:
                    template.deck = deck.dto()


            self.repo.update_game_template(template)
            
            return template.to_dict(), 200

        except ValueError as e:
            return {"error": str(e)}, 401
        except Exception as e:
            return {"error": str(e)}, 500
        
    def get(self, template_id: str) -> Tuple[Dict[str, Any], int]:
        try:
            user_id = self._get_current_user_id()
            template = self.repo.get_game_template(template_id)
            if not template:
                return {"error": "Template not found"}, 404

            if template.user_id != user_id:
                return {"error": "Unauthorized"}, 403

            return template.to_dict(), 200

        except ValueError as e:
            return {"error": str(e)}, 401
        except Exception as e:
            import traceback
            print(f"Exception in get: {str(e)}")
            print(traceback.format_exc())
            return {"error": str(e)}, 500

    def delete(self, template_id: str) -> Tuple[Dict[str, Any], int]:
        try:
            user_id = self._get_current_user_id()
            
            # Check template exists and belongs to user
            template = self.repo.get_game_template(template_id)
            if not template:
                return {"error": "Template not found"}, 404
            
            if template.user_id != user_id:
                return {"error": "Unauthorized"}, 403

            self.repo.delete_game_template(template_id)

            user = self.repo.get_user(user_id)
            if user:
                user.remove_template(template_id)
                self.repo.save_user(user)
            return {}, 204

        except ValueError as e:
            return {"error": str(e)}, 401
        except Exception as e:
            return {"error": str(e)}, 500

    def get_my_templates(self) -> Tuple[List[Dict[str, Any]], int]:
        try:
            user_id = self._get_current_user_id()

            # Get user 
            user = self.repo.get_user(user_id)
            if not user:
                return {"error": "User not found"}, 404

            if not user.template_ids:
                return [], 200

            # Bulk query 
            templates = []
            for i in range(0, len(user.template_ids), 10):
                batch_ids = user.template_ids[i : i + 10]
                batch = list(self.repo._game_templates.query_field("id", "in", batch_ids))
                templates.extend(batch)

            return [t.to_dict() for t in templates], 200

        except ValueError as e:
            return {"error": str(e)}, 401
        except Exception as e:
            import traceback
            print(f"Exception in get_my_templates: {str(e)}")
            print(traceback.format_exc())
            return {"error": str(e)}, 500