/*
 * Bridge to the iOS app (SafariWebExtensionHandler). Protocol: docs/protocol.md.
 * On browsers without a native host (Chrome during development) every call resolves to
 * {ok: false, error: 'unavailable'} and the extension keeps working from local storage.
 */
(function (root) {
  'use strict';

  const VERSION = 1;
  const TIMEOUT_MS = 4000;

  function runtime() {
    if (typeof browser !== 'undefined' && browser.runtime) return browser.runtime; // Safari, Firefox
    if (typeof chrome !== 'undefined' && chrome.runtime) return chrome.runtime;
    return null;
  }

  /** Safari is the only target with a native host. Chrome exposes sendNativeMessage too, but nothing answers. */
  function isAvailable() {
    const rt = runtime();
    if (!rt || typeof rt.sendNativeMessage !== 'function') return false;
    const ua = (typeof navigator !== 'undefined' && navigator.userAgent) || '';
    return /Safari\//.test(ua) && !/(Chrome|Chromium|Edg|OPR)\//.test(ua);
  }

  function withTimeout(p, ms) {
    return Promise.race([p, new Promise((resolve) => setTimeout(() => resolve({ ok: false, error: 'timeout' }), ms))]);
  }

  /** Send {type, v, payload}; always resolves, never throws. */
  async function send(type, payload) {
    if (!isAvailable()) return { ok: false, error: 'unavailable' };
    const message = { type, v: VERSION, payload: payload || {} };
    try {
      // The first argument (application id) is ignored by Safari: it always talks to the containing app.
      const res = await withTimeout(runtime().sendNativeMessage('application.id', message), TIMEOUT_MS);
      return res && typeof res === 'object' ? res : { ok: false, error: 'bad-response' };
    } catch (err) {
      return { ok: false, error: String((err && err.message) || err) };
    }
  }

  const api = { send, isAvailable, VERSION };
  root.VC = root.VC || {};
  root.VC.native = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
