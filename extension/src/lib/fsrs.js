/*
 * Spaced-repetition scheduler based on FSRS-4.5 (https://github.com/open-spaced-repetition).
 * Mirrored in Swift (ios/Shared/FSRS.swift). Both are checked against tests/fixtures/fsrs-vectors.json.
 *
 * Times are milliseconds since the epoch. Ratings: 1 Again, 2 Hard, 3 Good, 4 Easy.
 * States: 0 New, 1 Learning, 2 Review, 3 Relearning.
 */
(function (root) {
  'use strict';

  const W = [0.4872, 1.4003, 3.7145, 13.8206, 5.1618, 1.2298, 0.8975, 0.031, 1.6474, 0.1367, 1.0461,
    2.1072, 0.0793, 0.3246, 1.587, 0.2272, 2.8755];
  const DECAY = -0.5;
  const FACTOR = 19 / 81; // 0.9 ** (1 / DECAY) - 1
  const MINUTE = 60 * 1000;
  const DAY = 24 * 60 * MINUTE;

  const Rating = Object.freeze({ Again: 1, Hard: 2, Good: 3, Easy: 4 });
  const State = Object.freeze({ New: 0, Learning: 1, Review: 2, Relearning: 3 });

  const DEFAULTS = Object.freeze({ requestRetention: 0.9, maximumInterval: 36500 });

  const clamp = (x, lo, hi) => Math.min(Math.max(x, lo), hi);
  const round8 = (x) => Math.round(x * 1e8) / 1e8; // keep JS and Swift results byte-identical in fixtures

  function newCard(now) {
    return { due: now, stability: 0, difficulty: 0, elapsedDays: 0, scheduledDays: 0, reps: 0, lapses: 0,
      state: State.New, lastReview: null };
  }

  const initStability = (r) => Math.max(W[r - 1], 0.1);
  const initDifficulty = (r) => clamp(W[4] - (r - 3) * W[5], 1, 10);
  const retrievability = (elapsedDays, s) => Math.pow(1 + FACTOR * elapsedDays / s, DECAY);

  function nextDifficulty(d, r) {
    const next = d - W[6] * (r - 3);
    return clamp(W[7] * initDifficulty(Rating.Good) + (1 - W[7]) * next, 1, 10);
  }

  function nextRecallStability(d, s, ret, r) {
    const hard = r === Rating.Hard ? W[15] : 1;
    const easy = r === Rating.Easy ? W[16] : 1;
    return s * (1 + Math.exp(W[8]) * (11 - d) * Math.pow(s, -W[9]) * (Math.exp((1 - ret) * W[10]) - 1) * hard * easy);
  }

  function nextForgetStability(d, s, ret) {
    return W[11] * Math.pow(d, -W[12]) * (Math.pow(s + 1, W[13]) - 1) * Math.exp((1 - ret) * W[14]);
  }

  function intervalDays(s, opts) {
    const ivl = (s / FACTOR) * (Math.pow(opts.requestRetention, 1 / DECAY) - 1);
    return clamp(Math.round(ivl), 1, opts.maximumInterval);
  }

  /**
   * Apply one review. Pure: returns a new card and a log entry.
   * @returns {{card: object, log: {rating, state, reviewedAt, elapsedDays, scheduledDays}}}
   */
  function review(card, rating, now, options) {
    if (![1, 2, 3, 4].includes(rating)) throw new RangeError('rating must be 1..4');
    const opts = Object.assign({}, DEFAULTS, options);
    const c = Object.assign({}, card);
    const prevState = c.state;
    const elapsed = c.lastReview == null ? 0 : Math.max(0, Math.floor((now - c.lastReview) / DAY));
    c.elapsedDays = elapsed;
    c.lastReview = now;
    c.reps += 1;

    const inMinutes = (m) => { c.scheduledDays = 0; c.due = now + m * MINUTE; };
    const inDays = (d) => { c.scheduledDays = d; c.due = now + d * DAY; };

    if (c.state === State.New) {
      c.difficulty = initDifficulty(rating);
      c.stability = initStability(rating);
      if (rating === Rating.Easy) {
        c.state = State.Review;
        inDays(intervalDays(c.stability, opts));
      } else {
        c.state = State.Learning;
        inMinutes(rating === Rating.Again ? 1 : rating === Rating.Hard ? 5 : 10);
      }
    } else if (c.state === State.Learning || c.state === State.Relearning) {
      c.difficulty = nextDifficulty(c.difficulty, rating);
      if (rating === Rating.Again) inMinutes(5);
      else if (rating === Rating.Hard) inMinutes(10);
      else {
        const good = intervalDays(c.stability, opts);
        c.state = State.Review;
        inDays(rating === Rating.Good ? good : Math.max(good + 1, intervalDays(c.stability * W[16], opts)));
      }
    } else {
      const d = c.difficulty;
      const s = c.stability;
      const ret = retrievability(elapsed, s);
      c.difficulty = nextDifficulty(d, rating);
      if (rating === Rating.Again) {
        c.lapses += 1;
        c.stability = nextForgetStability(d, s, ret);
        c.state = State.Relearning;
        inMinutes(5);
      } else {
        const sHard = nextRecallStability(d, s, ret, Rating.Hard);
        const sGood = nextRecallStability(d, s, ret, Rating.Good);
        const sEasy = nextRecallStability(d, s, ret, Rating.Easy);
        let hard = intervalDays(sHard, opts);
        let good = intervalDays(sGood, opts);
        let easy = intervalDays(sEasy, opts);
        hard = Math.min(hard, good);
        good = Math.max(good, hard + 1);
        easy = Math.max(easy, good + 1);
        c.stability = rating === Rating.Hard ? sHard : rating === Rating.Good ? sGood : sEasy;
        inDays(rating === Rating.Hard ? hard : rating === Rating.Good ? good : easy);
      }
    }
    c.stability = round8(c.stability);
    c.difficulty = round8(c.difficulty);
    return {
      card: c,
      log: { rating, state: prevState, reviewedAt: now, elapsedDays: elapsed, scheduledDays: c.scheduledDays },
    };
  }

  /** Time until due for each rating, in ms: {1: ms, 2: ms, 3: ms, 4: ms}. */
  function preview(card, now, options) {
    const out = {};
    for (const r of [1, 2, 3, 4]) out[r] = review(card, r, now, options).card.due - now;
    return out;
  }

  /** Short human label for an interval: "1 phút", "10 phút", "3 ngày", "2 tháng", "1,5 năm". */
  function formatInterval(ms, lang) {
    const vi = (lang || 'vi').startsWith('vi');
    const unit = vi
      ? { m: 'phút', h: 'giờ', d: 'ngày', mo: 'tháng', y: 'năm' }
      : { m: 'min', h: 'h', d: 'd', mo: 'mo', y: 'y' };
    const fmt = (x) => {
      const s = x >= 10 || Number.isInteger(x) ? String(Math.round(x)) : x.toFixed(1);
      return vi ? s.replace('.', ',') : s;
    };
    const sep = vi ? ' ' : '';
    if (ms < 60 * MINUTE) return fmt(Math.max(1, Math.round(ms / MINUTE))) + sep + unit.m;
    if (ms < DAY) return fmt(Math.round(ms / (60 * MINUTE))) + sep + unit.h;
    const days = ms / DAY;
    if (days < 30) return fmt(Math.round(days)) + sep + unit.d;
    if (days < 365) return fmt(Math.round((days / 30) * 10) / 10) + sep + unit.mo;
    return fmt(Math.round((days / 365) * 10) / 10) + sep + unit.y;
  }

  const api = { newCard, review, preview, formatInterval, retrievability, Rating, State, W, DAY, MINUTE };
  root.VC = root.VC || {};
  root.VC.fsrs = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
