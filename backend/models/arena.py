from dataclasses import dataclass, field, asdict
from typing import Dict, Optional, Any, List, Tuple
from datetime import datetime, timedelta, timezone
from copy import deepcopy
import time
from collections import deque
from typing import Deque

from .lobby import Lobby, LobbyMode
from .game_setting import GameSetting

@dataclass
class LBEntry:
    # Position is computed (1-based). Ties on points share the same position.
    position: int = 0
    wins: int = 0
    losses: int = 0
    games: int = 0
    points: int = 0


@dataclass
class ArenaScoring:
    base_win_points: int = 1            # standard points for winning
    upset_bonus_cap: int = 5            # max bonus points for an upset win
    loser_upset_penalty: int = 1        # penalty points for losing an upset
    min_games_full_credit: int = 10     # games needed to fully trust win rate
    pos_gap_weight: float = 0.5         # weight of position gap component [0..1]
    quality_weight: float = 1.0         # weight of opponent quality component [0..1]

    def compute(
        self,
        winner_pos: int,
        loser_pos: int,
        loser_entry: Optional["LBEntry"] = None,
    ) -> Tuple[int, int]:
        """
        Return (win_delta_points, lose_delta_points) for the winner/loser.
        Upset bonus scales with:
          - Opponent quality ~ win_rate * credibility(games)
          - Position gap (normalized, capped)
        """
        upset = winner_pos > loser_pos
        gap = max(0, winner_pos - loser_pos)
        # Normalize gap into [0,1] with a small cap (tune denominator as needed)
        gap_factor = min(1.0, gap / 5.0)

        quality = 0.0
        if loser_entry and loser_entry.games > 0:
            win_rate = loser_entry.wins / max(1, loser_entry.games)
            cred = min(1.0, loser_entry.games / max(1, self.min_games_full_credit))
            quality = win_rate * cred  # 0..1

        bonus = 0
        if upset:
            raw = (
                self.upset_bonus_cap
                * (self.quality_weight * quality + self.pos_gap_weight * gap_factor)
            )
            bonus = max(1, int(round(min(self.upset_bonus_cap, raw))))

        win_delta = int(self.base_win_points + bonus)
        lose_delta = int(self.loser_upset_penalty if upset else 0)
        return win_delta, lose_delta

    def to_dict(self) -> Dict[str, Any]:
        return {
            "base_win_points": int(self.base_win_points),
            "upset_bonus_cap": int(self.upset_bonus_cap),
            "loser_upset_penalty": int(self.loser_upset_penalty),
            "min_games_full_credit": int(self.min_games_full_credit),
            "pos_gap_weight": float(self.pos_gap_weight),
            "quality_weight": float(self.quality_weight),
        }

    @classmethod
    def from_dict(cls, d: Dict[str, Any] | None) -> "ArenaScoring":
        d = d or {}
        return cls(
            base_win_points=int(d.get("base_win_points", 1)),
            upset_bonus_cap=int(d.get("upset_bonus_cap", 5)),
            loser_upset_penalty=int(d.get("loser_upset_penalty", 1)),
            min_games_full_credit=int(d.get("min_games_full_credit", 10)),
            pos_gap_weight=float(d.get("pos_gap_weight", 0.5)),
            quality_weight=float(d.get("quality_weight", 1.0)),
        )


@dataclass
class Arena(Lobby):
    # Duration to host continuous matchmaking (seconds)
    lobby_time: int = 30 * 60  # default 30 minutes
    # Timing metadata
    started_at_utc: Optional[str] = None
    ends_at_utc: Optional[str] = None
    leaderboard: Dict[str, LBEntry] = field(default_factory=dict)
    # Scoring configuration (kept with the arena)
    scoring: ArenaScoring = field(default_factory=ArenaScoring)
    # Arena-only matchmaking memory
    # uid -> recent opponents queue (newest first, capped)
    recent_opponents: Dict[str, Deque[str]] = field(default_factory=dict)
    waiting_since: Dict[str, float] = field(default_factory=dict)

    _quick_factor: float = 0    # fraction of lobby_time before relaxing diversity (100%)
    _recent_keep: int = 5       # keep last N opponents (fixed small cap)

    # ----------------- Lifecycle -----------------
    def start(self, now: Optional[datetime] = None) -> None:
        super().start()
        n = now or datetime.now(timezone.utc)
        self.started_at_utc = n.isoformat()
        self.ends_at_utc = (n + timedelta(seconds=self.lobby_time)).isoformat()

    def stop(self) -> None:
        super().stop()
        self.waiting_since.clear()

    # ----------------- Time helpers -----------------
    def has_time_left(self, now: Optional[datetime] = None) -> bool:
        if not self.started or not self.ends_at_utc:
            return True
        n = (now or datetime.now(timezone.utc))
        try:
            end = datetime.fromisoformat(self.ends_at_utc)
        except ValueError:
            return True
        return n < end

    def seconds_left(self, now: Optional[datetime] = None) -> int:
        if not self.started or not self.ends_at_utc:
            return self.lobby_time
        n = (now or datetime.now(timezone.utc))
        try:
            end = datetime.fromisoformat(self.ends_at_utc)
        except ValueError:
            return 0
        return max(0, int((end - n).total_seconds()))

    # Getters and Setters
    def get_lobby_time(self) -> int:
        return int(self.lobby_time)

    def set_lobby_time(self, seconds: int) -> None:
        self.lobby_time = max(0, int(seconds))
    
    def get_end_time_utc(self) -> Optional[str]:
        return self.ends_at_utc

    # ----------------- Leaderboard helpers -----------------
    def _ensure_entry(self, uid: str) -> LBEntry:
        e = self.leaderboard.get(uid)
        if e is None:
            e = LBEntry()
            self.leaderboard[uid] = e
        return e

    # Public getters/setters for leaderboard
    def get_leaderboard(self) -> Dict[str, LBEntry]:
        """Return a shallow copy of the leaderboard mapping."""
        return dict(self.leaderboard)

    def get_leaderboard_entry(self, uid: str) -> Optional[LBEntry]:
        """Return a copy of a single user's LBEntry if present."""
        e = self.leaderboard.get(uid)
        return deepcopy(e) if e else None

    def set_leaderboard_entry(self, uid: str, value: LBEntry | Dict[str, int]) -> None:
        """Set/replace a single user's leaderboard entry (accepts LBEntry or dict)."""
        if isinstance(value, LBEntry):
            self.leaderboard[uid] = deepcopy(value)
        elif isinstance(value, dict):
            self.leaderboard[uid] = LBEntry(
                position=int(value.get("position", 0)),
                wins=int(value.get("wins", 0)),
                losses=int(value.get("losses", 0)),
                games=int(value.get("games", 0)),
                points=int(value.get("points", 0)),
            )
        self._recompute_positions()

    def set_leaderboard(self, mapping: Dict[str, LBEntry | Dict[str, int]]) -> None:
        """Replace the entire leaderboard."""
        fixed: Dict[str, LBEntry] = {}
        for k, v in (mapping or {}).items():
            if isinstance(v, LBEntry):
                fixed[str(k)] = deepcopy(v)
            elif isinstance(v, dict):
                fixed[str(k)] = LBEntry(
                    position=int(v.get("position", 0)),
                    wins=int(v.get("wins", 0)),
                    losses=int(v.get("losses", 0)),
                    games=int(v.get("games", 0)),
                    points=int(v.get("points", 0)),
                )
        self.leaderboard = fixed
        self._recompute_positions()

    def clear_leaderboard(self) -> None:
        for _, v in self.leaderboard.items():
            v.position = 0
            v.wins = 0
            v.losses = 0
            v.games = 0
            v.points = 0

    def _recompute_positions(self) -> List[tuple[str, LBEntry]]:
        """Sorts leaderboard and sets entry.position with ties on points."""
        def sort_key(item):
            _, e = item
            # Sort by descending points first, 
            # descending wins second, 
            # ascending losses third,
            # and finally by uid to ensure deterministic order
            return (-e.points, -e.wins, e.losses)

        items = sorted(self.leaderboard.items(), key=sort_key)

        # Computing positions, ties share the same position
        prev_points: Optional[int] = None
        current_position = 1
        for idx, (uid, entry) in enumerate(items, start=1):
            if prev_points is None or entry.points != prev_points:
                current_position = idx
                prev_points = entry.points
            entry.position = current_position
        return items

    def leaderboard_rows(self) -> List[Dict[str, int | str]]:
        items = self._recompute_positions()
        return [
            {
                "uid": uid,
                "position": e.position,
                "wins": e.wins,
                "losses": e.losses,
                "games": e.games,
                "points": e.points,
            }
            for uid, e in items
        ]

    # ----------------- Arena matchmaking helpers -----------------
    def note_waiting(self, uid: str, now_s: Optional[float] = None) -> None:
        """Mark/refresh when a user is seen waiting (free in lobby)."""
        if not uid:
            return
        now_s = now_s if now_s is not None else time.time()
        self.waiting_since.setdefault(uid, now_s)

    def clear_waiting(self, uid: str) -> None:
        self.waiting_since.pop(uid, None)

    def _ensure_recent_queue(self, uid: str, keep: Optional[int] = None) -> Deque[str]:
        """
        Ensures that a user's recent opponents queue exists and has the correct maximum length.
        """
        k = keep if (keep and keep > 0) else self._recent_keep
        cur = self.recent_opponents.get(uid)
        if isinstance(cur, deque):
            # re-wrap to enforce current maxlen if needed
            if cur.maxlen != k:
                cur = deque(cur, maxlen=k)
                self.recent_opponents[uid] = cur
            return cur
        q = deque(maxlen=k)
        self.recent_opponents[uid] = q
        return q

    def _add_recent_pair(self, a_id: str, b_id: str, keep: Optional[int] = None) -> None:
        qa = self._ensure_recent_queue(a_id, keep)
        qb = self._ensure_recent_queue(b_id, keep)

        # Deduplicate by moving to front
        if b_id in qa:
            try: qa.remove(b_id)
            except ValueError: pass
        qa.appendleft(b_id)

        if a_id in qb:
            try: qb.remove(a_id)
            except ValueError: pass
        qb.appendleft(a_id)

    def _pos(self, uid: str) -> int:
        e = self.leaderboard.get(uid)
        if not e:
            # unranked users go to the bottom
            e = LBEntry()
            self.leaderboard[uid] = e
            e.position = self._last_pos()
        return e.position
    
    def _last_pos(self) -> int:
        if(len(self.users) == 0):
            return 0 # Should not be possible but just in case
        return len(self.users) + 1

    def find_matchup(self, available_users: List[str]) -> Optional[Tuple[str, str]]:
        """
        Pick a pair respecting:
          - Diversity: avoid recent opponents unless someone waited >= 1/10 lobby time.
          - Skill proximity: minimize leaderboard position difference.
        """
        if len(available_users) < 2:
            return None

        now_s = time.time()
        threshold = max(1, int(self.lobby_time * self._quick_factor))

        # Mark waiting times
        for uid in available_users:
            self.note_waiting(uid, now_s)

        waits = {uid: int(now_s - self.waiting_since.get(uid, now_s)) for uid in available_users}
        recent = self.recent_opponents
        pos = {uid: self._pos(uid) for uid in available_users}

        @dataclass
        class Candidate:
            pair: Tuple[str, str]
            recent_penalty: int
            pos_diff: int
            tot_wait: int

        # Build candidate pairs
        candidates: List[Candidate] = []

        for i in range(len(available_users)):
            for j in range(i + 1, len(available_users)):
                a_id = available_users[i]; b_id = available_users[j]
                a_wait = waits.get(a_id, 0); b_wait = waits.get(b_id, 0)
                played_recently = (b_id in recent.get(a_id, [])) or (a_id in recent.get(b_id, []))

                # If both haven't hit threshold and they played recently, skip (hard diversity)
                if played_recently and (a_wait < threshold and b_wait < threshold):
                    continue

                pos_diff = abs(pos.get(a_id, self._last_pos()) - pos.get(b_id, self._last_pos()))
                if played_recently:
                    recent_list = recent.get(a_id, [])
                    recent_penalty = -recent_list.index(b_id)
                else:
                    recent_penalty = -self._last_pos()
                tot_wait = a_wait + b_wait
                candidates.append(Candidate(pair=(a_id, b_id),
                                            recent_penalty=recent_penalty,
                                            pos_diff=pos_diff,
                                            tot_wait=tot_wait))

        if not candidates:
            return None
        # Sort by (recent_penalty, pos_diff, -tot_wait) ascending
        print(f"\nCandidates: {candidates}\n")
        candidates.sort(key=lambda x: (x.recent_penalty, x.pos_diff, -x.tot_wait))
        

        # Add to recent pair
        self._add_recent_pair(candidates[0].pair[0], candidates[0].pair[1])

        # Clear waiting time because they got in came
        self.clear_waiting(candidates[0].pair[0])
        self.clear_waiting(candidates[0].pair[1])

        return candidates[0].pair

    # ----------------- DTO / persistence -----------------
    def dto(self) -> dict:
        #NOTE: Leaderboard is passed seperately to frontend to make this DTO lightweight
        d = super().dto()
        d.update({
            "lobby_time": int(self.lobby_time),
            "server_time_utc": datetime.now(timezone.utc).isoformat(),
            "end_time_utc": self.ends_at_utc,
            "mode": LobbyMode.ARENA.value,
        })
        return d

    def to_dict(self) -> Dict[str, Any]:
        d = super().to_dict()
        d.update({
            "lobby_time": int(self.lobby_time),
            "started_at_utc": self.started_at_utc,
            "ends_at_utc": self.ends_at_utc,
            "leaderboard": {uid: asdict(entry) for uid, entry in self.leaderboard.items()},
            # serialize deques as lists
            "recent_opponents": {uid: list(q) for uid, q in self.recent_opponents.items()},
            "waiting_since": deepcopy(self.waiting_since),
            "scoring": self.scoring.to_dict(),  # <— persist scoring
        })
        return d

    @classmethod
    def from_dict(cls, d: Dict[str, Any] | None) -> Optional["Arena"]:
        if not isinstance(d, dict):
            return None
        base = Lobby.from_dict(d)
        if base is None:
            return None
        arena = cls(
            classroom_id=base.classroom_id,
            setting=base.setting if isinstance(base.setting, GameSetting) else GameSetting.from_dict(base.setting),
            id=base.id,
            code=base.code,
            users=base.users,
            cap=base.cap,
            games=base.games,
            host_id=base.host_id,
            started=base.started,
        )

        if d.get("lobby_time") is not None:
            arena.lobby_time = int(d["lobby_time"])

        arena.started_at_utc = d.get("started_at_utc")
        arena.ends_at_utc = d.get("ends_at_utc")

        #NOTE: Leaderboard is serialised as a Dict[str, Dict[str, int]]
        lb = d.get("leaderboard") or {}
        if isinstance(lb, dict):
            hydrated: Dict[str, LBEntry] = {}
            for uid, val in lb.items():
                if isinstance(val, dict):
                    e = LBEntry(
                        position=int(val.get("position", 0)),
                        wins=int(val.get("wins", 0)),
                        losses=int(val.get("losses", 0)),
                        games=int(val.get("games", 0)),
                        points=int(val.get("points", 0)),
                    )
                elif isinstance(val, LBEntry):
                    e = deepcopy(val)
                else:
                    e = LBEntry()
                hydrated[str(uid)] = e
            arena.leaderboard = hydrated

        # Recent opponents deque is serialised as lists so we need to rehydrate assuming it is a list
        ro = d.get("recent_opponents") or {}
        arena.recent_opponents = {}
        if isinstance(ro, dict):
            for uid, vals in ro.items():
                if isinstance(vals, list):
                    arena.recent_opponents[str(uid)] = deque(vals, maxlen=arena._recent_keep)

        arena.waiting_since = deepcopy(d.get("waiting_since") or {})
        # Hydrate scoring (optional)
        sc = d.get("scoring")
        if isinstance(sc, dict):
            arena.scoring = ArenaScoring.from_dict(sc)
        arena._recompute_positions()
        return arena

    # ----------------- Arena matchmaking helpers -----------------
    def note_waiting(self, uid: str, now_s: Optional[float] = None) -> None:
        """Mark/refresh when a user is seen waiting (free in lobby)."""
        if not uid:
            return
        now_s = now_s if now_s is not None else time.time()
        self.waiting_since.setdefault(uid, now_s)

    def clear_waiting(self, uid: str) -> None:
        self.waiting_since.pop(uid, None)

    def _ensure_recent_queue(self, uid: str, keep: Optional[int] = None) -> Deque[str]:
        """
        Ensures that a user's recent opponents queue exists and has the correct maximum length.
        """
        k = keep if (keep and keep > 0) else self._recent_keep
        cur = self.recent_opponents.get(uid)
        if isinstance(cur, deque):
            # re-wrap to enforce current maxlen if needed
            if cur.maxlen != k:
                cur = deque(cur, maxlen=k)
                self.recent_opponents[uid] = cur
            return cur
        q = deque(maxlen=k)
        self.recent_opponents[uid] = q
        return q

    def _add_recent_pair(self, a_id: str, b_id: str, keep: Optional[int] = None) -> None:
        qa = self._ensure_recent_queue(a_id, keep)
        qb = self._ensure_recent_queue(b_id, keep)

        # Deduplicate by moving to front
        if b_id in qa:
            try: qa.remove(b_id)
            except ValueError: pass
        qa.appendleft(b_id)

        if a_id in qb:
            try: qb.remove(a_id)
            except ValueError: pass
        qb.appendleft(a_id)

    def _pos(self, uid: str) -> int:
        e = self.leaderboard.get(uid)
        if not e:
            # unranked users go to the bottom
            e = LBEntry()
            self.leaderboard[uid] = e
            e.position = self._last_pos()
        return e.position
    
    def _last_pos(self) -> int:
        if(len(self.users) == 0):
            return 0 # Should not be possible but just in case
        return len(self.users) + 1

    def find_matchup(self, available_users: List[str]) -> Optional[Tuple[str, str]]:
        """
        Pick a pair respecting:
          - Diversity: avoid recent opponents unless someone waited >= 1/10 lobby time.
          - Skill proximity: minimize leaderboard position difference.
        """
        if len(available_users) < 2:
            return None

        now_s = time.time()
        threshold = max(1, int(self.lobby_time * self._quick_factor))

        # Mark waiting times
        for uid in available_users:
            self.note_waiting(uid, now_s)

        waits = {uid: int(now_s - self.waiting_since.get(uid, now_s)) for uid in available_users}
        recent = self.recent_opponents
        pos = {uid: self._pos(uid) for uid in available_users}

        @dataclass
        class Candidate:
            pair: Tuple[str, str]
            recent_penalty: int
            pos_diff: int
            tot_wait: int

        # Build candidate pairs
        candidates: List[Candidate] = []

        for i in range(len(available_users)):
            for j in range(i + 1, len(available_users)):
                a_id = available_users[i]; b_id = available_users[j]
                a_wait = waits.get(a_id, 0); b_wait = waits.get(b_id, 0)
                played_recently = (b_id in recent.get(a_id, [])) or (a_id in recent.get(b_id, []))

                # If both haven't hit threshold and they played recently, skip (hard diversity)
                if played_recently and (a_wait < threshold and b_wait < threshold):
                    continue

                pos_diff = abs(pos.get(a_id, self._last_pos()) - pos.get(b_id, self._last_pos()))
                if played_recently:
                    recent_list = recent.get(a_id, [])
                    recent_penalty = -recent_list.index(b_id)
                else:
                    recent_penalty = -self._last_pos()
                tot_wait = a_wait + b_wait
                candidates.append(Candidate(pair=(a_id, b_id),
                                            recent_penalty=recent_penalty,
                                            pos_diff=pos_diff,
                                            tot_wait=tot_wait))

        if not candidates:
            return None
        # Sort by (recent_penalty, pos_diff, -tot_wait) ascending
        print(f"\nCandidates: {candidates}\n")
        candidates.sort(key=lambda x: (x.recent_penalty, x.pos_diff, -x.tot_wait))
        

        # Add to recent pair
        self._add_recent_pair(candidates[0].pair[0], candidates[0].pair[1])

        # Clear waiting time because they got in came
        self.clear_waiting(candidates[0].pair[0])
        self.clear_waiting(candidates[0].pair[1])

        return candidates[0].pair

    # ----------------- DTO / persistence -----------------
    def dto(self) -> dict:
        #NOTE: Leaderboard is passed seperately to frontend to make this DTO lightweight
        d = super().dto()
        d.update({
            "lobby_time": int(self.lobby_time),
            "server_time_utc": datetime.now(timezone.utc).isoformat(),
            "end_time_utc": self.ends_at_utc,
            "mode": LobbyMode.ARENA.value,
        })
        return d

    def to_dict(self) -> Dict[str, Any]:
        d = super().to_dict()
        d.update({
            "lobby_time": int(self.lobby_time),
            "started_at_utc": self.started_at_utc,
            "ends_at_utc": self.ends_at_utc,
            "leaderboard": {uid: asdict(entry) for uid, entry in self.leaderboard.items()},
            # serialize deques as lists
            "recent_opponents": {uid: list(q) for uid, q in self.recent_opponents.items()},
            "waiting_since": deepcopy(self.waiting_since),
            "scoring": self.scoring.to_dict(),
        })
        return d

    @classmethod
    def from_dict(cls, d: Dict[str, Any] | None) -> Optional["Arena"]:
        if not isinstance(d, dict):
            return None
        base = Lobby.from_dict(d)
        if base is None:
            return None
        arena = cls(
            classroom_id=base.classroom_id,
            setting=base.setting if isinstance(base.setting, GameSetting) else GameSetting.from_dict(base.setting),
            id=base.id,
            code=base.code,
            users=base.users,
            cap=base.cap,
            games=base.games,
            host_id=base.host_id,
            started=base.started,
        )

        if d.get("lobby_time") is not None:
            arena.lobby_time = int(d["lobby_time"])

        arena.started_at_utc = d.get("started_at_utc")
        arena.ends_at_utc = d.get("ends_at_utc")

        #NOTE: Leaderboard is serialised as a Dict[str, Dict[str, int]]
        lb = d.get("leaderboard") or {}
        if isinstance(lb, dict):
            hydrated: Dict[str, LBEntry] = {}
            for uid, val in lb.items():
                if isinstance(val, dict):
                    e = LBEntry(
                        position=int(val.get("position", 0)),
                        wins=int(val.get("wins", 0)),
                        losses=int(val.get("losses", 0)),
                        games=int(val.get("games", 0)),
                        points=int(val.get("points", 0)),
                    )
                elif isinstance(val, LBEntry):
                    e = deepcopy(val)
                else:
                    e = LBEntry()
                hydrated[str(uid)] = e
            arena.leaderboard = hydrated

        # Recent opponents deque is serialised as lists so we need to rehydrate assuming it is a list
        ro = d.get("recent_opponents") or {}
        arena.recent_opponents = {}
        if isinstance(ro, dict):
            for uid, vals in ro.items():
                if isinstance(vals, list):
                    arena.recent_opponents[str(uid)] = deque(vals, maxlen=arena._recent_keep)

        arena.waiting_since = deepcopy(d.get("waiting_since") or {})
        # Hydrate scoring (optional)
        sc = d.get("scoring")
        if isinstance(sc, dict):
            arena.scoring = ArenaScoring.from_dict(sc)
        arena._recompute_positions()
        return arena

    def record_result(
        self,
        winner_uid: str,
        loser_uid: str,
        *,
        scoring: Optional[ArenaScoring] = None,
    ) -> None:
        """
        1) Update per-user Stats via Lobby.record_result.
        2) Apply Arena scoring using self.scoring (or provided override) that
           accounts for opponent win rate, games played, and position gap.
        """
        if not winner_uid or not loser_uid or winner_uid == loser_uid:
            return

        # Update base stats
        super().record_result(winner_uid, loser_uid)

        # Leaderboard updates using config
        self._ensure_entry(winner_uid); self._ensure_entry(loser_uid)
        self._recompute_positions()
        winner_pos = self._pos(winner_uid)
        loser_pos = self._pos(loser_uid)
        loser_entry_snapshot = deepcopy(self.leaderboard.get(loser_uid))

        cfg = scoring or self.scoring
        win_delta, lose_delta = cfg.compute(winner_pos, loser_pos, loser_entry_snapshot)

        w = self._ensure_entry(winner_uid)
        l = self._ensure_entry(loser_uid)

        # Update W/L/G on leaderboard rows
        w.wins += 1; w.games += 1
        l.losses += 1; l.games += 1

        # Points (clamped)
        w.points += win_delta
        l.points = max(0, l.points - lose_delta)

        # Recompute positions after the points change
        self._recompute_positions()

    # ---- Lobby stats snapshots for sockets ----
    def stat_snapshot(self, limit: Optional[int] = None) -> Dict[str, Any]:
        """
        Return a compact snapshot:
          {
            "order": [uid1, uid2, ...],   # ranked ascending (1 is first)
            "entries": { uid: {position,wins,losses,games,points}, ... }
          }
        """
        # Ensure positions are up-to-date
        self._recompute_positions()

        # Sort primarily by position (asc), then points (desc), wins desc, games asc, uid for stability
        items = sorted(
            self.leaderboard.items(),
            key=lambda entry: (
                entry[1].position if entry[1].position > 0 else len(self.users) + 1,
                -entry[1].points,
                -entry[1].wins,
                entry[1].games,
                entry[0],
            ),
        )
        if limit is not None:
            items = items[: int(limit)]

        order = [uid for uid, _ in items]
        entries = {uid: asdict(entry) for uid, entry in items}
        return {"order": order, "entries": entries}