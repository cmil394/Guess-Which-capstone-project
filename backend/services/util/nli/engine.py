import re
from typing import Tuple
from .groups import GROUPS
from .normalise import _norm, _normalise_question
from .morphology import _subject
from .transforms import _strip_question_negation, _maybe_flip_by_neg

def generate_hypotheses(question: str, card_name: str) -> Tuple[str, str]:
    """
    1) Normalise light punctuation/whitespace.
    2) Strip/neutralise question-level negation (isn't/not/no/without/lack of…).
    3) Run GROUPS in order on the cleaned string.
    4) Flip (pos, neg) once if the original carried negation.
    """
    subj = _subject(card_name)

    # --- Normalise input (keep casing; remove terminal punctuation for matching)
    q_norm = (_norm(question) or "").strip()
    q_norm = q_norm.rstrip("?.! ").strip()

    # --- De-negate at the question level (returns clean text + had_neg flag)
    q_clean, had_neg = _strip_question_negation(_normalise_question(q_norm))

    # Debug logs (optional)
    print(f"[engine] q_in   : {question!r}")
    print(f"[engine] q_norm : {q_norm!r}")
    print(f"[engine] q_clean: {q_clean!r} (had_neg={had_neg})")

    # --- Try each concrete group first; leave G0 as a true fallback
    for group in GROUPS[1:]:
        m = group["pattern"].match(q_clean)
        if not m:
            continue
        print(f"[engine] chosen pattern id={group['id']} label={group.get('label')!r}")
        pos, neg = group["convert"](m, subj)
        return _maybe_flip_by_neg(had_neg, (pos, neg))

    # --- Fallback (G0 should be a catch-all)
    print("[engine] using fallback G0")
    m0 = GROUPS[0]["pattern"].match(q_clean) or GROUPS[0]["pattern"].match(q_norm) or GROUPS[0]["pattern"].match(question or "")
    pos, neg = GROUPS[0]["convert"](m0, subj)
    return _maybe_flip_by_neg(had_neg, (pos, neg))
