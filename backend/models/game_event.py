from dataclasses import dataclass, field
from typing import Dict, Any, Optional
from datetime import datetime, timezone

# Helper to convert different formats of time to datetime
def _parse_time(x: Any) -> Optional[datetime]:
    if x is None:
        return None
    if isinstance(x, datetime):
        return x
    try:
        return datetime.fromisoformat(x)
    except Exception:
        return None


@dataclass
class GameEvent:
    time: datetime = field(default_factory=datetime.utcnow)
    move_order: int = 0
    type: str = ""           # e.g. "QUESTION", "ANSWER", "GUESS" etc.
    game_id: str = ""
    player_id: str = ""
    opponent_id: str = ""
    payload: Dict = field(default_factory=dict)

    @classmethod
    def from_dict(cls, d: Dict[str, Any] | None) -> Optional["GameEvent"]:
        if not isinstance(d, dict):
            return None
        
        kwargs = {
            "time": _parse_time(d.get("time")) or datetime.now(timezone.utc),
            "move_order": int(d.get("move_order", 0)),
            "type": d.get("type", ""),
            "game_id": d.get("game_id", ""),
            "player_id": d.get("player_id", ""),
            "opponent_id": d.get("opponent_id", ""),
            "payload": d.get("payload") or {}
        }

        return cls(**kwargs)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "time": self.time,
            "move_order": self.move_order,
            "type": self.type,
            "game_id": self.game_id,
            "player_id": self.player_id,
            "opponent_id": self.opponent_id,
            "payload": self.payload,
        }

