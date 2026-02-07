from dataclasses import dataclass, field
from typing import List, Set, Optional, Dict, Any
import uuid
from datetime import datetime

@dataclass
class Classroom:
    id: str = field(default_factory=lambda: str(uuid.uuid4()))
    name: str = ""
    description: str = ""
    code: str = field(default_factory=lambda: str(uuid.uuid4())[:6].upper())
    students: Set[str] = field(default_factory=set)
    decks: Set[str] = field(default_factory=set)
    open: bool = True
    teacher_id: str = ""
    created_at: str = field(default_factory=lambda: datetime.utcnow().isoformat())
    updated_at: str = field(default_factory=lambda: datetime.utcnow().isoformat())

    def get_id(self) -> str:
        return self.id
    

    # def dto(self): return { "id": self.id, "name": self.name, "description": self.description, "code": self.code, "students": list(self.students), "decks": list(self.decks), "open": self.open, "teacher_id": self.teacher_id }

    # DTOs
    def summary_dto(self) -> Dict[str, Any]:
        return {
            "id": self.id,
            "name": self.name,
            "description": self.description,
            "code": self.code,
            "open": self.open,
            "studentCount": len(self.students),
            "deckCount": len(self.decks),
            "createdAt": self.created_at,
            "updatedAt": self.updated_at,
        }

    def teacher_dto(
        self,
        users: Optional[Dict[str, Any]] = None,
        decks: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        students_list = []
        if users:
            for sid in self.students:
                user = users.get(sid)
                if user:
                    students_list.append(user.dto())
                else:
                    students_list.append({"id": sid, "name": "Unknown"})
        else:
            students_list = [{"id": sid, "name": "Unknown"} for sid in self.students]

        decks_list = []
        if decks:
            for did in self.decks:
                deck = decks.get(did)
                if deck:
                    decks_list.append(deck.dto())
                else:
                    decks_list.append({"id": did, "name": "Unknown"})
        else:
            decks_list = [{"id": did, "name": "Unknown"} for did in self.decks]

        return {
            "id": self.id,
            "name": self.name,
            "description": self.description,
            "code": self.code,
            "open": self.open,
            "students": students_list,
            "decks": decks_list,
        }

    # --- Added for persistence ---
    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "name": self.name,
            "description": self.description,
            "code": self.code,
            "students": list(self.students or []),
            "decks": list(self.decks or []),
            "open": bool(self.open),
            "teacher_id": self.teacher_id,
            "created_at": self.created_at,
            "updated_at": self.updated_at,
        }

    @classmethod
    def from_dict(cls, d: dict | None) -> Optional["Classroom"]:
        if not isinstance(d, dict):
            return None

        students = d.get("students") or []
        decks = d.get("decks") or []

        kwargs = {
            "name": d.get("name", ""),
            "description": d.get("description", ""),
            "open": bool(d.get("open", True)),
            "teacher_id": d.get("teacher_id", ""),
            "created_at": d.get("created_at") or datetime.utcnow().isoformat(),
            "updated_at": d.get("updated_at") or datetime.utcnow().isoformat(),
        }

        if isinstance(d.get("id"), str):
            kwargs["id"] = d["id"]
        if isinstance(d.get("code"), str):
            kwargs["code"] = d["code"]

        kwargs["students"] = set(students)
        kwargs["decks"] = set(decks)

        return cls(**kwargs)