/* Word and sentence segmentation. Works in browsers, service workers and Node (tests). */
(function (root) {
  'use strict';

  const WORD_RE = /^[A-Za-z][A-Za-z'’-]*$/;
  const MAX_CONTEXT = 300;

  const wordSeg = new Intl.Segmenter('en', { granularity: 'word' });
  const sentSeg = new Intl.Segmenter('en', { granularity: 'sentence' });

  /** True when `s` looks like a single English word we can look up. */
  function isWord(s) {
    return typeof s === 'string' && s.length <= 40 && WORD_RE.test(s);
  }

  /** The word segment containing `offset` in `text`, or null. Returns {word, index}. */
  function wordAt(text, offset) {
    for (const s of wordSeg.segment(text)) {
      if (s.isWordLike && offset >= s.index && offset <= s.index + s.segment.length) {
        return isWord(s.segment) ? { word: s.segment, index: s.index } : null;
      }
    }
    return null;
  }

  /** The trimmed sentence containing character `index` in `text`, capped at MAX_CONTEXT chars. */
  function sentenceAt(text, index) {
    for (const s of sentSeg.segment(text)) {
      if (index >= s.index && index < s.index + s.segment.length) {
        return clip(s.segment.replace(/\s+/g, ' ').trim(), index - s.index);
      }
    }
    return null;
  }

  /** Shorten a long sentence around the word instead of cutting it off at the end. */
  function clip(sentence, around) {
    if (sentence.length <= MAX_CONTEXT) return sentence;
    const start = Math.max(0, Math.min(around - MAX_CONTEXT / 2, sentence.length - MAX_CONTEXT));
    const cut = sentence.slice(start, start + MAX_CONTEXT);
    return (start > 0 ? '…' : '') + cut.trim() + (start + MAX_CONTEXT < sentence.length ? '…' : '');
  }

  /**
   * Normalise a user selection into a single lookup word: "word", " word, " or "“word”" -> "word".
   * Multi-word selections return null (phrases are not in the 1.0 dictionary).
   */
  function fromSelection(selected) {
    const t = (selected || '').replace(/^[\s“”"‘'(\[{.,!?;:]+|[\s“”"’'()\]}.,!?;:]+$/g, '');
    return isWord(t) ? t : null;
  }

  const api = { isWord, wordAt, sentenceAt, fromSelection, MAX_CONTEXT };
  root.VC = root.VC || {};
  root.VC.segment = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
