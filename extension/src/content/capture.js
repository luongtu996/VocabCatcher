/* Content script entry: turns a selection or double-tap into a lookup and shows the bubble. */
(function (root) {
  'use strict';

  if (root.__vocabcatcherLoaded) return; // injected twice (e.g. extension reload)
  root.__vocabcatcherLoaded = true;

  const { api, ask } = root.VC.ext;
  const { fromSelection, sentenceAt, isPassage, wordsIn } = root.VC.segment;
  const bubble = root.VC.bubble;

  const SELECTION_DEBOUNCE_MS = 350;
  const BLOCK_SELECTOR = 'p, li, blockquote, dd, dt, td, th, h1, h2, h3, h4, h5, h6, figcaption, caption, pre, article, section, div';

  let settings = { trigger: 'selection' };
  let timer = null;
  let lastKey = '';
  let lookupSeq = 0;

  function isEditable(node) {
    const el = node && (node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement);
    if (!el) return false;
    return !!el.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"], vocabcatcher-bubble');
  }

  /** The sentence around the selection start, taken from the nearest block element. */
  function contextFor(range) {
    const startEl = range.startContainer.nodeType === Node.ELEMENT_NODE
      ? range.startContainer : range.startContainer.parentElement;
    const block = (startEl && startEl.closest(BLOCK_SELECTOR)) || document.body;
    try {
      const pre = document.createRange();
      pre.selectNodeContents(block);
      pre.setEnd(range.startContainer, range.startOffset);
      return sentenceAt(block.textContent || '', pre.toString().length);
    } catch (_) {
      return null;
    }
  }

  /**
   * Where the selection starts inside its enclosing block: {text, start}, so that offset `i` of the selected text
   * is offset `start + i` of `text`. range.toString() and textContent both concatenate the same text nodes.
   */
  function blockOffset(range) {
    const common = range.commonAncestorContainer;
    const el = common.nodeType === Node.ELEMENT_NODE ? common : common.parentElement;
    const block = (el && el.closest(BLOCK_SELECTOR)) || document.body;
    try {
      const pre = document.createRange();
      pre.selectNodeContents(block);
      pre.setEnd(range.startContainer, range.startOffset);
      return { text: block.textContent || '', start: pre.toString().length };
    } catch (_) {
      return null;
    }
  }

  /** Chrome's on-device translator (Chrome 138+), created on first use and reused. */
  let translator = null;
  const translatorApi = () => (typeof root.Translator !== 'undefined' ? root.Translator : null);
  const TRANSLATE_LANGS = { sourceLanguage: 'en', targetLanguage: 'vi' };

  const TRANSLATE_IDLE_MS = 45000; // give up when the model download or translation makes no progress

  async function translate(text, onProgress) {
    const T = translatorApi();
    if (!T) throw new Error('unavailable');
    let timer = null;
    let fail = null;
    const stalled = new Promise((_, reject) => { fail = reject; });
    const poke = () => {
      clearTimeout(timer);
      timer = setTimeout(() => fail(new Error('timeout')), TRANSLATE_IDLE_MS);
    };
    poke();
    try {
      if (!translator) {
        const availability = await Promise.race([T.availability(TRANSLATE_LANGS), stalled]);
        if (availability === 'unavailable') throw new Error('unavailable');
        translator = await Promise.race([T.create(Object.assign({
          monitor(m) {
            m.addEventListener('downloadprogress', (e) => {
              poke();
              onProgress(Math.round((e.loaded || 0) * 100));
            });
          },
        }, TRANSLATE_LANGS)), stalled]);
      }
      poke();
      return await Promise.race([translator.translate(text), stalled]);
    } finally {
      clearTimeout(timer);
    }
  }

  function rectFor(range) {
    const rects = range.getClientRects();
    const r = rects.length ? rects[0] : range.getBoundingClientRect();
    return { left: r.left, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
  }

  async function lookupSelection() {
    const sel = document.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return;
    const range = sel.getRangeAt(0);
    if (isEditable(range.commonAncestorContainer)) return;
    const selected = sel.toString();
    if (settings.trigger === 'selection' && isPassage(selected)) return lookupPassage(range, selected);
    const word = fromSelection(selected);
    if (!word) return;

    const rect = rectFor(range);
    const key = `${word}@${Math.round(rect.left)},${Math.round(rect.top)}`;
    if (key === lastKey && bubble.isOpen()) return;
    lastKey = key;

    const sentence = contextFor(range);
    const seq = ++lookupSeq;
    const res = await ask('LOOKUP', { word, url: location.href });
    if (seq !== lookupSeq || !res.ok || res.disabled) return; // a newer selection won, or site disabled

    bubble.show({
      rect,
      surface: word,
      result: res.result,
      saved: res.saved,
      savedAlt: res.savedAlt,
      onSpeak: (w) => root.VC.speech.speak(w, settings.voice),
      onSave: (headword) => ask('SAVE', {
        headword,
        surface: word,
        sentence,
        url: location.href,
        title: document.title,
      }),
    });
  }

  /** A multi-word selection: list its words with short meanings; each can be opened or saved. */
  async function lookupPassage(range, selected) {
    // The whole selection, so the list opens below (or above) the passage instead of covering it.
    const b = range.getBoundingClientRect();
    const rect = { left: b.left, top: b.top, bottom: b.bottom, width: b.width, height: b.height };
    const key = `passage:${selected.length}:${selected.slice(0, 40)}@${Math.round(rect.left)},${Math.round(rect.top)}`;
    if (key === lastKey && bubble.isOpen()) return;
    lastKey = key;

    // Offsets come from the raw range text: Selection.toString() is rendered text (extra newlines, collapsed
    // spaces) and would not line up with the block's textContent.
    const raw = range.toString();
    const words = wordsIn(raw).map(({ word, index }) => ({ w: word, i: index }));
    const seq = ++lookupSeq;
    const res = await ask('LOOKUP_MANY', { words, url: location.href });
    if (seq !== lookupSeq || !res.ok || res.disabled) return;

    const where = blockOffset(range);
    const sentenceOf = (item) => (where ? sentenceAt(where.text, where.start + item.index) : null)
      || sentenceAt(raw, item.index);
    const text = selected.replace(/\s+/g, ' ').trim();

    bubble.showPassage({
      rect,
      items: res.items,
      missing: res.missing,
      onSpeak: (w) => root.VC.speech.speak(w, settings.voice),
      onOpen: async (item) => {
        const r = await ask('LOOKUP', { word: item.surface, url: location.href });
        return r.ok && !r.disabled ? r : null;
      },
      onSave: (item, headword) => ask('SAVE', {
        headword,
        surface: item.surface,
        sentence: sentenceOf(item),
        url: location.href,
        title: document.title,
      }),
      onTranslate: translatorApi() ? (onProgress) => translate(text, onProgress) : null,
    });
  }

  function onSelectionChange() {
    if (settings.trigger !== 'selection') return;
    clearTimeout(timer);
    const sel = document.getSelection();
    if (!sel || sel.isCollapsed) {
      lastKey = '';
      return; // keep the bubble: tapping its buttons can collapse the selection on iOS
    }
    timer = setTimeout(lookupSelection, SELECTION_DEBOUNCE_MS);
  }

  function onDblClick(e) {
    if (settings.trigger !== 'dblclick' || bubble.contains(e)) return;
    clearTimeout(timer);
    timer = setTimeout(lookupSelection, 30); // let the browser finish selecting the word
  }

  function onPointerDown(e) {
    if (bubble.contains(e)) return;
    if (bubble.isOpen()) {
      bubble.hide();
      lastKey = '';
    }
  }

  function onKeyDown(e) {
    if (e.key === 'Escape' && bubble.isOpen()) {
      bubble.hide();
      lastKey = '';
    }
  }

  function onScroll() {
    if (bubble.scrolledAway()) {
      bubble.hide();
      lastKey = '';
    }
  }

  async function loadSettings() {
    const res = await ask('GET_SETTINGS');
    if (res.ok) settings = res.settings;
  }

  document.addEventListener('selectionchange', onSelectionChange);
  document.addEventListener('dblclick', onDblClick, true);
  document.addEventListener('pointerdown', onPointerDown, true);
  document.addEventListener('keydown', onKeyDown, true);
  window.addEventListener('scroll', onScroll, { passive: true });

  if (api && api.storage && api.storage.onChanged) {
    api.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes.settings) settings = Object.assign({}, settings, changes.settings.newValue);
    });
  }
  loadSettings();
})(globalThis);
