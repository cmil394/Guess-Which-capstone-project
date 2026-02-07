import re

AUX_BE   = r"is|are|was|were"
AUX_DO   = r"do|does|did"
AUX_HAVE = r"has|have|had"
MODALS   = r"can|could|will|would|should|shall|may|might|must"
AUX_ANY  = rf"{AUX_BE}|{AUX_DO}|{AUX_HAVE}|{MODALS}"
CENTRAL_ADJS = r"central|core|essential|fundamental|key|primary|critical|crucial|vital"
DETERMINER = r"my|your|the|this|that|our|their|its"
CARD_NOUN  = r"card|character|subject|item"
PRON_IT    = r"it|this|that|the\s+card|the\s+item|the\s+subject|the\s+character"
PREPS      = r"about|regarding|concerning|on|of|with\s+respect\s+to|in\s+regard\s+to|for|to|in|at|by|from|like|over|through|across|between|among|with"
NEG_OPT    = r"not|n't"
_WORD = r"[A-Za-z][A-Za-z'-]*"
SPACEQ = r"\s+"
ENDQ   = r"\s*\?$"
HEDGE = r"(?:in\s+general|generally|overall|typically|usually|often|mostly|mainly|largely|by\s+and\s+large|on\s+average|in\s+most\s+cases|in\s+many\s+cases|in\s+most\s+contexts|in\s+many\s+contexts|fair\s+to\s+say)"

# shared whitespace squasher
SPACE_SQUASH = re.compile(r"\s+", re.U)
NEG_PREFIX = re.compile(r"^(?:not|no)\s+", re.I)

# Expand common "n't" and other contractions into explicit "not" so we can strip it
CONTRACTIONS = [
    (r"\baren't\b",   "are not"),
    (r"\bisn't\b",    "is not"),
    (r"\bwasn't\b",   "was not"),
    (r"\bweren't\b",  "were not"),
    (r"\bhasn't\b",   "has not"),
    (r"\bhaven't\b",  "have not"),
    (r"\bhadn't\b",   "had not"),
    (r"\bdoesn't\b",  "does not"),
    (r"\bdon't\b",    "do not"),
    (r"\bdidn't\b",   "did not"),
    (r"\bcan't\b",    "can not"),
    (r"\bcannot\b",   "can not"),
    (r"\bcouldn't\b", "could not"),
    (r"\bwon't\b",    "will not"),
    (r"\bwouldn't\b", "would not"),
    (r"\bshouldn't\b","should not"),
    (r"\bmustn't\b",  "must not"),
    (r"\bneedn't\b",  "need not"),
    (r"\bmayn't\b",   "may not"),
    (r"\bmightn't\b", "might not"),
]

# Patterns that imply negation beyond simple "not"
#  - "no <NP>", "not any/never", "without <NP>", "lack of <NP>"
NEG_PHRASES = [
    r"\bno\s+\w+",
    r"\bnot\s+any\b",
    r"\bnever\b",
    r"\bwithout\s+\w+",
    r"\black\s+of\s+\w+",
]

PREDICATIVE_ADJS = r"(?:important|typical|central|relevant|appropriate|valid|common|ethical|unethical|compatible|incompatible|necessary|sufficient|possible|feasible|associated|expected|preferred|standard|usual)"

# 2) Preface patterns – compiled **after** HEDGE is defined
PREFACES = [
    # Leading hedges (optionally followed by a comma)
    re.compile(rf"^(?:{HEDGE})\s*,?\s+", re.I),

    # Mid-sentence hedges: “, generally,” “, on average”
    # Require a comma before; allow comma/punct/space after
    re.compile(rf",\s*(?:{HEDGE})\s*,?\s*", re.I),

    # Trailing hedges at the end of the question
    re.compile(rf"(?:{HEDGE})\s*$", re.I),

    # "is/are/was/were it (really )?(true|the case) that ..."
    re.compile(rf"""
        ^
        (?:is|are|was|were)\s+it\s+
        (?:really\s+)?(?:true|the\s+case)\s+that\s+
    """, re.I | re.X),

    # "would/do/did/could/can/will/may/might/should you (say|think|consider|believe) (that )?"
    re.compile(rf"""
        ^
        (?:would|do|did|could|can|will|may|might|should)\s+you\s+
        (?:say|think|consider|believe)\s+(?:that\s+)?
    """, re.I | re.X),

    # "could|can|may|might|should|would|will it be ..."  OR
    # "is|are|was|were it (fair|accurate|correct|reasonable|appropriate|valid|true) (to say|that) ..."
    # We require "to say" or "that" on the 'is it ...' branch so we don't strip e.g. "Is it valid JSON?"
    re.compile(rf"""
        ^
        (?:
            (?:could|can|may|might|should|would|will)\s+it\s+be\s+         # e.g., "Would it be "
          |
            (?:is|are|was|were)\s+it\s+
            (?:fair|accurate|correct|reasonable|appropriate|valid|true)\s+
            (?:to\s+say|that)\s+                                         # require "to say" or "that"
        )
    """, re.I | re.X),

    # Direct "fair to say ..." at start w/o "is it/it is"
    # Keeps behavior consistent if someone writes, e.g., "Fair to say your card …?"
    re.compile(rf"^(?:it\s+is\s+)?fair\s+to\s+say\s+", re.I),
]

def _add_to_nouns(alt: str) -> None:
    global CARD_NOUN
    CARD_NOUN = rf"{CARD_NOUN}|{alt}"