#!/usr/bin/env python3
"""
Add exclusivity tags to each card so NLI can clearly rule out the other base categories.

Usage:
  # Preview changes (dry run)
  python scripts/add_exclusivity_tags.py --in data/default_deck.json

  # Write changes back to the same file (makes a .bak backup)
  python scripts/add_exclusivity_tags.py --in data/default_deck.json --write
"""

import json, argparse, shutil, os
from typing import List

EXCLUSIONS = {
    "Method":   ["Not an Approach", "Not a Paradigm"],
    "Approach": ["Not a Method", "Not a Paradigm"],
    "Paradigm": ["Not a Method", "Not an Approach"],
}

def dedupe(seq: List[str]) -> List[str]:
    seen = set()
    out = []
    for s in seq:
        k = s.strip()
        if k and k not in seen:
            seen.add(k)
            out.append(k)
    return out

def apply_exclusions(cards: List[dict]) -> tuple[int, int]:
    edited_cards = 0
    added_tags_total = 0
    for c in cards:
        cat = (c.get("category") or "").strip().capitalize()
        tags = c.get("tags") or []
        if not isinstance(tags, list):
            tags = []

        # Ensure the positive category tag is present (helps the NLI too)
        if cat and cat not in tags:
            tags.append(cat)

        to_add = EXCLUSIONS.get(cat, [])
        before = set(tags)
        tags.extend(to_add)
        tags = dedupe(tags)
        c["tags"] = tags

        added = len(set(tags) - before)
        if added > 0:
            edited_cards += 1
            added_tags_total += added
    return edited_cards, added_tags_total

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--in", dest="in_path", required=True, help="Path to deck JSON (e.g., data/default_deck.json)")
    ap.add_argument("--out", dest="out_path", default=None, help="Optional output path; if omitted and --write is used, edits in-place")
    ap.add_argument("--write", action="store_true", help="Persist changes (otherwise dry run)")
    args = ap.parse_args()

    with open(args.in_path, "r", encoding="utf-8") as f:
        data = json.load(f)

    cards = data.get("cards") or []
    edited_cards, added_tags_total = apply_exclusions(cards)

    print(f"[Dry run] Would edit {edited_cards} cards, adding {added_tags_total} tags total.")
    # Show a couple examples
    shown = 0
    for c in cards:
        if shown >= 3:
            break
        print(f"  - {c.get('title')} [{c.get('category')}]: tags -> {c.get('tags')}")
        shown += 1

    if args.write:
        out_path = args.out_path or args.in_path
        if out_path == args.in_path:
            # Make a backup for safety
            bak = args.in_path + ".bak"
            if not os.path.exists(bak):
                shutil.copyfile(args.in_path, bak)
                print(f"[Backup] Wrote {bak}")
        with open(out_path, "w", encoding="utf-8") as f:
            json.dump({"cards": cards}, f, ensure_ascii=False, indent=2)
        print(f"[Write] Saved updated deck to {out_path}")

if __name__ == "__main__":
    main()
