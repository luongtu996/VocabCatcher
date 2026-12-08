/* Rule-based lemmatiser. Mirrors tools/dict-build/common.py (lemma_candidates, IRREGULAR); tests check they agree. */
(function (root) {
  'use strict';

  // Generated from tools/dict-build/common.py IRREGULAR. Keep in sync (tests/unit/lemma.test.js checks).
  const IRREGULAR = Object.assign(Object.create(null), {
    am: "be", are: "be", arisen: "arise", arose: "arise", ate: "eat", beaten: "beat", became: "become",
    been: "be", began: "begin", begun: "begin", bent: "bend", best: "good", better: "good", bitten: "bite",
    blew: "blow", blown: "blow", bought: "buy", broke: "break", broken: "break", brought: "bring",
    built: "build", came: "come", caught: "catch", children: "child", chose: "choose", chosen: "choose",
    dealt: "deal", did: "do", does: "do", done: "do", drank: "drink", drawn: "draw", drew: "draw",
    driven: "drive", drove: "drive", dug: "dig", eaten: "eat", fallen: "fall", feet: "foot", fell: "fall",
    felt: "feel", fled: "flee", flew: "fly", flown: "fly", forgave: "forgive", forgiven: "forgive",
    forgot: "forget", forgotten: "forget", fought: "fight", found: "find", froze: "freeze", frozen: "freeze",
    gave: "give", given: "give", gone: "go", got: "get", gotten: "get", grew: "grow", grown: "grow",
    had: "have", has: "have", heard: "hear", held: "hold", hid: "hide", hidden: "hide", hung: "hang",
    is: "be", kept: "keep", knew: "know", known: "know", laid: "lay", lay: "lie", led: "lead", left: "leave",
    lent: "lend", lost: "lose", made: "make", meant: "mean", men: "man", met: "meet", mice: "mouse",
    mistaken: "mistake", overcame: "overcome", paid: "pay", people: "person", ran: "run", rang: "ring",
    ridden: "ride", risen: "rise", rode: "ride", rose: "rise", rung: "ring", said: "say", sang: "sing",
    sank: "sink", sat: "sit", saw: "see", seen: "see", sent: "send", shaken: "shake", shook: "shake",
    shot: "shoot", shown: "show", slept: "sleep", sold: "sell", sought: "seek", spent: "spend",
    spoke: "speak", spoken: "speak", spun: "spin", stole: "steal", stolen: "steal", stood: "stand",
    struck: "strike", sung: "sing", sunk: "sink", swam: "swim", swore: "swear", sworn: "swear", swum: "swim",
    taken: "take", taught: "teach", teeth: "tooth", these: "this", those: "that", thought: "think",
    threw: "throw", thrown: "throw", told: "tell", took: "take", tore: "tear", torn: "tear",
    understood: "understand", undertaken: "undertake", undertook: "undertake", was: "be", went: "go",
    were: "be", withdrawn: "withdraw", withdrew: "withdraw", woke: "wake", woken: "wake", women: "woman",
    won: "win", wore: "wear", worn: "wear", worse: "bad", worst: "bad", written: "write", wrote: "write",
  });

  // Contractions: keep the meaningful part ("don't" -> "do", "it's" -> "it", "children's" -> "children").
  const NT_SPECIAL = Object.assign(Object.create(null), { "won't": 'will', "can't": 'can', "shan't": 'shall', "ain't": 'be' });

  /** Lowercase, unify apostrophes and strip contractions / possessives. */
  function normalize(word) {
    let w = String(word || '').trim().toLowerCase().replace(/[’‘`]/g, "'");
    if (NT_SPECIAL[w]) return NT_SPECIAL[w];
    w = w.replace(/n't$/, '').replace(/'(s|re|ve|ll|d|m)$/, '').replace(/s'$/, 's').replace(/^'+|'+$/g, '');
    return w;
  }

  /** Candidate lemmas for an inflected form, most likely first. Same order as the Python version. */
  function candidates(w) {
    const out = [];
    const n = w.length;
    if (IRREGULAR[w]) out.push(IRREGULAR[w]);
    if (w.endsWith('ies') && n > 4) out.push(w.slice(0, -3) + 'y');
    if (w.endsWith('ied') && n > 4) out.push(w.slice(0, -3) + 'y');
    if (w.endsWith('es') && n > 3) out.push(w.slice(0, -2));
    if (w.endsWith('s') && !w.endsWith('ss') && n > 3) out.push(w.slice(0, -1));
    for (const suf of ['ing', 'ed']) {
      if (w.endsWith(suf) && n > suf.length + 2) {
        const stem = w.slice(0, -suf.length);
        out.push(stem, stem + 'e');
        if (stem.length > 2 && stem[stem.length - 1] === stem[stem.length - 2]) out.push(stem.slice(0, -1));
      }
    }
    for (const suf of ['er', 'est']) {
      if (w.endsWith(suf) && n > suf.length + 2) {
        const stem = w.slice(0, -suf.length);
        out.push(stem, stem + 'e');
        if (stem.endsWith('i')) out.push(stem.slice(0, -1) + 'y');
        if (stem.length > 2 && stem[stem.length - 1] === stem[stem.length - 2]) out.push(stem.slice(0, -1));
      }
    }
    if (w.endsWith('ly') && n > 4) out.push(w.slice(0, -2));
    return out;
  }

  const api = { normalize, candidates, IRREGULAR };
  root.VC = root.VC || {};
  root.VC.lemma = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
