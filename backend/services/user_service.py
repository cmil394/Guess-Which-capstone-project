from __future__ import annotations
from typing import Optional, Tuple

from repo import Repo
from models import User
from services import AuthService


class UserService:
    def __init__(self, repo: Repo, auth: AuthService):
        self.repo = repo
        self.auth = auth

    def upsert(self, *, uid: str, name: Optional[str], role: Optional[str]) -> Tuple[dict, int]:
        ok, err = self.auth.set_role_claim(uid, role)
        if not ok:
            return {"detail": f"Failed to set claims: {err}"}, 500

        print("[user] POST api/user/online called.")
        u = self.repo.get_user(uid)
        print("[user] POST api/user/online User object retrieved.")
        created = False
        if u is None:
            u = User(id=uid, name=name, user_role=role)
            self.repo.save_user(u)
            created = True
        else:
            if name:
                u.name = name
            u.user_role = role
            self.repo.update_user(u)

        print("[user] POST api/user/online User object resolved.")
        return {
            "ok": True,
            "id": u.get_id(),
            "name": u.name,
            "role": u.user_role,
            "created": created,
        }, (201 if created else 200)

    def login(self, uid: str) -> None:
        u = self.repo.get_user(uid)
        if u:
            u.go_online()
            self.repo.update_user(u)

    def logout(self, uid: str) -> None:
        u = self.repo.get_user(uid)
        if u:
            u.go_offline()
            self.repo.update_user(u)

    def me(self, decoded_token: dict) -> dict:
        uid = decoded_token["uid"]
        u = self.repo.get_user(uid)
        return u.dto()
    
    def get_user(self, uid: str) -> Optional[dict]:
        u = self.repo.get_user(uid)
        if u is None:
            return None
        return u.dto()

    def set_online(self, uid: str) -> None:
        u = self.repo.get_user(uid)
        if u:
            u.go_online()
            self.repo.update_user(u)

    def set_offline(self, uid: str) -> None:
        u = self.repo.get_user(uid)
        if u:
            u.go_offline()
            self.repo.update_user(u)
