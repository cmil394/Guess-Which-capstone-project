from dataclasses import dataclass, field
from enum import Enum
from typing import List, Optional, Dict, Any, ClassVar, Tuple
from copy import deepcopy
import uuid  # ensure this is present at top

from .game_setting import GameSetting
from .user import Stats

# Per-process lock (Eventlet-friendly if present)
try:
    from eventlet.semaphore import Semaphore  # cooperative for greenlets
except Exception:
    from threading import Semaphore           # fallback for threads

class LobbyMode(Enum):
    PRIVATE = "private"
    ARENA = "arena"
    TOURNAMENT = "tournament"


@dataclass
class Lobby:
    classroom_id: Optional[str] = None
    setting: GameSetting = field(default_factory = GameSetting.get_default)
    id: str = field(default_factory=lambda: str(uuid.uuid4()))
    code: Optional[str] = None
    # Store only user IDs (strings). We still accept legacy construction with User objects and coerce in __post_init__.
    users: List[str] = field(default_factory=list)
    cap: int = 1000
    games: List[str] = field(default_factory=list)
    # Store only host_id; legacy "host" passed into constructor is coerced to host_id in __post_init__
    host_id: Optional[str] = None
    started: bool = False
    stats: Dict[str, Stats] = field(default_factory=dict)

    # Internal lock for atomic matchmaking
    _match_lock: Semaphore = field(
        default_factory=lambda: Semaphore(1),
        init=False,
        repr=False,
        compare=False,
    )

    ##=========Code Generation================#
    # Internal lock for code generation (stop race condition for code generation)
    _code_lock: ClassVar[Semaphore] = Semaphore(1)
    # Use Code alphabet that ignores symbols that can be mistaken as each other (eg, 0 and O)
    _ALPHABET: ClassVar[str] = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"
    _MIN_LEN: ClassVar[int] = 5
    _code_to_lobby: ClassVar[Dict[str, str]] = {}
    _lobby_to_code: ClassVar[Dict[str, str]] = {}
    _counter: ClassVar[int] = 0             # next numeric code (base-32)
    _length: ClassVar[int] = _MIN_LEN       # current code length (auto-expands if ever needed)
    _free_codes: ClassVar[List[str]] = []    # free codes that can be used

    # After initialisation (id is assigned), generate a lobby code
    def __post_init__(self):
        cls = type(self)  # mutate class-level state, not instance
        with cls._code_lock:
            # If lobby rehydrates with an existing code, register it
            if self.code is not None:
                owner = cls._code_to_lobby.get(self.code)
                if owner and owner != self.id:
                    raise ValueError(f"Code {self.code} already reserved by {owner}")
                cls._code_to_lobby[self.code] = self.id
                cls._lobby_to_code[self.id] = self.code
                return

            # If code already exists for this lobby, re-assign it
            if self.id in cls._lobby_to_code:
                self.code = cls._lobby_to_code[self.id]
                return

            #print(f"\nFree codes: {cls._free_codes}\n")

            # Reuse a freed code if available
            if len(cls._free_codes) > 0:
                self.code = cls._free_codes.pop()
            else:
                alph_no = len(cls._ALPHABET)
                # Expand length if we've exhausted this space
                if alph_no ** cls._length <= cls._counter:
                    cls._counter = 0
                    cls._length += 1

                code_no = alph_no ** cls._length

                # Generate codes until we find an unused one (paranoia/collision-safe)
                while True:
                    n = cls._counter
                    cls._counter += 1  # IMPORTANT: mutate class var, not instance

                    # Shuffle n so generation is less predictable
                    co_prime = 0x9E3779B1 % code_no
                    salt = 0x0DE1C1DE % code_no
                    n = (n * co_prime + salt) % code_no

                    # Convert n to base-32 using our alphabet
                    digits = []
                    x = n
                    for _ in range(cls._length):
                        digits.append(cls._ALPHABET[x % alph_no])
                        x //= alph_no
                    candidate = "".join(reversed(digits))

                    if candidate not in cls._code_to_lobby:
                        self.code = candidate
                        break

            # Register mappings
            cls._lobby_to_code[self.id] = self.code
            cls._code_to_lobby[self.code] = self.id


    # --- Getters ---
    def get_id(self) -> str:
        return self.id

    def get_code(self) -> Optional[str]:
        return self.code

    def get_classroom_id(self) -> Optional[str]:
        return self.classroom_id

    def get_setting(self) -> GameSetting:
        return self.setting


    def get_user_ids(self) -> List[str]:
        return list(self.users)

    def get_host_id(self) -> Optional[str]:
        return self.host_id

    def host_spectating(self) -> bool:
        # host is spectating if host_id is not among active user_ids
        return not (self.host_id and (self.host_id in self.users))

    def get_games(self) -> List[str]:
        return self.games

    def get_host(self) -> Optional[str]:
        return self.host_id

    def get_cap(self) -> int:
        return self.cap

    def has_started(self) -> bool:
        return self.started

    # --- Setters ---
    def set_id(self, id_: str) -> None:
        self.id = id_

    def set_classroom_id(self, classroom_id: str) -> None:
        self.classroom_id = classroom_id

    def set_setting(self, setting: GameSetting) -> None:
        self.setting = setting

    def set_host_id(self, host_id) -> None:
        self.host_id = host_id

    def set_cap(self, cap: int) -> None:
        self.cap = cap

    def add_game_id(self, game_id: str) -> None:
        self.games.append(game_id)

    # --- Actions ---
    def has_started(self)->bool:
        return self.started
       
    def dto(self) -> dict:
        return {
            "id": self.id,
            "settings": self.setting.dto(),
            "code": self.code,
            "cap": self.cap,
            "classroom_id": self.classroom_id,
            "host_id": self.host_id,
            "host_spec": self.host_spectating(),
            "mode": LobbyMode.PRIVATE.value,
            "started": self.started,
        }

    # --------- Stats getters/setters ---------
    def get_stats(self) -> Dict[str, Stats]:
        """Return a copy of all per-user stats for this lobby."""
        return deepcopy(self.stats)

    def get_user_stats(self, uid: str) -> Optional[Stats]:
        """Return a copy of a single user's stats, if present."""
        s = self.stats.get(uid)
        return deepcopy(s) if s else None

    def set_user_stats(self, uid: str, value: Stats | Dict[str, int]) -> None:
        """Set/replace stats for a single user (accepts Stats or dict with won/lost/game_no)."""
        if isinstance(value, Stats):
            self.stats[uid] = deepcopy(value)
        elif isinstance(value, dict):
            self.stats[uid] = Stats(
                won=int(value.get("won", 0)),
                lost=int(value.get("lost", 0)),
                game_no=int(value.get("game_no", 0)),
            )

    def set_stats(self, mapping: Dict[str, Stats | Dict[str, int]]) -> None:
        """Replace the entire stats map."""
        fixed: Dict[str, Stats] = {}
        for k, v in (mapping or {}).items():
            if isinstance(v, Stats):
                fixed[str(k)] = deepcopy(v)
            elif isinstance(v, dict):
                fixed[str(k)] = Stats(
                    won=int(v.get("won", 0)),
                    lost=int(v.get("lost", 0)),
                    game_no=int(v.get("game_no", 0)),
                )
        self.stats = fixed

    def clear_stats(self) -> None:
        """Clear all stats."""
        self.stats.clear()

    def start(self) -> None:
        self.started = True

    def stop(self) -> None:
        self.started = False

    # ID-centric membership helpers
    def has_user_id(self, uid: str) -> bool:
        return uid in self.users

    def add_user_id(self, uid: str) -> bool:
        """Add a user by id if there is room. Returns True on success (idempotent)."""
        if self.is_full():
            return False
        if self.host_id == uid and self.host_spectating():
            return False  # host can't join if spectating
        if uid in self.users:
            return True  # idempotent
        if not self.started:
            self.users.append(uid)
            return True
        return False

    def remove_user_id(self, uid: str) -> None:
        """Remove a user by id (no-op if absent)."""
        if uid in self.users:
            self.users.remove(uid)
        # Handle host leaving
        if self.host_id == uid:
            if len(self.users) == 0:
                # free code and drop host
                type(self)._free_codes.append(self.code)
                self.host_id = None
            else:
                # reassign to first user
                self.host_id = self.users[0]
    
    def remove_game(self, game_id: str) -> None:
        """Remove a game by id (no-op if absent)."""
        if game_id in self.games:
            self.games.remove(game_id)

    def is_full(self) -> bool:
        """Check if lobby reached capacity."""
        if self.cap is None:
            self.cap = 1000
        return len(self.users) >= self.cap

    def is_empty(self) -> bool:
        return len(self.users) == 0
    
    def find_matchup(self, candidates: List[str]) -> Optional[Tuple[str, str]]:
        """Find a pair of users to match up from the candidates list. Returns the pair or None if not found."""
        with self._match_lock:
            if len(candidates) < 2:
                return None

            # Simple pairing: just take the first two candidates
            a_id = candidates[0]
            b_id = candidates[1]

            return (a_id, b_id)
        
    def record_result(self, winner_id: str, loser_id: str) -> None:
        """Record the result of a match between two users in this lobby (basic stats only)."""
        if not winner_id or not loser_id or winner_id == loser_id:
            return

        def _ensure(uid: str) -> Stats:
            s = self.stats.get(uid)
            if s is None:
                s = Stats()
                self.stats[uid] = s
            return s

        w_stat: Stats = _ensure(winner_id)
        l_stat: Stats = _ensure(loser_id)

        w_stat.won += 1
        w_stat.game_no += 1
        l_stat.lost += 1
        l_stat.game_no += 1

    def stat_snapshot(self) -> Dict[str, Dict[str, int]]:
        """Return a snapshot of the stats as a dict of dicts (for JSON serialization)."""
        # Order by won desc, lost asc, game_no asc, uid lexicographically
        ordered_items = sorted(
            self.stats.items(),
            key=lambda kv: (-kv[1].won, kv[1].lost, kv[1].game_no, kv[0]),
        )
        return {uid: s.to_dict() for uid, s in ordered_items}

    def to_dict(self) -> Dict[str, Any]:
        return {
            "users": self.users,  # store user IDs
            "games": self.games,  # store game IDs
            "classroom_id": self.classroom_id,
            "id": self.id,
            "code": self.code,
            "cap": self.cap,
            "host_id": self.host_id,
            "setting": self.setting.to_dict(),
            "started": self.started,
            # serialize Stats objects
            "stats": {
                uid: {
                    "won": int(s.won),
                    "lost": int(s.lost),
                    "game_no": int(s.game_no),
                }
                for uid, s in (self.stats or {}).items()
            },
        }

    @classmethod
    def from_dict(cls, d: Dict[str, Any] | None) -> Optional["Lobby"]:
        if not isinstance(d, dict):
            return None

        kwargs = {
            "classroom_id": d.get("classroom_id"),
            "host_id": d.get("host_id"),
            "started": bool(d.get("started", False)),
        }

        if isinstance(d.get("id"), str):
            kwargs["id"] = d["id"]
        if isinstance(d.get("code"), str):
            kwargs["code"] = d["code"]
        if d.get("cap") is not None:
            kwargs["cap"] = int(d["cap"])

        s = d.get("setting")
        if isinstance(s, dict):
            kwargs["setting"] = GameSetting.from_dict(s)

        kwargs["users"] = d.get("users") or []
        kwargs["games"] = d.get("games") or []
        obj = cls(**kwargs)

        # hydrate stats -> Dict[str, Stats]
        raw_stats = d.get("stats") or {}
        fixed: Dict[str, Stats] = {}
        if isinstance(raw_stats, dict):
            for uid, s in raw_stats.items():
                if isinstance(s, dict):
                    fixed[str(uid)] = Stats(
                        won=int(s.get("won", 0)),
                        lost=int(s.get("lost", 0)),
                        game_no=int(s.get("game_no", 0)),
                    )
        obj.stats = fixed
        return obj

    @classmethod
    def get_id_by_code(cls, code: str) -> Optional[str]:
        """Return the lobby id for a given code, or None if not found."""
        return cls._code_to_lobby.get(code.upper())
