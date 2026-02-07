from __future__ import annotations
from typing import Optional, List, Callable, TypeVar
from firebase_admin import firestore as admin_fs
from google.cloud.firestore_v1.client import Client
from google.auth.credentials import Credentials

# Models to be stored
from models import User, Lobby, Game, Classroom, Deck, GameSetting, GameTemplate
from persistence import DbContext, DbContextGapic, ModelAdapter, Storage, InMemoryContext

# High-level (gRPC) client type
from google.cloud.firestore_v1 import Client as FSClient
from google.auth.credentials import Credentials


TModel = TypeVar("TModel")

class Repo:
    """
    Firestore-backed repo with pluggable transport:
      - If `db` is provided, uses DbContext (high-level client, typically gRPC).
      - Else, if `project_id` + `creds` are provided (or transport='gapic'), uses DbContextGapic (pure REST).
      - In-memory stores (lobbies/games) are always RAM-based.
    """
    def __init__(
        self,
        db: Optional[FSClient] = None,
        *,
        project_id: Optional[str] = None,
        creds: Optional[Credentials] = None,
        transport: str = "auto",   # 'auto' | 'grpc' | 'gapic'
    ) -> None:

        # Decide mode
        if transport not in {"auto", "grpc", "gapic"}:
            raise ValueError("transport must be 'auto' | 'grpc' | 'gapic'")

        use_gapic = (
            (transport == "gapic")
            or (transport == "auto" and db is None and project_id and creds)
        )

        self._db: Optional[FSClient] = db if not use_gapic else None
        self._project_id = project_id
        self._creds = creds
        self._mode = "gapic" if use_gapic else "grpc"

        # Context factory
        def make_ctx(
            *,
            collection: str,
            to_dict: Callable[[TModel], dict],
            from_dict: Callable[[dict], TModel],
        ):
            if self._mode == "gapic":
                # Pure REST via GAPIC
                return DbContextGapic[TModel](
                    project_id=self._project_id,
                    creds=self._creds,
                    model=ModelAdapter[TModel](
                        collection=collection,
                        to_dict=to_dict,
                        from_dict=from_dict,
                    ),
                )
            else:
                # High-level client (gRPC under the hood)
                if self._db is None:
                    self._db = self._db or admin_fs.client()
                return DbContext[TModel](
                    self._db,
                    ModelAdapter[TModel](
                        collection=collection,
                        to_dict=to_dict,
                        from_dict=from_dict,
                    ),
                )

        # --- Long-lived Firestore-backed contexts ---
        self._users = make_ctx(
            collection="users",
            to_dict=lambda u: u.to_dict(include_ephemeral=True),
            from_dict=User.from_dict,
        )
        self._decks = make_ctx(
            collection="decks",
            to_dict=lambda d: d.to_dict(),
            from_dict=Deck.from_dict,
        )
        self._game_settings = make_ctx(
            collection="game_settings",
            to_dict=lambda gs: gs.to_dict(),
            from_dict=GameSetting.from_dict,
        )
        self._classrooms = make_ctx(
            collection="classrooms",
            to_dict=lambda c: c.to_dict(),
            from_dict=Classroom.from_dict,
        )
        self._game_templates = make_ctx(
            collection="game_templates",
            to_dict=lambda t: t.to_dict(),
            from_dict=GameTemplate.from_dict,
        )

        # --- Ephemeral in-memory stores ---
        self._lobbies: Storage[Lobby] = InMemoryContext[Lobby]()
        self._games:   Storage[Game]  = InMemoryContext[Game]()

    # -------------------- LOBBIES (RAM) --------------------
    def get_lobby(self, lobby_id: str) -> Optional[Lobby]:
        return self._lobbies.get(lobby_id)

    def save_lobby(self, lobby: Lobby) -> Lobby:
        return self._lobbies.save(lobby)

    def update_lobby(self, lobby: Lobby) -> Lobby:
        return self._lobbies.update(lobby)

    def delete_lobby(self, lobby_id: str) -> None:
        self._lobbies.delete(lobby_id)

    def lobbies_edit(self, lobby_id: str):
        return self._lobbies.edit(lobby_id)

    def list_lobbies(self) -> list[Lobby]:
        return list(self._lobbies._data.values())

    # -------------------- GAMES (RAM) ----------------------
    def get_game(self, game_id: str) -> Optional[Game]:
        return self._games.get(game_id)

    def save_game(self, game: Game) -> Game:
        return self._games.save(game)

    def update_game(self, game: Game) -> Game:
        return self._games.update(game)

    def delete_game(self, game_id: str) -> None:
        self._games.delete(game_id)

    def games_edit(self, game_id: str):
        return self._games.edit(game_id)

    # -------------------- USERS (Firestore) ----------------
    def get_user(self, user_id: str) -> Optional[User]:
        return self._users.get(user_id)

    def save_user(self, user: User) -> User:
        # enforce invariants here (e.g., no PII fields, unique email checks, etc.)
        return self._users.save(user)

    def update_user(self, user: User) -> User:
        return self._users.update(user)

    def delete_user(self, user_id: str) -> None:
        self._users.delete(user_id)

    def users_edit(self, user_id: str):
        return self._users.edit(user_id)
    
    def get_users_bulk(self, user_ids: list[str]) -> list[User]:
        from itertools import islice

        if not user_ids:
            return []

        all_users = []
        user_ids = list(user_ids)

        # Firestore 'in' queries are limited to 10 values at a time
        for i in range(0, len(user_ids), 10):
            batch = user_ids[i : i + 10]
            batch_users = list(self._users.query_field("id", "in", batch))
            all_users.extend(batch_users)

        return all_users
    # -------------------- DECKS (Firestore) ----------------
    def get_deck(self, deck_id: str) -> Optional[Deck]:
        return self._decks.get(deck_id)

    def save_deck(self, deck: Deck) -> Deck:
        return self._decks.save(deck)

    def update_deck(self, deck: Deck) -> Deck:
        return self._decks.update(deck)

    def delete_deck(self, deck_id: str) -> None:
        self._decks.delete(deck_id)

    def list_decks(self) -> List[Deck]:
        return list(self._decks.get_all())

    def list_decks_by_user(self, user_id: str) -> list[Deck]:
        if self._mode == "gapic":
            return self._decks.query_field("owner_id", "==", user_id)
        return list(self._decks.query("owner_id", "==", user_id))

    def decks_edit(self, deck_id: str):
        return self._decks.edit(deck_id)

    def get_decks_bulk(self, deck_ids: list[str]) -> list[Deck]:
        from itertools import islice

        if not deck_ids:
            return []
        all_decks = []
        deck_ids = list(deck_ids)
        for i in range(0, len(deck_ids), 10):
            batch = deck_ids[i : i + 10]
            batch_decks = list(self._decks.query_field("id", "in", batch))
            all_decks.extend(batch_decks)
        return all_decks

    # ---------------- GAME SETTINGS (Firestore) ------------
    def get_game_setting(self, gs_id: str) -> Optional[GameSetting]:
        return self._game_settings.get(gs_id)

    def save_game_setting(self, gs: GameSetting) -> GameSetting:
        return self._game_settings.save(gs)

    def update_game_setting(self, gs: GameSetting) -> GameSetting:
        return self._game_settings.update(gs)

    def delete_game_setting(self, gs_id: str) -> None:
        self._game_settings.delete(gs_id)

    def game_settings_edit(self, gs_id: str):
        return self._game_settings.edit(gs_id)

    # ----------------- CLASSROOMS (Firestore) --------------
    def get_classroom(self, cid: str) -> Optional[Classroom]:
        return self._classrooms.get(cid)

    def save_classroom(self, c: Classroom) -> Classroom:
        return self._classrooms.save(c)

    def update_classroom(self, c: Classroom) -> Classroom:
        return self._classrooms.update(c)

    def delete_classroom(self, cid: str) -> None:
        self._classrooms.delete(cid)
    
    def get_all(self) -> List[Classroom]:
        return list(self._classrooms.get_all())

    def add(self, classroom: Classroom):
        return self._classrooms.save(classroom)

    def classrooms_edit(self, cid: str):
        return self._classrooms.edit(cid)

    def attach_deck_to_classroom(self, classroom_id: str, deck_id: str) -> Optional[Classroom]:
        classroom = self.get_classroom(classroom_id)
        if not classroom:
            return None

        if deck_id not in classroom.decks:
            classroom.decks.add(deck_id)
            self.update_classroom(classroom)
        return classroom


    def list_classroom_decks(self, classroom_id: str) -> List[Deck]:
        classroom = self.get_classroom(classroom_id)
        if not classroom:
            return []
        return self.get_decks_bulk(list(classroom.decks))
    
    def get_classrooms_user_is_enrolled_in(self, user_id: str) -> list[Classroom]:
        """Return classrooms where this user is enrolled (student)."""
        if self._mode == "gapic":
            return self._classrooms.query_field("students", "array_contains", user_id)
        return list(self._classrooms.query("students", "array_contains", user_id))

    # ------------- GAME TEMPLATES (Firestore) -------------
    def get_game_template(self, template_id: str) -> Optional[GameTemplate]:
        return self._game_templates.get(template_id)

    def save_game_template(self, template: GameTemplate) -> GameTemplate:
        return self._game_templates.save(template)

    def update_game_template(self, template: GameTemplate) -> GameTemplate:
        return self._game_templates.update(template)

    def delete_game_template(self, template_id: str) -> None:
        self._game_templates.delete(template_id)

    def game_templates_edit(self, template_id: str):
        return self._game_templates.edit(template_id)

    def list_game_templates_by_user(self, user_id: str) -> List[GameTemplate]:
        if self._mode == "gapic":
            return self._game_templates.query_field("user_id", "==", user_id)
        return list(self._game_templates.query("user_id", "==", user_id))