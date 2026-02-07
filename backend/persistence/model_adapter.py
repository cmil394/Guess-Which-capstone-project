from dataclasses import dataclass
from typing import Any, Callable, Dict, Generic, TypeVar

def _drop_none(x):
    """Recursively strip None so Firestore docs stay clean."""
    if isinstance(x, dict):
        return {k: _drop_none(v) for k, v in x.items() if v is not None}
    if isinstance(x, list):
        return [_drop_none(v) for v in x if v is not None]
    return x

TModel = TypeVar("TModel")

@dataclass(frozen=True)
class ModelAdapter(Generic[TModel]):
    """
    Adapter telling DbContext how to handle a model.
    - collection: Firestore top-level collection name
    - to_dict: function to serialize T -> dict (kwargs optional via closure)
    - from_dict: function to deserialize dict -> T
    """
    collection: str
    to_dict: Callable[[TModel], Dict[str, Any]]
    from_dict: Callable[[Dict[str, Any]], TModel]

    def get_id(self, obj: TModel) -> str:
        val = getattr(obj, "id", None)
        if not val:
            raise ValueError(f"{self.collection} object is missing id field")
        return str(val)

    def set_id(self, obj: TModel, doc_id: str) -> None:
        setattr(obj, "id", doc_id)