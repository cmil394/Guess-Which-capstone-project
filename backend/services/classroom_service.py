from typing import Tuple, Dict, Any, List, Optional
import uuid
from repo import Repo
from models import Classroom

class ClassroomService:
    def __init__(self, repo: Repo):
        self.repo = repo

    def get(self, cid: str, user_id: Optional[str] = None) -> Tuple[Dict[str, Any], int]:
        c = self.repo.get_classroom(cid)
        if not c:
            return {"error": "Not found"}, 404
        is_teacher = user_id == c.teacher_id
        if is_teacher:
            users = {}
            for sid in c.students:
                u = self.repo.get_user(sid)
                if u:
                    users[sid] = u

            decks = {}
            for did in c.decks:
                d = self.repo.get_deck(did)
                if d:
                    decks[did] = d

            return c.teacher_dto(users, decks), 200
        return c.summary_dto(), 200

    def get_by_id_or_code(self, key: str) -> Optional[Classroom]:
        classrooms = self.repo.get_all()
        for c in classrooms:
            if c.id == key or getattr(c, "code", None) == key:
                return c
        return None

    def patch(self, cid: str, data: Dict[str, Any], user_id: str) -> Tuple[Dict[str, Any], int]:
        c = self.repo.get_classroom(cid)
        if not c:
            return {"error": "Not found"}, 404
        if c.teacher_id != user_id:
            return {"error": "Forbidden: only the creator can edit"}, 403
        if "name" in data:
            c.name = data["name"]
        if "description" in data:
            c.description = data["description"]
        if "open" in data:
            c.open = bool(data["open"])
        self.repo.update_classroom(c)
        return c.summary_dto(), 200

    def put(self, cid: str, data: Dict[str, Any]) -> Tuple[Dict[str, Any], int]:
        c = self.repo.get_classroom(cid)
        if not c:
            c = Classroom(name=data["name"], description=data.get("description", data.get("description", "")))
            c.id = cid
            self.repo.save_classroom(c)
        else:
            c.name = data["name"]
            c.description = data.get("description", data.get("description", ""))
            self.repo.update_classroom(c)
        return c.to_dict(), 200

    def delete(self, cid: str, user_id: str) -> Tuple[Dict[str, Any], int]:
        c = self.repo.get_classroom(cid)
        if not c:
            return {"error": "Not found"}, 404
        if c.teacher_id != user_id:
            return {"error": "Forbidden: only the creator can delete"}, 403
        self.repo.delete_classroom(cid)
        return {}, 204

    def join(self, cid: str, student_id: str) -> Tuple[Dict[str, Any], int]:
        c = self.repo.get_classroom(cid)
        if not c or (hasattr(c, "open") and not c.open):
            return {"error": "Not found or closed"}, 404
        students = set(c.students or [])
        students.add(student_id)
        c.students = list(students)
        self.repo.update_classroom(c)

        user = self.repo.get_user(student_id)
        if user and cid not in user.enrolled_classroom_ids:
            user.enrolled_classroom_ids.append(cid)
            self.repo.update_user(user)

        return c.to_dict(), 200

    def leave(self, cid: str, student_id: str) -> Tuple[Dict[str, Any], int]:
        c = self.repo.get_classroom(cid)
        if not c:
            return {"error": "Not found"}, 404
        students = set(c.students or [])
        if student_id in students:
            students.remove(student_id)
            c.students = list(students)
            self.repo.update_classroom(c)

        user = self.repo.get_user(student_id)
        if user and cid in user.enrolled_classroom_ids:
            user.enrolled_classroom_ids.remove(cid)
            self.repo.update_user(user)

        return c.to_dict(), 200

    def remove_all(self, cid: str) -> Tuple[Dict[str, Any], int]:
        c = self.repo.get_classroom(cid)
        if not c:
            return {"error": "Not found"}, 404

        for student_id in c.students.copy():
            user = self.repo.get_user(student_id)
            if user and cid in (user.enrolled_classroom_ids or []):
                user.enrolled_classroom_ids.remove(cid)
                self.repo.update_user(user)

        c.students.clear()
        self.repo.update_classroom(c)
        return c.to_dict(), 200

    def remove_student(self, cid: str, sid: str) -> Tuple[Dict[str, Any], int]:
        c = self.repo.get_classroom(cid)
        if not c:
            return {"error": "Not found"}, 404
        c.students = [x for x in (c.students or []) if x != sid]
        self.repo.update_classroom(c)

        user = self.repo.get_user(sid)
        if user and cid in (user.enrolled_classroom_ids or []):
            user.enrolled_classroom_ids.remove(cid)
            self.repo.update_user(user)

        return c.to_dict(), 200

    def student_stats(self, cid: str, sid: str) -> Tuple[Dict[str, Any], int]:
        # Placeholder: adapt to your stats model/storage
        return {"student_id": sid, "stats": {}}, 200

    def start_game(self, cid: str) -> Tuple[Dict[str, Any], int]:
        return {"game_id": str(uuid.uuid4()), "classroom_id": cid}, 200

    def get_all(self):
        classrooms = self.repo.get_all()
        return [c.summary_dto() for c in classrooms], 200

    def create(self, data: dict):
        c = Classroom(
            name=data.get("name", ""),
            description=data.get("description", ""),
            open=data.get("open", True),
            teacher_id=data.get("teacher_id", ""),
        )
        self.repo.add(c)

        user = self.repo.get_user(c.teacher_id)
        if user:
            if c.id not in user.created_classroom_ids:
                user.created_classroom_ids.append(c.id)
                self.repo.update_user(user)

        return c.teacher_dto(), 201

    def add_decks(self, cid: str, deck_ids: List[str]) -> Tuple[Dict[str, Any], int]:
        c = self.repo.get_classroom(cid)
        if not c:
            return {"error": "Not found"}, 404
        
        existing_decks = set(c.decks if hasattr(c, 'decks') and c.decks else [])
        existing_decks.update(deck_ids)
        c.decks = list(existing_decks)
        
        self.repo.update_classroom(c)
        return c.to_dict(), 200

    def remove_deck(self, cid: str, deck_id: str) -> Tuple[Dict[str, Any], int]:
        c = self.repo.get_classroom(cid)
        if not c:
            return {"error": "Not found"}, 404
        
        if hasattr(c, 'decks') and c.decks:
            c.decks = [d for d in c.decks if d != deck_id]
            self.repo.update_classroom(c)
        
        return {}, 204

    # def get_by_teacher(self, teacher_id: str) -> Tuple[List[Dict[str, Any]], int]:
    #     classrooms = self.repo.get_all()
    #     filtered = [c.dto() for c in classrooms if getattr(c, "teacher_id", None) == teacher_id]
    #     return filtered, 200


    # def get_by_student(self, student_id: str) -> Tuple[List[Dict[str, Any]], int]:
    #     classrooms = self.repo.get_all()
    #     filtered = [c.dto() for c in classrooms if student_id in (c.students or [])]
    #     return filtered, 200

    def get_enrolled_classroom_decks(self, student_id: str):
        classrooms = self.repo.get_classrooms_user_is_enrolled_in(student_id)

        # Collect all unique deck IDs from those classrooms
        deck_ids = {deck_id for c in classrooms for deck_id in (c.decks or [])}
        # Fetch all those decks in one go
        decks = self.repo.get_decks_bulk(list(deck_ids))
        # Return as dicts
        return [d.dto() for d in decks], 200