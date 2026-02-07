#!/usr/bin/env python3
"""
scripts/test_category_basics_with_service.py

Run:
  python scripts/test_category_basics_with_service.py
Options:
  --limit 15        Limit number of cards
  --no-evidence     Hide evidence lines under each question
"""

import argparse
from typing import Dict, Tuple, List, Optional
import sys

# Your codebase imports
from services.moderation_service import ModerationService
from models import ModerationDecision, Deck, Card

# --- The six base questions we want to test ---
QUESTIONS = [
    "Is your card a method?",
    "Is your card an approach?",
    "Is your card a paradigm?",
    "Is your card not a method?",
    "Is your card not an approach?",
    "Is your card not a paradigm?",
]

# Map category -> expected truth for the positive forms
POS_EXPECT: Dict[str, Dict[str, bool]] = {
    "Method":   {"method": True,  "approach": False, "paradigm": False},
    "Approach": {"method": False, "approach": True,  "paradigm": False},
    "Paradigm": {"method": False, "approach": False, "paradigm": True},
}

def normalize_category(cat: Optional[str]) -> str:
    return (cat or "").strip().capitalize()

def decision_to_bool(decision: ModerationDecision) -> Tuple[Optional[bool], str]:
    """
    Return (bool_or_none, label) where:
      True   -> YES / SOFT_YES
      False  -> NO / SOFT_NO
      None   -> UNCERTAIN
    """
    if decision in (ModerationDecision.YES, ModerationDecision.SOFT_YES):
        return True, decision.name
    if decision in (ModerationDecision.NO, ModerationDecision.SOFT_NO):
        return False, decision.name
    return None, decision.name  # UNCERTAIN

def expected_for_question(card_cat: Optional[str], question: str) -> bool:
    """
    Compute expected truth value for the question based on the card's category.
    Positive questions: "Is your card a X?"
    Negative questions: "Is your card not a X?" (invert positive expectation)
    """
    cat = normalize_category(card_cat)
    base = POS_EXPECT.get(cat, {"method": False, "approach": False, "paradigm": False})

    q = question.lower()
    neg = " not " in q

    if "method" in q:
        exp = base["method"]
    elif "approach" in q:
        exp = base["approach"]
    elif "paradigm" in q:
        exp = base["paradigm"]
    else:
        exp = False

    return (not exp) if neg else exp

def print_colored(text: str, color: str) -> None:
    """
    Print text in color. color: 'green', 'red', 'yellow'
    """
    colors = {
        "green": "\033[92m",
        "red": "\033[91m",
        "yellow": "\033[93m",
        "reset": "\033[0m",
    }
    sys.stdout.write(colors.get(color, ""))
    print(text, end="")
    sys.stdout.write(colors["reset"])
    print()

def main(limit: Optional[int] = None, show_evidence: bool = True):
    # Load default deck -> Cards
    deck = Deck.get_default()

    svc = ModerationService()  # env-driven thresholds + micro-batcher (if MB_ENABLED=1)

    total = 0
    correct = 0
    uncertain = 0
    failures: List[str] = []

    cards_iter = deck.get_cards()
    if limit:
        cards_iter = cards_iter[:limit]

    print(f"\n[Category basics test] Cards: {len(cards_iter)}\n")

    for card in cards_iter:
        title = card.title or "<untitled>"
        cat   = card.category or ""
        desc  = card.description or ""
        tags  = card.get_tags()

        print(f"=== {title}  (category: {cat}) ===")
        for q in QUESTIONS:
            exp = expected_for_question(cat, q)

            res = svc.judge(
                card_name=title,
                card_desc=desc,
                card_cat=cat,
                card_tags=tags,
                question=q,
                question_id=f"{card.id}::{q}"
            )

            val, label = decision_to_bool(res.decision)

            # Choose color
            if val is None:
                color = "yellow"
            elif (val is True) == (exp is True):
                color = "green"
            else:
                color = "red"

            out = f" - {q:<28} -> {label:10s}  conf={res.confidence:.3f}  (expected={'YES' if exp else 'NO'})"
            print_colored(out, color)

            if show_evidence and res.get_evidence():
                print("    Evidence:")
                for ev in res.get_evidence():
                    print(f"      {ev}")

            total += 1
            if val is None:
                uncertain += 1
                failures.append(f"[UNCERTAIN] {title} [{cat}] :: {q}")
            else:
                ok = (val is True) == (exp is True)
                if ok:
                    correct += 1
                else:
                    failures.append(f"[WRONG] {title} [{cat}] :: {q} -> {label} (exp={'YES' if exp else 'NO'})")

        print()

    # Summary
    print("\n===== Summary =====")
    print(f"Total Qs:      {total}")
    print(f"Correct:       {correct}")
    print(f"Uncertain:     {uncertain}")
    wrong = total - correct - uncertain
    print(f"Wrong:         {wrong}")
    if total > 0:
        acc = correct / total * 100.0
        print(f"Accuracy:      {acc:.1f}% (UNCERTAIN counted as not-correct)")

    if failures:
        print("\n--- Misclassifications / Uncertains ---")
        for line in failures:
            print(line)
    print()

if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--limit", type=int, default=None, help="Limit number of cards for a quick run")
    ap.add_argument("--no-evidence", action="store_true", help="Hide evidence lines")
    args = ap.parse_args()
    main(args.limit, show_evidence=not args.no_evidence)