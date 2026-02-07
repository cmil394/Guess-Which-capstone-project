import re
import unicodedata
from .patterns import HEDGE,PREFACES, SPACE_SQUASH

def _norm(s: str) -> str:
    return re.sub(r"\s+", " ", s.strip())

def _cap(s: str) -> str:
    return s[:1].upper() + s[1:] if s else s

def _strip_prefaces(q: str) -> str:
    prev_strip = q
    for pat in PREFACES:
        strip = pat.sub("", prev_strip)
        if strip != prev_strip:
            prev_strip = strip
    return _norm(strip)

def _normalise_question(question: str) -> str:
    q = (question or "").strip()
    # Unicode normalize + simple punctuation cleanup
    q = unicodedata.normalize("NFKC", q)
    q = q.rstrip("!.?").strip()
    q = q.replace("“", '"').replace("”", '"').replace("’", "'")
    q = q.lower()

    # Peel off leading hedges (in case there are several)
    prev = None
    while prev != q:
        prev = q
        q = PREFACES[0].sub("", q).strip()

    # Remove mid-sentence hedges
    q = PREFACES[1].sub("", q).strip()

    # Remove prefaces
    for pat in PREFACES[2:]:
        q = pat.sub("", q).strip()

    # Tidy whitespace
    q = SPACE_SQUASH.sub(" ", q).strip()
    return q

