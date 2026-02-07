from typing import List, Tuple, Dict, Callable
import re
from .patterns import (
    AUX_BE, AUX_DO, AUX_HAVE, AUX_ANY, MODALS, ENDQ, _WORD,
    CENTRAL_ADJS, DETERMINER, CARD_NOUN, PRON_IT, PREPS,)
from .patterns import _add_to_nouns
from .normalise import _norm, _cap
from .transforms import (_strip_subject, _insert_not_after, _maybe_article_space, 
                         _anchor_about_to_subject, _article_lower, _pluralise, 
                         _strip_leading_be, _strip_leading_neg, _anchor_with_prep,
                         _anchor_with_prep_bare, _insert_not_before_prep, _choose_prep_for_pred,
                         _split_head_np_pred)
from .morphology import _verb_3sg, _is_plural_subject, _copula, _copula_for, _subject


# --- core: Pattern to Hypothesis converters

Converter = Callable[[re.Match, str], Tuple[str,str]]

# --- G0: ultra-simple yes/no paraphrase fallback ------------------------------
def _conv_g0_yesno(m: re.Match, subj: str):
    # Take the named group from the G0 pattern: (?P<q>...)
    q = _norm((m.group(1) if m else "")).rstrip("?.! ").strip()

    pat_det_card = re.compile(rf"\b(?:{DETERMINER})\s+(?:{CARD_NOUN}|{PRON_IT})\b", re.I)
    pat_bare_it  = re.compile(rf"\b{PRON_IT}\b", re.I)

    q_mod = q
    if pat_det_card.search(q_mod):
        # Replace the first "your card / the card / it" pattern
        q_mod = pat_det_card.sub(subj, q_mod, count=1)
    elif pat_bare_it.search(q_mod):
        # If no DET+NOUN hit, try bare "it"
        q_mod = pat_bare_it.sub(subj, q_mod, count=1)

    q_mod = _cap(q_mod).rstrip("?.! ")

    hy = f"The answer to '{q_mod}?' is Yes."
    hn = f"The answer to '{q_mod}?' is No."
    return (hy, hn)  # keep return type consistent with other converters


# ---------- converters (use positional groups) ----------
def _conv_g1_copular(m: re.Match, subj: str):
    aux   = (m.group(1) or "").lower()   # was "aux"
    pred  = _norm(m.group(2) or "")      # was "pred"
    tense = "past" if aux in ("was","were") else "pres"
    cop   = _copula(subj, tense)
    pos = f"{subj} {cop} {pred}."
    neg = f"{subj} {cop} not {pred}."
    return (pos, neg)

def _conv_g2_do(m: re.Match, subj: str):
    aux  = (m.group(1) or "").lower()    # was "aux"
    vb   = _norm(m.group(2) or "")        # was "vb"
    tail = _norm(m.group(3) or "")        # was "tail"
    if aux in ("does","do"):
        v = _verb_3sg(vb) if not _is_plural_subject(subj) else vb
        pos = f"{subj} {v}{_maybe_article_space(tail)}."
        neg = f"{subj} {_insert_not_after('does' if not _is_plural_subject(subj) else 'do')} {vb}{_maybe_article_space(tail)}."
    else:  # did
        pos = f"{subj} {vb}{_maybe_article_space(tail)}."
        neg = f"{subj} did not {vb}{_maybe_article_space(tail)}."
    return (pos, neg)

def _conv_g3_have(m: re.Match, subj: str):
    aux  = (m.group(1) or "").lower()    # was "aux"
    obj  = _norm(m.group(2) or "")        # was "obj"
    if aux in ("has","have"):
        pos = f"{subj} has {obj}." if not _is_plural_subject(subj) else f"{subj} have {obj}."
        neg = f"{subj} does not have {obj}." if not _is_plural_subject(subj) else f"{subj} do not have {obj}."
    else:
        pos = f"{subj} had {obj}."
        neg = f"{subj} did not have {obj}."
    return (pos, neg)

def _conv_g4_modal(m: re.Match, subj: str) -> List[Tuple[str,str]]:
    modal = (m.group(1) or "").lower()
    vb    = _norm(m.group(2))
    tail  = _norm(m.group(3) or "")

    WEAK   = {"might", "may", "could", "would"}
    STRONG = {"will", "must", "should", "can", "shall"}

    # Helper: build DO/does form for negation and 3sg for positive
    def verb_present_pair(lex: str, rest: str) -> Tuple[str, str]:
        v3  = _verb_3sg(lex) if not _is_plural_subject(subj) else lex
        pos = f"{subj} {v3}{_maybe_article_space(rest)}."
        neg = f"{subj} {_insert_not_after('does' if not _is_plural_subject(subj) else 'do')} {lex}{_maybe_article_space(rest)}."
        return pos, neg

    # Helper: copula present
    def copula_present_pair(pred: str) -> Tuple[str, str]:
        cop = _copula(subj, "pres")
        return f"{subj} {cop} {pred}.", f"{subj} {cop} not {pred}."

    # 1) Weak modals -> definite present statements (de-hedge)
    if modal in WEAK:
        if vb == "be":
            return copula_present_pair(tail)  # e.g., "… be pragmatic …" -> "X is pragmatic …"
        else:
            return verb_present_pair(vb, tail)  # e.g., "… adopt …" -> "X adopts …"

    # 2) Strong modals -> keep modal (definite capability/obligation)
    if modal in STRONG:
        pos = f"{subj} {modal} {vb}{_maybe_article_space(tail)}."
        neg = f"{subj} {_insert_not_after(modal)} {vb}{_maybe_article_space(tail)}."
        return (pos, neg)

    # 3) Unknown modal token: default to de-hedged present as a safe choice
    if vb == "be":
        return copula_present_pair(tail)
    return verb_present_pair(vb, tail)

def _conv_g5_centrality(m: re.Match, subj: str):
    head = _norm(m.group(1) or "")
    adj  = _norm(m.group(2) or "")
    pos = f"{_cap(head)} is {adj} to {subj}."
    neg = f"{_cap(head)} is not {adj} to {subj}."
    return (pos, neg)

def _conv_g6_about(m: re.Match, subj: str) -> Tuple[str, str]:
    """
    G6 bare rendering (no copulas).
    If tail is empty (common: 'associated with your card', 'part of your card'),
    split head into NP + predicate token and build:
      POS: 'NP predicate PREP {subj}.'
      NEG: 'NP not predicate PREP {subj}.'
    Otherwise, anchor the tail normally to preserve the explicit PREP.
    """
    # 1=aux?, 2=head (NP + maybe predicate token), 3=tail (often empty)
    _ = (m.group(1) or "").strip()  # aux, unused by design
    head = _norm(m.group(2) or "")
    tail = _norm(m.group(3) or "")

    # Case A: we DO have material after '<prep> your card' -> preserve it
    if tail:
        X = _cap(head) if head else _cap("It")
        bare = _anchor_with_prep_bare(_strip_leading_be(tail), subj, fallback="in")
        pos_pred = bare
        neg_pred = _insert_not_before_prep(bare)
        return (f"{X} {pos_pred}.", f"{X} {neg_pred}.")

    # Case B: tail is empty -> 'head' likely looks like 'NP predicate'
    np_head, pred_lemma = _split_head_np_pred(head)
    if pred_lemma:
        X = _cap(np_head) if np_head else _cap("It")
        prep = _choose_prep_for_pred(pred_lemma, fallback="in")
        bare = f"{pred_lemma} {prep} {subj}".strip()
        pos_pred = bare
        neg_pred = _insert_not_before_prep(bare)
        return (f"{X} {pos_pred}.", f"{X} {neg_pred}.")

    # Case C: nothing to split; fall back to anchoring head as-is
    X = _cap(head) if head else _cap("It")
    bare = _anchor_with_prep_bare(_strip_leading_be(head), subj, fallback="in")
    pos_pred = bare
    neg_pred = _insert_not_before_prep(bare)
    return (_cap(pos_pred) + ".", _cap(neg_pred) + ".")


def _conv_g7_passive(m: re.Match, subj: str):
    aux  = (m.group(1) or "").lower()
    part = _norm(m.group(2) or "")
    by   = _norm(m.group(3) or "")
    tense = "past" if aux in ("was","were") else "pres"
    cop   = _copula(subj, tense)
    tail  = f" {by}" if by else ""
    return (f"{subj} {cop} {part}{tail}.", f"{subj} {cop} not {part}{tail}.")

def _conv_g8_existential(m: re.Match, subj: str):
    obj  = _norm(m.group(1) or "")
    loc  = _norm(m.group(2) or "")
    in_on_with = f" {loc}" if loc else ""
    return (f"{subj} has {obj}{in_on_with}.", f"{subj} does not have {obj}{in_on_with}.")

def _conv_g9_comp_equ(m: re.Match, subj: str):
    same = bool(m.group(1))               # slot for "the same as"
    comp = (m.group(2) or "")             # slot for "more|less ADJ than"
    rest = _norm(m.group(3) or "")
    if same:
        return (f"{subj} is the same as {rest}.", f"{subj} is not the same as {rest}.")
    else:
        return (f"{subj} is {comp} {rest}.", f"{subj} is not {comp} {rest}.")
    
def _conv_g10_already(m: re.Match, subj: str) -> List[Tuple[str, str]]:
    """
    General 'already-structured' fallback:
    m.group(1) = first verb-like token (aux or lexical)
    m.group(2) = tail (rest of predicate)
    Preserves tense if it looks past; otherwise uses present/DO-support.
    """
    vb   = _norm(m.group(1) or "")
    tail = _norm(m.group(2) or "")

    BE    = {"is","are","was","were","be","am","been","being"}
    HAVE  = {"have","has","had"}
    IRREG_PAST_TO_BASE = {
        "was": "be", "were": "be", "had": "have", "did": "do",
        "made": "make", "said": "say", "went": "go", "took": "take",
        "came": "come", "saw": "see", "knew": "know", "got": "get",
        "gave": "give", "found": "find", "thought": "think",
        "told": "tell", "became": "become", "showed": "show",
        "left": "leave", "felt": "feel", "put": "put", "brought": "bring",
        "kept": "keep", "let": "let", "began": "begin", "seemed": "seem",
        "helped": "help", "talked": "talk", "worked": "work", "used": "use",
    }

    def is_past_form(token: str) -> bool:
        t = token.lower()
        if t in {"was","were","had","did"}:            # aux past
            return True
        if t in IRREG_PAST_TO_BASE:                    # irregular lexical
            return True
        # crude -ed past (avoid false positives like 'seed', 'reed' is rare here)
        return len(t) >= 3 and t.endswith("ed")

    def base_form(token: str) -> str:
        t = token.lower()
        if t in IRREG_PAST_TO_BASE:
            return IRREG_PAST_TO_BASE[t]
        if t.endswith("ied") and len(t) > 3:           # studied -> study
            return t[:-3] + "y"
        if t.endswith("ed") and len(t) > 2:            # involved -> involve
            return t[:-2]
        return t

    # --- Aux BE
    if vb in BE:
        tense = "past" if vb in {"was","were"} else "pres"
        cop   = _copula(subj, tense)
        pos   = f"{subj} {cop} {tail}."
        neg   = f"{subj} {cop} not {tail}."
        return (pos, neg)

    # --- Aux HAVE (treat as possession/part-whole style)
    if vb in HAVE:
        if _is_plural_subject(subj):
            pos = f"{subj} have {tail}."
            neg = f"{subj} do not have {tail}."
        else:
            if vb == "had":
                pos = f"{subj} had {tail}."
                neg = f"{subj} did not have {tail}."
            else:
                pos = f"{subj} has {tail}."
                neg = f"{subj} does not have {tail}."
        return (pos, neg)

    # --- Lexical verb path
    if is_past_form(vb):
        # Keep past in positive; use DID NOT + base in negative
        vb_base = base_form(vb)
        pos = f"{subj} {vb}{_maybe_article_space(tail)}."
        neg = f"{subj} did not {vb_base}{_maybe_article_space(tail)}."
        return (pos, neg)

    # Present/base to subject-agreeing present vs DO-not
    v3 = _verb_3sg(vb) if not _is_plural_subject(subj) else vb
    pos = f"{subj} {v3}{_maybe_article_space(tail)}."
    neg = f"{subj} {_insert_not_after('does' if not _is_plural_subject(subj) else 'do')} {vb}{_maybe_article_space(tail)}."
    return (pos, neg)


# --- registry -------------------------------------------------------

# ---------- patterns (positional groups only) ----------
GROUPS = [
    {   # G0 (fallback) – used ONLY when others fail
        "id": 0,
        "label": "Fallback (Yes/No paraphrase)",
        "pattern": re.compile(r"^(.+)$", re.I),
        "convert": _conv_g0_yesno,
    },
    {   # G1: BE-copular
        "id": 1,
        "label": "Copular classification/description",
        "pattern": re.compile(
            rf"^({AUX_BE})\s+(?:(?:{DETERMINER})\s+)?(?:{CARD_NOUN}|{PRON_IT})\s+(.+)", re.I),
        "convert": _conv_g1_copular
    },
    {   # G2: DO-support
        "id": 2,
        "label": "DO-support main verb",
        "pattern": re.compile(
            rf"^({AUX_DO})\s+(?:(?:{DETERMINER})\s+)?(?:{CARD_NOUN}|{PRON_IT})\s+({_WORD})(.*)", re.I),
        "convert": _conv_g2_do
    },
    {   # G3: HAVE
        "id": 3,
        "label": "HAVE possession/part-whole",
        "pattern": re.compile(
            rf"^({AUX_HAVE})\s+(?:(?:{DETERMINER})\s+)?(?:{CARD_NOUN}|{PRON_IT})\s+(.+)", re.I),
        "convert": _conv_g3_have
    },
    {   # G4: Modal + bare infinitive
        "id": 4,
        "label": "Modal + bare infinitive",
        "pattern": re.compile(
            rf"^({MODALS})\s+(?:(?:{DETERMINER})\s+)?(?:{CARD_NOUN}|{PRON_IT})\s+({_WORD})(.*)", re.I),
        "convert": _conv_g4_modal
    },
    {   # G5: Centrality
        "id": 5,
        "label": "Centrality adjectives",
        "pattern": re.compile(
            rf"^(?:{AUX_BE})\s+(.+?)\s+({CENTRAL_ADJS})\s+to\s+(?:(?:{DETERMINER})\s+)?(?:{CARD_NOUN}|{PRON_IT})", re.I),
        "convert": _conv_g5_centrality
    },
    {   # G6: About/Regarding … your card …
        "id": 6,
        "label": "About/Regarding … your card …",
        "pattern": re.compile(
            rf"^(?:({AUX_ANY})\s+)?(.+?)\s+(?:{PREPS})\s+(?:(?:{DETERMINER})\s+)?(?:{CARD_NOUN}|{PRON_IT})\s*(.*)", re.I),
        "convert": _conv_g6_about
    },
    {   # G7: Passive
        "id": 7,
        "label": "Passive voice about subject",
        "pattern": re.compile(
            rf"^({AUX_BE})\s+(?:(?:{DETERMINER})\s+)?(?:{CARD_NOUN}|{PRON_IT})\s+({_WORD}(?:ed|en|\b))\s*(by\s+.+)?", re.I),
        "convert": _conv_g7_passive
    },
    {   # G8: Existential
        "id": 8,
        "label": "Existential/containment",
        "pattern": re.compile(
            rf"^is\s+there\s+(.+?)\s*((?:in|on|with|at)\s+.+)?", re.I),
        "convert": _conv_g8_existential
    },
    {   # G9: Equatives/comparatives
        "id": 9,
        "label": "Equatives/comparatives",
        "pattern": re.compile(
            rf"^(?:{AUX_BE})\s+(?:(?:{DETERMINER})\s+)?(?:{CARD_NOUN}|{PRON_IT})\s+(?:(the\s+same\s+as)|(more|less\s+{_WORD}\s+than))\s+(.+)", re.I),
        "convert": _conv_g9_comp_equ
    },
    {   # G10: Declarative (subject-first)
        "id": 10,
        "label": "Declarative",
        "pattern": re.compile(
            rf"^(?:(?:{DETERMINER})\s+)?(?:{CARD_NOUN}|{PRON_IT})\s+({_WORD})(.*)",  # subj + verb + rest
            re.I
        ),
        "convert": _conv_g10_already
    },
]