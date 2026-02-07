from dataclasses import dataclass
from typing import List, Optional, Tuple
import os, json, re, requests

from .util import _tags_sentence, _pluralise, _article_lower, generate_hypotheses
from models import Moderator, ModerationResult, ModerationDecision
from concurrency import MicroBatcher

# ------------ Env helpers ------------
def _fenv(name: str, default: float) -> float:
    try:
        return float(os.getenv(name, str(default)))
    except Exception:
        return default

def _ienv(name: str, default: int) -> int:
    try:
        return int(os.getenv(name, str(default)))
    except Exception:
        return default

def _benv(name: str, default: bool) -> bool:
    v = os.getenv(name)
    if v is None:
        return default
    v = v.strip().lower()
    return v in ("1", "true", "yes", "on")

def _senv(name: str, default: str = "") -> str:
    v = os.getenv(name)
    return default if v is None else str(v)

# ------------ thresholds & batching ------------
HARD_TH   = _fenv("MOD_HARD_TH", 0.70)
SOFT_TH   = _fenv("MOD_SOFT_TH", 0.58)
GAP_TH    = _fenv("MOD_GAP_TH",  0.10)
MIN_CERT  = _fenv("MOD_MIN_CERT",0.40)

MB_ENABLED      = _benv("MB_ENABLED", True)
MB_TIMEOUT_SEC  = _fenv("MB_TIMEOUT_SEC", 2.0)

# ------------ QA config (OpenAI-compatible) ------------
QA_ENABLED      = _benv("MOD_QA_ENABLED", True)
QA_PROVIDER     = _senv("MOD_QA_PROVIDER", "openai_compatible").lower()
QA_MODEL        = _senv("MOD_QA_MODEL", "meta-llama/Llama-3.1-3B-Instruct")
QA_BASE_URL     = _senv("MOD_QA_BASE_URL", "http://127.0.0.1:8000/v1")  # e.g. http://127.0.0.1:8000/v1
QA_API_KEY      = _senv("MOD_QA_API_KEY", "")
QA_TEMP         = _fenv("MOD_QA_TEMP", 0.2)
QA_TOP_P        = _fenv("MOD_QA_TOP_P", 0.9)
QA_MAX_TOKENS   = _ienv("MOD_QA_MAX_TOKENS", 64)
QA_TIMEOUT_SEC  = _fenv("MOD_QA_TIMEOUT_SEC", 8.0)
# ASCII-only, no unicode props, no negated classes.
# Forces 10–180 chars of letters/digits/space + common punctuation.
GUIDED_CORE = r"(YES|NO|UNCERTAIN)\s::\sRULE=(A|B|C)\s::\s"
JUST_CHARS  = r"[A-Za-z0-9 ,.;:()'\"/\-]{10,180}"

# Used in the vLLM payload (no anchors, no capture)
QA_GUIDED_REGEX = GUIDED_CORE + JUST_CHARS

# Used locally to validate & extract (anchored + capture for justification)
QA_RETURN_RE = re.compile(rf"^{GUIDED_CORE}({JUST_CHARS})$")

@dataclass
class ModerationService:
    hard_threshold: float = HARD_TH
    soft_threshold: float = SOFT_TH
    gap_threshold:  float = GAP_TH

    # ------- Per process states -------
    _initialized: bool = False
    _mod = None
    _batcher: Optional[MicroBatcher] = None

    @classmethod
    def _ensure_init(cls):
        if cls._initialized:
            return
        # Limit Torch threads per process (keep workers responsive)
        try:
            import torch
            torch.set_num_threads(int(os.getenv("TORCH_NUM_THREADS","1")))
            torch.set_num_interop_threads(int(os.getenv("TORCH_NUM_INTEROP_THREADS","1")))
        except Exception:
            pass

        cls._mod = Moderator.instance()
        if MB_ENABLED:
            # Prefer the model's batched forward
            cls._batcher = MicroBatcher(cls._mod._predict_batch)
        cls._initialized = True

    @classmethod
    def _judge_probs(cls, premise: str, hypothesis: str, timeout: Optional[float] = None):
        """Return (entail, neutral, contra). Uses micro-batcher if enabled."""
        cls._ensure_init()
        if cls._batcher:
            return cls._batcher.submit_sync(premise, hypothesis, timeout or MB_TIMEOUT_SEC)
        return cls._mod.predict(premise=premise, hypothesis=hypothesis)

    # ---------- QA helpers (OpenAI-compatible) ----------
    @staticmethod
    def _qa_enabled() -> bool:
        print(f"[QA] Enabled={QA_ENABLED}, Provider={QA_PROVIDER}, Model={QA_MODEL}, BaseURL={QA_BASE_URL}")
        return QA_ENABLED and QA_PROVIDER == "openai_compatible" and bool(QA_MODEL) and bool(QA_BASE_URL)

    @staticmethod
    def _qa_prompt(card_name: str, card_cat: str, card_desc: str, card_tags: List[str], question: str) -> List[dict]:
        """
        Strict QA prompt:
        - Defaults to UNCERTAIN unless Rule A or B is satisfied.
        - Requires grounding in Description/Tags (A) or tight taxonomy reasoning (B).
        - Includes compact negative few-shots to teach the model to say UNCERTAIN.
        - Output format unchanged: "<TOKEN> :: RULE=<A|B|C> :: <justification≤30w>"
        """
        ctx = f"- Name: {card_name}\n- Category: {card_cat}\n- Description: {_article_lower(card_desc)}"
        if card_tags:
            ctx += f"\n- Tags: {', '.join(card_tags)}"

        rubric = (
            "You moderate a single research card. Decide if the claim is true for THIS card ONLY.\n"
            "\n"
            "DECISION RULES (STRICT):\n"
            "A. Context-Direct → Answer YES/NO only if the claim is explicitly stated OR definitional in the card’s Description/Tags.\n"
            "B. Taxonomy-Tight → Answer YES/NO only if it follows directly from Category/Tags by standard academic definitions "
            "(e.g., Method, Qualitative, Quantitative). If outside/world knowledge is needed, do NOT apply this rule.\n"
            "C. Otherwise → UNCERTAIN. Do not speculate beyond Description/Tags/Category.\n"
            "\n"
            "CHECKLIST (must be satisfied before answering YES/NO; otherwise UNCERTAIN):\n"
            "1) Key nouns/verbs from the claim appear in Description/Tags (or are definitional via Category/Tags).\n"
            "2) If using Rule A: your justification cites the exact idea found in Description/Tags.\n"
            "3) If using Rule B: your justification states the taxonomy step in ≤10 words (e.g., “Paradigm ⇒ epistemic stance”).\n"
            "If any item above fails → output UNCERTAIN.\n"
            "\n"
            "DEFAULT: If unsure, output UNCERTAIN.\n"
            "STYLE: No world knowledge. No hedging (e.g., ‘sometimes’, ‘may’, ‘could’, ‘typically’). Be literal and terse.\n"
            "FORMAT (one line only): <TOKEN> :: RULE=<A|B|C> :: <≤30 words that agree with your token>\n"
            "Tokens: YES | NO | UNCERTAIN.\n"
        )

        sys = rubric

        usr = f"CONTEXT:\n{ctx}\n\nQUESTION:\n{question}"

        messages = [{"role": "system", "content": sys}]
        messages += [{"role": "user", "content": usr}]
        return messages



    @staticmethod
    def _qa_parse_first_token(text: str) -> str:
        tok = (text or "").strip().split(None, 1)
        head = (tok[0] if tok else "").upper().strip(",.;:!?)(")
        if head in ("YES", "NO", "UNCERTAIN"):
            return head
        return "UNCERTAIN"

    @classmethod
    def _qa_call_openai_compatible(cls, messages: List[dict]) -> Tuple[str, str]:
        """Return (FIRST_TOKEN, full_text). Safe on errors (returns UNCERTAIN)."""
        print("[QA] Calling OpenAI-compatible endpoint …")
        url = QA_BASE_URL.rstrip("/") + "/chat/completions"
        headers = {"Content-Type": "application/json"}
        if QA_API_KEY:
            headers["Authorization"] = f"Bearer {QA_API_KEY}"

        payload = {
            "model": QA_MODEL,
            "messages": messages,
            "temperature": QA_TEMP,
            "top_p": QA_TOP_P,
            "max_tokens": QA_MAX_TOKENS,
            "guided_regex": QA_GUIDED_REGEX,
            "stop": ["\n"],
        }
        try:
            resp = requests.post(url, headers=headers, data=json.dumps(payload), timeout=QA_TIMEOUT_SEC)
            resp.raise_for_status()
            data = resp.json()
            content = data["choices"][0]["message"]["content"]
            # Parse token/rule/justification if the strict regex matched
            m = QA_RETURN_RE.match((content or "").strip())
            if m:
                token, rule, just = m.group(1), m.group(2), m.group(3)
                return token, rule, just, content
            # Fallback: best-effort token only
            head = cls._qa_parse_first_token(content)
            return head, content
        except Exception as e:
            # Log-friendly text; keep fallback safe
            print(f"[QA] call failed: {e}")
            return "UNCERTAIN", ""

    # --------------- public API ----------------
    def judge(
        self,
        *,
        card_name: str,
        card_desc: str,
        card_cat: str,
        card_tags: List[str],
        question: str,
        question_id: Optional[str] = None
    ) -> ModerationResult:
        self.__class__._ensure_init()

        # ---------- Premise ----------
        premise = (
            f"{card_name} belongs to the {_pluralise(card_cat)} category. "
            f"{card_name} is described as {_article_lower(card_desc)}"
        ).strip()
        tags_sent = _tags_sentence(card_name, card_tags)
        if tags_sent:
            premise = f"{premise} {tags_sent}"

        # ---------- Hypotheses ----------
        hy, hn = generate_hypotheses(question.strip(), card_name)

        # ---------- NLI ----------
        py_e, py_n, py_c = self.__class__._judge_probs(premise, hy)
        pn_e, pn_n, pn_c = self.__class__._judge_probs(premise, hn)
        print(f"[MOD] py_e={py_e:.5f}, pn_e={pn_e:.5f}, py_c={py_c:.5f}, pn_c={pn_c:.5f}")

        # Evidence for YES: entail(yes) or contra(no)
        yes_cert = max(py_e, pn_c)
        # Evidence for NO : entail(no)  or contra(yes)
        no_cert  = max(pn_e, py_c)
        print(f"[MOD] yes_cert={yes_cert:.5f}, no_cert={no_cert:.5f}")

        # ---------- Hard decisions (NLI-only) ----------
        initial_res: Optional[ModerationResult] = None
        if max(yes_cert, no_cert) >= MIN_CERT:
            if (py_e >= self.hard_threshold and (py_e - pn_e) >= self.gap_threshold and pn_c >= self.hard_threshold):
                initial_res = ModerationResult(decision=ModerationDecision.YES, confidence=yes_cert)
                print("[MOD] YES")
            elif (pn_e >= self.hard_threshold and (pn_e - py_e) >= self.gap_threshold and py_c >= self.hard_threshold):
                initial_res = ModerationResult(decision=ModerationDecision.NO, confidence=no_cert)
                print("[MOD] NO")

        # ---------- Soft decisions (NLI) if hard undecided ----------
        if initial_res is None:
            if (py_e - pn_e) >= self.gap_threshold and py_e >= self.soft_threshold:
                res = ModerationResult(decision=ModerationDecision.SOFT_YES, confidence=yes_cert)
                print("[MOD] SOFT_YES")
            elif (pn_e - py_e) >= self.gap_threshold and pn_e >= self.soft_threshold:
                res = ModerationResult(decision=ModerationDecision.SOFT_NO, confidence=no_cert)
                print("[MOD] SOFT_NO")
            elif yes_cert >= self.soft_threshold or no_cert >= self.soft_threshold:
                if yes_cert >= no_cert:
                    res = ModerationResult(decision=ModerationDecision.SOFT_YES, confidence=yes_cert)
                    print("[MOD] Fallback SOFT_YES")
                else:
                    res = ModerationResult(decision=ModerationDecision.SOFT_NO, confidence=no_cert)
                    print("[MOD] Fallback SOFT_NO")
            else:
                res = ModerationResult(decision=ModerationDecision.UNCERTAIN, confidence=max(yes_cert, no_cert))
                print("[MOD] Fallback UNCERTAIN")
        else:
            res = initial_res  # already decided by hard rule

        # ---------- QA fallback (only if CURRENT result is UNCERTAIN) ----------
        used_qa = False
        qa_token, qa_rule, qa_just, qa_text = "", "", "", ""
        if res.get_decision() is ModerationDecision.UNCERTAIN and self._qa_enabled():
            print("[QA] Triggered fallback … calling QA model")
            messages = self._qa_prompt(card_name, card_cat, card_desc, card_tags, question)

            # Support both (tok,text) and (tok,rule,just,raw)
            qa_response = self._qa_call_openai_compatible(messages)
            print(f"[QA] Response: {qa_response}")
            if isinstance(qa_response, tuple) and len(qa_response) == 4:
                qa_token, qa_rule, qa_just, qa_text = qa_response
            elif isinstance(qa_response, tuple) and len(qa_response) == 2:
                qa_token, qa_text = qa_response
                qa_rule, qa_just = "", ""
            else:
                qa_token, qa_text = "UNCERTAIN", ""

            used_qa = True

            # ---- Strict gates ----
            strong_no  = (no_cert  >= 0.75 and no_cert  > yes_cert + 0.15)
            strong_yes = (yes_cert >= 0.75 and yes_cert > no_cert  + 0.15)
            if (qa_token == "YES" and strong_no) or (qa_token == "NO" and strong_yes):
                qa_token = "UNCERTAIN"

            # Final mapping of QA token to decision
            if qa_token == "YES":
                res = ModerationResult(decision=ModerationDecision.SOFT_YES, confidence=max(yes_cert, no_cert))
                print("[QA] -> SOFT_YES")
            elif qa_token == "NO":
                res = ModerationResult(decision=ModerationDecision.SOFT_NO, confidence=max(yes_cert, no_cert))
                print("[QA] -> SOFT_NO")
            else:
                res = ModerationResult(decision=ModerationDecision.UNCERTAIN, confidence=max(yes_cert, no_cert))
                print("[QA] -> UNCERTAIN")
        else:
            print("[QA] Not triggered")

        # ---------- Evidence ----------
        res.add_evidence(f"Premise: {premise}")
        res.add_evidence(f"hyp_yes={hy}")
        res.add_evidence(f"entail={py_e:.3f}, neutral={py_n:.3f}, contra={py_c:.3f}")
        res.add_evidence(f"hyp_no={hn}")
        res.add_evidence(f"entail={pn_e:.3f}, neutral={pn_n:.3f}, contra={pn_c:.3f}")
        if used_qa:
            if qa_rule and qa_just:
                # Structured form: no token duplication
                res.add_evidence(f"QA: {qa_token} :: RULE={qa_rule} :: {qa_just}")
            else:
                # Legacy preview (truncate just for safety)
                preview = (qa_text or "").strip().replace("\n", " ")
                if len(preview) > 180:
                    preview = preview[:177] + "..."
                # If preview already starts with the token, don't prepend it again
                if preview.upper().startswith(("YES", "NO", "UNCERTAIN")):
                    res.add_evidence(f"QA: {preview}")
                else:
                    res.add_evidence(f"QA: {qa_token} :: {preview}")

        res.set_question(question)
        res.set_question_id(question_id)
        return res