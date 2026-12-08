/* Content script entry: turns a selection or double-tap into a lookup and shows the bubble. */
(function (root) {
  'use strict';

  if (root.__vocabcatcherLoaded) return; // injected twice (e.g. extension reload)
  root.__vocabcatcherLoaded = true;

  const { api, ask } = root.VC.ext;
  const { fromSelection, sentenceAt } = root.VC.segment;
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
    const word = fromSelection(sel.toString());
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
