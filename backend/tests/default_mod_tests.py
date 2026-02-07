import os, sys, json, random, argparse, time
from dataclasses import dataclass
from typing import List, Tuple, Dict, Set
import re, textwrap

# Ensure backend root on sys.path when running directly
ROOT = os.path.dirname(os.path.dirname(__file__))
if ROOT not in sys.path:
    sys.path.insert(0, ROOT)

from models.deck import Deck
from models.card import Card
from services.moderation_service import ModerationService, ModerationDecision, ModerationResult  # type: ignore

QUESTIONS_PATH = os.path.join(ROOT, "data", "questions_test.json")


@dataclass
class Tally:
    correct: int = 0
    incorrect: int = 0
    uncertain: int = 0
    hard_wrong: int = 0  # hard YES/NO but wrong
    total: int = 0

    def add(self, predicted: str, truth: str, hard: bool):
        self.total += 1
        if predicted == "uncertain":
            self.uncertain += 1
            return
        if predicted == truth:
            self.correct += 1
        else:
            self.incorrect += 1
            if hard:
                self.hard_wrong += 1

    def summary(self) -> str:
        denom = max(1, self.correct + self.incorrect)
        acc_ign_unc = self.correct / denom
        acc_all = self.correct / max(1, self.total)
        return (
            f"\nSummary ({self.total} trials)\n"
            f"  Correct:    {self.correct}\n"
            f"  Incorrect:  {self.incorrect}\n"
            f"  Uncertain:  {self.uncertain}\n"
            f"  Hard-wrong: {self.hard_wrong}\n"
            f"  Accuracy (ignore uncertain): {acc_ign_unc:.3f}\n"
            f"  Accuracy (count uncertain as wrong): {acc_all:.3f}\n"
        )


def _norm(s: str) -> str:
    return (s or "").strip().casefold()


def decision_to_pred(decision: ModerationDecision) -> str:
    # Collapse to yes/no/uncertain, resilient to enum variants
    yes = {getattr(ModerationDecision, "YES", None), getattr(ModerationDecision, "SOFT_YES", None)}
    no = {getattr(ModerationDecision, "NO", None), getattr(ModerationDecision, "SOFT_NO", None)}
    if decision in yes:
        return "yes"
    if decision in no:
        return "no"
    return "uncertain"


def is_hard(decision: ModerationDecision) -> bool:
    return decision in {getattr(ModerationDecision, "YES", None), getattr(ModerationDecision, "NO", None)}


def load_default_cards() -> List[Card]:
    deck: Deck = Deck.get_default()
    cards = deck.get_cards()
    return [c for c in cards if isinstance(c, Card)]


def load_questions(path: str) -> Tuple[List[dict], Dict[str, Set[str]]]:
    with open(path, "r", encoding="utf-8") as f:
        data = json.load(f)
    qs = [q for q in (data.get("questions") or []) if isinstance(q, dict) and q.get("text")]
    # Index: card_title -> set of questions where truth is YES for that card
    yes_map: Dict[str, Set[str]] = {}
    for q in qs:
        text = str(q["text"]).strip()
        applied = q.get("applied_to") or []
        for name in applied:
            key = _norm(str(name))
            yes_map.setdefault(key, set()).add(text)
    return qs, yes_map


def make_question(card: Card, qs: List[dict], yes_map: Dict[str, Set[str]]) -> Tuple[str, str]:
    """
    Pick a random question and derive truth from questions_test.json.
    Truth is "yes" if card.title in question.applied_to, else "no".
    """
    title = card.get_title() or ""
    key = _norm(title)
    q = random.choice(qs)
    text = str(q["text"]).strip()
    truth = "yes" if text in yes_map.get(key, set()) else "no"
    return text, truth


def _should_print_evidence(pred: str, truth: str, force: bool) -> bool:
    if force:
        return True
    if pred == "uncertain":
        return True
    return pred != truth

def print_evidence_pretty(res, width: int = 110) -> None:
    """
    Pretty-print evidence lines emitted by ModerationService.
    Understands lines like:
      premise=...
      hyp_yes=... -> entail=0.123, neutral=0.456, contra=0.789
      hyp_no =... -> entail=...
    Falls back to raw printing if it can't parse.
    """
    ev = getattr(res, "evidence", None)
    if ev is None and hasattr(res, "get_evidence"):
        try:
            ev = res.get_evidence()  # type: ignore[attr-defined]
        except Exception:
            ev = None
    for line in (ev or []):
        m = re.match(
            r"^(premise|hyp_yes|hyp_no)\s*=\s*(.*?)(?:\s*->\s*entail=([\d.]+),\s*neutral=([\d.]+),\s*contra=([\d.]+))?\s*$",
            str(line),
        )
        if not m:
            print("      • " + textwrap.fill(str(line), width=width, subsequent_indent="        "))
            continue

        kind, txt, e, n, c = m.groups()
        label = {"premise": "premise", "hyp_yes": "H_yes", "hyp_no": "H_no"}[kind]
        prefix = f"      {label:7}: "
        print(textwrap.fill(txt.strip(), width=width, initial_indent=prefix, subsequent_indent=" " * len(prefix)))
        if e is not None:
            stats = f"entail={float(e):.3f}  neutral={float(n):.3f}  contra={float(c):.3f}"
            print(" " * len(prefix) + stats)


def _iter_evidence(res: ModerationResult):
    # Works whether ModerationResult has a .evidence list or getter
    ev = getattr(res, "evidence", None)
    if ev is None and hasattr(res, "get_evidence"):
        try:
            ev = res.get_evidence()  # type: ignore[attr-defined]
        except Exception:
            ev = None
    for line in (ev or []):
        yield str(line)


# --- Color helpers (ANSI) ---
def _supports_color() -> bool:
    if os.environ.get("NO_COLOR"):  # standard opt-out
        return False
    if sys.platform == "win32":
        # Recent Windows 10+ terminals usually support ANSI; assume yes
        return True
    return sys.stdout.isatty()

RESET = "\x1b[0m"
BOLD = "\x1b[1m"
FG_RED = "\x1b[31m"
FG_GREEN = "\x1b[32m"
FG_YELLOW = "\x1b[33m"

def colorize(line: str, pred: str, truth: str, hard: bool, enable: bool) -> str:
    if not enable:
        return line
    if pred == "uncertain":
        return FG_YELLOW + line + RESET
    correct = (pred == truth)
    if correct:
        return FG_GREEN + line + RESET
    # wrong
    if hard:
        return BOLD + FG_RED + line + RESET
    return FG_RED + line + RESET


def run(n: int, seed: int | None = None, verbose: bool = True, show_evidence: bool = False, use_color: bool = True):
    print("[LOG] Starting run()")
    if seed is not None:
        random.seed(seed)

    print("[LOG] Loading default cards...")
    cards = load_default_cards()
    print(f"[LOG] Loaded {len(cards)} cards")
    if not cards:
        print("[ERROR] No cards loaded from default deck")
        return

    print(f"[LOG] Loading questions from {QUESTIONS_PATH} ...")
    qs, yes_map = load_questions(QUESTIONS_PATH)
    print(f"[LOG] Loaded {len(qs)} questions")
    if not qs:
        print(f"[ERROR] No questions loaded from {QUESTIONS_PATH}")
        return

    print(f"[LOG] Loaded {len(cards)} cards and {len(qs)} questions.")

    svc = ModerationService()
    tally = Tally()
    t0 = time.perf_counter()

    print("[LOG] Entering main test loop...")
    for i in range(1, n + 1):
        print(f"[LOG] Test {i}/{n}")
        card = random.choice(cards)
        q_text, truth = make_question(card, qs=qs, yes_map=yes_map)

        res: ModerationResult = svc.judge(
            card_name=card.get_title() or "",
            card_desc=card.get_description() or "",
            card_cat=card.get_category() or "",
            card_tags=card.get_tags() or [],
            question=q_text,
        )
        pred = decision_to_pred(res.decision)
        hard = is_hard(res.decision)
        tally.add(predicted=pred, truth=truth, hard=hard)

        if verbose:
            base_line = (
                f"[{i:>3}/{n}] {(card.get_title() or ''):<28} "
                f"Q: {q_text} | truth={truth:<3} | pred={pred:<9} | conf={res.confidence:.2f}"
            )
            print(colorize(base_line, pred, truth, hard, use_color))
            if _should_print_evidence(pred, truth, show_evidence):
                print_evidence_pretty(res)

    dt = time.perf_counter() - t0
    print(tally.summary())
    print(f"Total time: {dt:.2f}s  |  Avg per check: {dt / max(1, n):.3f}s")


def main():
    ap = argparse.ArgumentParser(description="Run default deck moderation accuracy test (questions_test.json).")
    ap.add_argument("-n", "--n", type=int, help="Number of random tests to run (e.g., 20)")
    ap.add_argument("--seed", type=int, default=None, help="Random seed (optional)")
    ap.add_argument("-q", "--quiet", action="store_true", help="Less verbose output")
    ap.add_argument("-e", "--evidence", action="store_true",
                    help="Print evidence lines for every check. If omitted, evidence prints only for uncertain/wrong predictions.")
    ap.add_argument("--no-color", action="store_true", help="Disable ANSI color highlighting")
    args = ap.parse_args()

    n = args.n
    if not n:
        try:
            n = int(input("How many tests? (e.g., 20): ").strip())
        except Exception:
            n = 20

    run(n=n, seed=args.seed, verbose=not args.quiet, show_evidence=args.evidence, use_color=_supports_color() and not args.no_color)


if __name__ == "__main__":
    main()
