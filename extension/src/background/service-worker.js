/* Background service worker: dictionary lookups, saving, review state and the native bridge. */
'use strict';

importScripts('../lib/lemma.js', '../lib/dict.js', '../lib/fsrs.js', '../lib/store.js', '../lib/native.js', '../lib/ext.js');

const { api } = VC.ext;
const dictionary = VC.dict.createDictionary(async (name) => {
  const res = await fetch(api.runtime.getURL(`dict/${name}.json`));
  if (!res.ok) throw new Error(`dict ${name}: HTTP ${res.status}`);
  return res.json();
});
const store = VC.store.createStore(api.storage.local);
const native = VC.native;
const MAX_PASSAGE_WORDS = 600; // word occurrences looked up per passage selection

const hostOf = (url) => {
  try { return new URL(url).hostname; } catch (_) { return ''; }
};

/** Lemmas the app reported as saved (Safari), plus words saved locally. */
async function savedSet() {
  const { nativeState } = await api.storage.local.get(['nativeState']);
  return new Set([...(await store.savedLemmas()), ...((nativeState && nativeState.savedLemmas) || [])]);
}

/** Resend messages the app has not acknowledged yet. */
async function flushPending() {
  if (!native.isAvailable()) return 0;
  const pending = await store.takePending();
  let left = 0;
  for (const m of pending) {
    const res = await native.send(m.type, m.payload);
    if (!res.ok && !['limit', 'bad-request'].includes(res.error)) {
      await store.addPending(m);
      left += 1;
    }
  }
  return left;
}

async function refreshNativeState() {
  if (!native.isAvailable()) return null;
  const res = await native.send('GET_STATE', {});
  if (res.ok) await api.storage.local.set({ nativeState: Object.assign({ at: Date.now() }, res) });
  return res.ok ? res : null;
}

/** Tell the app the extension is alive (onboarding shows "extension is on"). Once per worker lifetime. */
let pinged = false;
function pingOnce() {
  if (pinged || !native.isAvailable()) return;
  pinged = true;
  native.send('PING', {});
}

const handlers = {
  async LOOKUP(msg, sender) {
    pingOnce();
    const settings = await store.getSettings();
    const host = hostOf((sender.tab && sender.tab.url) || msg.url || '');
    if (host && settings.disabledHosts.includes(host)) return { ok: true, disabled: true };
    const result = await dictionary.lookup(msg.word);
    const set = result ? await savedSet() : new Set();
    return {
      ok: true,
      result,
      saved: !!result && set.has(result.headword),
      savedAlt: !!(result && result.alt) && set.has(result.alt.headword),
    };
  },

  /**
   * Look up every word of a selected passage. `words` is [{w, i}] (surface and offset in the selection).
   * Returns one item per distinct headword, in order of first appearance, with a short gloss and its rank.
   */
  async LOOKUP_MANY(msg, sender) {
    pingOnce();
    const settings = await store.getSettings();
    const host = hostOf((sender.tab && sender.tab.url) || msg.url || '');
    if (host && settings.disabledHosts.includes(host)) return { ok: true, disabled: true };
    const words = Array.isArray(msg.words) ? msg.words.slice(0, MAX_PASSAGE_WORDS) : [];
    const set = await savedSet();
    const seenSurface = new Set();
    const byHead = new Map();
    let missing = 0;
    for (const { w, i } of words) {
      const key = String(w).toLowerCase();
      if (seenSurface.has(key)) continue;
      seenSurface.add(key);
      const r = await dictionary.lookup(String(w));
      if (!r) { missing += 1; continue; }
      // Same headword as the single-word bubble ("news" stays news); the detail view offers the base form.
      const head = r;
      if (byHead.has(head.headword)) continue;
      const first = (head.entry.s && head.entry.s[0]) || [null, []];
      byHead.set(head.headword, {
        surface: String(w), index: Number(i) || 0, headword: head.headword,
        rank: typeof head.entry.r === 'number' ? head.entry.r : null,
        pos: first[0], gloss: first[1][0] || '', saved: set.has(head.headword),
      });
    }
    return { ok: true, items: [...byHead.values()], missing };
  },

  async SAVE(msg, sender) {
    const headword = String(msg.headword || '').toLowerCase();
    if (!headword) return { ok: false, error: 'bad-request' };
    const entry = await dictionary.entry(headword);
    const sum = VC.dict.summarize(entry);
    const tab = sender.tab || {};
    const payload = {
      lemma: headword, surface: String(msg.surface || headword), ipa: sum.ipa, pos: sum.pos,
      meanings: sum.meanings, sentence: msg.sentence || null, url: tab.url || msg.url || null,
      title: tab.title || msg.title || null,
    };
    const now = Date.now();
    if (!native.isAvailable()) {
      const r = await store.saveWord(payload, now);
      return { ok: true, isNew: r.isNew, synced: false, hasApp: false };
    }
    await flushPending();
    const res = await native.send('SAVE_WORD', payload);
    if (!res.ok && (res.error === 'limit' || res.error === 'bad-request')) return res;
    await store.saveWord(payload, now); // local cache, so the bubble knows it is saved
    if (!res.ok) {
      await store.addPending({ type: 'SAVE_WORD', payload });
      return { ok: true, isNew: true, synced: false, hasApp: true };
    }
    refreshNativeState();
    return { ok: true, isNew: res.isNew, synced: true, hasApp: true };
  },

  async DELETE(msg) {
    const lemma = String(msg.lemma || '');
    await store.deleteWord(lemma);
    if (native.isAvailable()) {
      const res = await native.send('DELETE_WORD', { lemma });
      if (!res.ok) await store.addPending({ type: 'DELETE_WORD', payload: { lemma } });
      await refreshNativeState();
    }
    return { ok: true };
  },

  async STATE() {
    pingOnce();
    const now = Date.now();
    const pendingLeft = await flushPending();
    const nativeState = await refreshNativeState();
    const local = await store.stats(now);
    const settings = await store.getSettings();
    return {
      ok: true,
      hasApp: native.isAvailable(),
      stats: nativeState
        ? { total: nativeState.total, dueCount: nativeState.dueCount, savedToday: nativeState.savedToday, streak: null }
        : local,
      pending: pendingLeft,
      settings,
    };
  },

  async GET_SETTINGS() {
    return { ok: true, settings: await store.getSettings() };
  },

  async SET_SETTINGS(msg) {
    return { ok: true, settings: await store.updateSettings(msg.patch || {}) };
  },

  async SET_HOST_ENABLED(msg) {
    const host = String(msg.host || '');
    if (!host) return { ok: false, error: 'bad-request' };
    const s = await store.getSettings();
    const set = new Set(s.disabledHosts);
    if (msg.enabled) set.delete(host); else set.add(host);
    return { ok: true, settings: await store.updateSettings({ disabledHosts: [...set] }) };
  },

  // ---- used by the extension's own review and word-list pages (Chrome / desktop) ----

  async QUEUE() {
    const now = Date.now();
    const lemmas = await store.reviewQueue(now);
    const words = await Promise.all(lemmas.map((l) => store.getWord(l)));
    return { ok: true, words: words.filter(Boolean).map((w) => Object.assign({}, w, { preview: VC.fsrs.preview(w.card, now) })) };
  },

  async ANSWER(msg) {
    const w = await store.answer(String(msg.lemma), Number(msg.rating), Date.now());
    return { ok: true, word: w };
  },

  async WORDS() {
    return { ok: true, words: await store.listWords(), now: Date.now() };
  },

  async UPDATE_WORD(msg) {
    const w = await store.updateWord(String(msg.lemma), msg.patch || {});
    return w ? { ok: true, word: w } : { ok: false, error: 'not-found' };
  },

  async EXPORT_CSV() {
    return { ok: true, csv: await store.exportCsv() };
  },
};

api.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  const handler = msg && Object.prototype.hasOwnProperty.call(handlers, msg.type) ? handlers[msg.type] : null;
  if (!handler) return false;
  handler(msg, sender || {}).then(sendResponse, (err) => {
    console.error('[VocabCatcher]', msg.type, err);
    sendResponse({ ok: false, error: String((err && err.message) || err) });
  });
  return true; // keep the channel open for the async response (Chrome)
});

api.runtime.onInstalled && api.runtime.onInstalled.addListener(pingOnce);
api.runtime.onStartup && api.runtime.onStartup.addListener(pingOnce);
