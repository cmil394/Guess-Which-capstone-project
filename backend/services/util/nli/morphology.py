import re

def _verb_3sg(verb: str) -> str:
    verb = (verb or "").strip()
    if not verb: return verb
    low = verb.lower()
    irregular = {"have": "has", "be": "is", "do": "does", "go": "goes"}
    if low in irregular:
        return irregular[low] if verb.islower() else irregular[low].capitalize()
    if low.endswith(("s","x","z","ch","sh")): return verb + "es"
    if low.endswith("y") and len(verb) > 1 and verb[-2].lower() not in "aeiou": return verb[:-1] + "ies"
    return verb + "s"

def _copula_for(name: str) -> str:
    return "are" if _is_plural_subject(name) else "is"

def _copula(subject: str, tense: str = "pres") -> str:
    # 'pres' or 'past'
    if tense == "past":
        return "were" if _is_plural_subject(subject) else "was"
    return "are" if _is_plural_subject(subject) else "is"

def _is_plural_subject(name: str) -> bool:
    low = (name or "").strip().lower()
    if not low: return False
    if re.search(r"\b(methods|approaches|studies|techniques|practices|surveys|interviews)\b$", low): return True
    if low.endswith("s") and not low.endswith(("ss","us","is")): return True
    return False

def _subject(card_name: str) -> str:
    s = (card_name or "This card").strip()
    return s if s else "This card"