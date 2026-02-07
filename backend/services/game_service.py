from flask import request
from flask_socketio import emit, join_room
from firebase_admin import auth as fb_auth
from flask_socketio import SocketIO
import time
from copy import deepcopy
from datetime import datetime, timezone
from typing import Dict, Optional

from models import User, Game, Player, Card, ModerationResult, ModerationDecision
from repo import Repo
from .moderation_service import ModerationService

import logging
logger = logging.getLogger(__name__)

PlayerLetter = str  # "A" or "B"

class GameService:
    def __init__(self, repo: Repo, socketio: SocketIO, mod_svc: ModerationService):
        # === Dependencies ===
        self.sio = socketio
        self.repo = repo
        self.mod_svc = mod_svc

        # === per-connection data
        self._uid_by_sid: Dict[str, str] = {}   # sid -> uid
        self._sid_by_uid: Dict[str, str] = {}   # uid -> latest sid
        self._disconnect_tokens: Dict[str, bool] = {}
        # === feature flags ===
        self._forfeit_on_disconnect: bool = True

        # === per-game preselect sync data
        self._pre_t0_ms: Dict[str, int] = {}                            
        self._pre_frozen_ms: Dict[str, Dict[PlayerLetter, Optional[int]]] = {}  

        # === sequence number deduplication (per game + user)
        self._last_seq: Dict[tuple[str, str], int] = {}  # (game_id, uid) -> last accepted seq

        self._game_start_times: Dict[str, datetime] = {}
        self._initial_clocks: Dict[str, Dict[str, int]] = {}
        self._pause_times: Dict[str, Optional[datetime]] = {}
        self._paused_durations: Dict[str, float] = {}

    # ---------------- Helpers (rooms, users, sids) ----------------
    def _user_room(self, uid: str) -> str:
        return f"user:{uid}"

    def _game_room(self, game_id: str) -> str:
        return f"game:{game_id}"

    def _kick_sid(self, sid: str) -> None:
        # Disconnect a stale/duplicate socket id asynchronously
        try:
            # slight yield to avoid racing within the same connect cycle
            self.sio.sleep(0.01)
            self.sio.server.disconnect(sid)
        except Exception:
            pass

    def _take_sid(self, sid: str, uid: str) -> str:
        # Evict old sid if present for this uid
        old_sid = self._sid_by_uid.get(uid)
        self._uid_by_sid[sid] = uid
        self._sid_by_uid[uid] = sid

        # Persist latest connection id on the user
        user = self.repo.get_user(uid)
        if user:
            user.set_connection_id(sid)
            self.repo.update_user(user)

        # If we had a different previous sid, force-disconnect it
        if old_sid and old_sid != sid:
            # Clean stale reverse mapping early to prevent duplicates
            self._uid_by_sid.pop(old_sid, None)
            # Kick the old socket in the background
            self.sio.start_background_task(self._kick_sid, old_sid)
        return sid

    def _uid(self, sid: str) -> Optional[str]:
        return self._uid_by_sid.get(sid)

    def _free_sid(self, sid: str) -> Optional[str]:
        uid = self._uid_by_sid.pop(sid, None)
        if not uid:
            return None
        # Only clear forward mapping if it still points to this sid
        cur = self._sid_by_uid.get(uid)
        if cur == sid:
            self._sid_by_uid.pop(uid, None)
            # Clear the user's connection id only if it still matches this sid
            user = self.repo.get_user(uid)
            if user and getattr(user, "get_connection_id", None):
                try:
                    if user.get_connection_id() == sid:
                        user.set_connection_id(None)
                        self.repo.update_user(user)
                except Exception:
                    pass
        return uid

    def _user(self, sid: str) -> Optional[User]:
        uid = self._uid(sid)
        return self.repo.get_user(uid) if uid else None

    def _ensure_join_user_room(self, uid: str):
        join_room(self._user_room(uid))

    def _ensure_join_game_room(self, game_id: str):
        join_room(self._game_room(game_id))

    # ---------------- Clock helpers ----------------
    def _player_letter_selected(self, game: Game, letter: PlayerLetter) -> bool:
        if letter == "A" and game.p_odd:
            return game.p_odd.get_selected_id() is not None
        if letter == "B" and game.p_even:
            return game.p_even.get_selected_id() is not None
        return False

    def _emit_clock_sync(self, game: Game, *, include_preselect_sync: bool = False):
        gid = game.get_id()
        payload = {
            "activePlayer": game.active_letter(),
            "clocks": {
                "A": float(game.clocks.get("A", 0)),
                "B": float(game.clocks.get("B", 0)),
            },
            "paused": game.is_clock_paused() or not game.is_clock_running(),
        }


    # === During pre-selection, include shared server timing so clients render perfectly in sync
        if include_preselect_sync and not game.both_ready():
            payload["preselect"] = True
            payload["serverNow"] = int(time.time() * 1000)
            t0 = self._pre_t0_ms.get(gid)
            if t0 is not None:
                payload["t0"] = t0
            frozen_map = self._pre_frozen_ms.get(gid) or {}
            payload["frozenAt"] = {
                "A": frozen_map.get("A"),
                "B": frozen_map.get("B"),
            }

        self.sio.emit("clockUpdate", payload, room=self._game_room(gid))

    def _update_clocks_with_elapsed_time(self, game, game_id, elapsed_seconds):
        preselect = not game.both_ready()
        if preselect:
            if not self._player_letter_selected(game, "A"):
                game.clocks["A"] = max(0, game.clocks["A"] - elapsed_seconds)
            if not self._player_letter_selected(game, "B"):
                game.clocks["B"] = max(0, game.clocks["B"] - elapsed_seconds)
        else:
            active = game.active_letter()
            game.clocks[active] = max(0, game.clocks[active] - elapsed_seconds)
        # DO NOT round here—keep clocks as floats for smooth frontend animation!
        self.repo.update_game(game)



    def _check_time_expiration(self, game):
        if game.clocks["A"] <= 0:
            return "A"
        if game.clocks["B"] <= 0:
            return "B"
        return None
    
    def _handle_time_expiration(self, game, game_id, expired_letter):
        game.clocks[expired_letter] = 0
        self.repo.update_game(game)
        loser_p = game.p_odd if expired_letter == "A" else game.p_even
        winner_p = game.p_even if expired_letter == "A" else game.p_odd
        self.sio.emit(
            "clockUpdate",
            {
                "activePlayer": game.active_letter(),
                "clocks": game.clocks,
                "gameOver": True,
                "loser": expired_letter,
                "paused": False
            },
            room=self._game_room(game_id),
        )
        if winner_p and loser_p:
            self._game_end(game, winner_id=winner_p.get_id(), loser_id=loser_p.get_id())

    # ---- Turn helpers -------------------------------------------------
    def _pass_turn(self, game: Game, from_sid: str) -> None:
        gid = game.get_id()
        with self.repo.games_edit(gid) as g:
            if g is None:
                return
            g.end_turn()
            next_active = g.active_letter()

        # Emit after the mutation
        self.sio.emit("turnSwitched", next_active, room=self._game_room(gid))
        self._emit_clock_sync(self.repo.get_game(gid))  # normal play sync

        self.sio.emit("pass_turn", {"my_turn": True}, room=self._game_room(gid), skip_sid=from_sid)
        self.sio.emit("pass_turn", {"my_turn": False}, to=from_sid)

    # ---- Forfeit scheduling ------------------------------------------
    def _schedule_forfeit(self, game_id: str, loser_uid: str):
        # Respect feature flag
        if not self._forfeit_on_disconnect:
            return
        self.sio.sleep(30)
        if not self._disconnect_tokens.pop(loser_uid, None):
            return
        game = self.repo.get_game(game_id)
        if not game:
            return
        opp = game.get_opponent(loser_uid)
        if not opp:
            return
        self._game_end(game, winner_id=opp.get_id(), loser_id=loser_uid)

    # ---- Adaptive clock loop (per game) -------------------------------
    def start_game_clock(self, game_id: str):
        game = self.repo.get_game(game_id)
        if not game:
            return
        self._game_start_times[game_id] = datetime.now(timezone.utc)
        self._initial_clocks[game_id] = game.clocks.copy()
        self._pause_times[game_id] = None
        self._paused_durations[game_id] = 0.0
        self.sio.start_background_task(self._clock_task, game_id)
    
    def _clock_task(self, game_id: str):
        last_update = datetime.now(timezone.utc)

        while True:
            game = self.repo.get_game(game_id)
            if not game or getattr(game, "game_over", False) or not getattr(game, "clock_running", False):
                break
            now = datetime.now(timezone.utc)
            # Handle pause
            if getattr(game, "clock_paused", False):
                if self._pause_times.get(game_id) is None:
                    self._pause_times[game_id] = now
                self.sio.sleep(0.5)
                continue
            else:
                if self._pause_times.get(game_id) is not None:
                    pause_duration = (now - self._pause_times[game_id]).total_seconds()
                    self._paused_durations[game_id] = self._paused_durations.get(game_id, 0) + pause_duration
                    self._pause_times[game_id] = None
            elapsed = (now - last_update).total_seconds()
            if elapsed < 1.0:
                self.sio.sleep(0.1)
                continue
            self._update_clocks_with_elapsed_time(game, game_id, elapsed)
            last_update = now
            expired_letter = self._check_time_expiration(game)
            if expired_letter:
                self._handle_time_expiration(game, game_id, expired_letter)
                break
            self._emit_clock_sync(game, include_preselect_sync=not game.both_ready())
            self.sio.sleep(0.1)


# ---------------- Socket Handlers ----------------
    def handle_hello(self, payload: dict):
        """
        Client sends immediately after 'connect'. Here we verify the token (again if
        needed), bind sid->uid, join rooms, and resume any game.
        """
        token = None
        if isinstance(payload, dict):
            token = payload.get("idToken") or payload.get("token")

        if not token:
            print(f"\n[socket] (hello) missing token\n")
            return {"ok": False, "error": "missing_token"}

        try:
            decoded = fb_auth.verify_id_token(token)
        except Exception as e:
            print(f"\n[socket] (hello) verify_id_token failed: {repr(e)}\n")
            return {"ok": False, "error": "invalid_token"}

        uid = decoded["uid"]
        request.environ["firebase_user"] = decoded
        # make sure our internal sid map is set
        self._take_sid(request.sid, uid)


        # Join user room after the connection is fully registered
        try:
            self._ensure_join_user_room(uid)
        except Exception as e:
            print(f"[socket] join user room failed: {e!r}")
            return {"ok": False, "error": "join_user_failed"}

        # If user was already in a game, auto-join & resume
        try:
            u = self.repo.get_user(uid)
            if u and u.in_game():
                gid = payload.get("game_id") or payload("gid")
                if gid:
                    self._ensure_join_game_room(gid)

                    # cancel any scheduled forfeit, clear seq dedup, resume clock, notify opp
                    had_token = bool(self._disconnect_tokens.pop(uid, None))
                    g = self.repo.get_game(gid)
                    if g:
                        self._last_seq.pop((str(gid), str(uid)), None)
                        with self.repo.games_edit(gid) as gg:
                            gg: Game
                            if gg:
                                gg.set_clock_paused(False)
                        self.sio.emit("opp_reconnected", {}, room=self._game_room(gid), skip_sid=request.sid)
                        self._emit_clock_sync(self.repo.get_game(gid), include_preselect_sync=not g.both_ready())
        except Exception as e:
            print(f"[socket] resume game failed: {e!r}")
            # Not fatal for hello; continue

        print(f"[socket] hello OK uid={uid} sid={request.sid}")
        return {"ok": True, "uid": uid}

    def handle_disconnect_game(self, data=None):
        game_id = (data or {}).get("game_id")
        uid = self._uid(request.sid)
        # Only honor from the current/primary sid
        if not uid or self._sid_by_uid.get(uid) != request.sid:
            return
        game: Game = self.repo.get_game(game_id)
        if not game or not uid:
            return
        with self.repo.games_edit(game_id) as g:
            if g is None:
                return
            g.set_clock_paused(True)
        #self.sio.emit("opp_disconnected", {}, room=self._game_room(game_id), skip_sid=request.sid)
        g_now = self.repo.get_game(game_id)
        self._emit_clock_sync(g_now, include_preselect_sync=not g_now.both_ready())

    def handle_disconnect(self, *_):
        # Determine if this sid is the user's current connection
        sid = request.sid
        uid_peek = self._uid_by_sid.get(sid)
        is_primary = bool(uid_peek and self._sid_by_uid.get(uid_peek) == sid)
        uid = self._free_sid(sid)
        print(f"Socket disconnect: sid={sid}, uid={uid}")
        # Only act on primary disconnects
        if not uid or not is_primary:
            return
        u = self.repo.get_user(uid)
        if not u or not u.in_game():
            return
        game_id = u.get_game_id()
        game = self.repo.get_game(game_id)
        if not game:
            return
        with self.repo.games_edit(game_id) as g:
            if g is None:
                return
            g.set_clock_paused(True)
        # Notify opponent and sync clocks
        try:
            self.sio.emit("opp_disconnected", {}, room=self._game_room(game_id), skip_sid=sid)
            g_now = self.repo.get_game(game_id)
            if g_now:
                self._emit_clock_sync(g_now, include_preselect_sync=not g_now.both_ready())
        except Exception:
            pass
        # Arm forfeit if enabled (dedup by uid)
        if self._forfeit_on_disconnect and not self._disconnect_tokens.get(uid):
            self._disconnect_tokens[uid] = True
            self.sio.start_background_task(self._schedule_forfeit, game_id, uid)

    def _seq_accept(self, game_id: str, uid: Optional[str], seq: Optional[int]) -> bool:
        if not uid or seq is None:
            return True  # allow legacy/no-seq
        key = (str(game_id), str(uid))
        last = self._last_seq.get(key)
        if last is not None and seq <= last:
            return False
        self._last_seq[key] = seq
        return True

    # Clear seq tracker on a clean rejoin to avoid rejecting fresh sequences after restarts
    def handle_reconnect_game(self, data=None):
        uid = self._uid(request.sid)
        if not uid:
            return {"ok": False, "error": "Unauthenticated"}
        # Resolve game_id from payload or user state
        game_id = (data or {}).get("game_id")
        if not game_id:
            u = self.repo.get_user(uid)
            if not u or not u.in_game():
                return {"ok": False, "error": "Not in a game"}
            game_id = u.get_game_id()

        # Reset dedup window on reconnect for this player-game
        self._last_seq.pop((str(game_id), str(uid)), None)

        self._ensure_join_game_room(game_id)
        game: Optional[Game] = self.repo.get_game(game_id)
        if not game:
            return {"ok": False, "error": "Game not found"}
        with self.repo.games_edit(game_id) as g:
            if g is None:
                return {"ok": False, "error": "Game not found"}
            # Do not change clocks; just ensure clock not paused due to stale state if needed
            # Leave paused as-is to respect current game state
            pass
        # Notify others and push a full snapshot
        self.sio.emit("opp_reconnected", {}, room=self._game_room(game_id), skip_sid=request.sid)
        g_now = self.repo.get_game(game_id)
        include_preselect = not g_now.both_ready()
        self._emit_clock_sync(g_now, include_preselect_sync=include_preselect)

        # Also return immediate snapshot to the reconnecting client
        me = g_now.get_player(uid)
        return {
            "ok": True,
            "activePlayer": g_now.active_letter(),
            "clocks": g_now.get_clocks(),
            "paused": g_now.is_clock_paused() or not g_now.is_clock_running(),
            "my_turn": g_now.whose_turn() == uid,
            "opp_selected": bool(g_now.get_opponent(uid) and g_now.get_opponent(uid).get_selected_id()),
            "me": (me.dto() if me else None),
            "my_selected_id": (me.get_selected_id() if me else None),
        }

    def handle_make_board(self, data=None):
        if data is None:
            return {"ok": False, "error": "Missing game id."}

        game_id = data.get("game_id")
        game: Game = self.repo.get_game(game_id)
        if game is None:
            return {"ok": False, "error": f"Game '{game_id}' not found."}

        uid = self._uid(request.sid)
        if not uid:
            return {"ok": False, "error": "Unauthenticated socket."}
        self._take_sid(request.sid, uid)
        self._ensure_join_game_room(game_id)
        # Reset dedup window on full board sync
        self._last_seq.pop((str(game_id), str(uid)), None)

        me: Player = game.get_player(uid)
        if me is None:
            return {"ok": False, "error": "Player not found in game."}
        me.set_connection_id(request.sid)

        opponent = game.get_opponent(uid)
        opp_selected = opponent is not None and opponent.get_selected_id() is not None

        player_id = "A" if (game.p_odd and game.p_odd.get_id() == uid) else "B"
        emit("assignPlayer", {"playerId": player_id})

        board = game.generate_board()

        # Initialize clocks only once; never reset on reconnect
        start_bg = False
        include_preselect = False
        with self.repo.games_edit(game_id) as g:
            if g is None:
                return {"ok": False, "error": f"Game '{game_id}' not found."}
            tl = g.get_setting().get_time_limit() or 300
            # Detect if clocks were never initialized (treat both zero as uninitialized)
            curr = g.get_clocks()
            a = int(curr.get("A", 0)) if isinstance(curr, dict) else 0
            b = int(curr.get("B", 0)) if isinstance(curr, dict) else 0
            uninitialized = (a == 0 and b == 0)
            if uninitialized:
                g.set_clocks({"A": int(tl), "B": int(tl)})
                # start unpaused for preselect only on first init
                g.set_clock_paused(False)
            # Start background clock loop if not already running
            if not g.has_game_over() and not g.is_clock_running():
                g.set_clock_running(True)
                if game_id not in self._pre_t0_ms:
                    self._pre_t0_ms[game_id] = int(time.time() * 1000)
                if game_id not in self._pre_frozen_ms:
                    self._pre_frozen_ms[game_id] = {"A": None, "B": None}
                start_bg = True
            include_preselect = not g.both_ready()

        if start_bg:
            self.sio.start_background_task(self._clock_task, game_id)

        # Fresh snapshot after any changes
        g_now = self.repo.get_game(game_id)
        self._emit_clock_sync(g_now, include_preselect_sync=include_preselect)

        # Ack with current authoritative state (does not reset)
        my_turn = (g_now.whose_turn() == uid)
        return {
            "ok": True,
            "board": board,
            "my_turn": my_turn,
            "whose_turn": g_now.whose_turn(),
            "clockSeconds": g_now.get_setting().get_time_limit(),  # time limit, not remaining
            "activePlayer": g_now.active_letter(),
            "clocks": g_now.get_clocks(),
            "paused": g_now.is_clock_paused() or not g_now.is_clock_running(),
            "me": me.dto(),
            "opp_selected": opp_selected,
            "my_selected_id": me.get_selected_id(),
            "max_penalties": g_now.get_setting().get_max_penalties(),
        }

    def handle_toggle_card(self, data=None):
        if data is None:
            return {"ok": False, "error": "Missing payload"}
        game_id = data.get("game_id")
        card_id = data.get("card_id")
        flipped = data.get("flipped")
        uid = self._uid(request.sid)
        if not self._seq_accept(game_id, uid, data.get("_seq")):
            return {"ok": True, "dup": True}
        game: Game = self.repo.get_game(game_id)
        if game is None:
            return {"ok": False, "error": "Game not found"}
        emit("opp_toggle", {"card_id": str(card_id), "flipped": flipped},
             room=self._game_room(game_id), skip_sid=request.sid)
        return {"ok": True}

    def handle_select_card(self, data=None):
        if data is None:
            return {"ok": False, "error": "Missing payload"}
        game_id = data.get("game_id")
        card_id = data.get("card_id")
        uid = self._uid(request.sid)
        if not self._seq_accept(game_id, uid, data.get("_seq")):
            return {"ok": True, "dup": True}
        self._ensure_join_game_room(game_id)
        ready_now = False
        letter = None
        with self.repo.games_edit(game_id) as g:
            if g is None:
                return {"ok": False, "error": "Game not found"}
            g.selection(uid, card_id)
            ready_now = g.both_ready()
            letter = "A" if (g.p_odd and g.p_odd.get_id() == uid) else "B"

        # === Mark frozenAt for the selecting side during preselect
        if not ready_now and letter:
            frozen = self._pre_frozen_ms.setdefault(game_id, {"A": None, "B": None})
            if frozen.get(letter) is None:
                frozen[letter] = int(time.time() * 1000)
            self._emit_clock_sync(self.repo.get_game(game_id), include_preselect_sync=True)
        else:
            self._emit_clock_sync(self.repo.get_game(game_id))

        emit("opp_selected", {"selected_card_id": card_id},
             room=self._game_room(game_id), skip_sid=request.sid)
        return {"ok": True}

    def handle_ask_question(self, data=None):
        if data is None:
            return {"ok": False, "error": "Missing payload"}
        game_id = data.get("game_id")
        uid = self._uid(request.sid)
        if not self._seq_accept(game_id, uid, data.get("_seq")):
            return {"ok": True, "dup": True}
        question = data.get("text")
        if question is None:
            return {"ok": False, "error": "No question given"}
    
        game: Game = self.repo.get_game(game_id)
        if game is None:
            return {"ok": False, "error": "Game not found"}
        # Persist question atomically
        with self.repo.games_edit(game_id) as g:
            g : Game
            if g is None:
                return {"ok": False, "error": "Game not found"}
            g.ask_question(question)

        # Kick off moderation early (as soon as question is asked)
        try:
            asker_uid = uid
            opp_card = game.get_opponent_card(asker_uid)
            if opp_card is not None:
                self.sio.start_background_task(self._moderator_start, game.get_id(), question, opp_card)
        except Exception as e:
            print(f"\nFailed to start moderator early: {e!r}\n")

        # After a question is asked, increment the clock for the player who just asked
        increment = g.get_setting().get_move_increment()
        
        if increment:
            finished_letter = g.active_letter()  # before end_turn() is called
            logger.info(f"[INCREMENT] About to increment clock for {finished_letter} by {increment} seconds (current: {g.clocks[finished_letter]})")
            g.increment_clock(finished_letter, increment)
            logger.info(f"[INCREMENT] After increment: {g.clocks[finished_letter]}")

        self._pass_turn(game, request.sid)
        
        user = self.repo.get_user(uid)
        self.sio.emit(
            "answer_question",
            {"question": question, "user": (user.dto() if user else None), "game_id": game.get_id()},
            room=self._game_room(game_id), skip_sid=request.sid
        )
        return {"ok": True}

    def handle_question_answered(self, data=None):
        if data is None:
            return {"ok": False, "error": "Missing payload"}
        game_id = data.get("game_id")
        answer = data.get("answer")
        uid = self._uid(request.sid)
        if not self._seq_accept(game_id, uid, data.get("_seq")):
            return {"ok": True, "dup": True}

        game: Game = self.repo.get_game(game_id)
        if game is None:
            return {"ok": False, "error": "Game not found"}
        
        question_id = game.get_unanswered_question_id()
        if question_id is None:
            print("\nNo question to answer. Something went wrong.\n")
            return {"ok": False, "error": "No question to answer"}
        
        uid = self._uid(request.sid)
        if uid is None:
            print(f"\nNo uid for sid {request.sid}. [Potentially Stale Session]\n")
            return {"ok": False, "error": "Unauthenticated"}
        
        # Find opponent card
        opp_card = game.get_opponent_card(uid)

        if opp_card is None:
            print(f"\nNo opponent card found for uid {uid}. [Potentially Stale Session]\n")
            return {"ok": False, "error": "Opponent card not found"}

        emit("answer", {"answer": answer}, room=self._game_room(game_id), skip_sid=request.sid)
        # Run moderation thread
        self.sio.start_background_task(self._moderator_verdict, game.get_id(), uid, question_id, answer)

        with self.repo.games_edit(game_id) as g:
            g : Game
            if g is None:
                return {"ok": False, "error": "Game not found"}
            g.question_answered(answer)
        return {"ok": True}

    def _moderator_start(self, game_id: str, question: str, opp_card: Card) -> None:
        print(f"\nStarting moderation for game '{game_id}'...\n")
        name = opp_card.get_title()
        desc = opp_card.get_description()
        cat  = opp_card.get_category()
        tags = opp_card.get_tags()
        
        game = self.repo.get_game(game_id)
        if game is None:
            print(f"\nGame '{game_id}' not found for moderation start.\n")
            return

        # Call moderation service
        try:
            result: ModerationResult = self.mod_svc.judge(
                card_name=str(name) or "",
                card_desc=str(desc) or "",
                card_cat=str(cat) or "",
                card_tags=tags or [],
                question=str(question) or "",
                question_id=str(game.get_unanswered_question_id()) or "",
            )
        except Exception as e:
            print(f"\nModeration service error: {e!r}\n")
            return
        
        # Store result in game
        with self.repo.games_edit(game_id) as g:
            g : Game
            if g is None:
                print(f"\nGame '{game_id}' not found for moderation result storage.\n")
                return
            print(f"\nModeration result stored for game '{game_id}': "
                  f"question_id={result.get_question_id()}, "
                  f"question={result.get_question()}, "
                  f"decision={result.get_decision()}, "
                  f"confidence={result.get_confidence()}, "
                  f"evidence={result.get_evidence()}\n")
            g.set_result(result)



    def _moderator_verdict(self, game_id: str, uid: str, question_id: str, answer: str) -> None:
        # Normalize answer to "yes"/"no" --> Future proofing
        def norm_ans(a) -> str:
            if isinstance(a, bool):
                return "yes" if a else "no"
            s = str(a or "").strip().lower()
            return "yes" if s in {"y", "yes", "true", "1"} else "no"

        user_ans = norm_ans(answer)

        # Try to use precomputed moderation result (started at ask time).
        # Wait briefly for it to arrive; fallback to computing if needed.
        result: Optional[ModerationResult] = None
        deadline_ms = int(time.time() * 1000) + 10000  # 10s budget
        while True:
            g = self.repo.get_game(game_id)
            if g is None:
                print(f"\nGame '{game_id}' not found when awaiting moderation.\n")
                break
            result = g.get_last_result()
            if result is not None:
                if question_id == result.get_question_id():
                    break
                else:
                    continue  # stale result; keep waiting
            if int(time.time() * 1000) >= deadline_ms:
                break
            # Yield cooperatively to SocketIO event loop
            try:
                self.sio.sleep(0.05)
            except Exception:
                time.sleep(0.05)
        # Fallback: compute verdict now if not available
        if result is None:
            game_now = self.repo.get_game(game_id)
            if game_now is None:
                print(f"\nGame '{game_id}' disappeared before moderation fallback.\n")
                return
            opp_card_now = game_now.get_opponent_card(uid)
            if opp_card_now is None:
                print(f"\nOpponent card missing for fallback moderation (uid={uid}).\n")
                return
            # Assume that moderator is uncertain
            print(f"\nFalling back to uncertain moderation for game '{game_id}'.\n")
            result = ModerationResult(question_id=question_id, question=game_now.get_question(question_id), decision=ModerationDecision.UNCERTAIN, confidence=0.0, evidence=[])

        # Unpack final result
        mod_question = result.get_question()
        mod_decision = result.get_decision()
        mod_conf = result.get_confidence()
        mod_evidence = result.get_evidence()

        # Determine correctness:
        # - User correct if they agree with moderator on hard decisions
        # - If moderator is SOFT_YES/SOFT_NO, accept either answer (always correct)
        # - If moderator is UNCERTAIN, accept either answer (always correct)
        if mod_decision == ModerationDecision.UNCERTAIN:
            answer_correct = True
        elif user_ans == "yes":
            answer_correct = mod_decision in (ModerationDecision.YES, ModerationDecision.SOFT_YES)
        elif user_ans == "no":
            answer_correct = mod_decision in (ModerationDecision.NO, ModerationDecision.SOFT_NO)
        else:
            print(f"\nUnrecognized user answer '{user_ans}'.\n")
            answer_correct = False  # Should not happen due to normalization

        # Penalty rule:
        # - Apply penalty and see if a player has lost
        if mod_decision == ModerationDecision.YES:
            apply_penalty = (user_ans == "no")
        elif mod_decision == ModerationDecision.NO:
            apply_penalty = (user_ans == "yes")
        else:
            apply_penalty = False

        game_over = False
        with self.repo.games_edit(game_id) as g:
            g : Game
            if g is None:
                print(f"\nGame '{game_id}' not found for moderation result application.\n")
                return
            g.clear_last_result()  # clear stored result after use
            
            if apply_penalty:
                game_over = g.apply_penalty(uid)


        print(f"\nQA {'passed' if answer_correct else 'failed'} moderation. "
              f"Decision={mod_decision.value}, "
              f"conf={mod_conf:.3f}, penalty={apply_penalty}\n")

        user = self.repo.get_user(uid)

        # TODO: Use the verdict generated for Analytics

        # Emit to both players in the game room
        self.sio.emit(
            "answer_moderated",
            {
                "user": (user.dto() if user else None),
                "question": mod_question,
                "answer": user_ans,
                "correct": answer_correct,
                "mod_decision": mod_decision.value,
                "confidence": float(mod_conf),
                "evidence": list(mod_evidence),
                "penalty": bool(apply_penalty),
            },
            room=self._game_room(game_id)
        )

        if game_over:
            # Penalized user (uid) loses; opponent wins
            game = self.repo.get_game(game_id)
            if game is None:
                print(f"\nGame '{game_id}' not found for moderation game end.\n")
                return
            opp = game.get_opponent(uid)
            self._game_end(game, winner_id=(opp.get_id() if opp else None), loser_id=uid)

    def handle_guess_card(self, data=None):
        if data is None:
            return {"ok": False, "error": "Missing payload"}
        game_id = data.get("game_id")
        uid = self._uid(request.sid)
        if not self._seq_accept(game_id, uid, data.get("_seq")):
            return {"ok": True, "dup": True}
        card_id = data.get("card_id")

        game: Game = self.repo.get_game(game_id)
        if game is None:
            return {"ok": False, "error": "Game not found"}

        uid = self._uid(request.sid)
        user = self._user(request.sid)
        if uid is None:
            return {"ok": False, "error": "Unauthenticated"}

        if game.guess(uid, card_id):
            self.sio.emit(
                "guess_result",
                {"user": (user.dto() if user else None), "card_id": card_id, "correct": True},
                room=self._game_room(game_id),
            )
            self._game_end(game, winner_id=uid, loser_id=game.get_opponent(uid).get_id())
            return {"ok": True, "correct": True}
        else:
            self.sio.emit(
                "guess_result",
                {"user": (user.dto() if user else None), "card_id": card_id, "correct": False},
                room=self._game_room(game_id),
            )
            # Wrong guess: increment clock for the player who guessed
            increment = game.get_setting().get_move_increment()
            if increment:
                finished_letter = game.active_letter()  # before end_turn() is called
                game.increment_clock(finished_letter, increment)
            self._pass_turn(game, request.sid)
            return {"ok": True, "correct": False}

    def handle_forfeit(self, data=None):
        if data is None:
            return

        game_id = data.get("game_id")
        forfeiter_id = self._uid(request.sid)
        if not game_id or not forfeiter_id:
            print(f"Forfeit missing game_id or user for sid {request.sid}")
            return

        game: Game = self.repo.get_game(game_id)
        if not game:
            print(f"No game found with id {game_id}")
            return

        opponent = game.get_opponent(forfeiter_id)
        if not opponent:
            print(f"No opponent found for forfeiter {forfeiter_id}")
            return

        winner_id = opponent.get_id()
        game.state = "finished"
        game.winner_id = winner_id
        game.reason = "forfeit"

        self._game_end(game, winner_id=winner_id, loser_id=forfeiter_id)


    def handle_lobby_ended(self, data=None):
        """
        Client notifies that its lobby was stopped; end this game as interrupted.
        Expected payload: { "game_id": string }
        """
        if data is None:
            return
        game_id = data.get("game_id")
        if not game_id:
            return
        game: Optional[Game] = self.repo.get_game(game_id)
        if not game:
            return

        # End without awarding results, notify clients to force stop
        self._game_end(game, interrupted=True)

    def _game_end(self, game: Game, winner_id: Optional[str] = None, loser_id: Optional[str] = None, *, interrupted: bool = False):
        # Do game clean-up (mostly stop the clock and mark as ended)
        game.end()

        # Clear preselect anchors to avoid stray sync usage after end
        try:
            self._pre_t0_ms.pop(game.get_id(), None)
            self._pre_frozen_ms.pop(game.get_id(), None)
        except Exception:
            pass

        # If the lobby was stopped, interrupt everyone and skip awarding results
        if interrupted:
            try:
                self.sio.emit("force_stop", {"game_id": game.get_id()}, room=self._game_room(game.get_id()))
            except Exception:
                pass

            # cleanup / persistence
            self.repo.delete_game(game.get_id())

            # Flip both players back to online
            ids = []
            p_even = game.get_p_even()
            p_odd = game.get_p_odd()
            if p_odd:  ids.append(p_odd.get_id())
            if p_even: ids.append(p_even.get_id())

            for pid in {i for i in ids if i}:
                u = self.repo.get_user(pid)
                if u:
                    u.go_online()
                    self.repo.update_user(u)
            
            lobby_id = game.get_lobby_id()
            if lobby_id:
                lobby = self.repo.get_lobby(lobby_id)
                if lobby:
                    lobby.remove_game(game.get_id())
                    self.repo.update_lobby(lobby)

            # Do not record results or emit lobby/state updates for stats
            return

        # ===== Normal end (award results) =====
        winner = self.repo.get_user(winner_id) if winner_id else None
        loser = self.repo.get_user(loser_id) if loser_id else None

        # Resolve players
        w_player: Optional[Player] = game.get_player(winner_id) if winner_id else None
        l_player: Optional[Player] = game.get_player(loser_id) if loser_id else None

        # Resolve selected cards id for each side
        winner_card_id = w_player.get_selected_id() if winner_id else None
        loser_card_id  = l_player.get_selected_id() if loser_id else None

        # Get selected cards
        deck = game.get_setting().get_deck()
        winner_card = deck.get_card(winner_card_id) if winner_card_id else None
        loser_card = deck.get_card(loser_card_id) if loser_card_id else None

        # DM via personal rooms (now include opponent_card)
        if winner:
            self.sio.emit(
                "win",
                {"winner": winner.dto(), "opponent_card_id": loser_card.get_id() if loser_card else None},
                room=self._user_room(winner.get_id())
            )
        if loser:
            self.sio.emit(
                "loss",
                {"loser": loser.dto(), "opponent_card_id": winner_card.get_id() if winner_card else None},
                room=self._user_room(loser.get_id())
            )

        # Room-wide fallback so both clients definitely finalize UI
        try:
            payload = {
                "winner_id": winner_id,
                "loser_id": loser_id,
                "game_id": game.get_id(),
            }

            # Only include reason if this was a forfeit
            if getattr(game, "reason", None) == "forfeit":
                payload["reason"] = "forfeit"

            self.sio.emit("game_over", payload, room=self._game_room(game.get_id()))
        except Exception:
            pass

        # cleanup / persistence
        self.repo.delete_game(game.get_id())

        # Flip both players back to online in the user store (single source of truth)
        if winner_id:
            w = self.repo.get_user(winner_id)
            if w:
                w.go_online()
                self.repo.update_user(w)
        if loser_id:
            l = self.repo.get_user(loser_id)
            if l:
                l.go_online()
                self.repo.update_user(l)
        
        # Update lobby stats/internal metrics if applicable (only for non-interrupted ends)
        lobby_id = game.get_lobby_id()
        if lobby_id and winner_id and loser_id:
            lobby = self.repo.get_lobby(lobby_id)
            if lobby:
                lobby.record_result(winner_id, loser_id)
                lobby.remove_game(game.get_id())
                self.repo.update_lobby(lobby)
        
        """Emit a socket event to update lobby statistics if applicable.
        - For Tournament lobbies: updates the bracket.
        - For Default lobbies: updates basic statistics.
        - For Arena lobbies: updates the leaderboard.
        """
        if lobby_id:
            self.sio.emit("lobby/stat_update", {"lobby_id": lobby_id}, room=f"lobby:{lobby_id}")

    def register_socketio_handlers(self):
        self.sio.on_event("hello", self.handle_hello)
        self.sio.on_event("disconnect", self.handle_disconnect)
        self.sio.on_event("disconnect_game", self.handle_disconnect_game)
        self.sio.on_event("reconnect_game", self.handle_reconnect_game)
        self.sio.on_event("make_board", self.handle_make_board)
        self.sio.on_event("toggle_card", self.handle_toggle_card)
        self.sio.on_event("select_card", self.handle_select_card)
        self.sio.on_event("ask_question", self.handle_ask_question)
        self.sio.on_event("send_answer", self.handle_question_answered)
        self.sio.on_event("guess_card", self.handle_guess_card)
        self.sio.on_event("lobby_ended", self.handle_lobby_ended)
        self.sio.on_event("forfeit", self.handle_forfeit)