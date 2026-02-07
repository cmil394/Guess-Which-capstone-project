from typing import Dict, Generic, Optional, Protocol, TypeVar, Iterator
from threading import RLock
from contextlib import contextmanager
import copy

T = TypeVar("T")

class Storage(Protocol[T]):
    def get(self, key: str) -> Optional[T]: ...
    def save(self, obj: T) -> T: ...
    def update(self, obj: T) -> T: ...
    def delete(self, key: str) -> None: ...
    def edit(self, key: str) -> Iterator[T]: ...  # context manager for per-key locking

class InMemoryContext(Generic[T]):
    """Thread-safe, dict-backed store. Calls copy() to avoid aliasing bugs."""
    def __init__(self):
        self._data: Dict[str, T] = {}
        self._locks: Dict[str, RLock] = {}
        self._global = RLock()

    def _ensure_lock(self, key: str) -> RLock:
        with self._global:
            lock = self._locks.get(key)
            if lock is None:
                lock = self._locks[key] = RLock()
            return lock

    def _key(self, obj: T) -> str:
        v = getattr(obj, "id", None)
        if not v:
            raise ValueError(f"Missing id field 'id' on {type(obj).__name__}")
        return str(v)

    def get(self, key: str) -> Optional[T]:
        lock = self._ensure_lock(key)
        with lock:
            x = self._data.get(key)
            return copy.deepcopy(x) if x is not None else None

    def save(self, obj: T) -> T:
        k = self._key(obj)
        lock = self._ensure_lock(k)
        with lock:
            self._data[k] = copy.deepcopy(obj)
        return obj

    def update(self, obj: T) -> T:
        k = self._key(obj)
        lock = self._ensure_lock(k)
        with lock:
            if k not in self._data:
                raise KeyError(k)
            self._data[k] = copy.deepcopy(obj)
        return obj

    def delete(self, key: str) -> None:
        lock = self._ensure_lock(key)
        with lock:
            self._data.pop(key, None)
        with self._global:
            self._locks.pop(key, None)

    @contextmanager
    def edit(self, key: str) -> Iterator[Optional[T]]:
        """Context manager for atomic read-modify-write of a single object."""
        lock = self._ensure_lock(key)
        with lock:
            obj = self._data.get(key)
            yield obj
            if obj is not None:
                self._data[key] = copy.deepcopy(obj)
