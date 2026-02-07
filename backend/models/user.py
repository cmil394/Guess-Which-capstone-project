from dataclasses import dataclass, field
from typing import Optional, Dict, List, Any
from enum import Enum
from datetime import datetime
import uuid

from .game_event import _parse_time
from .player import Player


class UserStatus(Enum):
    ONLINE = "online"
    OFFLINE = "offline"
    IN_LOBBY = "in_lobby"
    IN_GAME = "in_game"


@dataclass
class Stats:
    "TODO:Figure out other player specific stats"
    game_no: int = 0
    won: int = 0
    lost: int = 0

    @classmethod
    def from_dict(cls, d: Dict[str, Any] | None) -> Optional["Stats"]:
        if not isinstance(d, dict):
            return None
        return cls(
            game_no=int(d.get("game_no", 0) or 0),
            won=int(d.get("won", 0) or 0),
            lost=int(d.get("lost", 0) or 0),
        )

    def to_dict(self) -> Dict[str, Any]:
        return {
            "game_no": self.game_no,
            "won": self.won,
            "lost": self.lost,
        }

class UserRole(Enum):
    TEACHER = "Teacher"
    STUDENT = "Student"

@dataclass
class User:
    id: str = field(default_factory=lambda: str(uuid.uuid4()))
    name: Optional[str] = None
    stats: Stats = field(default_factory=Stats)
    user_status: UserStatus = UserStatus.ONLINE
    user_role: UserRole = UserRole.STUDENT
    connection_id: Optional[str] = None  # socket id
    game_id: Optional[str] = None
    lobby_id: Optional[str] = None
    created_at: datetime = field(default_factory=datetime.utcnow)
    deck_ids: List[str] = field(default_factory=list)
    template_ids: List[str] = field(default_factory=list)
    created_classroom_ids: List[str] = field(default_factory=list)
    enrolled_classroom_ids: List[str] = field(default_factory=list)

    # --- Getters ---
    def get_id(self) -> str:
        return self.id

    def get_name(self) -> Optional[str]:
        return self.name

    def get_stats(self) -> Stats:
        return self.stats

    def get_user_status(self) -> UserStatus:
        return self.user_status

    def get_user_role(self) -> UserRole:
        return self.user_role

    def get_connection_id(self) -> Optional[str]:
        return self.connection_id

    def get_game_id(self) -> Optional[str]:
        return self.game_id

    def get_lobby_id(self) -> Optional[str]:
        return self.lobby_id

    def get_created_at(self) -> datetime:
        return self.created_at

    def get_deck_ids(self) -> List[str]:
        return self.deck_ids

    # --- Setters ---
    def set_id(self, id: str) -> None:
        self.id = id

    def set_name(self, name: str) -> None:
        self.name = name

    def set_stats(self, stats: Stats) -> None:
        self.stats = stats

    def set_user_status(self, status: UserStatus) -> None:
        self.user_status = status

    def set_user_role(self, role: UserRole) -> None:
        self.user_role = role

    def set_connection_id(self, connection_id: str) -> None:
        self.connection_id = connection_id

    def set_game_id(self, game_id: str) -> None:
        self.game_id = game_id

    def set_lobby_id(self, lobby_id: str) -> None:
        self.lobby_id = lobby_id

    def set_deck_ids(self, deck_ids: List[str]) -> None:
        self.deck_ids = deck_ids

    def add_template(self, template_id: str) -> None:
        if template_id not in self.template_ids:
            self.template_ids.append(template_id)

    def remove_template(self, template_id: str) -> None:
        if template_id in self.template_ids:
            self.template_ids.remove(template_id)

    # ---- Messaging (replace with your socket layer) ----
    def send_message(self, message: str) -> None:
        print(f"[To {self.name} ({self.connection_id})]: {message}")

    # ---- State helpers ----
    def join_lobby(self, lobby_id) -> None:
        self.user_status = UserStatus.IN_LOBBY
        self.lobby_id = lobby_id

    def join_game(self, gid) -> None:
        self.user_status = UserStatus.IN_GAME
        self.game_id = gid

    def go_online(self) -> None:
        self.user_status = UserStatus.ONLINE

    def go_offline(self) -> None:
        self.user_status = UserStatus.OFFLINE

    def in_game(self) -> bool:
        return self.user_status == UserStatus.IN_GAME

    def to_player(self) -> Player:
        return Player(id=self.id, name=self.name, connection_id=self.connection_id)

    def dto(self) -> dict:
        return {"id": self.id, "name": self.name}

    @classmethod
    def from_dict(cls, d: Dict[str, Any] | None) -> Optional["User"]:
        if not isinstance(d, dict):
            return None

        kwargs = {
            "name": d.get("name"),
            "lobby_id": d.get("lobby_id"),
            "game_id": d.get("game_id"),
            "connection_id": d.get("connection_id"),
            "deck_ids": d.get("deck_ids") or [],
            "template_ids": d.get("template_ids") or [],
            "created_classroom_ids": d.get("created_classroom_ids") or [],
            "enrolled_classroom_ids": d.get("enrolled_classroom_ids") or [],
        }

        uid = d.get("id")
        if isinstance(uid, str):
            kwargs["id"] = uid

        s = Stats.from_dict(d.get("stats"))
        if s is not None:
            kwargs["stats"] = s

        status = d.get("user_status")
        if status is not None:
            if isinstance(status, UserStatus):
                kwargs["user_status"] = status
            else:
                try:
                    kwargs["user_status"] = UserStatus(status)
                except ValueError as e:
                    raise ValueError(
                        f"Invalid user_status={status!r}. "
                        f"Expected one of {[m.value for m in UserStatus]}."
                    ) from e

        role = d.get("user_role")
        if role is not None:
            if isinstance(role, UserRole):
                kwargs["user_role"] = role
            else:
                try:
                    kwargs["user_role"] = UserRole(role)
                except ValueError as e:
                    raise ValueError(
                        f"Invalid user_role={role!r}. "
                        f"Expected one of {[m.value for m in UserRole]}."
                    ) from e

        dt = _parse_time(d.get("created_at"))
        if dt is not None:
            kwargs["created_at"] = dt

        return cls(**kwargs)

    def to_dict(self, *, include_ephemeral: bool = False) -> Dict[str, Any]:
        out: Dict[str, Any] = {
            "id": self.id,
            "name": self.name,
            "stats": self.stats.to_dict() if self.stats else None,
            "user_status": self.user_status.value if isinstance(self.user_status, UserStatus) else self.user_status,
            "user_role": self.user_role.value if isinstance(self.user_role, UserRole) else self.user_role,
            "game_id": self.game_id,
            "lobby_id": self.lobby_id,
            "created_at": self.created_at,
            "deck_ids": self.deck_ids or [],
            "template_ids": self.template_ids or [],
            "created_classroom_ids": self.created_classroom_ids or [],
            "enrolled_classroom_ids": self.enrolled_classroom_ids or [],
        }
        if include_ephemeral:
            out["connection_id"] = self.connection_id
        return out


__all__ = ["User", "UserStatus", "Stats"]
