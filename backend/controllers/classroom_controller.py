from flask import Blueprint, jsonify, request, g
from services import AuthService
from services.classroom_service import ClassroomService

class ClassroomController:
    def __init__(self, svc: ClassroomService, auth: AuthService):
        self.svc = svc
        self.auth = auth
        self._bp = Blueprint("classroom", __name__)
        self._wire_routes()

    def get_bp(self) -> Blueprint:
        return self._bp

    def _wire_routes(self):
        bp = self._bp
        require_auth = self.auth.require_auth
        require_teacher = self.auth.require_role("Teacher") # Not used but might be useful in the future

        # Privileged/Teacher
        bp.add_url_rule("/classrooms", view_func=require_auth(self.create_classroom), methods=["POST"])
        bp.add_url_rule("/classrooms/<string:cid>", view_func=require_auth(self.patch_classroom), methods=["PATCH"])
        bp.add_url_rule("/classrooms/<string:cid>", view_func=require_auth(self.put_classroom), methods=["PUT"])
        bp.add_url_rule("/classrooms/<string:cid>", view_func=require_auth(self.delete_classroom), methods=["DELETE"])
        bp.add_url_rule("/classrooms/<string:cid>/students", view_func=require_auth(self.get_all_students), methods=["GET"])
        bp.add_url_rule("/classrooms/<string:cid>/students", view_func=require_auth(self.remove_all_students), methods=["DELETE"])
        bp.add_url_rule("/classrooms/<string:cid>/students/<string:sid>", view_func=require_auth(self.remove_student), methods=["DELETE"])
        bp.add_url_rule("/classrooms/<string:cid>/start_game", view_func=require_auth(self.start_game), methods=["POST"])
        bp.add_url_rule("/classrooms/mine",view_func=require_auth(self.get_my_classrooms),methods=["GET"])

        #Students
        bp.add_url_rule("/classrooms/<string:key>/join", view_func=require_auth(self.join_classroom), methods=["POST"])
        bp.add_url_rule("/classrooms/<string:key>/leave", view_func=require_auth(self.leave_classroom), methods=["POST"])
        bp.add_url_rule("/classrooms", view_func=require_auth(self.get_all_classrooms), methods=["GET"])
        bp.add_url_rule("/classrooms/<string:cid>", view_func=require_auth(self.get_classroom), methods=["GET"])
        bp.add_url_rule("/classrooms/<string:cid>/students/<string:sid>", view_func=require_auth(self.get_student_stats), methods=["GET"])
        bp.add_url_rule("/classrooms/<string:cid>/decks", view_func=require_auth(self.add_decks), methods=["POST"])
        bp.add_url_rule("/classrooms/<string:cid>/decks/<string:deck_id>", view_func=require_auth(self.remove_deck), methods=["DELETE"])
        bp.add_url_rule("/classrooms/enrolled",view_func=require_auth(self.get_my_enrolled_classrooms),methods=["GET"])
        bp.add_url_rule("/classrooms/enrolled/decks",view_func=self.auth.require_auth(self.get_enrolled_classroom_decks),methods=["GET"])

    # Handlers
    def get_all_classrooms(self):
        out, status = self.svc.get_all()
        return jsonify(out), status

    def create_classroom(self):
        body = request.get_json(silent=True) or {}
        body["teacher_id"] = g.user["uid"]
        out, status = self.svc.create(body)
        return jsonify(out), status

    def get_classroom(self, cid: str):
        user_id = g.user["uid"]
        out, status = self.svc.get(cid, user_id)
        return jsonify(out), status

    def patch_classroom(self, cid: str):
        user_id = g.user["uid"]
        data = request.get_json(silent=True) or {}
        out, status = self.svc.patch(cid, data, user_id)
        return jsonify(out), status

    def put_classroom(self, cid: str):
        out, status = self.svc.put(cid, request.get_json(silent=True) or {})
        return jsonify(out), status

    def delete_classroom(self, cid: str):
        user_id = g.user["uid"]
        out, status = self.svc.delete(cid, user_id)
        return ("", 204) if status == 204 else (jsonify(out), status)

    def join_classroom(self, key: str):
        student_id = g.user["uid"]
        classroom = self.svc.get_by_id_or_code(key)
        if not classroom:
            return jsonify({"error": "Classroom not found"}), 404

        out, status = self.svc.join(classroom.id, student_id)
        return jsonify(out), status

    def leave_classroom(self, key: str):
        student_id = g.user["uid"]
        classroom = self.svc.get_by_id_or_code(key)
        if not classroom:
            return jsonify({"error": "Classroom not found"}), 404

        out, status = self.svc.leave(classroom.id, student_id)
        return jsonify(out), status

    def remove_all_students(self, cid: str):
        out, status = self.svc.remove_all(cid)
        return jsonify(out), status

    def remove_student(self, cid: str, sid: str):
        out, status = self.svc.remove_student(cid, sid)
        return jsonify(out), status

    def get_student_stats(self, cid: str, sid: str):
        out, status = self.svc.student_stats(cid, sid)
        return jsonify(out), status

    def start_game(self, cid: str):
        out, status = self.svc.start_game(cid)
        return jsonify(out), status

    def add_decks(self, cid: str):
        body = request.get_json(silent=True) or {}
        deck_ids = body.get("deckIds", [])
        out, status = self.svc.add_decks(cid, deck_ids)
        return jsonify(out), status

    def remove_deck(self, cid: str, deck_id: str):
        out, status = self.svc.remove_deck(cid, deck_id)
        return ("", 204) if status == 204 else (jsonify(out), status)

    def get_my_classrooms(self):
        user_id = g.user["uid"]
        user = self.svc.repo.get_user(user_id)
        if not user:
            return jsonify([]), 200
        
        teacher_classrooms = [
            self.svc.repo.get_classroom(cid)
            for cid in user.created_classroom_ids
            if self.svc.repo.get_classroom(cid)
        ]

        classrooms_summary = [c.summary_dto() for c in teacher_classrooms]
        return jsonify(classrooms_summary), 200

    def get_my_enrolled_classrooms(self):
        user_id = g.user["uid"]
        user = self.svc.repo.get_user(user_id)
        classrooms = []
        if user:
            for cid in user.enrolled_classroom_ids:
                c = self.svc.repo.get_classroom(cid)
                if c:
                    classrooms.append(c.summary_dto())
        return jsonify(classrooms), 200

    # def get_by_teacher(self, teacher_id: str):
    #     classrooms = self.repo.get_all()
    #     filtered = [c.dto() for c in classrooms if c.teacher_id == teacher_id]
    #     return filtered, 200

    # def get_by_student(self, student_id: str):
    #     classrooms = self.repo.get_all()
    #     filtered = [c.dto() for c in classrooms if student_id in (c.students or [])]
    #     return filtered, 200
    
    def get_enrolled_classroom_decks(self):
        user_id = g.user["uid"]
        classrooms = self.svc.repo.get_classrooms_user_is_enrolled_in(user_id)
        all_deck_ids = {deck_id for c in classrooms for deck_id in c.decks}
        decks = self.svc.repo.get_decks_bulk(list(all_deck_ids))
        return jsonify([d.dto() for d in decks]), 200

    def get_all_students(self, cid: str):
        user_id = g.user["uid"]
        classroom, _ = self.svc.get(cid, user_id)
        if not classroom:
            return jsonify({"error": "Classroom not found"}), 404
        students = classroom.get("students", [])
        return jsonify(students), 200