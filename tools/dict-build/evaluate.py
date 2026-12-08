#!/usr/bin/env python3
"""Evaluate English->Vietnamese dictionary sources for VocabCatcher.

Usage:
    python3 -I tools/dict-build/evaluate.py [--top 30000] [--samples 40]

Inputs (in tools/dict-build/raw/, gitignored):
    viwiktionary.jsonl.gz              kaikki.org raw dump of Vietnamese Wiktionary
    enwiktionary-en-with-vi.jsonl.gz   English entries of English Wiktionary that have Vietnamese translations
    en_50k.txt                         hermitdave/FrequencyWords (OpenSubtitles 2018) frequency list

Outputs a Markdown report to stdout and JSON metrics to tools/dict-build/out/metrics.json.
"""

import argparse
import gzip
import json
import random
import re
import statistics
from collections import defaultdict
from pathlib import Path

HERE = Path(__file__).resolve().parent
RAW = HERE / "raw"
OUT = HERE / "out"

WORD_RE = re.compile(r"^[a-z]+(?:-[a-z]+)?$")
BANDS = [(1, 2000), (2001, 5000), (5001, 10000), (10001, 20000), (20001, 30000)]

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


def load_frequency(top, name):
    words = []
    for line in (RAW / name).read_text(encoding="utf-8").splitlines():
        w = line.split(" ")[0].lower()
        if (WORD_RE.match(w) and len(w) > 1) or w in ("a", "i"):
            words.append(w)
        if len(words) >= top:
            break
    return words


def ipa_of(entry):
    for s in entry.get("sounds", []):
        if s.get("ipa"):
            return s["ipa"]
    return None


def load_viwiktionary():
    """word -> {'glosses': [...], 'form_of': [...], 'ipa': str|None, 'pos': set}"""
    idx = defaultdict(lambda: {"glosses": [], "form_of": [], "ipa": None, "pos": set(), "examples": 0})
    with gzip.open(RAW / "viwiktionary.jsonl.gz", "rt", encoding="utf-8") as f:
        for line in f:
            o = json.loads(line)
            if o.get("lang_code") != "en" or "word" not in o:
                continue
            w = o["word"].lower()
            d = idx[w]
            d["pos"].add(o.get("pos"))
            d["ipa"] = d["ipa"] or ipa_of(o)
            for s in o.get("senses", []):
                if "form_of" in s or "form-of" in s.get("tags", []):
                    d["form_of"] += [x["word"].lower() for x in s.get("form_of", [])]
                for g in s.get("glosses", []):
                    if g.strip():
                        d["glosses"].append(g.strip())
                d["examples"] += len(s.get("examples", []))
    return idx


def load_enwiktionary_vi():
    """word -> list of Vietnamese translations (from English Wiktionary translation tables)."""
    p = RAW / "enwiktionary-en-with-vi.jsonl.gz"
    if not p.exists():
        return None
    idx = defaultdict(list)
    with gzip.open(p, "rt", encoding="utf-8") as f:
        for line in f:
            o = json.loads(line)
            if o.get("lang_code") != "en":
                continue
            w = o["word"].lower()
            for t in o.get("translations", []):
                if t.get("lang_code") == "vi" and t.get("word"):
                    idx[w].append(t["word"])
            for s in o.get("senses", []):
                for t in s.get("translations", []):
                    if t.get("lang_code") == "vi" and t.get("word"):
                        idx[w].append(t["word"])
    return {k: v for k, v in idx.items() if v}


def resolve(word, has):
    """Return (how, headword) for a frequency-list word, or (None, None)."""
    if has(word):
        return "direct", word
    for c in lemma_candidates(word):
        if has(c):
            return "lemma", c
    return None, None


def band_of(rank):
    for lo, hi in BANDS:
        if lo <= rank <= hi:
            return f"{lo}-{hi}"
    return None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--top", type=int, default=30000)
    ap.add_argument("--samples", type=int, default=40)
    ap.add_argument("--seed", type=int, default=7)
    ap.add_argument("--no-en", action="store_true", help="skip the English Wiktionary source")
    ap.add_argument("--freq", default="wordfreq_en_60k.txt",
                    help="frequency list in raw/: wordfreq_en_60k.txt (mixed web/news/books) or en_50k.txt (subtitles)")
    args = ap.parse_args()
    random.seed(args.seed)

    freq = load_frequency(args.top, args.freq)
    vi = load_viwiktionary()
    en = None if args.no_en else load_enwiktionary_vi()

    def vi_has(w):
        d = vi.get(w)
        return bool(d and d["glosses"])

    def vi_real(w):
        """Has at least one gloss that is not just 'form of X'."""
        d = vi.get(w)
        return bool(d and len(d["glosses"]) > len(d["form_of"]))

    sources = {"viwiktionary": vi_has}
    if en is not None:
        sources["enwiktionary_vi"] = lambda w: w in en
        sources["combined"] = lambda w: vi_has(w) or w in en

    metrics = {"top": len(freq), "sources": {}}
    missing = defaultdict(list)
    for name, has in sources.items():
        per_band = defaultdict(lambda: {"n": 0, "direct": 0, "lemma": 0})
        for rank, w in enumerate(freq, 1):
            b = band_of(rank)
            how, _ = resolve(w, has)
            per_band[b]["n"] += 1
            if how:
                per_band[b][how] += 1
            elif name == "viwiktionary":
                missing[b].append(w)
        tot = {k: sum(v[k] for v in per_band.values()) for k in ("n", "direct", "lemma")}
        metrics["sources"][name] = {"bands": dict(per_band), "total": tot}

    # quality stats for viwiktionary on covered top words
    covered = [w for w in freq if vi_has(w)]
    gl_counts = [len(vi[w]["glosses"]) for w in covered]
    gl_lens = [len(g) for w in covered for g in vi[w]["glosses"]]
    ipa = sum(1 for w in covered if vi[w]["ipa"])
    ex = sum(1 for w in covered if vi[w]["examples"])
    xref = sum(1 for w in covered if all(g.lower().startswith(("như ", "xem ")) for g in vi[w]["glosses"]))
    real = sum(1 for w in covered if vi_real(w))
    metrics["viwiktionary_quality"] = {
        "covered": len(covered),
        "with_real_meaning": real,
        "with_ipa": ipa,
        "with_examples": ex,
        "only_cross_reference": xref,
        "glosses_per_word_median": statistics.median(gl_counts) if gl_counts else 0,
        "gloss_chars_median": statistics.median(gl_lens) if gl_lens else 0,
        "total_english_headwords": sum(1 for d in vi.values() if d["glosses"]),
    }
    if en is not None:
        metrics["enwiktionary_vi_headwords"] = len(en)

    # size estimate for the shipped file: top-30k, max 3 glosses, ipa
    ship = {}
    for w in freq:
        how, head = resolve(w, vi_has)
        if how == "direct":
            d = vi[w]
            ship[w] = {"i": d["ipa"], "g": d["glosses"][:3]}
    raw_bytes = json.dumps(ship, ensure_ascii=False, separators=(",", ":")).encode()
    metrics["ship_estimate"] = {
        "entries": len(ship),
        "json_bytes": len(raw_bytes),
        "gzip_bytes": len(gzip.compress(raw_bytes, 9)),
    }

    OUT.mkdir(exist_ok=True)
    (OUT / "metrics.json").write_text(json.dumps(metrics, ensure_ascii=False, indent=2, default=list))

    # ---- report ----
    pct = lambda a, b: f"{100 * a / b:.1f}%" if b else "-"
    print(f"# Coverage on top {len(freq)} English words ({args.freq})\n")
    for name, m in metrics["sources"].items():
        print(f"## {name}\n")
        print("| Band | Words | Direct | + Lemma | Total |")
        print("|---|---|---|---|---|")
        for b, v in m["bands"].items():
            print(f"| {b} | {v['n']} | {pct(v['direct'], v['n'])} | {pct(v['lemma'], v['n'])} | {pct(v['direct'] + v['lemma'], v['n'])} |")
        t = m["total"]
        print(f"| **All** | {t['n']} | {pct(t['direct'], t['n'])} | {pct(t['lemma'], t['n'])} | **{pct(t['direct'] + t['lemma'], t['n'])}** |\n")

    print("## viwiktionary quality\n")
    for k, v in metrics["viwiktionary_quality"].items():
        print(f"- {k}: {v}")
    if en is not None:
        print(f"- enwiktionary English headwords with vi translations: {metrics['enwiktionary_vi_headwords']}")
    print(f"\n## Ship estimate\n\n{metrics['ship_estimate']}\n")

    print("## Missing samples (viwiktionary, after lemma fallback)\n")
    for b, ws in missing.items():
        print(f"- {b} ({len(ws)} missing): {', '.join(random.sample(ws, min(25, len(ws))))}")

    print(f"\n## Random samples for manual quality review ({args.samples})\n")
    pool = [w for w in freq[5000:] if vi_has(w)]
    for w in sorted(random.sample(pool, min(args.samples, len(pool))), key=freq.index):
        d = vi[w]
        print(f"- **{w}** (#{freq.index(w) + 1}) {d['ipa'] or ''} — {' | '.join(d['glosses'][:3])}")
        if en is not None and w in en:
            print(f"  - enwiktionary: {', '.join(dict.fromkeys(en[w]))}")


if __name__ == "__main__":
    main()
