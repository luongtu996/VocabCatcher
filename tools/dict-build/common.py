"""Shared helpers for the dictionary build and evaluation scripts."""

import re
from pathlib import Path

HERE = Path(__file__).resolve().parent
RAW = HERE / "raw"
OUT = HERE / "out"

WORD_RE = re.compile(r"^[a-z]+(?:-[a-z]+)?$")

IRREGULAR = {
    "went": "go", "gone": "go", "was": "be", "were": "be", "been": "be", "is": "be", "am": "be", "are": "be",
    "had": "have", "has": "have", "did": "do", "does": "do", "done": "do", "said": "say", "made": "make",
    "took": "take", "taken": "take", "came": "come", "saw": "see", "seen": "see", "knew": "know", "known": "know",
    "got": "get", "gotten": "get", "gave": "give", "given": "give", "found": "find", "thought": "think",
    "told": "tell", "became": "become", "left": "leave", "felt": "feel", "brought": "bring", "began": "begin",
    "begun": "begin", "kept": "keep", "held": "hold", "wrote": "write", "written": "write", "stood": "stand",
    "heard": "hear", "meant": "mean", "met": "meet", "ran": "run", "paid": "pay", "sat": "sit", "spoke": "speak",
    "spoken": "speak", "lay": "lie", "led": "lead", "grew": "grow", "grown": "grow", "lost": "lose", "fell": "fall",
    "fallen": "fall", "sent": "send", "built": "build", "understood": "understand", "drew": "draw", "drawn": "draw",
    "broke": "break", "broken": "break", "spent": "spend", "rose": "rise", "risen": "rise", "drove": "drive",
    "driven": "drive", "bought": "buy", "wore": "wear", "worn": "wear", "chose": "choose", "chosen": "choose",
    "children": "child", "men": "man", "women": "woman", "people": "person", "feet": "foot", "teeth": "tooth",
    "mice": "mouse", "better": "good", "best": "good", "worse": "bad", "worst": "bad", "ate": "eat", "eaten": "eat",
    "flew": "fly", "flown": "fly", "forgot": "forget", "forgotten": "forget", "caught": "catch", "taught": "teach",
    "fought": "fight", "sold": "sell", "slept": "sleep", "won": "win", "hung": "hang", "shot": "shoot",
    "threw": "throw", "thrown": "throw", "woke": "wake", "woken": "wake", "hid": "hide", "hidden": "hide",
    "laid": "lay", "shown": "show", "sought": "seek", "swore": "swear", "sworn": "swear", "struck": "strike",
    "dug": "dig", "stole": "steal", "stolen": "steal", "blew": "blow", "blown": "blow", "froze": "freeze",
    "frozen": "freeze", "rode": "ride", "ridden": "ride", "sang": "sing", "sung": "sing", "sank": "sink",
    "sunk": "sink", "drank": "drink", "swam": "swim", "swum": "swim", "rang": "ring", "rung": "ring",
    "bitten": "bite", "shook": "shake", "shaken": "shake", "fled": "flee", "dealt": "deal", "lent": "lend",
    "bent": "bend", "arose": "arise", "arisen": "arise", "forgave": "forgive", "forgiven": "forgive",
    "undertook": "undertake", "undertaken": "undertake", "overcame": "overcome", "withdrew": "withdraw",
    "withdrawn": "withdraw", "beaten": "beat", "mistaken": "mistake", "spun": "spin", "tore": "tear",
    "torn": "tear", "these": "this", "those": "that",
}


def lemma_candidates(w):
    """Very small rule-based lemmatiser, mirrors what extension/src/lib/lemma.js will do."""
    out = []
    if w in IRREGULAR:
        out.append(IRREGULAR[w])
    if w.endswith("ies") and len(w) > 4:
        out.append(w[:-3] + "y")
    if w.endswith("ied") and len(w) > 4:
        out.append(w[:-3] + "y")
    if w.endswith("es") and len(w) > 3:
        out.append(w[:-2])
    if w.endswith("s") and not w.endswith("ss") and len(w) > 3:
        out.append(w[:-1])
    for suf in ("ing", "ed"):
        if w.endswith(suf) and len(w) > len(suf) + 2:
            stem = w[: -len(suf)]
            out += [stem, stem + "e"]
            if len(stem) > 2 and stem[-1] == stem[-2]:
                out.append(stem[:-1])
    for suf in ("er", "est"):
        if w.endswith(suf) and len(w) > len(suf) + 2:
            stem = w[: -len(suf)]
            out += [stem, stem + "e"]
            if stem.endswith("i"):
                out.append(stem[:-1] + "y")
            if len(stem) > 2 and stem[-1] == stem[-2]:
                out.append(stem[:-1])
    if w.endswith("ly") and len(w) > 4:
        out.append(w[:-2])
    return out


def load_frequency(top, path):
    """Top-N clean lowercase words from a frequency list (one word per line, optional count)."""
    words = []
    for line in Path(path).read_text(encoding="utf-8").splitlines():
        w = line.split(" ")[0].lower()
        if (WORD_RE.match(w) and len(w) > 1) or w in ("a", "i"):
            words.append(w)
        if len(words) >= top:
            break
    return words
