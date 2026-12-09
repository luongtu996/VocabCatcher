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

  /**
   * The trimmed sentence containing character `index` in `text`, capped at MAX_CONTEXT chars.
   * Line breaks in `text` are treated as spaces: it usually comes from textContent, where newlines are just HTML
   * source formatting, and the segmenter would otherwise end a sentence at each of them. Same-length replacement
   * keeps `index` valid.
   */
  function sentenceAt(text, index) {
    for (const s of sentSeg.segment(String(text).replace(/\s/g, ' '))) {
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

  /** Longest selection treated as a passage; anything longer is probably "select all" or a copy. */
  const MAX_PASSAGE = 3000;

  /** Lookup-able words in `text`, in order, with their offsets: [{word, index}]. */
  function wordsIn(text) {
    const out = [];
    for (const s of wordSeg.segment(text || '')) {
      if (s.isWordLike && isWord(s.segment)) out.push({ word: s.segment, index: s.index });
    }
    return out;
  }

  /** True when a selection is a multi-word passage we can list words for (not one word, not a whole page). */
  function isPassage(selected) {
    const t = (selected || '').trim();
    if (!t || t.length > MAX_PASSAGE || fromSelection(t)) return false;
    return wordsIn(t).length >= 2;
  }

  const api = { isWord, wordAt, sentenceAt, fromSelection, wordsIn, isPassage, MAX_CONTEXT, MAX_PASSAGE };
  root.VC = root.VC || {};
  root.VC.segment = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
