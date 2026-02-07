from dataclasses import dataclass, field
from typing import Optional, Any, Dict
import uuid

from .card import Card

@dataclass
class Player:
    id: str = field(default_factory=lambda: str(uuid.uuid4()))
    connection_id: Optional[str] = None
    name: Optional[str] = None
    picked_card_id: Optional[str] = None
    pen_count: int = 0

    def get_id(self) -> str:
        return self.id

    def set_selected_id(self, card_id: str)-> None:
        self.picked_card_id = card_id
    
    def get_selected_id(self) -> str:
        return self.picked_card_id

    def set_connection_id(self, sid)->None:
        self.connection_id = sid
    
    def get_connection_id(self)->str:
        return self.connection_id
    
    def apply_penalty(self)->None:
        self.pen_count += 1

    def get_penalties(self)->int:
        return self.pen_count
    
    def dto(self) -> dict:
        return {"id": self.id, "name": self.name, "pen_count": self.pen_count}

    @classmethod
    def from_dict(cls, d: Dict[str, Any] | None) -> Optional["Player"]:
        if not isinstance(d, dict):
            return None

        if not isinstance(d.get("id"), str):
            return None
        
        kwargs = {
            "id": d.get("id"),
            "name": d.get("name"),
            "picked_card_id": d.get("picked_card_id"),
            "pen_count": d.get("pen_count", 0),
        }

        if isinstance(d.get("connection_id"), str):
            kwargs["connection_id"] = d["connection_id"]
        
        return cls(**kwargs)

    def to_dict(self, *, include_ephemeral: bool = False) -> Dict[str, Any]:
        out = {
            "id": self.id,
            "name": self.name,
            "picked_card_id": self.picked_card_id,
            "pen_count": self.pen_count,
        }
        if include_ephemeral:
            out["connection_id"] = self.connection_id
        return out
