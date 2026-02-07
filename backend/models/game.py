from dataclasses import dataclass, field
from typing import List, Dict, Optional, Any
import uuid
import random
import math

from .moderator import ModerationDecision, ModerationResult
from .player import Player
from .card import Card
from .game_event import GameEvent
from .game_setting import GameSetting

import logging
logger = logging.getLogger(__name__)

PlayerLetter = str  # "A" for p_odd, "B" for p_even

@dataclass
class QuizEntry:
    asker_id: str
    question: str
    id: str = field(default_factory=lambda: str(uuid.uuid4()))
    answerer_id: Optional[str] = None
    answer: Optional[str] = None
    moderated: bool = False
    moderation_result: Optional[ModerationResult] = None

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "question": self.question,
            "answer": self.answer,
            "moderated": self.moderated,
            "moderation_result": self.moderation_result.to_dict() if self.moderation_result else None,
        }

    @classmethod
    def from_dict(cls, d: dict | None) -> Optional["QuizEntry"]:
        if not isinstance(d, dict):
            return None
        return cls(
            id=str(d.get("id", "")),
            question=str(d.get("question", "")),
            answer=str(d.get("answer", "")),
            moderated=bool(d.get("moderated", False)),
            moderation_result=ModerationResult.from_dict(d.get("moderation_result")) if d.get("moderation_result") else None,
        )

    # --- Getters and Setters ---
    def get_id(self) -> str:
        return self.id

    def set_id(self, id: str) -> None:
        self.id = id
    
    def set_asker_id(self, asker_id: str) -> None:
        self.asker_id = asker_id
    
    def get_asker_id(self) -> Optional[str]:
        return self.asker_id

    def get_question(self) -> str:
        return self.question

    def set_question(self, question: str) -> None:
        self.question = question
    
    def set_answerer_id(self, answerer_id: str) -> None:
        self.answerer_id = answerer_id
    
    def get_answerer_id(self) -> Optional[str]:
        return self.answerer_id

    def get_answer(self) -> str:
        return self.answer

    def set_answer(self, answer: str) -> None:
        self.answer = answer

    def is_moderated(self) -> bool:
        return self.moderated

    def set_moderated(self, moderated: bool) -> None:
        self.moderated = moderated

    def get_moderation_result(self) -> Optional[ModerationResult]:
        return self.moderation_result

    def set_moderation_result(self, result: Optional[ModerationResult]) -> None:
        self.moderation_result = result
        self.moderated = result is not None

@dataclass
class Game:
    lobby_id: Optional[str] = None
    setting: GameSetting = field(default_factory=GameSetting.get_default)
    id: str = field(default_factory=lambda: str(uuid.uuid4()))
    room: Optional[str] = None
    p_odd: Optional[Player] = None
    p_even: Optional[Player] = None
    turn: int = 1
    logs: List[GameEvent] = field(default_factory=list)
    ready_players: set[str] = field(default_factory=set)
    quiz_history: List[QuizEntry] = field(default_factory=list)
    last_result: Optional[ModerationResult] = None

    # ---- Clock state ---------------------------------
    clocks: Dict[PlayerLetter, int] = field(
        default_factory=lambda: {"A": 300, "B": 300}
    )
    clock_running: bool = False
    clock_paused: bool = False
    game_over: bool = False  # Hard stop switch checked by the clock loop

    # ---------------- Basic helpers ----------------
    def get_id(self) -> str:
        return self.id

    def get_player(self, p_id) -> Optional[Player]:
        if self.p_odd and p_id == self.p_odd.get_id():
            return self.p_odd
        if self.p_even and p_id == self.p_even.get_id():
            return self.p_even
        return None

    def get_p_odd(self) -> Optional[Player]:
        return self.p_odd

    def get_p_even(self) -> Optional[Player]:
        return self.p_even

    def get_connection(self) -> tuple[Optional[str], Optional[str]]:
        pa_id = self.p_odd.get_connection_id() if self.p_odd else None
        pb_id = self.p_even.get_connection_id() if self.p_even else None
        return pa_id, pb_id

    def whose_turn(self) -> str:
        # Even number of turns indicates p_even, odd => p_odd
        return self.p_odd.get_id() if self.turn % 2 == 1 and self.p_odd else (self.p_even.get_id() if self.p_even else "")

    def active_letter(self) -> PlayerLetter:
        return "A" if (self.turn % 2 == 1) else "B"

    def set_room(self) -> None:
        # Room name only; actual join/leave happens in the service layer.
        self.room = f"game:{self.id}"

    def get_room(self) -> Optional[str]:
        return self.room

    def set_lobby_id(self, lobby_id: Optional[str]) -> None:
        self.lobby_id = lobby_id

    def get_lobby_id(self) -> Optional[str]:
        return self.lobby_id

    def set_settings(self, settings: GameSetting) -> None:
        self.setting = settings

    def start(self) -> None:
        deck = self.setting.get_deck()
        card_no = self.setting.get_card_num()
        deck.select(card_no)

    def increment_clock(self, letter: PlayerLetter, amount: int) -> None:
        """Increment the clock for the given player by the specified amount (seconds)."""
        if letter in self.clocks:
            before = self.clocks[letter]
            logger.info(f"[INCREMENT] Before: {before} | Increment: {amount} | Player: {letter}")
            self.clocks[letter] = max(0, self.clocks[letter] + amount)
            after = self.clocks[letter]
            logger.info(f"[INCREMENT] After: {after} | Player: {letter}")

    def reset_clocks(self) -> None:
        time_limit = self.setting.get_time_limit()
        self.clocks = {"A": time_limit, "B": time_limit}
        self.clock_running = False
        self.clock_paused = False

    def generate_board(self) -> Dict:
        deck = self.setting.get_deck()
        colours = deck.category_colors
        playing_cards = [card for card in deck if card.playing_card()]
        random.shuffle(playing_cards)

        ar = 5 / 3
        card_no = len(playing_cards)
        cols = max(1, math.ceil(math.sqrt(card_no * ar)))
        rows = max(1, math.ceil(cols / ar))

        if cols * (rows - 1) >= card_no:
            rows -= 1
        elif (cols - 1) * rows >= card_no:
            cols -= 1

        return {
            "rows": rows,
            "cols": cols,
            "cards": [card.dto() for card in playing_cards],
            "whose_turn": self.whose_turn(),
            "category_colors": colours,
        }

    def selection(self, user_id: str, card_id: str) -> None:
        deck = self.setting.get_deck()
        p_a, p_b = self.p_odd, self.p_even

        for card in deck:
            if card.get_id() == card_id and card.playing_card():
                if p_a and p_a.get_id() == user_id:
                    p_a.set_selected_id(card.get_id())
                    self.ready_players.add(user_id)
                    break
                if p_b and p_b.get_id() == user_id:
                    p_b.set_selected_id(card.get_id())
                    self.ready_players.add(user_id)
                    break

    def both_ready(self) -> bool:
        return (
                self.p_odd is not None
                and self.p_even is not None
                and self.p_odd.get_id() in self.ready_players
                and self.p_even.get_id() in self.ready_players
        )

    def get_opponent(self, uid: str) -> Optional[Player]:
        if self.p_odd and self.p_odd.get_id() != uid:
            return self.p_odd
        if self.p_even and self.p_even.get_id() != uid:
            return self.p_even
        return None

    def get_opponent_card(self, uid: str) -> Optional[Card]:
        opp = self.get_opponent(uid)
        if opp is None:
            return None
        card_id = opp.get_selected_id()
        if card_id is None:
            return None
        deck = self.setting.get_deck()
        for card in deck:
            if card.get_id() == card_id:
                return card
        return None

    def get_setting(self) -> GameSetting:
        return self.setting
    
    #--- Question and Answer management
    def get_unanswered_question(self) -> Optional[str]:
        for entry in reversed(self.quiz_history):
            if entry.get_answer() is None:
                return entry.get_question()
    
    def get_unanswered_question_id(self) -> Optional[str]:
        for entry in reversed(self.quiz_history):
            if entry.get_answer() is None:
                return entry.get_id()

    def get_question(self, quiz_id: str) -> str:
        entry = self.get_quiz_entry(quiz_id)
        if entry:
            return entry.get_question()
        return ""

    def ask_question(self, question: str) -> str:
        self.quiz_history.append(QuizEntry(asker_id=self.whose_turn(), question=question, moderated=False, moderation_result=None))
        return self.quiz_history[-1].get_id()   # Return the ID of the newly added question so it can be tracked

    def question_answered(self, answer: str) -> None:
        # The given answer will be the answer to the last unanswered question
        for entry in reversed(self.quiz_history):
            if entry.get_answer() == "":
                entry.set_answer(answer)
                entry.set_answerer_id(self.whose_turn())
                break

    def set_result(self, result: ModerationResult) -> None:
        if not self.quiz_history:
            return

        # Find the question moderation decision was sent for
        for entry in reversed(self.quiz_history):
            if entry.get_id() == result.get_question_id():
                entry.set_moderated(True)
                entry.set_moderation_result(result)
                self.last_result = result
                print(f"[Game] Moderation result set for question ID {result.get_question_id()}: {result.get_decision().value} (confidence {result.get_confidence():.3f})")
                return
        print(f"[Game] No matching question found for moderation result ID {result.get_question_id()}")

    def get_last_result(self) -> Optional[ModerationResult]:
        return self.last_result
    
    def clear_last_result(self) -> None:
        self.last_result = None
    
    def get_quiz_entry(self, quiz_id: str) -> Optional[QuizEntry]:
        for entry in self.quiz_history:
            if entry.get_id() == quiz_id:
                return entry
        return None
    
    def apply_penalty(self, uid: str) -> bool:
        """Apply penalty to the player with user_id `uid`. Return True if the player exceeds maximum penalties."""
        player = self.get_player(uid)
        if player is None:
            return False

        player.apply_penalty()
        if player.get_penalties() >= self.setting.get_max_penalties():
            return True
        return False

    def guess(self, user_id: str, card_id: str) -> bool:
        opp = None
        if self.p_odd and self.p_odd.get_id() == user_id:
            opp = self.p_even
        elif self.p_even and self.p_even.get_id() == user_id:
            opp = self.p_odd

        if not opp:
            return False

        return opp.get_selected_id() == card_id

    def end_turn(self) -> None:
        """Finish current player's move, apply increment to them, then give turn to the opponent."""
        finished_letter = self.active_letter()
        self.turn += 1

    def end(self):
        # Ensure clocks stop immediately at the model level
        self.clock_running = False
        self.clock_paused = True
        self.game_over = True

    # ---- Clock helpers used by the service loop -----------------------
    def tick(self, seconds: int = 1) -> bool:
        """Return True if this tick caused time-out of the active side."""
        if not self.clock_running or self.clock_paused:
            return False
        side = self.active_letter()
        self.clocks[side] -= seconds
        if self.clocks[side] <= 0:
            self.clocks[side] = 0
            self.clock_running = False
            return True
        return False

    # ---- Clock getters (API for services/UI) -------------------------
    def get_clocks(self) -> Dict[PlayerLetter, int]:
        """Return a copy of the current clocks for each side."""
        return dict(self.clocks)

    def get_time_remaining(self, letter: PlayerLetter) -> int:
        """Return remaining seconds for the given letter ('A' or 'B')."""
        return int(self.clocks.get(letter, 0))

    def is_clock_running(self) -> bool:
        return bool(self.clock_running)

    def is_clock_paused(self) -> bool:
        return bool(self.clock_paused)

    def has_game_over(self) -> bool:
        return bool(self.game_over)

    # ---- Clock setters ----------------------------------------------
    def set_time_remaining(self, letter: PlayerLetter, seconds: int) -> None:
        """Set remaining time for a side; clamps to non-negative int."""
        try:
            sec = max(0, int(seconds))
        except Exception:
            sec = 0
        if letter not in ("A", "B"):
            return
        self.clocks[letter] = sec

    def set_clocks(self, clocks: Dict[PlayerLetter, int]) -> None:
        """Replace both clocks; clamps values."""
        a = max(0, int((clocks or {}).get("A", 0)))
        b = max(0, int((clocks or {}).get("B", 0)))
        self.clocks = {"A": a, "B": b}

    def set_clock_running(self, running: bool) -> None:
        self.clock_running = bool(running)

    def set_clock_paused(self, paused: bool) -> None:
        self.clock_paused = bool(paused)

    # ---- Deserialization -------------------------------------------
    def to_dict(self, *, include_ephemeral: bool = False) -> Dict[str, Any]:
        return {
            "lobby_id": self.lobby_id,
            "id": self.id,
            "room": self.room,
            "turn": self.turn,
            "setting": self.setting.to_dict(),
            "p_odd": self.p_odd.to_dict(include_ephemeral=include_ephemeral) if self.p_odd else None,
            "p_even": self.p_even.to_dict(include_ephemeral=include_ephemeral) if self.p_even else None,
            "logs": [e.to_dict() for e in self.logs],
            "clocks": dict(self.clocks),
            "clock_running": self.clock_running,
            "clock_paused": self.clock_paused,
            "game_over": self.game_over,
            "quiz_history": [q.to_dict() for q in self.quiz_history],
        }

    @classmethod
    def from_dict(cls, d: Dict[str, Any] | None) -> Optional["Game"]:
        if not isinstance(d, dict):
            return None

        kwargs: Dict[str, Any] = {
            "lobby_id": d.get("lobby_id"),
            "room": d.get("room"),
            "p_odd": Player.from_dict(d.get("p_odd")),
            "p_even": Player.from_dict(d.get("p_even")),
            "logs": [ev for x in (d.get("logs") or []) if (ev := GameEvent.from_dict(x))],
        }

        if d.get("id") is not None:
            kwargs["id"] = d["id"]
        if d.get("turn") is not None:
            kwargs["turn"] = int(d["turn"])

        s = GameSetting.from_dict(d.get("setting"))
        if s is not None:
            kwargs["setting"] = s

        # Clock state (optional in older saves)
        if d.get("clocks") is not None:
            kwargs["clocks"] = {k: int(v) for k, v in d["clocks"].items()}
        if d.get("clock_running") is not None:
            kwargs["clock_running"] = bool(d["clock_running"])
        if d.get("clock_paused") is not None:
            kwargs["clock_paused"] = bool(d["clock_paused"])
        if d.get("game_over") is not None:
            kwargs["game_over"] = bool(d["game_over"])
        if d.get("quiz_history") is not None:
            kwargs["quiz_history"] = [QuizEntry.from_dict(q) for q in d.get("quiz_history") or []]

        return cls(**kwargs)

    def dto(self) -> dict:
        return {
            "lobby_id": self.lobby_id,
            "setting": self.setting.to_dict(),
            "id": self.id,
            "room": self.room,
            "player_one": (self.p_odd.dto() if self.p_odd else None),
            "player_two": (self.p_even.dto() if self.p_even else None),
            "turn": self.turn,
        }