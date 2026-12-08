#!/usr/bin/env python3
"""Build the offline English->Vietnamese dictionary shipped inside the extension.

Usage:
    python3 -I tools/dict-build/build.py [--top 30000] [--out extension/dict]

Sources (tools/dict-build/raw/, see README.md for download commands):
    viwiktionary.jsonl.gz              primary meanings (Vietnamese Wiktionary, mostly FVDP-derived)
    enwiktionary-en-with-vi.jsonl.gz   fallback meanings (English Wiktionary translation tables)
    cmudict.dict                       pronunciation (ARPAbet -> IPA)
    wordfreq_en_60k.txt                word selection and rank
    overrides.json (in this folder)    hand-written entries, win over everything else

Output (all CC BY-SA 4.0, see ATTRIBUTION.md written next to the data):
    <out>/a.json ... z.json, _.json   {"word": {"r": rank, "i": "ipa", "s": [["n", ["gloss", ...]], ...], "o": "en"|"ov"}}
    <out>/forms.json                  {"went": "go", ...}  inflected form -> headword, only where suffix rules fail
    <out>/meta.json                   counts, sources, licence
    <out>/ATTRIBUTION.md
    tools/dict-build/out/missing.txt  frequent words with no entry, to curate overrides.json
"""

import argparse
import datetime
import gzip
import json
import re
import sys
from collections import OrderedDict, defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import HERE, OUT, RAW, lemma_candidates, load_frequency  # noqa: E402

REPO = HERE.parent.parent

POS_ABBR = {
    "noun": "n", "verb": "v", "adj": "adj", "adv": "adv", "prep": "prep", "conj": "conj", "pron": "pron",
    "intj": "intj", "det": "det", "article": "det", "num": "num", "abbrev": "abbr", "phrase": "phr",
    "contraction": "contr", "prefix": "prefix", "suffix": "suffix", "name": "name", "proverb": "phr",
}
FORM_TAGS = {
    "plural", "so sánh hơn", "so sánh nhất", "phân từ hiện tại", "hiện tại đơn ở ngôi thứ ba số ít",
    "quá khứ đơn và phân từ quá khứ", "phân từ quá khứ", "quá khứ đơn", "quá khứ",
    "comparative", "superlative", "present", "past", "participle", "third-person", "singular",
}
FORM_OF_GLOSS = re.compile(
    r"^(số nhiều|dạng|động từ chia|quá khứ|phân từ|động từ quá khứ|ngôi thứ ba|so sánh)[^.]*\bcủa\s+([a-z][a-z' -]*?)\.?$",
    re.IGNORECASE,
)

INFLECTION_WORDS = re.compile(r"số nhiều|quá khứ|phân từ|ngôi thứ ba|so sánh|danh động từ")
BAD_FORM_TAGS = {"archaic", "obsolete", "rare", "nonstandard", "slang", "alt-of", "dated", "uncommon",
                 "Internet", "error-lua-exec", "informal", "poetic"}

# Form links that look like inflections in the source but are wrong for learners (proper nouns, slang).
BAD_FORMS = {"kent", "regis", "asses", "ae"}

MAX_POS = 3
MAX_GLOSSES_PER_POS = 3
MAX_GLOSS_CHARS = 160


# ---------------------------------------------------------------- glosses

def clean_gloss(g):
    """Normalise one Vietnamese gloss; returns '' when nothing usable is left."""
    g = g.replace("((nghĩa đen) & (nghĩa bóng))", "").replace("(nghĩa đen) & (nghĩa bóng)", "")
    g = re.sub(r"\s+", " ", g).strip()
    g = g.replace("( ", "(").replace(" )", ")").replace("... )", "...)")
    # A stray closing bracket near the start means the source line was cut, e.g. "Số nhiều) đồ dùng".
    close, open_ = g.find(")"), g.find("(")
    if close != -1 and (open_ == -1 or close < open_) and close < 25:
        g = g[close + 1:].strip()
    g = g.rstrip(" .;,:")
    if len(g) > MAX_GLOSS_CHARS:
        cut = max(g.rfind("; ", 0, MAX_GLOSS_CHARS), g.rfind(", ", 0, MAX_GLOSS_CHARS))
        g = (g[:cut] if cut > 40 else g[:MAX_GLOSS_CHARS]).rstrip(" ,;") + "…"
    if g and g[0].islower():
        g = g[0].upper() + g[1:]
    return g


def form_of_target(gloss):
    m = FORM_OF_GLOSS.match(gloss.strip())
    return m.group(2).strip().lower() if m else None


def add_group(groups, pos, glosses):
    """groups: OrderedDict pos -> list of glosses (deduplicated, order kept)."""
    bucket = groups.setdefault(pos, [])
    for g in glosses:
        if g and g not in bucket:
            bucket.append(g)


# ---------------------------------------------------------------- sources

def first_ipa(entry):
    for s in entry.get("sounds", []):
        ipa = s.get("ipa")
        if ipa:
            return ipa.strip().strip("/[]").strip()
    return None


def load_viwiktionary():
    words = defaultdict(OrderedDict)  # word -> pos -> glosses
    forms = {}                        # form -> lemma
    ipa = {}
    with gzip.open(RAW / "viwiktionary.jsonl.gz", "rt", encoding="utf-8") as f:
        for line in f:
            o = json.loads(line)
            if o.get("lang_code") != "en" or "word" not in o:
                continue
            w = o["word"].strip().lower()
            pos = POS_ABBR.get(o.get("pos"), "other")
            if w not in ipa and first_ipa(o):
                ipa[w] = first_ipa(o)
            for fm in o.get("forms", []):
                tags = set(fm.get("tags", [])) | set(fm.get("raw_tags", []))
                form = fm.get("form", "").strip().lower()
                if form and form != w and tags & FORM_TAGS and " " not in form:
                    forms.setdefault(form, w)
            glosses = []
            for s in o.get("senses", []):
                if s.get("form_of"):
                    # Only real inflections ("Số nhiều của X"), not abbreviations, archaic or alternative spellings.
                    target = s["form_of"][0]["word"].strip().lower()
                    text = " ".join(s.get("glosses", [])).lower()
                    if (" " not in target and not set(s.get("tags", [])) & BAD_FORM_TAGS
                            and INFLECTION_WORDS.search(text)):
                        forms.setdefault(w, target)
                    continue
                for g in s.get("glosses", []):
                    target = form_of_target(g)
                    if target:
                        forms.setdefault(w, target)
                        continue
                    g = clean_gloss(g)
                    if g:
                        glosses.append(g)
            if glosses:
                add_group(words[w], pos, glosses)
    return {w: g for w, g in words.items() if g}, forms, ipa


def load_enwiktionary():
    words = defaultdict(OrderedDict)
    ipa = {}
    p = RAW / "enwiktionary-en-with-vi.jsonl.gz"
    if not p.exists():
        print("warning: enwiktionary file missing, skipping fallback source", file=sys.stderr)
        return {}, {}
    with gzip.open(p, "rt", encoding="utf-8") as f:
        for line in f:
            o = json.loads(line)
            if o.get("lang_code") != "en" or "word" not in o:
                continue
            w = o["word"].strip().lower()
            pos = POS_ABBR.get(o.get("pos"), "other")
            if w not in ipa and first_ipa(o):
                ipa[w] = first_ipa(o)
            trs = [t for t in o.get("translations", []) if t.get("lang_code") == "vi"]
            for s in o.get("senses", []):
                trs += [t for t in s.get("translations", []) if t.get("lang_code") == "vi"]
            vi = list(dict.fromkeys(t["word"].strip() for t in trs if t.get("word")))
            if vi:
                add_group(words[w], pos, [clean_gloss(", ".join(vi[:4]))])
    return dict(words), ipa


# ---------------------------------------------------------------- pronunciation

ARPA = {
    "AA": "ɑ", "AE": "æ", "AH": "ʌ", "AO": "ɔ", "AW": "aʊ", "AY": "aɪ", "EH": "ɛ", "ER": "ɝ", "EY": "eɪ",
    "IH": "ɪ", "IY": "i", "OW": "oʊ", "OY": "ɔɪ", "UH": "ʊ", "UW": "u",
    "B": "b", "CH": "tʃ", "D": "d", "DH": "ð", "F": "f", "G": "ɡ", "HH": "h", "JH": "dʒ", "K": "k", "L": "l",
    "M": "m", "N": "n", "NG": "ŋ", "P": "p", "R": "r", "S": "s", "SH": "ʃ", "T": "t", "TH": "θ", "V": "v",
    "W": "w", "Y": "j", "Z": "z", "ZH": "ʒ",
}
UNSTRESSED = {"AH": "ə", "ER": "ɚ"}
# Consonant clusters that may start an English syllable (used to place stress marks).
ONSETS = {
    ("s", "t", "r"), ("s", "p", "r"), ("s", "k", "r"), ("s", "p", "l"), ("s", "k", "w"),
    ("p", "r"), ("t", "r"), ("k", "r"), ("b", "r"), ("d", "r"), ("ɡ", "r"), ("f", "r"), ("θ", "r"), ("ʃ", "r"),
    ("p", "l"), ("k", "l"), ("b", "l"), ("ɡ", "l"), ("f", "l"), ("s", "l"),
    ("s", "t"), ("s", "p"), ("s", "k"), ("s", "m"), ("s", "n"), ("s", "w"), ("t", "w"), ("k", "w"), ("d", "w"),
    ("p", "j"), ("b", "j"), ("f", "j"), ("v", "j"), ("k", "j"), ("m", "j"), ("h", "j"), ("n", "j"), ("l", "j"),
}


def arpabet_to_ipa(phones):
    """['R', 'IH0', 'Z', 'IH1', 'L', 'Y', 'AH0', 'N', 'T'] -> 'rɪˈzɪljənt'."""
    segs = []  # (ipa, is_vowel, stress)
    for p in phones:
        base, stress = (p[:-1], p[-1]) if p[-1].isdigit() else (p, None)
        if base not in ARPA:
            return None
        sym = UNSTRESSED[base] if stress == "0" and base in UNSTRESSED else ARPA[base]
        segs.append((sym, stress is not None, stress))
    vowels = sum(1 for s in segs if s[1])
    out = [s[0] for s in segs]
    if vowels > 1:
        # insert marks from the end so earlier indexes stay valid
        for i in range(len(segs) - 1, -1, -1):
            sym, is_vowel, stress = segs[i]
            if not is_vowel or stress not in ("1", "2"):
                continue
            j = i  # walk back over consonants that can form this syllable's onset
            cons = []
            while j > 0 and not segs[j - 1][1]:
                cons.insert(0, segs[j - 1][0])
                j -= 1
            take = 0
            for n in (3, 2, 1):
                if len(cons) >= n and (n == 1 or tuple(cons[-n:]) in ONSETS):
                    take = n
                    break
            # never move the mark before the first segment if the vowel isn't preceded by anything
            mark = "ˈ" if stress == "1" else "ˌ"
            out.insert(i - take, mark)
    return "".join(out)


def load_cmudict():
    pron = {}
    p = RAW / "cmudict.dict"
    if not p.exists():
        print("warning: cmudict missing, pronunciation falls back to Wiktionary", file=sys.stderr)
        return pron
    for line in p.read_text(encoding="utf-8", errors="ignore").splitlines():
        line = line.split("#")[0].strip()
        if not line:
            continue
        word, *phones = line.split()
        if "(" in word:  # alternative pronunciations: keep the first one
            continue
        ipa = arpabet_to_ipa(phones)
        if ipa:
            pron[word.lower()] = ipa
    return pron


# ---------------------------------------------------------------- build

def load_overrides():
    """Returns (entries, aliases). An entry is {"s": [[pos, [gloss...]]], "i": ipa?}; an alias is {"see": word}."""
    p = HERE / "overrides.json"
    if not p.exists():
        return {}, {}
    data = json.loads(p.read_text(encoding="utf-8"))
    out, aliases = {}, {}
    for w, e in data.items():
        if w.startswith("_"):
            continue
        if "see" in e:
            aliases[w.lower()] = e["see"].lower()
            continue
        groups = OrderedDict()
        for pos, glosses in e["s"]:
            add_group(groups, pos, [clean_gloss(g) for g in glosses])
        out[w.lower()] = {"groups": groups, "ipa": e.get("i")}
    return out, aliases


def trim(groups):
    out = []
    for pos, glosses in list(groups.items())[:MAX_POS]:
        if glosses:
            out.append([pos, glosses[:MAX_GLOSSES_PER_POS]])
    return out


def shard_of(word):
    c = word[0]
    return c if "a" <= c <= "z" else "_"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--top", type=int, default=30000, help="how many frequent words to cover")
    ap.add_argument("--freq", default="wordfreq_en_60k.txt")
    ap.add_argument("--out", default=str(REPO / "extension" / "dict"))
    args = ap.parse_args()

    print("loading sources…", file=sys.stderr)
    freq_all = load_frequency(60000, RAW / args.freq)
    rank = {w: i + 1 for i, w in enumerate(freq_all)}
    freq = freq_all[: args.top]
    vi, vi_forms, vi_ipa = load_viwiktionary()
    vi_forms = {
        f: t for f, t in vi_forms.items()
        if f not in BAD_FORMS and len(f) >= 4 and len(t) >= 3 and f[0] == t[0]
    }
    en, en_ipa = load_enwiktionary()
    cmu = load_cmudict()
    overrides, aliases = load_overrides()
    vi_forms.update(aliases)

    def source_for(w):
        if w in overrides:
            return "ov", overrides[w]["groups"]
        if w in vi:
            return "vi", vi[w]
        if w in en:
            return "en", en[w]
        return None, None

    def resolve(w):
        """Return the headword that should be shown for w, or None."""
        if source_for(w)[0]:
            return w
        target = vi_forms.get(w)
        if target and source_for(target)[0]:
            return target
        for c in lemma_candidates(w):
            if source_for(c)[0]:
                return c
            if c in vi_forms and source_for(vi_forms[c])[0]:  # neighbors -> neighbor -> neighbour
                return vi_forms[c]
        return None

    headwords, forms, missing = {}, {}, []
    for w in list(freq) + list(overrides):
        head = resolve(w)
        if head is None:
            missing.append(w)
            continue
        headwords.setdefault(head, rank.get(head) or rank.get(w))
        if head != w and head not in lemma_candidates(w):
            forms[w] = head  # only forms the JS suffix rules cannot recover

    entries = {}
    stats = defaultdict(int)
    for w, r in headwords.items():
        src, groups = source_for(w)
        e = {"s": trim(groups)}
        if r:
            e["r"] = r
        ipa = (overrides.get(w) or {}).get("ipa") or cmu.get(w) or vi_ipa.get(w) or en_ipa.get(w)
        if ipa:
            e["i"] = ipa
            stats["with_ipa"] += 1
        if src != "vi":
            e["o"] = src
        stats[f"source_{src}"] += 1
        entries[w] = e

    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    for old in out.glob("*.json"):
        old.unlink()
    shards = defaultdict(dict)
    for w in sorted(entries):
        shards[shard_of(w)][w] = entries[w]
    sizes = {}
    for name, data in sorted(shards.items()):
        raw = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
        (out / f"{name}.json").write_text(raw, encoding="utf-8")
        sizes[name] = len(raw.encode())
    (out / "forms.json").write_text(
        json.dumps(dict(sorted(forms.items())), ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    total_bytes = sum(sizes.values())
    meta = {
        "version": datetime.date.today().isoformat(),
        "entries": len(entries),
        "forms": len(forms),
        "coverage_top": args.top,
        "covered_in_top": args.top - sum(1 for w in missing if w in set(freq)),
        "shards": sorted(sizes),
        "bytes": total_bytes,
        "sources": {
            "vi": "Vietnamese Wiktionary via kaikki.org (CC BY-SA 4.0 / GFDL), largely from the Free Vietnamese Dictionary Project",
            "en": "English Wiktionary translation tables via kaikki.org (CC BY-SA 4.0 / GFDL)",
            "ov": "VocabCatcher hand-written overrides (CC BY-SA 4.0)",
            "ipa": "CMU Pronouncing Dictionary (BSD-style), Wiktionary",
            "rank": "wordfreq (CC BY-SA 4.0 data)",
        },
        "license": "CC BY-SA 4.0",
        "stats": dict(stats),
    }
    (out / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    (out / "ATTRIBUTION.md").write_text(ATTRIBUTION, encoding="utf-8")

    OUT.mkdir(exist_ok=True)
    (OUT / "missing.txt").write_text(
        "\n".join(f"{rank.get(w, '-')}\t{w}" for w in missing), encoding="utf-8")

    cov = meta["covered_in_top"]
    print(f"entries: {len(entries)}  forms: {len(forms)}  size: {total_bytes / 1e6:.2f} MB in {len(sizes)} shards")
    print(f"coverage of top {args.top}: {cov} ({100 * cov / args.top:.1f}%)  missing list: {OUT / 'missing.txt'}")
    print("by source:", {k: v for k, v in stats.items() if k.startswith("source")}, " with IPA:", stats["with_ipa"])


ATTRIBUTION = """# Dictionary data attribution

This folder contains the VocabCatcher English–Vietnamese dictionary data. It is licensed under
**Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0)**:
https://creativecommons.org/licenses/by-sa/4.0/

It is built by `tools/dict-build/build.py` from:

- **Vietnamese Wiktionary** (https://vi.wiktionary.org), CC BY-SA 4.0 / GFDL, extracted by
  wiktextract / kaikki.org (https://kaikki.org/viwiktionary/). Most English–Vietnamese entries originate
  from the Free Vietnamese Dictionary Project (Hồ Ngọc Đức et al.), see
  https://vi.wiktionary.org/wiki/Wiktionary:Nguồn_gốc/FVDP
- **English Wiktionary** translation tables (https://en.wiktionary.org), CC BY-SA 4.0 / GFDL, via kaikki.org.
- **CMU Pronouncing Dictionary** (https://github.com/cmusphinx/cmudict), Copyright (C) 1993-2015
  Carnegie Mellon University, BSD-style licence. Converted from ARPAbet to IPA.
- **wordfreq** (https://github.com/rspeer/wordfreq) frequency ranks, data CC BY-SA 4.0.
- Hand-written entries in `tools/dict-build/overrides.json` (marked `"o": "ov"`).

Changes made: entries were filtered to frequent English words, glosses were cleaned, shortened and
deduplicated, inflected forms were mapped to headwords, and pronunciations were converted to IPA.
"""


if __name__ == "__main__":
    main()
