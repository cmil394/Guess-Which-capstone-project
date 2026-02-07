import os
import threading
from dataclasses import dataclass, field
from typing import ClassVar, Optional, Tuple, List, Union, Iterable, Sequence, Dict
from enum import Enum

import torch
from transformers import AutoModelForSequenceClassification, AutoTokenizer

# -------- Env config --------
MODEL_NAME = os.getenv("MOD_MODEL_NAME", "MoritzLaurer/DeBERTa-v3-large-mnli-fever-anli-ling-wanli")
MAX_LEN    = int(os.getenv("MOD_MAX_LEN", "512"))
TEMP       = float(os.getenv("MOD_TEMP", "1.0"))

# Quantization & device control
USE_QUANT  = os.getenv("MOD_USE_QUANT", "0") == "1"      # dynamic int8 on CPU (safe fallback)
MOD_DEVICE = os.getenv("MOD_DEVICE", "auto").lower()     # auto|cuda|cpu
MOD_DTYPE  = os.getenv("MOD_DTYPE", "auto").lower()      # auto|bf16|fp16|fp32

# Better throughput by padding to multiple (0=off)
PAD_TO_MULTIPLE = int(os.getenv("MOD_PAD_TO_MULTIPLE", "0"))

# Respect host hints to avoid oversubscription
if os.getenv("TORCH_NUM_THREADS"):
    try:
        torch.set_num_threads(int(os.getenv("TORCH_NUM_THREADS")))
    except Exception:
        pass
if os.getenv("TORCH_NUM_INTEROP_THREADS"):
    try:
        torch.set_num_interop_threads(int(os.getenv("TORCH_NUM_INTEROP_THREADS")))
    except Exception:
        pass


class ModerationDecision(Enum):
    YES = "yes"
    SOFT_YES = "soft_yes"
    UNCERTAIN = "uncertain"
    SOFT_NO = "soft_no"
    NO = "no"

@dataclass
class ModerationResult:
    question_id: str = ""
    question: str = ""
    decision: ModerationDecision = ModerationDecision.UNCERTAIN
    confidence: float = 0.0
    evidence: Optional[List[str]] = field(default_factory=list)

    def get_question_id(self) -> str: return str(self.question_id)
    def set_question_id(self, question_id: str) -> None: 
        self.question_id = str(question_id or "")

    def get_question(self) -> str: return str(self.question)
    def set_question(self, value: str) -> None: 
        self.question = str(value or "")

    def get_decision(self) -> ModerationDecision: return self.decision
    def set_decision(self, value: Union[ModerationDecision, str]) -> None:
        if isinstance(value, ModerationDecision):
            self.decision = value; 
            return
        if isinstance(value, str):
            try: 
                self.decision = ModerationDecision(value.lower()); 
                return
            except Exception: 
                pass
        raise ValueError("invalid decision")

    def get_confidence(self) -> float: return float(self.confidence)
    def set_confidence(self, value: float) -> None:
        v = 0.0 if value is None else float(value)
        self.confidence = 0.0 if v < 0.0 else (1.0 if v > 1.0 else v)

    def get_evidence(self) -> List[str]: return list(self.evidence or [])
    def set_evidence(self, items: Optional[Iterable[str]]) -> None: self.evidence = [str(x) for x in (items or [])]
    def add_evidence(self, item: str) -> None:
        if not item: return
        if self.evidence is None: self.evidence = []
        self.evidence.append(str(item))
    def clear_evidence(self) -> None: self.evidence = []

    def to_dict(self) -> dict:
        return {
            "question": self.question,
            "decision": self.decision.value if self.decision else None,
            "confidence": float(self.confidence),
            "evidence": list(self.evidence or []),
        }

    @classmethod
    def from_dict(cls, d: dict | None) -> Optional["ModerationResult"]:
        if not isinstance(d, dict):
            return None
        decision = d.get("decision")
        if isinstance(decision, ModerationDecision):
            dec = decision
        elif isinstance(decision, str):
            try: 
                dec = ModerationDecision(decision)
            except Exception: 
                dec = ModerationDecision.UNCERTAIN
        else:
            dec = ModerationDecision.UNCERTAIN
        return cls(
            question=str(d.get("question", "")),
            decision=dec,
            confidence=float(d.get("confidence", 0.0)),
            evidence=list(d.get("evidence", []) or []),
        )

@dataclass
class Moderator:
    """Thread-safe lazy singleton for an MNLI cross-encoder (HF Transformers)."""
    _model: AutoModelForSequenceClassification = field(init=False)
    _tokenizer: AutoTokenizer = field(init=False)
    _label_to_id: Dict[str, int] = field(init=False)
    _device_str: str = field(init=False, default="cpu")

    _instance: ClassVar[Optional["Moderator"]] = None
    _class_lock: ClassVar[threading.Lock] = threading.Lock()

    # -------- Construction --------
    def __post_init__(self) -> None:
        # Tokenizer (fast)
        self._tokenizer = AutoTokenizer.from_pretrained(MODEL_NAME, use_fast=True)
        if self._tokenizer.pad_token is None and self._tokenizer.eos_token is not None:
            # common safety: ensure pad token exists for batch padding
            self._tokenizer.pad_token = self._tokenizer.eos_token

        # Device & dtype selection
        device_str = self._choose_device()
        torch_dtype = self._choose_dtype(device_str)

        model = AutoModelForSequenceClassification.from_pretrained(
            MODEL_NAME,
            torch_dtype=torch_dtype if torch_dtype is not None else None,
        )

        # Optional CPU dynamic quantization (simple and safe; only on CPU)
        if USE_QUANT and device_str == "cpu":
            try:
                model = torch.quantization.quantize_dynamic(
                    model, {torch.nn.Linear}, dtype=torch.qint8
                )
            except Exception:
                # Quantization is best-effort; continue unquantized if it fails
                pass

        model.to(device_str)
        model.eval()
        self._model = model
        self._device_str = device_str
        self._label_to_id = self._build_label_map()

    def _choose_device(self) -> str:
        if MOD_DEVICE == "cuda":
            return "cuda" if torch.cuda.is_available() else "cpu"
        if MOD_DEVICE == "cpu":
            return "cpu"
        # auto
        return "cuda" if torch.cuda.is_available() else "cpu"

    def _choose_dtype(self, device: str):
        if MOD_DTYPE in ("bf16", "bfloat16"):
            return torch.bfloat16 if device == "cuda" or torch.cuda.is_available() else None
        if MOD_DTYPE in ("fp16", "float16"):
            return torch.float16 if device == "cuda" or torch.cuda.is_available() else None
        if MOD_DTYPE in ("fp32", "float32"):
            return torch.float32
        # auto => bf16 on CUDA if available; else default
        if device == "cuda" and torch.cuda.is_available():
            return torch.bfloat16
        return None

    def _build_label_map(self) -> Dict[str, int]:
        """
        Map label string -> index, robust to id2label/label2id layouts.
        Defaults to the common MNLI order if not present.
        """
        cfg = getattr(self._model, "config", None)
        id2label = getattr(cfg, "id2label", None)
        label2id = getattr(cfg, "label2id", None)

        if isinstance(label2id, dict) and label2id:
            return {str(k).lower(): int(v) for k, v in label2id.items()}

        if isinstance(id2label, dict) and id2label:
            return {str(v).lower(): int(k) for k, v in id2label.items()}

        # default common mapping
        return {"entailment": 0, "neutral": 1, "contradiction": 2}

    # -------- Singleton --------
    @classmethod
    def instance(cls) -> "Moderator":
        if cls._instance is not None:
            return cls._instance
        with cls._class_lock:
            if cls._instance is None:
                cls._instance = cls()
            return cls._instance

    # -------- Inference --------
    @torch.inference_mode()
    def _predict_batch(self, premises: List[str], hypotheses: List[str]) -> List[Tuple[float, float, float]]:
        """
        Batched inference: returns list of (entail, neutral, contra) for each pair.
        """
        if not isinstance(premises, list) or not isinstance(hypotheses, list):
            raise TypeError("premises and hypotheses must be lists of strings")
        if len(premises) != len(hypotheses):
            raise ValueError("premises and hypotheses must have the same length")
        if len(premises) == 0:
            return []

        pad_to_mult = PAD_TO_MULTIPLE if PAD_TO_MULTIPLE > 0 else None

        inputs = self._tokenizer(
            premises,
            hypotheses,
            return_tensors="pt",
            truncation=True,
            max_length=max(8, MAX_LEN),
            padding=True,
            pad_to_multiple_of=pad_to_mult,
        )
        inputs = {k: v.to(self._device_str) for k, v in inputs.items()}

        logits = self._model(**inputs).logits / max(TEMP, 1e-8)
        probs = torch.softmax(logits, dim=-1).tolist()

        # Accept either label2id or id2label convention
        i_ent = self._label_to_id.get("entailment", 0)
        i_neu = self._label_to_id.get("neutral", 1)
        i_con = self._label_to_id.get("contradiction", 2)

        return [(float(p[i_ent]), float(p[i_neu]), float(p[i_con])) for p in probs]

    @torch.inference_mode()
    def predict(self, premise: str, hypothesis: str) -> Tuple[float, float, float]:
        """Single pair predict; delegates to batch path for consistency."""
        return self._predict_batch([premise], [hypothesis])[0]

    @torch.inference_mode()
    def predict_pairs(self, pairs: Sequence[Tuple[str, str]]) -> List[Tuple[float, float, float]]:
        """
        Convenience helper: list of (premise, hypothesis) -> list of (entail, neutral, contra).
        """
        if not pairs:
            return []
        premises, hyps = zip(*pairs)
        return self._predict_batch(list(premises), list(hyps))