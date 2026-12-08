/* Text-to-speech for a word. Never throws: some pages block audio and speech must not break the bubble. */
(function (root) {
  'use strict';

  function speak(text, lang) {
    try {
      if (!root.speechSynthesis || !root.SpeechSynthesisUtterance) return false;
      root.speechSynthesis.cancel();
      const u = new root.SpeechSynthesisUtterance(text);
      u.lang = lang || 'en-US';
      u.rate = 0.9;
      const voice = root.speechSynthesis.getVoices().find((v) => v.lang === u.lang);
      if (voice) u.voice = voice;
      root.speechSynthesis.speak(u);
      return true;
    } catch (_) {
      return false;
    }
  }

  const api = { speak };
  root.VC = root.VC || {};
  root.VC.speech = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
