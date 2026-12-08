# Dictionary data attribution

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
