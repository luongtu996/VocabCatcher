#!/usr/bin/env python3
"""Tests for the dictionary build.

    python3 -I -m unittest discover -s tools/dict-build -p 'test_*.py'

Unit tests always run. Output checks run only when extension/dict has been built.
"""

import json
import sys
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import build  # noqa: E402
from common import lemma_candidates  # noqa: E402

DICT = HERE.parent.parent / "extension" / "dict"


class ArpabetToIpa(unittest.TestCase):
    def check(self, arpabet, ipa):
        self.assertEqual(build.arpabet_to_ipa(arpabet.split()), ipa)

    def test_single_syllable_has_no_stress_mark(self):
        self.check("R AH1 N", "rʌn")
        self.check("DH AH0", "ðə")

    def test_primary_stress_before_onset(self):
        self.check("R IH0 Z IH1 L Y AH0 N T", "rɪˈzɪljənt")
        self.check("K AH1 M F ER0 T AH0 B AH0 L", "ˈkʌmfɚtəbəl")

    def test_cluster_onset(self):
        # "extra": stress mark goes before the valid onset "str", not before "kstr"
        self.check("EH1 K S T R AH0", "ˈɛkstrə")
        self.check("AH0 B S T R AE1 K T", "əbˈstrækt")

    def test_secondary_stress(self):
        self.check("Y UW2 N AH0 V ER1 S AH0 T IY0", "ˌjunəˈvɝsəti")

    def test_unknown_phone_returns_none(self):
        self.assertIsNone(build.arpabet_to_ipa(["XX1"]))


class CleanGloss(unittest.TestCase):
    def test_strips_trailing_punctuation_and_spaces(self):
        self.assertEqual(build.clean_gloss("  Sách.  "), "Sách")

    def test_removes_literal_figurative_marker(self):
        self.assertEqual(build.clean_gloss("Không thể tránh được ((nghĩa đen) & (nghĩa bóng))."),
                         "Không thể tránh được")

    def test_repairs_cut_bracket(self):
        self.assertEqual(build.clean_gloss("Số nhiều) đồ dùng (đồ đạc quần áo... ), dụng cụ"),
                         "Đồ dùng (đồ đạc quần áo...), dụng cụ")

    def test_capitalises_first_letter(self):
        self.assertEqual(build.clean_gloss("ý kiến, quan điểm"), "Ý kiến, quan điểm")

    def test_long_gloss_is_cut_at_separator(self):
        g = build.clean_gloss("; ".join(["một nghĩa khá dài"] * 20))
        self.assertLessEqual(len(g), build.MAX_GLOSS_CHARS + 1)
        self.assertTrue(g.endswith("…"))

    def test_empty(self):
        self.assertEqual(build.clean_gloss(" . "), "")


class FormOf(unittest.TestCase):
    def test_inflection_glosses(self):
        self.assertEqual(build.form_of_target("động từ quá khứ của go."), "go")
        self.assertEqual(build.form_of_target("Số nhiều của medication"), "medication")
        self.assertEqual(build.form_of_target("Dạng phân từ hiện tại và danh động từ (gerund) của narrate."), "narrate")

    def test_normal_gloss_is_not_form_of(self):
        self.assertIsNone(build.form_of_target("Người của công chúng"))


class Lemma(unittest.TestCase):
    def test_rules(self):
        for form, lemma in [("running", "run"), ("making", "make"), ("studies", "study"), ("went", "go"),
                            ("bigger", "big"), ("rapidly", "rapid"), ("boxes", "box"), ("stole", "steal")]:
            self.assertIn(lemma, lemma_candidates(form), form)


@unittest.skipUnless((DICT / "meta.json").exists(), "dictionary not built")
class BuiltOutput(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.meta = json.loads((DICT / "meta.json").read_text(encoding="utf-8"))
        cls.entries = {}
        for name in cls.meta["shards"]:
            cls.entries.update(json.loads((DICT / f"{name}.json").read_text(encoding="utf-8")))
        cls.forms = json.loads((DICT / "forms.json").read_text(encoding="utf-8"))

    def test_counts_match_meta(self):
        self.assertEqual(len(self.entries), self.meta["entries"])
        self.assertEqual(len(self.forms), self.meta["forms"])

    def test_words_are_in_the_right_shard(self):
        for name in self.meta["shards"]:
            for w in json.loads((DICT / f"{name}.json").read_text(encoding="utf-8")):
                self.assertEqual(build.shard_of(w), name, w)

    def test_entry_schema(self):
        allowed_pos = set(build.POS_ABBR.values()) | {"other"}
        for w, e in self.entries.items():
            self.assertTrue(set(e) <= {"s", "r", "i", "o"}, w)
            self.assertTrue(1 <= len(e["s"]) <= build.MAX_POS, w)
            for pos, glosses in e["s"]:
                self.assertIn(pos, allowed_pos, w)
                self.assertTrue(1 <= len(glosses) <= build.MAX_GLOSSES_PER_POS, w)
                self.assertTrue(all(g and g == g.strip() for g in glosses), w)
            if "o" in e:
                self.assertIn(e["o"], {"en", "ov"}, w)

    def test_every_form_points_to_an_entry(self):
        for form, head in self.forms.items():
            self.assertIn(head, self.entries, f"{form} -> {head}")

    def test_core_words_present(self):
        for w in ["the", "which", "table", "new", "run", "resilient", "mitigate", "infrastructure",
                  "off", "yourself", "found", "podcast", "sustainability"]:
            self.assertIn(w, self.entries, w)

    def test_coverage_and_size_budget(self):
        self.assertGreaterEqual(self.meta["covered_in_top"] / self.meta["coverage_top"], 0.80)
        self.assertLess(self.meta["bytes"], 4_000_000)

    def test_attribution_present(self):
        self.assertIn("CC BY-SA 4.0", (DICT / "ATTRIBUTION.md").read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main()
