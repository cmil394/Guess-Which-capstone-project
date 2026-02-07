import os, time, threading, queue
from dataclasses import dataclass
from typing import Callable, List, Tuple, Optional

try:
    from dotenv import load_dotenv  # type: ignore
    load_dotenv()
except Exception:
    pass

# ---- Env knobs ----
ASYNC_MODE       = (os.getenv("ASYNC_MODE") or "threading").strip().lower()
MB_MAX_BATCH     = int(os.getenv("MB_MAX_BATCH", "16"))
MB_MAX_WAIT_MS   = int(os.getenv("MB_MAX_WAIT_MS", "5"))
MB_TIMEOUT_SEC   = float(os.getenv("MB_TIMEOUT_SEC", "2.0"))  # typical per-call timeout
MB_ENABLED    = (os.getenv("MB_ENABLED", "1") == "1")
MB_LOG        = (os.getenv("MB_LOG", "0") == "1")

# ---- A tiny bridge so we do the right kind of "wait" on each platform ----
class _ResultBridge:
    """Abstracts how we signal/wait for results."""

    def set_result(self, value): ...
    def set_exception(self, exc: BaseException): ...
    def get(self, timeout: Optional[float] = None): ...

class _ThreadBridge(_ResultBridge):
    def __init__(self):
        self._evt = threading.Event()
        self._value = None
        self._exc: Optional[BaseException] = None

    def set_result(self, value):
        self._value = value
        self._evt.set()

    def set_exception(self, exc: BaseException):
        self._exc = exc
        self._evt.set()

    def get(self, timeout: Optional[float] = None):
        ok = self._evt.wait(timeout)
        if not ok:
            raise TimeoutError("MicroBatcher: result timed out")
        if self._exc:
            raise self._exc
        return self._value

class _GeventBridge(_ResultBridge):
    def __init__(self):
        from gevent.event import AsyncResult        # type: ignore
        self._ar = AsyncResult()

    def set_result(self, value):
        self._ar.set(value)

    def set_exception(self, exc: BaseException):
        self._ar.set_exception(exc)

    def get(self, timeout: Optional[float] = None):
        # Cooperative wait (doesn't block the OS thread)
        return self._ar.get(timeout=timeout)

def _new_bridge() -> _ResultBridge:
    # If ASYNC_MODE is explicitly gevent, use gevent bridge; otherwise default to thread.
    if ASYNC_MODE == "gevent":
        return _GeventBridge()
    return _ThreadBridge()

@dataclass
class _Job:
    premise: str
    hypothesis: str
    bridge: _ResultBridge

class MicroBatcher:
    """
    Env-aware micro-batcher:
      - Collects calls for up to MB_MAX_WAIT_MS or MB_MAX_BATCH items,
        then runs ONE vectorized forward pass: fn(premises, hypotheses).
      - Returns via a bridge whose wait() cooperates with gevent (if ASYNC_MODE=gevent)
        or uses a normal threading.Event on Windows/dev.

    fn must be: (list[str], list[str]) -> list[tuple[float, float, float]]
    """

    def __init__(
        self,
        fn: Callable[[List[str], List[str]], List[Tuple[float, float, float]]],
        max_batch: int = MB_MAX_BATCH,
        max_wait_ms: int = MB_MAX_WAIT_MS,
    ):
        self.fn = fn
        self.max_batch = max_batch
        self.max_wait_ms = max_wait_ms
        self.q: "queue.Queue[_Job]" = queue.Queue()
        self._t = threading.Thread(target=self._worker, daemon=True)
        self._t.start()

    # --- Public API ---
    def submit_async(self, premise: str, hypothesis: str) -> _ResultBridge:
        b = _new_bridge()
        self.q.put(_Job(premise, hypothesis, b))
        return b

    def submit_sync(self, premise: str, hypothesis: str, timeout: Optional[float] = None):
        """Convenience: submit and block until done (cooperatively if gevent)."""
        br = self.submit_async(premise, hypothesis)
        return br.get(timeout if timeout is not None else MB_TIMEOUT_SEC)

    # --- Internals ---
    def _drain_batch(self) -> List[_Job]:
        first = self.q.get()
        batch = [first]
        t0 = time.time()
        while len(batch) < self.max_batch:
            timeout = max(0.0, self.max_wait_ms/1000 - (time.time() - t0))
            try:
                nxt = self.q.get(timeout=timeout)
                batch.append(nxt)
            except queue.Empty:
                break
        return batch

    def _worker(self):
        while True:
            batch = self._drain_batch()
            premises   = [j.premise   for j in batch]
            hypotheses = [j.hypothesis for j in batch]
            if MB_LOG and len(batch) > 1:
                # keep it cheap – no fancy logger needed
                print(f"[MB] batch_size={len(batch)} wait_ms~{self.max_wait_ms}")
            try:
                outs = self.fn(premises, hypotheses)  # single vectorized forward
                for j, out in zip(batch, outs):
                    j.bridge.set_result(out)
            except Exception as e:
                for j in batch:
                    j.bridge.set_exception(e)