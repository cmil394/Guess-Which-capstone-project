from typing import Tuple, Dict, Any, List
from repo import Repo
from models import GameSetting

# TODO: WORK IN PROGRESS, THIS IS NOT COMPLETE
class GameSettingService:
    def __init__(self, repo: Repo):
        self.repo = repo

    def get(self, gs_id: str) -> Tuple[Dict[str, Any], int]:
        gs = self.repo.get_game_setting(gs_id)
        if not gs:
            return {"error": "Not found"}, 404
        return gs.to_dict(), 200

    def edit(self, gs_id: str, data: Dict[str, Any]) -> Tuple[Dict[str, Any], int]:
        gs = self.repo.get_game_setting(gs_id)
        if not gs:
            return {"error": "Not found"}, 404
        for k_src, k_dst in [
            ("time_limit", "time_limit"),
            ("move_increment", "move_increment"),
            ("allow_freestyle", "allow_freestyle"),
            ("card_num", "card_num"),
        ]:
            if k_src in (data or {}):
                setattr(gs, k_dst, data[k_src])
        # Deck/tags handling can be added here if your model supports it.
        self.repo.update_game_setting(gs)
        return gs.to_dict(), 200

    def delete(self, gs_id: str) -> Tuple[Dict[str, Any], int]:
        if not self.repo.get_game_setting(gs_id):
            return {"error": "Not found"}, 404
        self.repo.delete_game_setting(gs_id)
        return {}, 204
