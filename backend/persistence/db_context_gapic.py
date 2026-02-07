from typing import Any, Dict, Generic, Iterable, Optional, Sequence, List, Iterator, TypeVar, Tuple
from contextlib import contextmanager
from .model_adapter import ModelAdapter, _drop_none

from google.auth.credentials import Credentials
from google.cloud.firestore_v1.services.firestore import FirestoreClient
from google.cloud.firestore_v1.services.firestore.transports.rest import FirestoreRestTransport
from google.cloud.firestore_v1._helpers import encode_dict
from google.protobuf.timestamp_pb2 import Timestamp
from google.protobuf.message import Message as ProtoMessage
from google.cloud.firestore_v1.types import (
    Document,        # firestore Document message
    Value,           # union type for any Firestore field
    ArrayValue,      # array of Value
    MapValue,        # map<string, Value>
    Write,           # write operation
    DocumentMask,    # field mask for partial updates
)
from google.type.latlng_pb2 import LatLng
import google.api_core.exceptions


TModel = TypeVar("TModel")

# ------------------- Decode Helpers -------------------
def _as_protobuf(msg: Any) -> ProtoMessage:
    """Return the raw protobuf from a proto-plus wrapper or pass through."""
    pb = getattr(msg, "_pb", None)
    if pb is None:
        to_pb = getattr(msg, "_to_protobuf", None)
        return to_pb() if callable(to_pb) else msg
    return pb

def _active_field_and_value(v: Value) -> Tuple[Optional[str], Any]:
    pb = _as_protobuf(v)
    fields = pb.ListFields()  # type: ignore[attr-defined]
    if not fields:
        return None, None
    fd, val = fields[0]
    return fd.name, val

def _value_to_py(v: Value) -> Any:
    name, val = _active_field_and_value(v)
    if name is None:
        return None

    if name == "null_value":
        return None
    if name == "boolean_value":
        return bool(val)
    if name == "integer_value":
        return int(val)
    if name == "double_value":
        return float(val)
    if name == "timestamp_value":
        if isinstance(val, Timestamp):
            return val.ToDatetime().replace(tzinfo=None)
        # proto-plus can surface a datetime directly
        return getattr(val, "replace", lambda **_: val)()
    if name == "string_value":
        return str(val)
    if name == "bytes_value":
        return bytes(val)
    if name == "reference_value":
        return str(val)  # resource path
    if name == "geo_point_value":
        # val is google.type.LatLng
        latlng: LatLng = val
        return {"latitude": latlng.latitude, "longitude": latlng.longitude}
    if name == "array_value":
        av: ArrayValue = val
        return [_value_to_py(e) for e in av.values]
    if name == "map_value":
        mv: MapValue = val
        return {k: _value_to_py(v2) for k, v2 in mv.fields.items()}

    return None

def _decode_document_fields(doc: Document) -> Dict[str, Any]:
    pb_doc = _as_protobuf(doc)
    return {k: _value_to_py(v) for k, v in pb_doc.fields.items()}


class DbContextGapic(Generic[TModel]):
    """
    Firestore CRUD implemented with GAPIC REST (no gRPC).
    API shape matches your existing DbContext so Repo wiring is simple.
    """
    def __init__(
        self,
        *,
        project_id: str,
        creds: Credentials,                                  # google.auth credentials
        model: ModelAdapter[TModel],
        immutable_fields: Sequence[str] = ("created_at",),
        host: str = "firestore.googleapis.com",
    ) -> None:
        self.project_id = project_id
        self.model = model
        self.immutable_fields = set(immutable_fields)

        # Build explicit REST transport & client
        self.client = FirestoreClient(transport=FirestoreRestTransport(credentials=creds, host=host))

        # Useful references
        self._db_path = f"projects/{project_id}/databases/(default)"

    # ------------------- path helpers -------------------

    def _doc_name(self, doc_id: str) -> str:
        return f"{self._db_path}/documents/{self.model.collection}/{doc_id}"

    def _parent_for_list(self) -> str:
        # parent must be ".../documents"
        return f"{self._db_path}/documents"


    # ----------------------- CRUD ------------------------

    def get(self, doc_id: str) -> Optional[TModel]:
        name = self._doc_name(doc_id)
        try:
            doc = self.client.get_document(request={"name": name})
        except google.api_core.exceptions.NotFound:
            return None
        if not doc or not doc.fields:
            return None
        data = _decode_document_fields(doc)
        obj = self.model.from_dict(data)
        self.model.set_id(obj, doc_id)
        return obj

    def create(self, obj: TModel) -> TModel:
        doc_id = self.model.get_id(obj)
        payload = _drop_none(self.model.to_dict(obj))
        name = self._doc_name(doc_id)

        # Use a write with "update" + precondition "does not exist"
        write = Write(update=Document(name=name, fields=encode_dict(payload)),
                      current_document={"exists": False})
        self.client.commit(request={"database": self._db_path, "writes": [write]})
        return obj

    def save(self, obj: TModel) -> TModel:
        """Overwrite entire doc from object. If doc does not exist, create it."""
        doc_id = self.model.get_id(obj)
        payload = _drop_none(self.model.to_dict(obj))
        name = self._doc_name(doc_id)

        try:
            write = Write(update=Document(name=name, fields=encode_dict(payload)))
            self.client.commit(request={"database": self._db_path, "writes": [write]})
        except google.api_core.exceptions.NotFound:
            self.create(obj)
        return obj

    def update(self, obj: TModel) -> TModel:
        """
        Merge update: send only changed fields (like your current merge=True path).
        """
        doc_id = self.model.get_id(obj)
        existing = self.get(doc_id)
        if existing is None:
            print(f"{self.model.collection} {doc_id!r} not found")
            return None

        cand = _drop_none(self.model.to_dict(obj))
        for k in self.immutable_fields:
            cand.pop(k, None)

        # Compute 'patch' vs current values
        current_dict = _drop_none(self.model.to_dict(existing))
        patch = {k: v for k, v in cand.items() if current_dict.get(k) != v}
        if not patch:
            return obj

        name = self._doc_name(doc_id)
        mask = DocumentMask(field_paths=list(patch.keys()))
        write = Write(update=Document(name=name, fields=encode_dict(patch)), update_mask=mask)
        self.client.commit(request={"database": self._db_path, "writes": [write]})
        return obj

    def delete(self, doc_id: str) -> None:
        name = self._doc_name(doc_id)
        if self.get(doc_id) is None:
            print(f"{self.model.collection} {doc_id!r} not found")
            return
        write = Write(delete=name)
        self.client.commit(request={"database": self._db_path, "writes": [write]})

    def delete_many(self, ids: Iterable[str]) -> None:
        writes = [Write(delete=self._doc_name(doc_id)) for doc_id in ids if self.get(doc_id)]
        if writes:
            self.client.commit(request={"database": self._db_path, "writes": writes})

    def get_all(self) -> List[TModel]:
        # list_documents requires parent + collection_id
        pager = self.client.list_documents(request={
            "parent": self._parent_for_list(),
            "collection_id": self.model.collection,
            "page_size": 1000,
        })
        out: List[TModel] = []
        for doc in pager:
            data = _decode_document_fields(doc)
            obj = self.model.from_dict(data)
            # derive ID from the resource name suffix
            obj_id = doc.name.rsplit("/", 1)[-1]
            self.model.set_id(obj, obj_id)
            out.append(obj)
        return out
    
    def query_field(self, field: str, op: str, value: any) -> list[TModel]:
        results: list[TModel] = []
        pager = self.client.list_documents(request={
            "parent": self._parent_for_list(),
            "collection_id": self.model.collection,
            "page_size": 1000,
        })

        for doc in pager:
            data = _decode_document_fields(doc)
            doc_id = doc.name.rsplit("/", 1)[-1]

            if op == "==" and data.get(field) == value:
                obj = self.model.from_dict(data)
                self.model.set_id(obj, doc_id)
                results.append(obj)

            elif op == "array_contains":
                arr = data.get(field)
                if isinstance(arr, list) and value in arr:
                    obj = self.model.from_dict(data)
                    self.model.set_id(obj, doc_id)
                    results.append(obj)

            elif op == "in" and isinstance(value, (list, tuple)):
                if data.get(field) in value:
                    obj = self.model.from_dict(data)
                    self.model.set_id(obj, doc_id)
                    results.append(obj)

        return results

    # --- Simple read-modify-write (non-transactional) ---
    @contextmanager
    def edit(self, doc_id: str) -> Iterator[Optional[TModel]]:
        obj = self.get(doc_id)
        try:
            yield obj
            if obj is not None:
                self.save(obj)
        finally:
            pass
