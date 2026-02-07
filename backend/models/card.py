from dataclasses import dataclass, field
from typing import List, Optional, Any, Dict, Iterable
import uuid


@dataclass
class Card:
    id: str = field(default_factory=lambda: str(uuid.uuid4()))
    title: Optional[str] = None
    description: Optional[str] = None
    category: Optional[str] = None
    tags: List[str] = field(default_factory=list)
    icon: Optional[str] = None
    in_play: bool = False
    face_up: bool = True

    def dto(self)->dict:
        return {
            "id" : self.id,
            "title" : self.title,
            "description" : self.description,
            "category": self.category,
            "icon": self.icon,
        }

    def play_card(self)->None:
        self.in_play = True
    
    def unplay_card(self)->None:
        self.in_play = False
    
    def flip_up(self)->None:
        self.face_up = True
    
    def flip_down(self)->None:
        self.face_up = False
    
    def playing_card(self)->bool:
        return self.in_play
    
    def is_face_up(self)->bool:
        return self.face_up
    
    def get_id(self)->str:
        return self.id

    # --- Getters / Setters ---
    def set_id(self, value: str) -> None:
        if not value:
            raise ValueError("id cannot be empty")
        self.id = value
    
    def get_title(self) -> Optional[str]:
        return self.title
    
    def set_title(self, value: Optional[str]) -> None:
        self.title = value or None
    
    def get_description(self) -> Optional[str]:
        return self.description
    
    def set_description(self, value: Optional[str]) -> None:
        self.description = value or None
    
    def get_category(self) -> Optional[str]:
        return self.category
    
    def set_category(self, value: Optional[str]) -> None:
        self.category = value or None
    
    def get_icon(self) -> Optional[str]:
        return self.icon
    
    def set_icon(self, value: Optional[str]) -> None:
        self.icon = value or None
    
    def get_tags(self) -> List[str]:
        # return a copy to prevent external mutation
        return list(self.tags)
    
    def set_tags(self, values: Optional[Iterable[str]]) -> None:
        self.tags = [str(v) for v in (values or [])]
    
    def add_tag(self, value: str) -> None:
        v = str(value)
        if v and v not in self.tags:
            self.tags.append(v)
    
    def remove_tag(self, value: str) -> bool:
        try:
            self.tags.remove(value)
            return True
        except ValueError:
            return False
    
    def clear_tags(self) -> None:
        self.tags.clear()
    
    def is_in_play(self) -> bool:
        return self.in_play
    
    def set_in_play(self, value: bool) -> None:
        self.in_play = bool(value)
    
    def is_face_up(self) -> bool:
        return self.face_up
    
    def set_face_up(self, value: bool) -> None:
        self.face_up = bool(value)
    
    @classmethod
    def from_dict(cls, d: Dict[str, Any] | None) -> Optional["Card"]:
        if not isinstance(d, dict):
            return None
        
        kwargs = {
            "title": d.get("title"),
            "description": d.get("description"),
            "category": d.get("category"),
            "tags": list(d.get("tags") or []),
            "icon": d.get("icon"),
            "in_play": bool(d.get("in_play", False)),
            "face_up": bool(d.get("face_up", True))
        }

        if isinstance(d.get("id"), str):
            kwargs["id"] = d["id"]
        
        return cls(**kwargs)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "id": self.id,
            "title": self.title,
            "description": self.description,
            "category": self.category,
            "tags": list(self.tags),
            "icon": self.icon,
            "in_play": self.in_play,
            "face_up": self.face_up,
        }
