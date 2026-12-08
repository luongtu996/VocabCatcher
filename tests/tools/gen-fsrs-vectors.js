#!/usr/bin/env node
/* Generate tests/fixtures/fsrs-vectors.json from extension/src/lib/fsrs.js.
 * The Swift implementation must reproduce every step. Re-run after changing the algorithm:
 *   node tests/tools/gen-fsrs-vectors.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const fsrs = require('../../extension/src/lib/fsrs.js');

const T0 = Date.UTC(2026, 0, 1, 8, 0, 0);
const { MINUTE, DAY } = fsrs;

// Each scenario: list of [ratings, gap after which the next review happens].
// gap "due" means "review exactly when due", a number means that many days after the previous review.
const scenarios = {
  easy_first: [4, 4, 4],
  good_path: [3, 3, 3, 3, 3],
  hard_path: [2, 2, 3, 2, 3],
  again_new: [1, 1, 3, 3],
  lapse_in_review: [3, 3, 3, 1, 3, 3],
  mixed: [3, 4, 2, 1, 2, 3, 4, 3],
  late_reviews: { ratings: [3, 3, 3, 3], gaps: [0, 5, 40, 200] },
  early_reviews: { ratings: [3, 3, 3, 3], gaps: [0, 0, 1, 1] },
};

const out = { generatedFrom: 'extension/src/lib/fsrs.js', t0: T0, scenarios: {} };
for (const [name, spec] of Object.entries(scenarios)) {
  const ratings = Array.isArray(spec) ? spec : spec.ratings;
  const gaps = Array.isArray(spec) ? null : spec.gaps;
  let card = fsrs.newCard(T0);
  let now = T0;
  const steps = [];
  ratings.forEach((r, i) => {
    if (i > 0) now = gaps ? now + gaps[i] * DAY + 5 * MINUTE : card.due;
    const res = fsrs.review(card, r, now);
    steps.push({ now, rating: r, card: res.card, log: res.log, preview: fsrs.preview(res.card, now + DAY) });
    card = res.card;
  });
  out.scenarios[name] = steps;
}
const file = path.join(__dirname, '..', 'fixtures', 'fsrs-vectors.json');
fs.writeFileSync(file, JSON.stringify(out, null, 1) + '\n');
console.log('wrote', file, Object.keys(out.scenarios).length, 'scenarios');
