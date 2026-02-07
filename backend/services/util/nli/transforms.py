import re
from .patterns import PREPS, DETERMINER, CARD_NOUN, PRON_IT, NEG_PREFIX, CONTRACTIONS, PREDICATIVE_ADJS
from .morphology import _copula_for, _is_plural_subject, _verb_3sg
from .normalise import _norm
from typing import Tuple

def _strip_subject(text: str) -> str:
    t = (text or "").strip().rstrip("?.!")
    t = re.sub(r"^(?:\b(?:your|this|that|the|my|our|their|its)\s+card\b)\s*", "", t, flags=re.I)
    t = re.sub(r"^(?:it\b\s*)?", "", t, flags=re.I)
    t = re.sub(r"^\s*that\s+", "", t, flags=re.I)
    t = re.sub(r"\s+", " ", t).strip()
    return t

def _insert_not_after(aux: str) -> str:
    if aux.lower() in ("can", "could", "will", "would", "should", "shall", "may", "might", "must"):
        return aux + " not"
    if aux.lower() in ("do", "does", "did"):
        return aux + " not"
    if aux.lower() in ("is","are","was","were","has","have","had"):
        return aux + " not"
    return aux + " not"

def _maybe_article_space(s: str) -> str:
    return "" if not s else (" " + s)

# Replace “(about|regarding|...) your/the/this card” → “\1 {subject}”
def _anchor_about_to_subject(text: str, subject: str) -> str:
    patt = rf"\b(?:{PREPS})\s+(?:{DETERMINER})\s+(?:{CARD_NOUN}|{PRON_IT})\b"
    return re.sub(patt, lambda m: m.group(0).split()[0] + " " + subject, text, flags=re.I)

def _article_lower(desc: str) -> str:
    d = (desc or "").strip().rstrip(".")
    if not d: return ""
    d = d[0].lower() + d[1:]
    if re.match(r"^(the|a|an)\b", d, flags=re.I): phrase = d
    else: phrase = "the " + d
    return phrase + "."

def _negate_predicate(subject: str, pred: str) -> str:
    parts = (pred or "").strip().split()
    if not parts: return f"{subject} does not"
    head, tail = parts[0].lower(), " ".join(parts[1:])
    if head in ("be","is","are","was","were"):
        cop = _copula_for(subject)
        return (f"{subject} {cop} not " + tail).rstrip()
    if head in ("have","has","had"):
        return (f"{subject} does not have " + tail).rstrip()
    return (f"{subject} {parts[0]}" + (f" {tail}" if tail else "")).replace(f"{parts[0]}", f"does not {parts[0]}", 1).rstrip()

def _needs_copula(pred: str) -> bool:
    p = (pred or "").strip()
    if not p: 
        return False
    first = p.split()[0].lower()
    if first in ("a","an","the","this","that","these","those"): # determiners
        return True
    if first in PREPS: # prepositions
        return True
    if first.endswith("ly"): # adverbs
        return True
    if first.endswith("ed"): # past participles
        return True
    return False

def _pluralise(word: str) -> str:
    w = (word or "").strip()
    if not w: return w
    lw = w.lower()
    if lw.endswith(("s", "x", "z", "ch", "sh")): return w + "es"
    if lw.endswith("y") and len(w) > 1 and w[-2].lower() not in "aeiou": return w[:-1] + "ies"
    return w + "s"

def _strip_leading_neg(s: str) -> Tuple[str, bool]:
    """Return (text_without_leading_not, had_negation)."""
    s = _norm(s or "")
    m = NEG_PREFIX.match(s)
    if m:
        return s[m.end():].strip(), True
    return s, False

def _maybe_flip_by_neg(had_neg: bool, pair: Tuple[str, str]) -> Tuple[str, str]:
    """If the question carried negation, return (NEG, POS); else (POS, NEG)."""
    pos, neg = pair
    return (neg, pos) if had_neg else (pos, neg)

def _expand_neg_contractions(s: str) -> str:
    t = s
    for pat, rep in CONTRACTIONS:
        t = re.sub(pat, rep, t, flags=re.I)
    return t

def split_head_predicative_adj(head: str) -> tuple[str, str | None]:
    """
    If head ends with a predicative adjective, split it: (np_head, adj).
    e.g., 'consensus among experts important' -> ('consensus among experts', 'important')
    Otherwise return (head, None).
    """
    s = (head or "").strip()
    m = re.match(rf"^(.*\S)\s+({PREDICATIVE_ADJS})$", s, flags=re.I)
    if m:
        return m.group(1).strip(), m.group(2).lower()
    return s, None

def is_leading_prep_phrase(s: str) -> bool:
    return bool(re.match(rf"^(?:{PREPS})\b", (s or "").strip(), flags=re.I))

def _strip_leading_be(phrase: str) -> str:
    import re
    p = (phrase or "").strip()
    if not p:
        return p
    return re.sub(r"^(?:(?:is|are|was|were|am|be|been|being)\b)\s*", "", p, flags=re.I)

def _choose_prep_for_pred(s: str, fallback: str = "in") -> str:
    """Pick a sensible preposition from a small lexical map based on the predicate string."""
    p = (s or "").lower().strip()
    if re.search(r"\b(associate|associated|association|relate|related|link|linked|compatible|incompatible|concerned)\b", p):
        return "with"
    if re.search(r"\b(part)\b", p):
        return "of"
    if re.search(r"\b(emphasis|focus|focuses|focused)\b", p):
        return "on"
    if re.search(r"\b(relevant|pertinent)\b", p):
        return "to"
    if re.search(r"\b(typical|common|prevalent|central|core|key|integral|important)\b", p):
        return "in"
    if re.search(r"\b(evidence|argument|support)\b", p):
        return "for"
    return fallback

def _split_head_np_pred(head: str) -> tuple[str, str]:
    """
    Heuristic: if head ends with a predicative token, split it off.
    e.g., 'a feminist perspective associated' ->
          ('a feminist perspective', 'associated')
          'interviews part' -> ('interviews', 'part')
    Otherwise return (head, '').
    """
    s = (head or "").strip()
    if not s:
        return "", ""
    # last token only; keep it simple and robust
    m = re.search(r"(.*\S)\s+(\w+)$", s)
    if not m:
        return s, ""
    np_head = m.group(1).strip()
    last = m.group(2).lower()
    # whitelist of likely predicate tokens
    if re.fullmatch(r"(associated|related|linked|compatible|incompatible|typical|common|prevalent|central|important|part|concerned|focused|relevant)", last):
        return np_head, last
    return s, ""

def _anchor_with_prep_bare(text: str, subj: str, fallback: str = "in") -> str:
    """
    Return 'pre  PREP  {subj}' while preserving the original PREP if we see
    '<prep> (the|this|your) card|it' (with optional possessive 's).
    Example:
      'typical of your card'         -> 'typical of Action Research'
      'associated with your card'    -> 'associated with Grounded Theory'
      'part of your card'            -> 'part of Hermeneutics'
    If no such span is found, attach ' fallback PREP ' with the subject:
      'typical' -> 'typical in Action Research'
    """
    s = (text or "").strip()
    patt = rf"\b({PREPS})\s+(?:(?:{DETERMINER})\s+)?(?:{CARD_NOUN}|{PRON_IT})(\b|'s\b)"
    m = re.search(patt, s, flags=re.I)
    if m:
        prep = m.group(1)
        poss = "'s" if (m.group(2) and m.group(2).strip() == "'s") else ""
        pre  = s[: m.start()].strip()                   # everything before the PREP
        right = f"{prep} {subj}{poss}"
        return f"{pre} {right}".strip()
    # no explicit span -> attach fallback
    pre = s.strip()
    return f"{pre} {fallback} {subj}".strip()

def _insert_not_before_prep(bare: str) -> str:
    """
    Given 'pre  PREP  rest', insert 'not' immediately BEFORE the LAST token in 'pre'.
    Example:
      'Controlled experiments typical of Action Research'
      -> 'Controlled experiments not typical of Action Research'
    If the 'pre PREP rest' shape cannot be parsed, prefix 'not ' to the whole string.
    """
    import re
    s = (bare or "").strip()
    m = re.match(rf"^(?P<pre>.+?)\s+(?P<prep>{PREPS})\s+(?P<rest>.+)$", s, flags=re.I)
    if not m:
        return f"not {s}".strip()

    pre  = m.group("pre").strip()
    prep = m.group("prep")
    rest = m.group("rest").strip()

    if not pre:
        neg_pre = "not"
    else:
        # robust: split on whitespace and reassemble with 'not' before the final token
        toks = pre.split()
        if len(toks) == 1:
            neg_pre = f"not {toks[0]}"
        else:
            neg_pre = " ".join(toks[:-1] + ["not", toks[-1]])

    return f"{neg_pre} {prep} {rest}".strip()

def _anchor_with_prep(text: str, subj: str, pred_hint: str | None = None, fallback: str = "in") -> str:
    """
    Build a predicate that keeps the *original* preposition if present
    (e.g., 'associated WITH your card' -> 'associated WITH {subj}'),
    otherwise choose a reasonable preposition from the predicate and attach one:
      - associated/related/linked/compatible -> with
      - evidence/support/argument -> for
      - emphasis/focus -> on
      - relevant/pertinent -> to
      - important/typical/central/common/... -> in
    Returns just the predicate (no subject, no trailing period).
    """
    s = (text or "").strip()

    # 1) Replace explicit "<prep> (the|this|your) card|it" with "{subj}" (keep possessive if present)
    patt = rf"\b({PREPS})\s+(?:(?:{DETERMINER})\s+)?(?:{CARD_NOUN}|{PRON_IT})(\b|'s\b)"
    m = re.search(patt, s, flags=re.I)
    if m:
        prep = m.group(1)
        poss = "'s" if (m.group(2) and m.group(2).strip() == "'s") else ""
        # everything before the prep is the predicate core
        core = s[: m.start()].strip()
        right = f"{prep} {subj}{poss}"
        return f"{core} {right}".strip()

    # 2) No explicit span found → pick a preposition using the predicate hint
    p = (pred_hint or s or "").lower()

    def _choose():
        if re.search(r"\b(associate|associated|association|relate|related|link|linked|compatible|incompatible)\b", p): return "with"
        if re.search(r"\b(evidence|argument|support)\b", p): return "for"
        if re.search(r"\b(emphasis|focus|focuses|focused)\b", p): return "on"
        if re.search(r"\b(relevant|pertinent)\b", p): return "to"
        if re.search(r"\b(typical|central|common|prevalent|frequent|rare|important|core|key|integral)\b", p): return "in"
        return fallback

    prep = _choose()
    core = s.strip()
    return f"{core} {prep} {subj}".strip()


def _strip_leading_be(phrase: str) -> str:
    """
    Remove an initial BE verb from a predicate fragment:
      'is associated with X' -> 'associated with X'
      'are typical of X'     -> 'typical of X'
    """
    p = (phrase or "").strip()
    if not p:
        return p
    return re.sub(r"^(?:is|are|was|were|am|be|been|being)\b\s*", "", p, flags=re.I)

# Minimal lexical map: predicate → preferred preposition
def _choose_prep_by_pred(pred: str, fallback: str = "in") -> str:
    p = (pred or "").lower()
    # strong signals
    if re.search(r"\b(associate|associated|association|relate|related|link|linked|compatible|incompatible)\b", p):
        return "with"
    if re.search(r"\b(evidence|argument|support)\b", p):
        return "for"
    if re.search(r"\b(emphasis|focus|focuses|focused)\b", p):
        return "on"
    if re.search(r"\b(relevant|pertinent)\b", p):
        return "to"
    if re.search(r"\b(typical|central|common|prevalent|frequent|rare|important|core|key|integral)\b", p):
        return "in"
    # fall back
    return fallback

def _strip_aux_not(s: str) -> str:
    # remove "not" following an auxiliary/modal we handle downstream
    # e.g., "does not", "is not", "should not" -> "does", "is", "should"
    AUXES = r"(?:is|are|was|were|am|has|have|had|does|do|did|can|could|will|would|should|shall|may|might|must|need)"
    return re.sub(rf"\b({AUXES})\s+not\b", r"\1", s, flags=re.I)

def _strip_post_subject_not(s: str, max_words_between: int = 6) -> str:
    """
    Removes 'not' that appears shortly after an auxiliary once the subject intervenes,
    e.g. 'does your card not VERB' -> 'does your card VERB'.
    It runs for DO/BE/HAVE/modals. The window is conservative to avoid overreach.
    """
    AUX = r"(?:is|are|was|were|am|has|have|had|does|do|did|can|could|will|would|should|shall|may|might|must|need)"
    # up to N tokens (words) between aux and 'not'
    W = rf"(?:\b\w+\b\s+){{0,{max_words_between}}}"
    # remove the standalone 'not' (but NOT 'not only' etc.)
    pattern = rf"\b({AUX})\s+{W}not\b(?!\s*only)"
    # repeatedly strip in case of multiple matches
    prev = None
    out = s
    while out != prev:
        prev = out
        out = re.sub(pattern, lambda m: m.group(0)[:m.group(0).rfind("not")].rstrip(), out, flags=re.I)
        # collapse any double spaces created
        out = re.sub(r"\s{2,}", " ", out)
    return out

def _strip_determiner_no(s: str) -> str:
    # "has no X" -> "has X"; "there is no X" -> "there is X"
    # We only pull off the immediate "no " determiner
    return re.sub(r"\bno\s+(\w+)", r"\1", s, flags=re.I)

def _without_to_with(s: str) -> str:
    # "without X" -> "with X"
    return re.sub(r"\bwithout\s+(\w+)", r"with \1", s, flags=re.I)

def _lack_of_to_presence_of(s: str) -> str:
    # "lack of X" -> "presence of X"
    return re.sub(r"\black\s+of\s+(\w+)", r"presence of \1", s, flags=re.I)

def _collapse_spaces(s: str) -> str:
    return re.sub(r"\s+", " ", s).strip()

def _strip_question_negation(q: str) -> tuple[str, bool]:
    """
    Normalize a question by removing/neutralizing overt negation so that the
    GROUPS patterns can run on a 'positive' form. Returns (clean_q, had_neg).
    We do NOT attempt deep semantics—just surface-level de-negation.

    Examples:
      "Isn't your card a method?"               -> ("Is your card a method?", True)
      "Has your card not have quantitative?"   -> ("Has your card have quantitative?", True)
      "Your card has no food related things?"  -> ("Your card has food related things?", True)
      "Can it be done without numbers?"        -> ("Can it be done with numbers?", True)
      "Does it show a lack of rigor?"          -> ("Does it show presence of rigor?", True)
    """
    s_denull = q or ""
    s_expand = _expand_neg_contractions(s_denull)

    # Signal if we saw negation tokens
    had_neg = bool(re.search(r"\bnot\b|\bnever\b|\bno\b|\bwithout\b|\black\s+of\b", s_expand, flags=re.I))

    # Strip "not" after auxiliaries/modals
    s_not = _strip_aux_not(s_expand)
    s_post_not = _strip_post_subject_not(s_not, max_words_between=6)
    # Neutralize other negative determiners/phrases
    s_determiner = _strip_determiner_no(s_post_not)
    s_with = _without_to_with(s_determiner)
    s_presence = _lack_of_to_presence_of(s_with)
    

    clean = _collapse_spaces(s_presence)
    return clean, had_neg

def render_simple_present(subj: str, base_v: str, neg: bool) -> str:
    if neg:
        aux = "do not" if _is_plural_subject(subj) else "does not"
        return f"{aux} {base_v}"
    else:
        v = base_v if _is_plural_subject(subj) else _verb_3sg(base_v)
        return v

def render_have(subj: str, neg: bool) -> str:
    if neg:
        return "do not have" if _is_plural_subject(subj) else "does not have"
    else:
        return "have" if _is_plural_subject(subj) else "has"