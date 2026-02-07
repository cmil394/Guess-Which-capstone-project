from dataclasses import dataclass, field
from typing import Optional, List, Any, Dict

from .deck import Deck
from .card import Card

_DEFAULT_CARD_NUM = 15
_DEFAULT_MOVE_INC = 2
_DEFAULT_TIME_LIMIT = 300

@dataclass(slots=True)
class GameSetting:
    time_limit: int = _DEFAULT_TIME_LIMIT
    move_increment: int = _DEFAULT_MOVE_INC
    allow_fs: bool = True
    deck: Optional[Deck] = field(default_factory=Deck.get_default)
    card_num: int = _DEFAULT_CARD_NUM
    max_pens: int = 3
    twists: List[Card] = field(default_factory=list) # DEPRECATED

    # ---------- getters ----------
    def get_time_limit(self) -> int:
        return self.time_limit

    def get_move_increment(self) -> int:
        return self.move_increment

    def is_freestyle(self) -> bool:
        return self.allow_fs

    def get_twists(self) -> List[Card]:
        return self.twists

    def get_deck(self) -> Optional[Deck]:
        return self.deck

    def get_card_num(self) -> Optional[int]:
        return self.card_num

    def get_max_penalties(self) -> int:
        """Max penalties before a player loses"""
        return int(self.max_pens)

    # ---------- setters ----------
    def set_time_limit(self, value: Optional[int]) -> None:
        if value is not None and value < 0:
            raise ValueError("time_limit must be >= 0 or None")
        self.time_limit = value

    def set_move_increment(self, value: Optional[int]) -> None:
        if value is not None and value < 0:
            raise ValueError("move_increment must be >= 0 or None")
        self.move_increment = value

    def make_freestyle(self) -> None:
        self.allow_fs = True
    
    def make_defined(self) -> None:
        self.allow_fs = False

    def set_deck(self, value: Optional[Deck]) -> None:
        self.deck = value

    def set_card_num(self, value: Optional[int]) -> None:
        if value is not None and value <= 0:
            raise ValueError("card_num must be > 0 or None")
        self.card_num = value
    
    def set_max_penalties(self, value: int) -> None:
        v = int(value)
        if v <= 0:
            raise ValueError("max_penalties must be > 0")
        self.max_pens = v
     
    def dto(self)->Dict:
        return {
            "time_limit": self.time_limit,
            "move_increment": self.move_increment,
            "allow_fs": self.allow_fs,
            "card_num": self.card_num,
            "deck": (self.deck.dto() if self.deck else None),
            "max_pens": self.max_pens,
        }

    # factory method for default settings
    @classmethod
    def get_default(cls) -> "GameSetting":
        return cls()
    
    @classmethod
    def from_dict(cls, d: Dict[str, Any] | None) -> Optional["GameSetting"]:
        if not isinstance(d, dict):
            return None

        kwargs = {
            "allow_fs": bool(d.get("allow_fs", True)),
        }
        if d.get("move_increment") is not None:
            kwargs["move_increment"] = int(d["move_increment"])
        if d.get("card_num") is not None:
            kwargs["card_num"] = int(d["card_num"])
        if d.get("time_limit") is not None:
            kwargs["time_limit"] = int(d["time_limit"])
        if d.get("max_pens") is not None:
            kwargs["max_pens"] = int(d["max_pens"])

        deck_val = d.get("deck")
        if isinstance(deck_val, dict):
            kwargs["deck"] = Deck.from_dict(deck_val)

        return cls(**kwargs)


    def to_dict(self) -> Dict[str, Any]:
        return {
            "time_limit": self.time_limit,
            "move_increment": self.move_increment,
            "allow_fs": self.allow_fs,
            "deck": (self.deck.to_dict() if self.deck else None),
            "card_num": self.card_num,
            "max_pens": self.max_pens,
        }