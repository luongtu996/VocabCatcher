/*
 * Saved words, review state and settings on top of a chrome.storage.local-like adapter.
 *
 * On Chrome this is the source of truth. On Safari/iOS the app's SwiftData store is the source of truth and
 * this is a cache plus an outbox (`pending`) for messages the native side has not acknowledged yet.
 */
(function (root) {
  'use strict';

  const fsrs = root.VC && root.VC.fsrs ? root.VC.fsrs : require('./fsrs.js');

  const MAX_CONTEXTS = 5;
  const MAX_LOGS = 5000;
  const MAX_PENDING = 500;
  const DEFAULT_SETTINGS = Object.freeze({
    trigger: 'selection', // 'selection' | 'dblclick'
    disabledHosts: [],
    voice: 'en-US',
    newPerDay: 10,
    showIpa: true,
  });

  /** Local calendar day "YYYY-MM-DD". */
  function dayKey(ms) {
    const d = new Date(ms);
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }

  function createStore(storage) {
    let chain = Promise.resolve();
    /** Serialise read-modify-write cycles so concurrent messages cannot lose updates. */
    function locked(fn) {
      const run = chain.then(fn, fn);
      chain = run.catch(() => {});
      return run;
    }

    async function read() {
      const d = await storage.get(['words', 'logs', 'settings', 'meta', 'pending']);
      return {
        words: d.words || {},
        logs: d.logs || [],
        settings: Object.assign({}, DEFAULT_SETTINGS, d.settings || {}),
        meta: Object.assign({ newIntroduced: { day: '', count: 0 }, reviewDays: [] }, d.meta || {}),
        pending: d.pending || [],
      };
    }

    const has = (obj, k) => Object.prototype.hasOwnProperty.call(obj, k);

    function saveWord(input, now) {
      return locked(async () => {
        const s = await read();
        const lemma = String(input.lemma || '').toLowerCase();
        if (!lemma) throw new Error('lemma required');
        const isNew = !has(s.words, lemma);
        const w = isNew
          ? { lemma, surfaceForms: [], ipa: input.ipa || null, pos: input.pos || null, meanings: input.meanings || [],
            userNote: null, createdAt: now, contexts: [], card: fsrs.newCard(now) }
          : s.words[lemma];
        const surface = String(input.surface || lemma).toLowerCase();
        if (surface !== lemma && !w.surfaceForms.includes(surface)) w.surfaceForms.push(surface);
        if (input.sentence && !w.contexts.some((c) => c.sentence === input.sentence)) {
          w.contexts.unshift({ sentence: input.sentence, url: input.url || null, title: input.title || null, capturedAt: now });
          w.contexts = w.contexts.slice(0, MAX_CONTEXTS);
        }
        if (!w.meanings.length && input.meanings) w.meanings = input.meanings;
        s.words[lemma] = w;
        await storage.set({ words: s.words });
        return { isNew, word: w };
      });
    }

    function deleteWord(lemma) {
      return locked(async () => {
        const s = await read();
        if (!has(s.words, lemma)) return false;
        delete s.words[lemma];
        await storage.set({ words: s.words });
        return true;
      });
    }

    function updateWord(lemma, patch) {
      return locked(async () => {
        const s = await read();
        if (!has(s.words, lemma)) return null;
        const allowed = ['meanings', 'userNote', 'ipa'];
        for (const k of allowed) if (has(patch, k)) s.words[lemma][k] = patch[k];
        await storage.set({ words: s.words });
        return s.words[lemma];
      });
    }

    async function getWord(lemma) {
      const s = await read();
      return has(s.words, lemma) ? s.words[lemma] : null;
    }

    async function listWords() {
      const s = await read();
      return Object.values(s.words).sort((a, b) => b.createdAt - a.createdAt);
    }

    async function savedLemmas() {
      return Object.keys((await read()).words);
    }

    function newLeftToday(s, now) {
      const intro = s.meta.newIntroduced.day === dayKey(now) ? s.meta.newIntroduced.count : 0;
      return Math.max(0, s.settings.newPerDay - intro);
    }

    /** Lemmas to review now: due learning/review cards first (oldest due first), then today's new cards. */
    async function reviewQueue(now) {
      const s = await read();
      const all = Object.values(s.words);
      const due = all.filter((w) => w.card.state !== fsrs.State.New && w.card.due <= now)
        .sort((a, b) => a.card.due - b.card.due);
      const fresh = all.filter((w) => w.card.state === fsrs.State.New)
        .sort((a, b) => a.createdAt - b.createdAt)
        .slice(0, newLeftToday(s, now));
      return due.concat(fresh).map((w) => w.lemma);
    }

    function answer(lemma, rating, now) {
      return locked(async () => {
        const s = await read();
        if (!has(s.words, lemma)) throw new Error(`unknown word: ${lemma}`);
        const w = s.words[lemma];
        const wasNew = w.card.state === fsrs.State.New;
        const { card, log } = fsrs.review(w.card, rating, now);
        w.card = card;
        s.logs.push(Object.assign({ lemma }, log));
        if (s.logs.length > MAX_LOGS) s.logs = s.logs.slice(-MAX_LOGS);
        const today = dayKey(now);
        if (wasNew) {
          const n = s.meta.newIntroduced;
          s.meta.newIntroduced = { day: today, count: (n.day === today ? n.count : 0) + 1 };
        }
        if (!s.meta.reviewDays.includes(today)) s.meta.reviewDays = s.meta.reviewDays.concat(today).slice(-400);
        await storage.set({ words: s.words, logs: s.logs, meta: s.meta });
        return w;
      });
    }

    /** Consecutive days with at least one review, counting today or (if nothing yet today) yesterday. */
    function streakOf(days, now) {
      const set = new Set(days);
      let t = now;
      if (!set.has(dayKey(t))) t -= fsrs.DAY;
      let n = 0;
      while (set.has(dayKey(t))) {
        n += 1;
        t -= fsrs.DAY;
      }
      return n;
    }

    async function stats(now) {
      const s = await read();
      const all = Object.values(s.words);
      const today = dayKey(now);
      const dueLearned = all.filter((w) => w.card.state !== fsrs.State.New && w.card.due <= now).length;
      const newAvail = Math.min(all.filter((w) => w.card.state === fsrs.State.New).length, newLeftToday(s, now));
      return {
        total: all.length,
        dueCount: dueLearned + newAvail,
        savedToday: all.filter((w) => dayKey(w.createdAt) === today).length,
        reviewedToday: s.logs.filter((l) => dayKey(l.reviewedAt) === today).length,
        streak: streakOf(s.meta.reviewDays, now),
      };
    }

    async function getSettings() {
      return (await read()).settings;
    }

    function updateSettings(patch) {
      return locked(async () => {
        const s = await read();
        const next = Object.assign({}, s.settings);
        for (const k of Object.keys(DEFAULT_SETTINGS)) if (has(patch, k)) next[k] = patch[k];
        await storage.set({ settings: next });
        return next;
      });
    }

    function addPending(message) {
      return locked(async () => {
        const s = await read();
        s.pending.push(message);
        await storage.set({ pending: s.pending.slice(-MAX_PENDING) });
      });
    }

    /** Remove and return all pending messages. Callers re-add the ones that still fail. */
    function takePending() {
      return locked(async () => {
        const s = await read();
        await storage.set({ pending: [] });
        return s.pending;
      });
    }

    async function exportCsv() {
      const q = (v) => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`;
      const rows = [['word', 'ipa', 'meaning', 'context', 'source', 'saved_at']];
      for (const w of await listWords()) {
        const c = w.contexts[0] || {};
        rows.push([w.lemma, w.ipa, w.meanings.map((m) => m.text).join('; '), c.sentence, c.url,
          new Date(w.createdAt).toISOString()]);
      }
      return rows.map((r) => r.map(q).join(',')).join('\n');
    }

    return { saveWord, deleteWord, updateWord, getWord, listWords, savedLemmas, reviewQueue, answer, stats,
      getSettings, updateSettings, addPending, takePending, exportCsv };
  }

  /** In-memory adapter with the chrome.storage.local promise API (tests, fallback). */
  function memoryStorage(initial) {
    let data = JSON.parse(JSON.stringify(initial || {}));
    return {
      async get(keys) {
        const out = {};
        for (const k of keys) if (k in data) out[k] = JSON.parse(JSON.stringify(data[k]));
        return out;
      },
      async set(obj) {
        data = Object.assign(data, JSON.parse(JSON.stringify(obj)));
      },
      dump: () => data,
    };
  }

  const api = { createStore, memoryStorage, dayKey, DEFAULT_SETTINGS, MAX_CONTEXTS };
  root.VC = root.VC || {};
  root.VC.store = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
