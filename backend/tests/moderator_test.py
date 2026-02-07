import time
import argparse
from builtins import input as read_input

from models import Moderator

# Default sample
DEF_NAME = "Pikachu"
DEF_CAT = "Electric"
DEF_DESC = "A yellow electric-type Pokemon is Ash's favourite Pokemon."
DEF_Q = "Is this card an electric type?"

def build_premise(name, cat, desc):
    return f'Card name is "{name}". Card category is "{cat}". Card description is "{desc}".'

def build_yes_hyp(question):
    return f"For this card, The answer to the question '{question}' is: Yes."

def time_call(fn, *a, **k):
    t0 = time.perf_counter()
    out = fn(*a, **k)
    dt = time.perf_counter() - t0
    return out, dt

def run_my():
    print("\n--- Mode: my (Moderator singleton) ---\n")
    premise = build_premise(DEF_NAME, DEF_CAT, DEF_DESC)
    hypothesis = build_yes_hyp(DEF_Q)
    print(f"Premise: {premise}\nHypothesis: {hypothesis}\n")
    mod = Moderator.instance()
    (p_ent, p_neu, p_con), dt = time_call(mod.predict, premise=premise, hypothesis=hypothesis)
    print(f"Time: {dt*1000:.1f} ms")
    print(f"Entail: {p_ent*100:.1f}%  Neutral: {p_neu*100:.1f}%  Contradict: {p_con*100:.1f}%\n")

def run_them():
    print("\n--- Mode: them (raw HF template) ---\n")
    from transformers import AutoTokenizer, AutoModelForSequenceClassification
    import torch
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    model_name = "MoritzLaurer/DeBERTa-v3-large-mnli-fever-anli-ling-wanli"

    premise = build_premise(DEF_NAME, DEF_CAT, DEF_DESC)
    hypothesis = build_yes_hyp(DEF_Q)
    print(f"Premise: {premise}\nHypothesis: {hypothesis}\n")

    tok, model = AutoTokenizer.from_pretrained(model_name), AutoModelForSequenceClassification.from_pretrained(model_name).to(device).eval()
    with torch.no_grad():
        t0 = time.perf_counter()
        enc = tok(premise, hypothesis, truncation=True, return_tensors="pt")
        enc = {k: v.to(device) for k, v in enc.items()}
        out = model(**enc)
        probs = torch.softmax(out.logits[0], -1).tolist()
        dt = time.perf_counter() - t0
    labels = ["entailment","neutral","contradiction"]
    mapped = {lbl: round(p*100,1) for p,lbl in zip(probs, labels)}
    print(f"Time: {dt*1000:.1f} ms  {mapped}\n")

def run_custom():
    print("\n--- Mode: custom (interactive card) ---\n")
    name = read_input(f"Card Name [{DEF_NAME}]: ").strip() or DEF_NAME
    cat = read_input(f"Card Category [{DEF_CAT}]: ").strip() or DEF_CAT
    desc = read_input(f"Card Description [{DEF_DESC}]: ").strip() or DEF_DESC
    q = read_input(f"Question [{DEF_Q}]: ").strip() or DEF_Q
    premise = build_premise(name, cat, desc)
    hypothesis = build_yes_hyp(q)
    print(f"\nPremise: {premise}\nHypothesis: {hypothesis}\n")
    mod = Moderator.instance()
    (p_ent, p_neu, p_con), dt = time_call(mod.predict, premise=premise, hypothesis=hypothesis)
    print(f"Time: {dt*1000:.1f} ms")
    print(f"Entail: {p_ent*100:.1f}%  Neutral: {p_neu*100:.1f}%  Contradict: {p_con*100:.1f}%\n")

def run_direct(premise: str | None, hypothesis: str | None):
    print("\n--- Mode: direct (raw premise & hypothesis) ---\n")
    if not premise:
        premise = read_input("Premise: ").strip()
    if not hypothesis:
        hypothesis = read_input("Hypothesis: ").strip()
    print(f"\nPremise: {premise}\nHypothesis: {hypothesis}\n")
    mod = Moderator.instance()
    (p_ent, p_neu, p_con), dt = time_call(mod.predict, premise=premise, hypothesis=hypothesis)
    print(f"Time: {dt*1000:.1f} ms")
    print(f"Entail: {p_ent*100:.1f}%  Neutral: {p_neu*100:.1f}%  Contradict: {p_con*100:.1f}%\n")

def parse_args():
    ap = argparse.ArgumentParser(description="Moderator test modes (-my -them -custom -direct)")
    ap.add_argument("-my", action="store_true", help="Run internal Moderator test")
    ap.add_argument("-them", action="store_true", help="Run raw HF template test")
    ap.add_argument("-custom", action="store_true", help="Interactive custom card test")
    ap.add_argument("-direct", action="store_true", help="Direct premise/hypothesis test")
    ap.add_argument("--premise", help="Premise for -direct")
    ap.add_argument("--hypothesis", help="Hypothesis for -direct")
    return ap.parse_args()

def main():
    args = parse_args()
    # Default: run -my if no modes chosen
    ran = False
    if args.my:
        run_my(); ran = True
    if args.them:
        run_them(); ran = True
    if args.custom:
        run_custom(); ran = True
    if args.direct:
        run_direct(args.premise, args.hypothesis); ran = True
    if not ran:
        run_my()

if __name__ == "__main__":
    main()