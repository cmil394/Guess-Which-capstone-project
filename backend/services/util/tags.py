from typing import Iterable

def _tags_sentence(card_name: str, tags: Iterable[str]) -> str:
    # Pre-process the string
    proc_tag = [str(t).strip() for t in (tags or []) if str(t or "").strip()]
    if not proc_tag: 
        return ""
    
    # Generate a set of tags so we do not repeat tags
    seen, uniq = set(), []
    for tag in proc_tag:
        tag_simple = tag.lower()
        if tag_simple not in seen: 
            seen.add(tag_simple)
            uniq.append(tag)
    
    # Pluralise only if more than 1 word
    # Add commas only if more than 2 words
    if len(uniq) == 1:
        joined, noun = uniq[0], "word"
    elif len(uniq) == 2:
        joined, noun = " and ".join(uniq), "words"
    else:
        joined, noun = ", ".join(uniq[:-1]) + f", and {uniq[-1]}", "words"
    return f"{card_name} is associated with the following {noun}: {joined}."