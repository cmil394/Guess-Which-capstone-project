from typing import Any, Dict, Generic, Iterable, Optional, Sequence, List, Iterator, TypeVar
from contextlib import contextmanager
from .model_adapter import ModelAdapter, _drop_none

from firebase_admin import firestore as admin_fs
from google.cloud.firestore_v1.client import Client


TModel = TypeVar("TModel")

class DbContext(Generic[TModel]):
    """
    Generic Firestore CRUD for any T using a ModelAdapter[T].
    """
    def __init__(
        self,
        db: Optional[Client],
        model: ModelAdapter[TModel],
        *,
        immutable_fields: Sequence[str] = ("created_at",),
    ) -> None:
        self.db: Client = db or admin_fs.client()
        self.model = model
        self.immutable_fields = set(immutable_fields)

    # --- Collection / Doc helpers ---
    def _col(self) -> admin_fs.CollectionReference:
        return self.db.collection(self.model.collection)

    def _doc(self, doc_id: str) -> admin_fs.DocumentReference:
        return self._col().document(doc_id)

    # --- CRUD ---
    def get(self, doc_id: str) -> Optional[TModel]:
        snap = self._doc(doc_id).get()
        if not snap.exists:
            return None
        data = snap.to_dict() or {}
        obj = self.model.from_dict(data)
        # ensure id present even if doc stored without it
        if getattr(obj, "id", None) in (None, ""):
            self.model.set_id(obj, doc_id)
        else:
            self.model.set_id(obj, snap.id)
        return obj

    def create(self, obj: TModel) -> TModel:
        doc_id = self.model.get_id(obj)
        payload = _drop_none(self.model.to_dict(obj))
        self._doc(doc_id).create(payload)  # raises AlreadyExists if exists
        return obj

    def save(self, obj: TModel) -> TModel:
        """Overwrite entire doc from object."""
        doc_id = self.model.get_id(obj)
        payload = _drop_none(self.model.to_dict(obj))
        self._doc(doc_id).set(payload)
        return obj

    def update(self, obj: TModel) -> TModel:
        """
        Minimal patch merge: compares current doc vs candidate dict, strips immutable fields,
        and sends only changed keys with merge=True.
        """
        doc_id = self.model.get_id(obj)
        ref = self._doc(doc_id)
        snap = ref.get()
        if not snap.exists:
            raise ValueError(f"{self.model.collection} {doc_id!r} not found")

        current: Dict[str, Any] = snap.to_dict() or {}
        candidate: Dict[str, Any] = _drop_none(self.model.to_dict(obj))

        for k in self.immutable_fields:
            candidate.pop(k, None)

        patch = {k: v for k, v in candidate.items() if current.get(k) != v}
        if patch:
            ref.set(patch, merge=True)
        return obj

    def delete(self, doc_id: str) -> None:
        self._doc(doc_id).delete()

    def delete_many(self, ids: Iterable[str]) -> None:
        batch = self.db.batch()
        for doc_id in ids:
            batch.delete(self._doc(doc_id))
        batch.commit()
    
    def get_all(self) -> List[TModel]:
        snaps = self._col().stream()
        out: List[TModel] = []
        for snap in snaps:
            data = snap.to_dict() or {}
            obj = self.model.from_dict(data)
            self.model.set_id(obj, snap.id)
            out.append(obj)
        return out

    def query(self, field: str, op: str, value) -> Iterable[TModel]:
        snaps = self._col().where(field, op, value).stream()
        for snap in snaps:
            data = snap.to_dict() or {}
            obj = self.model.from_dict(data)
            # Ensure ID is set
            if getattr(obj, "id", None) in (None, ""):
                self.model.set_id(obj, snap.id)
            yield obj

    # --- Recursive delete (doc + all subcollections) ---
    def delete_recursive(self, doc_id: str) -> None:
        self._delete_doc_recursive(self._doc(doc_id))

    def _delete_doc_recursive(self, ref: admin_fs.DocumentReference) -> None:
        for subcol in ref.collections():
            for doc in subcol.stream():
                self._delete_doc_recursive(doc.reference)
        ref.delete()

    @contextmanager
    def edit(self, doc_id: str) -> Iterator[Optional[TModel]]:
        """
        Simple read-modify-write context (non-transactional).
        Use higher-level service locks for atomicity across docs.
        """
        ref = self._doc(doc_id)
        obj: Optional[TModel] = None

        snap = ref.get()
        if snap.exists:
            data = snap.to_dict() or {}
            obj = self.model.from_dict(data)
            self.model.set_id(obj, snap.id)
        else:
            obj = None

        try:
            yield obj
            if obj is not None:
                payload = _drop_none(self.model.to_dict(obj))
                ref.set(payload)
        finally:
            pass
