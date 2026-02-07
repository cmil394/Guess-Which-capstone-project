from typing import Tuple, Dict, Any, Optional
from flask import request, Response
from flask_socketio import SocketIO, join_room, leave_room
from firebase_admin import auth as fb_auth
import random
from copy import deepcopy
from datetime import datetime, timezone, timedelta
from dataclasses import asdict
import threading

from repo import Repo
from models import User,UserStatus, Lobby, LobbyMode, Arena, ArenaScoring, GameSetting, Game, Player


class LobbyService:
    """
    Orchestrates lobby lifecycle + matchmaking.
    - Uses RAM store for lobbies/games via Repo.
    - Uses Repo to fetch decks, users (create ephemeral "Guest" if missing).
    - All lobby mutations occur inside repo.lobbies_edit(lobby_id) for atomicity.
    """

    def __init__(self, repo: Repo, sio: Optional[SocketIO] = None):
        self.repo = repo
        self.sio = sio
        self._end_timers: dict[str, threading.Event] = {}

    # ---------- Timer helpers (Arena auto-end) ----------
    def _iso_now(self) -> str:
        return datetime.now(timezone.utc).isoformat()

    def _parse_iso(self, s: Optional[str]) -> Optional[datetime]:
        if not s:
            return None
        try:
            return datetime.fromisoformat(s.replace("Z", "+00:00"))
        except Exception:
            return None

    def _cancel_end_timer(self, lobby_id: str) -> None:
        ev = self._end_timers.pop(lobby_id, None)
        if ev:
            ev.set()

    def _start_end_timer(self, lobby: Lobby) -> None:
        # Only Arena lobbies should auto-end
        if not isinstance(lobby, Arena):
            return
        lobby_id = lobby.get_id()
        # Get end time from Arena (start() should have set this)
        end_iso = getattr(lobby, "get_end_time_utc", None)
        end_iso = end_iso() if callable(end_iso) else None
        if not end_iso:
            # No end time available; do not start a timer
            return

        # Reset any existing timer
        self._cancel_end_timer(lobby_id)
        stop_evt = threading.Event()
        self._end_timers[lobby_id] = stop_evt

        def worker(lid: str, end_at_iso: str, stop: threading.Event):
            end_dt = self._parse_iso(end_at_iso)
            if not end_dt:
                return
            # Sleep in short chunks; stop early if canceled
            while not stop.is_set():
                now = datetime.now(timezone.utc)
                remaining = (end_dt - now).total_seconds()
                if remaining <= 0:
                    # Time’s up -> end lobby
                    try:
                        self.end_lobby(lid)
                    finally:
                        self._end_timers.pop(lid, None)
                    break
                # Sleep: coarse when far, fine when close
                self.sio.sleep(5.0 if remaining > 30 else 1.0)

        # Background task (non-blocking)
        if self.sio:
            self.sio.start_background_task(worker, lobby_id, end_iso, stop_evt)

    # ---------- Helpers ----------
    def _get_or_create_ephemeral_user(self, uid: str) -> User:
        """Get a user; if absent, error (frontend should have signed up)."""
        u = self.repo.get_user(uid)
        if u is None:
            raise ValueError(f"User {uid} not found")
        #print(f"\nUser found but does {uid} == {u.get_id()}?\n")
        return u

    def _build_setting_from_payload(self, settingsDTO: Dict[str, Any]) -> GameSetting:
        """
        Build GameSetting from a SettingsDTO.:
          {
            time_limit: number,          # total seconds
            move_increment: number,      # seconds per move
            allow_fs: boolean,
            card_num: number,
            deck: { id: string, ... } | string
          }
        """
        print("🟦 Received settingsDTO payload:", settingsDTO)
        def to_int(v: Any) -> Optional[int]:
            if v is None or v == "": 
                return None
            try:
                return int(v)
            except (TypeError, ValueError):
                return None

        time_limit = to_int(settingsDTO.get("time_limit"))
        move_increment = to_int(settingsDTO.get("move_increment"))
        allow_fs = bool(settingsDTO.get("allow_fs", False))
        card_num = to_int(settingsDTO.get("card_num"))
        max_pens = to_int(settingsDTO.get("max_pen"))

        # Resolve deck id from object or primitive
        deck_in = settingsDTO.get("deck")
        deck_id: Optional[str] = None
        if isinstance(deck_in, dict):
            deck_id = deck_in.get("id")
        elif isinstance(deck_in, (str, int)):
            deck_id = str(deck_in)  # accept a plain id

        deck = None
        if deck_id:
            deck = self.repo.get_deck(deck_id)
        if deck is None:
            # Fallback to a default deck if your repo provides one named "default"
            deck = self.repo.get_deck("default")

        return GameSetting(
            card_num=card_num,
            time_limit=time_limit,
            move_increment=move_increment,
            deck=deck,
            allow_fs=allow_fs,
            max_pens=max_pens if max_pens is not None else 4
        )
    
    # ---------- Use-cases ----------
    def create(self, host_uid: str, data: Dict[str, Any]) -> Tuple[Dict[str, str], int]:
        """
        Create a lobby (Arena or Private). Returns lobby_id.
        Expects LobbyCreateDTO on the wire.
        """
        # Scoring config for Arena mode
        #NOTE: These values can be tuned to our liking
        arena_scoring = ArenaScoring(
            base_win_points=1,
            upset_bonus_cap=5,
            loser_upset_penalty=1,
            min_games_full_credit=10,
            pos_gap_weight=0.5,
            quality_weight=1.0,
        )
        
        # Check if mode is given in correct format
        mode_in = data.get("mode")
        if not isinstance(mode_in, str):
            return {"detail": "mode is required"}, 400
        
        # See if a valid mode is given
        try:
            mode = LobbyMode[mode_in.upper()]
        except KeyError:
            return {"detail": "Invalid lobby mode"}, 400

        # Build settings from the payload
        setting = self._build_setting_from_payload(data.get("settings", {}))

        # Seeing if host is a spectator or player
        host_spec: bool = bool(data.get("host_spec", True))
        initial_user_ids: list[str] = [] if host_spec else [host_uid]
        classroom_id = data.get("classroom_id")
        cap = int(data.get("cap") or 2)

        # Instantiate by mode
        lobby: Optional[Lobby] = None
        if mode == LobbyMode.ARENA:
            # lobby_time is in seconds
            # NOTE: Matchmaking currently do not relaxes matchmaking diversity, lower quick_factor to relax sooner
            #       (e.g. 1 means relax after full lobby_time, 0.5 means relax after half lobby_time, 0 means always relaxed)
            lobby_time = data.get("lobby_time")
            lobby = Arena(
                classroom_id=classroom_id,
                host_id=host_uid,
                users=initial_user_ids,
                setting=setting,
                cap=cap,
                scoring=arena_scoring,
                _quick_factor=0.1,  # relax matchmaking diversity after (_quick_factor) fraction of lobby_time
                _recent_keep=5,     # keep last N opponents (fixed small cap) for matchmaking diversity
            )
            if lobby_time is not None:
                if hasattr(lobby, "lobby_time"):
                    lobby.set_lobby_time(lobby_time)
        elif mode == LobbyMode.TOURNAMENT:
            return {"detail": "Tournament mode is not available yet."}, 400
        else:
            # Private/Default Lobby
            lobby = Lobby(
                classroom_id=classroom_id,
                host_id=host_uid,
                users=initial_user_ids,
                setting=setting,
                cap=cap,
            )

        
        # Mark host globally (single source of truth)
        with self.repo.users_edit(host_uid) as hu:
            if hu:
                hu.set_user_status(UserStatus.IN_LOBBY)
                hu.set_lobby_id(lobby.get_id())
        self.repo.save_lobby(lobby)

        return {"lobby_id": lobby.get_id()}, 201

    def state(self, lobby_id: str) -> Tuple[Dict[str, Any], int]:
        lobby = self.repo.get_lobby(lobby_id)
        if lobby is None:
            print(f"\nLobby {lobby_id} has been deleted or it never existed.\n")
            return {"detail": "Lobby not found", "lobby_id": lobby_id}, 404
        return {"lobby": lobby.dto()}, 200

    def get_lobby_users(self, lobby_id: str):
        lobby = self.repo.get_lobby(lobby_id)
        if not lobby:
            return [], 404
        user_ids = lobby.get_user_ids()
        return [self.repo.get_user(uid).dto() for uid in user_ids if self.repo.get_user(uid)], 200

    def get_lobby_games(self, lobby_id: str):
        lobby = self.repo.get_lobby(lobby_id)
        if not lobby:
            return [], 404
        # resolve game ids to Game DTOs
        return [self.repo.get_game(gid).dto() for gid in lobby.get_games() if self.repo.get_game(gid)], 200


    def join(self, lobby_id: str, uid: str) -> Tuple[Dict[str, Any], int]:
        """
        Join (or create-then-join) a lobby.
        Status:
          - 201 if lobby was created here
          - 200 if joined
          - 409 if already present
        """
        lobby = self.repo.get_lobby(lobby_id)
        if lobby is None:
            print(f"\nLobby {lobby_id} not found when user {uid} tried to join.\n")
            return ({"detail": "Lobby not found"}, 404)

        u = self._get_or_create_ephemeral_user(uid)

        if u.get_user_status() == UserStatus.IN_GAME:
            gid = u.get_game_id()
            game = self.repo.get_game(gid) if gid else None
            if game:
                print(f"\nUser {uid} is in game {gid} already; cannot join lobby {lobby_id}.\n")
                return ({"detail": "User is already in a game", "game": game.dto()}, 409)
            else:
                # Stale game; reset user status
                with self.repo.users_edit(uid) as ue:
                    if ue:
                        ue.go_online()
                        ue.set_game_id(None)
                        u = ue  # for dto below

        if lobby.has_user_id(u.get_id()):
            # Ensure global status is IN_LOBBY
            with self.repo.users_edit(uid) as ue:
                if ue:
                    ue.set_user_status(UserStatus.IN_LOBBY)
                    ue.set_lobby_id(lobby_id)
                    me = ue.dto()
                else:
                    me = u.dto()
            print(f"\nUser {uid} already in lobby {lobby_id} when trying to join again.\n")
            body = {"me": me, "lobby": lobby.dto(), "joined": True}
            return (body, 200)

        if lobby.has_started():
            print(f"\nLobby {lobby_id} has already started; user {uid} cannot join.\n")
            return ({"detail": "Lobby has already started"}, 409)

        added = False
        with self.repo.lobbies_edit(lobby_id) as live:
            live: Lobby
            if live is None:
                raise KeyError(lobby_id)

            # Business rules enforced here (single source of truth):
            if u.get_user_status() not in (UserStatus.ONLINE, UserStatus.IN_LOBBY):
                print(f"\nUser {uid} not available to join lobby {lobby_id}.\n")
                body = {"me": u.dto(), "lobby": live.dto()}
                return ({"detail": "User not available to join", **body}, 409)

            if live.is_full():
                print(f"\nLobby {lobby_id} is full; user {uid} cannot join.\n")
                body = {"me": u.dto(), "lobby": live.dto()}
                return ({"detail": "Lobby is full", **body}, 409)

            if live.get_host_id() == u.get_id() and live.host_spectating():
                print(f"\nUser {uid} is the host and is spectating; cannot join as player.\n")
                body = {"me": u.dto(), "lobby": live.dto()}
                return ({"detail": "Spectating host cannot join as player"}, 409)

            # Update global user state (atomic users_edit)
            with self.repo.users_edit(uid) as ue:
                if ue is None:
                    print(f"\nUser {uid} not found when trying to join lobby {lobby_id}.\n")
                    body = {"me": u.dto(), "lobby": live.dto()}
                    return ({"detail": "User not found"}, 404)
                ue.set_user_status(UserStatus.IN_LOBBY)
                ue.set_lobby_id(lobby_id)
                u = ue  # use the freshest object for dto below

            # Add to lobby by ID
            added = live.add_user_id(u.get_id())
            body = {"me": u.dto(), "lobby": live.dto()}
            if added:
                print(f"\nUser {uid} joined lobby {lobby_id} successfully.\n")
                # Emit user joined event
                try:
                    self.sio.emit("lobby/user_joined", {"user": u.dto()}, room=lobby_id)
                except Exception:
                    pass
            else:
                print(f"\nUser {uid} could not be added to lobby {lobby_id} for unknown reasons.\n")
        return (body, 200) if added else (body, 409)

    def leave(self, lobby_id: str, uid: str) -> Tuple[Dict[str, Any], int]:
        lobby = self.repo.get_lobby(lobby_id)
        if lobby is None:
            return {"detail": "Lobby not found"}, 404

        u = self.repo.get_user(uid)
        if u is None:
            return {}, 204

        # Keep a strict lock order: Lobby -> User
        host_id_after: Optional[str] = None
        with self.repo.lobbies_edit(lobby_id) as live:
            live: Lobby
            # Remove from lobby first (authoritative membership)
            live.remove_user_id(uid)
            host_id_after = live.get_host_id()
            # Flip global user state while still under the lobby lock
            with self.repo.users_edit(uid) as ue:
                if ue:
                    ue.go_online()
                    ue.set_lobby_id(None)
                    u = ue  # for logging/dto

            is_empty = live.is_empty()
            no_host = live.get_host_id() is None
            one_player = (len(live.get_user_ids()) == 1 and live.has_started())
         
        if is_empty and no_host:
            self.repo.delete_lobby(lobby_id)
        
        # If there is only one active player, need to stop the lobby since games can not happen
        if one_player:
            self.end_lobby(lobby_id)

        try:
            self.sio.emit("lobby/user_left", {"user_id": uid, "host_id": host_id_after}, room=lobby_id)
            print(f"\nUser {u.get_name()} has status {u.get_user_status()}. They left lobby {lobby_id}.\n")
        except Exception:
            pass

        return {}, 204

    def start_lobby(self, lobby_id: str, uid: str):
        # Atomic mutate using per-lobby lock
        payload: Dict[str, Any] = {"lobby_id": lobby_id, "server_time_utc": self._iso_now()}
        with self.repo.lobbies_edit(lobby_id) as live:
            if live is None:
                return {"detail": "Lobby not found"}, 404
            if live.get_host_id() != uid:
                return {"detail": "Only host can start the lobby"}, 400
            if live.has_started():
                # Idempotent start
                if isinstance(live, Arena) and getattr(live, "get_end_time_utc", None):
                    payload["end_time_utc"] = live.get_end_time_utc()
                return {"started": True, **payload}, 200
            live.start()
            # For Arena, expose the computed end time
            if isinstance(live, Arena) and getattr(live, "get_end_time_utc", None):
                payload["end_time_utc"] = live.get_end_time_utc()
        # after context: state persisted; (re)start the auto-end timer if Arena
        lobby_after = self.repo.get_lobby(lobby_id)
        self._start_end_timer(lobby_after)  # safe: no-op for non-Arena
        try:
            self.sio.emit("lobby/started", payload, room=lobby_id)
        except Exception:
            pass
        return {"started": True, **payload}, 200

    def stop_lobby(self, lobby_id: str, uid: str):
        with self.repo.lobbies_edit(lobby_id) as live:
            if live is None:
                return {"detail": "Lobby not found"}, 404
            if live.get_host_id() != uid:
                return {"detail": "Only host can stop the lobby"}, 400
            live.stop()
        # Cancel timer if any (after state persisted)
        self._cancel_end_timer(lobby_id)
        try:
            self.sio.emit("lobby/stopped", {"lobby_id": lobby_id}, room=lobby_id)
        except Exception:
            pass
        return {"started": False}, 200

    def match(self, lobby_id: str, uid: str) -> Tuple[Dict[str, Any], int, Dict[str, Any]]:
        lobby = self.repo.get_lobby(lobby_id)
        if not lobby:
            return {"error": "Lobby not found"}, 404, {}

        user = self.repo.get_user(uid)
        if not user:
            return {"error": "User not found"}, 404, {}

        if not lobby.has_user_id(uid):
            return {"error": "User not in lobby"}, 400, {}

        # Do not allow matching if lobby has stopped
        if not lobby.has_started():
            return {"error": "Lobby has not started or have been ended."}, 410, {}

        # If user is already in a game, return that game only to them
        if user.in_game():
            game_id = user.get_game_id()
            game = self.repo.get_game(game_id)
            if not game:
                # Clear stale game state atomically
                with self.repo.users_edit(uid) as ue:
                    if ue:
                        ue.go_online()
                return {"error": "User is likely in a stale Game"}, 404, {}
            
            # Notify the user via socket and return it (HTTP fallback)
            self.sio.emit("lobby/game_found", {"game_id": game_id}, room=f"user:{uid}")
            return {"game": game.dto()}, 200, {}

        # Try to create a new game for two available users
        game = self._find_game(lobby_id)
        if game:
            p_even = game.get_p_even()
            p_odd  = game.get_p_odd()
            if p_even:
                self.sio.emit("lobby/game_found", {"game_id": game.id}, room=f"user:{p_even.get_id()}")
            if p_odd:
                self.sio.emit("lobby/game_found", {"game_id": game.id}, room=f"user:{p_odd.get_id()}")

            # Only return the game to the caller if they are in it
            if (p_even and p_even.get_id() == uid) or (p_odd and p_odd.get_id() == uid):
                return {"game": game.dto()}, 200, {}
            else:
                return {"status": "waiting"}, 204, {}

        return {"status": "waiting"}, 204, {}
    
    def get_active_lobbies_for_user(self, uid: str) -> Tuple[Dict[str, Any], int]:
        user = self.repo.get_user(uid)
        if not user:
            return {"detail": "User not found"}, 404

        # Get classrooms user is enrolled in
        classrooms = self.repo.get_classrooms_user_is_enrolled_in(uid)
        print(f"[DEBUG] User {uid} enrolled in classrooms: {[c.id for c in classrooms]}")
        classroom_ids = [c.get_id() for c in classrooms]

        # Filter active lobbies by those classrooms
        lobbies = self.repo.list_lobbies()
        print(f"[DEBUG] Found {len(lobbies)} lobbies: {[lobby.classroom_id for lobby in lobbies]}")
        active = [
            lobby.dto()
            for lobby in lobbies
            if getattr(lobby, "classroom_id", None) in classroom_ids
        ]

        return {"active_lobbies": active}, 200

    def _find_game(self, lobby_id: str) -> Optional[Game]:
        with self.repo.lobbies_edit(lobby_id) as lobby:
            if lobby is None:
                return None
            lobby: Lobby

            # Resolve free users via Repo (single source of truth)
            user_ids = lobby.get_user_ids()
            available_ids: list[str] = []
            for uid in user_ids:
                u = self.repo.get_user(uid)
                if not u:
                    continue
                if u.get_user_status() == UserStatus.IN_LOBBY and not u.in_game():
                    available_ids.append(uid)

            # Allow lobby to deal with how matchups are made
            matchup = lobby.find_matchup(available_ids)
            if not matchup:
                return None

            a_id, b_id = matchup

            # Load users
            user_a = self.repo.get_user(a_id)
            user_b = self.repo.get_user(b_id)
            if not user_a or not user_b:
                return None

            # Build players from current user state
            p_a: Player = user_a.to_player()
            p_b: Player = user_b.to_player()

            # Create the actual game (this is the final id we will use)
            game = Game(lobby_id=lobby_id, p_even=p_a, p_odd=p_b, setting=deepcopy(lobby.get_setting()))
            gid = game.get_id()

            # Mark both users as in-game with the real gid (atomic per user)
            with self.repo.users_edit(a_id) as ua:
                if ua is None:
                    return None
                ua.join_game(gid)
            with self.repo.users_edit(b_id) as ub:
                if ub is None:
                    return None
                ub.join_game(gid)

            # Start and register the game under this lobby
            game.start()
            lobby.add_game_id(gid)
            # Persist the new game
            self.repo.save_game(game)

            return game
        
    def end_lobby(self, lobby_id: str) -> Tuple[Dict[str, Any], int]:
        """
        End the lobby and notify clients.
        - Arena: send final payload and broadcast lobby/stopped.
        - Private: broadcast lobby/stopped.
        """
        print(f"\nEnding lobby {lobby_id}\n")
        
        # Cancel timer to avoid double-fire
        self._cancel_end_timer(lobby_id)
        # Atomically stop and snapshot the list of active games
        with self.repo.lobbies_edit(lobby_id) as live:
            if live is None:
                return {"detail": "Lobby not found"}, 404
            live.stop()
            game_ids = list(live.get_games())

        # Interrupt active games (outside the lock)
        for gid in game_ids:
            game = self.repo.get_game(gid)
            if not game:
                continue
            # Received by game_service and game_service force ends the games
            self.sio.emit("lobby_ended", room=gid)

        # Send final stats snapshot + final event
        self._emit_lobby_stats(lobby_id)
        try:
            self.sio.emit("lobby/final", room=lobby_id)
        except Exception:
            pass
        return {"ok": True}, 200

    # ---- Lobby stats emit helpers ----
    def _emit_lobby_stats(self, lobby_id: str, *, to_sid: Optional[str] = None) -> None:
        lobby = self.repo.get_lobby(lobby_id)
        try:
            snap = lobby.stat_snapshot()
            if to_sid:
                self.sio.emit("lobby/stats", snap, to=to_sid)
            else:
                self.sio.emit("lobby/stats", snap, room=lobby_id)
        except Exception as e:
            print(f"[lobby/stats] emit failed for lobby {lobby_id}: {e}")

    # ---- Socket.IO handlers ----
    def register_socketio_handlers(self):
        if not self.sio:
            return

        @self.sio.on("lobby/join_room")
        def handle_join_room(data):
            """DEPRECATED"""
            room = (data or {}).get("room")
            uid = (data or {}).get("uid")
            if not room:
                return
            print(f"\nSocket {request.sid} joined room {room} (uid={uid})\n")
            join_room(room)

            # If a uid is provided, mark them as in-lobby
            if uid:
                u = self.repo.get_user(uid)
                if not u:
                    return
                
                u.set_user_status(UserStatus.IN_LOBBY)
                u.set_lobby_id(room)
                self.repo.update_user(u)
                try:
                    self.sio.emit("lobby/user_status", {"ids": [uid], "status": "IN_LOBBY"}, room=room)
                except Exception as e:
                    print(f"[lobby/join_room] failed to emit user status for {uid}: {e}")
                print(f"\nUser {u.get_name()} has status {u.get_user_status()}. They joined lobby {room}\n")

            # Send a fresh lobby statistics snapshot to this socket if the lobby is an Arena
            self._emit_lobby_stats(room, to_sid=request.sid)
        
        @self.sio.on("lobby/hello")
        def lobby_hello(data):
            """
            Client calls right after socket connect on /lobby pages.

            Payload (any of):
            - { lobby_id, idToken }            # preferred
            - { room, token }                  # aliases
            - { lobby_id, uid }                # only if you already trust the uid

            Ack:
            { ok: True, uid, lobby_id } on success
            { ok: False, error: <code> } on failure
            """
            data = data or {}
            sid = request.sid

            # --- Parse inputs
            lobby_id = data.get("lobby_id") or data.get("room")
            token    = data.get("idToken") or data.get("token")
            uid      = data.get("uid")

            if not lobby_id:
                print("\n[lobby hello failed] Missing lobby_id\n")
                return {"ok": False, "error": "missing_lobby_id"}

            # --- Auth (prefer token; fall back to uid only if explicitly provided)
            if not uid:
                if not token:
                    print("\n[lobby hello failed] Missing auth\n")
                    return {"ok": False, "error": "missing_auth"}
                try:
                    decoded = fb_auth.verify_id_token(token)
                    uid = decoded["uid"]
                except Exception as e:
                    print(f"[lobby/hello] verify_id_token failed: {e!r}")
                    return {"ok": False, "error": "auth_failed"}

            # --- Join rooms (based on lobby id)
            try:
                print(f"\n[socket] {sid} attempting to join lobby {lobby_id} (uid={uid})\n")
                join_room(lobby_id)
                print(f"\n[socket] {sid} joined lobby {lobby_id} (uid={uid})\n")
            except Exception as e:
                print(f"[lobby/hello] join_room failed: {e}")
                return {"ok": False, "error": "join_failed"}

            # --- Persist user status
            try:
                with self.repo.users_edit(uid) as u:
                    if u:
                        u.set_user_status(UserStatus.IN_LOBBY)
                        u.set_lobby_id(lobby_id)
            except Exception as e:
                print(f"[lobby/hello] users_edit failed: {e}")

            # --- Notify others & send snapshot to this socket
            try:
                self.sio.emit(
                    "lobby/user_status",
                    {"ids": [uid], "status": "IN_LOBBY"},
                    room=lobby_id,
                    skip_sid=sid,  # don’t echo to caller
                )
            except Exception as e:
                print(f"[lobby/hello] status emit error: {e}")

            try:
                # Your helper that pushes live lobby metrics; harmless if room isn’t Arena.
                self._emit_lobby_stats(lobby_id, to_sid=sid)
            except Exception as e:
                print(f"[lobby/hello] emit stats error: {e}")

            print("\n[lobby/hello] success!\n")
            return {"ok": True}

        # Start lobby over sockets (host only) ---
        @self.sio.on("lobby/start")
        def handle_start_lobby(data):
            room = (data or {}).get("room")
            uid = (data or {}).get("uid")
            if not room or not uid:
                return {"ok": False, "error": "Missing room/uid"}
            out, status = self.start_lobby(room, uid)
            # sockets return OK acks only
            if status < 400:
                return {"ok": True, **out}
            else:
                return {"ok": False, "error": out.get("detail") or out.get("error") or f"HTTP {status}"}
         
        @self.sio.on("lobby/stop")
        def handle_stop_lobby(data):
            room = (data or {}).get("room")
            uid = (data or {}).get("uid")
            if not room or not uid:
                return {"ok": False, "error": "Missing room/uid"}
            out, status = self.stop_lobby(room, uid)
            if status < 400:
                return {"ok": True, **out}
            else:
                return {"ok": False, "error": out.get("detail") or out.get("error") or f"HTTP {status}"}

        """Emit a socket event to update lobby statistics if applicable.
        - For Tournament lobbies: updates the bracket.
        - For Default lobbies: updates basic statistics.
        - For Arena lobbies: updates the leaderboard.
        """
        @self.sio.on("lobby/stat_update")
        def handle_request_leaderboard(data):
            room = (data or {}).get("room")
            if not room:
                return
            # Sends snapshot only to requester
            self._emit_lobby_stats(room, to_sid=request.sid)