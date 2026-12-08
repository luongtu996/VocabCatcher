/* Offline dictionary lookup over the shards in extension/dict (built by tools/dict-build/build.py). */
(function (root) {
  'use strict';

  const lemma = root.VC && root.VC.lemma ? root.VC.lemma : require('./lemma.js');

  const POS_VI = {
    n: 'danh từ', v: 'động từ', adj: 'tính từ', adv: 'trạng từ', prep: 'giới từ', conj: 'liên từ',
    pron: 'đại từ', intj: 'thán từ', det: 'hạn định từ', num: 'số từ', abbr: 'viết tắt', phr: 'cụm từ',
    contr: 'dạng rút gọn', prefix: 'tiền tố', suffix: 'hậu tố', name: 'tên riêng', other: '',
  };

  const has = (obj, k) => Object.prototype.hasOwnProperty.call(obj, k);

  function shardOf(word) {
    const c = word[0];
    return c >= 'a' && c <= 'z' ? c : '_';
  }

  /**
   * @param {(name: string) => Promise<object>} load  loads "a" | ... | "z" | "_" | "forms" | "meta"
   */
  function createDictionary(load) {
    const cache = new Map(); // name -> Promise<object>

    function shard(name) {
      if (!cache.has(name)) {
        const p = load(name).catch((err) => {
          cache.delete(name); // allow a retry after a failed load
          throw err;
        });
        cache.set(name, p);
      }
      return cache.get(name);
    }

    async function entry(word) {
      if (!word) return null;
      const data = await shard(shardOf(word));
      return has(data, word) ? data[word] : null;
    }

    async function forms() {
      return shard('forms');
    }

    /** The headword `w` is an inflection of (via forms.json or suffix rules), excluding `w` itself. */
    async function baseOf(w) {
      const fm = await forms();
      const tryHead = async (h) => {
        if (!h || h === w) return null;
        const e = await entry(h);
        return e ? { headword: h, entry: e } : null;
      };
      if (has(fm, w)) {
        const r = await tryHead(fm[w]);
        if (r) return r;
      }
      for (const c of lemma.candidates(w)) {
        const r = (await tryHead(c)) || (has(fm, c) ? await tryHead(fm[c]) : null);
        if (r) return r;
      }
      return null;
    }

    /**
     * Look up a word as it appears on the page.
     * @returns {Promise<null | {headword, surface, entry, alt?: {headword, entry}}>}
     *   `alt` is set when the word has its own entry but is also a form of another headword
     *   ("running" -> run, "found" -> find), so the bubble can offer both.
     */
    async function lookup(surface) {
      const w = lemma.normalize(surface);
      if (!/^[a-z][a-z'-]*$/.test(w)) return null;
      const found = (head, e) => ({ headword: head, surface: String(surface), entry: e });

      const own = await entry(w);
      const base = await baseOf(w);
      if (own) return base ? Object.assign(found(w, own), { alt: base }) : found(w, own);
      if (base) return found(base.headword, base.entry);
      if (w.includes('-')) {
        const joined = w.replace(/-/g, '');
        const e = await entry(joined);
        if (e) return found(joined, e);
      }
      return null;
    }

    return { lookup, entry, clear: () => cache.clear() };
  }

  /** Flatten an entry into the fields stored with a saved word. */
  function summarize(entry) {
    const groups = (entry && entry.s) || [];
    return {
      ipa: (entry && entry.i) || null,
      pos: groups.length ? groups[0][0] : null,
      meanings: groups.flatMap(([pos, glosses]) => glosses.map((g) => ({ pos, text: g }))).slice(0, 6),
    };
  }

  const api = { createDictionary, summarize, shardOf, POS_VI };
  root.VC = root.VC || {};
  root.VC.dict = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
