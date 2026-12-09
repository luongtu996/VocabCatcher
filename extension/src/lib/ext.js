/* Small cross-browser helpers: the extension API object, i18n and messaging to the service worker. */
(function (root) {
  'use strict';

  /** `browser` on Safari/Firefox (promise API), `chrome` on Chromium (promise API in MV3). */
  const api = (typeof browser !== 'undefined' && browser.runtime) ? browser
    : (typeof chrome !== 'undefined' && chrome.runtime) ? chrome : null;

  function t(key, sub) {
    try {
      const subs = sub == null ? undefined : Array.isArray(sub) ? sub.map(String) : String(sub);
      const s = api && api.i18n.getMessage(key, subs);
      if (s) return s;
    } catch (_) { /* context invalidated after an extension reload */ }
    return key;
  }

  /** Send a message to the service worker. Resolves to the response or {ok: false, error}. */
  async function ask(type, payload) {
    try {
      const res = await api.runtime.sendMessage(Object.assign({ type }, payload || {}));
      return res || { ok: false, error: 'no-response' };
    } catch (err) {
      return { ok: false, error: String((err && err.message) || err) };
    }
  }

  /** Fill [data-i18n] text and [data-i18n-title] titles in a document or element. */
  function localize(el) {
    for (const n of el.querySelectorAll('[data-i18n]')) n.textContent = t(n.dataset.i18n);
    for (const n of el.querySelectorAll('[data-i18n-title]')) n.title = t(n.dataset.i18nTitle);
    for (const n of el.querySelectorAll('[data-i18n-placeholder]')) n.placeholder = t(n.dataset.i18nPlaceholder);
  }

  const uiLang = () => (api && api.i18n.getUILanguage ? api.i18n.getUILanguage() : 'vi');

  const POS = {
    vi: { n: 'danh từ', v: 'động từ', adj: 'tính từ', adv: 'trạng từ', prep: 'giới từ', conj: 'liên từ',
      pron: 'đại từ', intj: 'thán từ', det: 'hạn định từ', num: 'số từ', abbr: 'viết tắt', phr: 'cụm từ',
      contr: 'rút gọn', prefix: 'tiền tố', suffix: 'hậu tố', name: 'tên riêng', other: '' },
    en: { n: 'noun', v: 'verb', adj: 'adjective', adv: 'adverb', prep: 'preposition', conj: 'conjunction',
      pron: 'pronoun', intj: 'interjection', det: 'determiner', num: 'number', abbr: 'abbreviation', phr: 'phrase',
      contr: 'contraction', prefix: 'prefix', suffix: 'suffix', name: 'name', other: '' },
  };
  /** Human label for a part-of-speech code in the UI language ("adj" -> "tính từ"). */
  function posLabel(pos) {
    const table = String(uiLang() || '').startsWith('vi') ? POS.vi : POS.en;
    return pos && Object.prototype.hasOwnProperty.call(table, pos) ? table[pos] : (pos || '');
  }

  const out = { api, t, ask, localize, uiLang, posLabel };
  root.VC = root.VC || {};
  root.VC.ext = out;
  if (typeof module === 'object' && module.exports) module.exports = out;
})(typeof globalThis !== 'undefined' ? globalThis : this);
