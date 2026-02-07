from dataclasses import dataclass, field
from datetime import datetime
from typing import Optional, Dict, Any

@dataclass
class GameTemplate:
    id: str = ""
    user_id: str = ""
    name: str = ""
    description: Optional[str] = None
    cap: Optional[int] = None
    mode: Optional[str] = None

    time_setting: Optional[int] = None
    increment: Optional[int] = None
    allow_fs: Optional[bool] = None
    card_num: Optional[int] = None
    deck: Optional[Dict[str, Any]] = None

    lobby_time: Optional[int] = None
    playing: Optional[bool] = None
    max_pen: Optional[int] = None

    created_at: datetime = field(default_factory=datetime.utcnow)
    updated_at: datetime = field(default_factory=datetime.utcnow)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "id": self.id,
            "user_id": self.user_id,
            "name": self.name,
            "description": self.description,
            "cap": self.cap,
            "mode": self.mode,
            "time_setting": self.time_setting,
            "increment": self.increment,
            "allow_fs": self.allow_fs,
            "card_num": self.card_num,
            "deck": self.deck,
            "lobby_time": self.lobby_time,
            "playing": self.playing,
            "max_pen": self.max_pen,
            "createdAt": self.created_at.isoformat(),
            "updatedAt": self.updated_at.isoformat(),
        }

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> "GameTemplate":
        return cls(
            id=data.get("id", ""),
            user_id=data.get("user_id", ""),
            name=data.get("name", ""),
            description=data.get("description"),
            cap=data.get("cap"),
            mode=data.get("mode"),
            time_setting=data.get("time_setting"),
            increment=data.get("increment"),
            allow_fs=data.get("allow_fs"),
            card_num=data.get("card_num"),
            deck=data.get("deck"),
            lobby_time=data.get("lobby_time"),
            playing=data.get("playing"),
            max_pen=data.get("max_pen"),
            created_at=datetime.fromisoformat(data["createdAt"]) if "createdAt" in data else datetime.utcnow(),
            updated_at=datetime.fromisoformat(data["updatedAt"]) if "updatedAt" in data else datetime.utcnow(),
        )