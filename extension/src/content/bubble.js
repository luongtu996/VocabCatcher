/* The lookup bubble, rendered in a shadow root so page CSS cannot break it (and ours cannot leak out). */
(function (root) {
  'use strict';

  const { t } = root.VC.ext;
  const CSS = `
    :host { all: initial; }
    .vc { position: fixed; z-index: 2147483647; box-sizing: border-box; width: min(340px, calc(100vw - 16px));
      max-height: min(60vh, 420px); overflow: auto; padding: 14px 16px 12px; border-radius: 14px;
      font: 15px/1.45 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      color: #1c1c1e; background: #ffffff; border: 1px solid rgba(0,0,0,.08);
      box-shadow: 0 10px 30px rgba(0,0,0,.18), 0 2px 6px rgba(0,0,0,.08); -webkit-text-size-adjust: 100%;
      animation: vc-in .12s ease-out; }
    @keyframes vc-in { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }
    .head { display: flex; align-items: center; gap: 8px; }
    .title { flex: 1; min-width: 0; }
    .word { font-size: 19px; font-weight: 700; letter-spacing: -.01em; overflow-wrap: anywhere; line-height: 1.2; }
    .ipa { display: block; color: #6e6e73; font-size: 14px; margin-top: 1px; }
    button { font: inherit; cursor: pointer; border: 0; background: none; color: inherit; -webkit-tap-highlight-color: transparent; }
    .icon { width: 32px; height: 32px; border-radius: 16px; display: inline-flex; align-items: center; justify-content: center;
      color: #0a7a6c; background: rgba(10,122,108,.1); flex: none; }
    .icon:active { transform: scale(.94); }
    .close { color: #6e6e73; background: transparent; }
    .form { color: #6e6e73; font-size: 13px; margin-top: 2px; }
    .groups { margin: 8px 0 0; padding: 0; list-style: none; }
    .group + .group { margin-top: 6px; }
    .pos { font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: .04em; color: #0a7a6c; }
    ol { margin: 2px 0 0; padding-left: 20px; }
    li { margin: 1px 0; }
    .missing { margin-top: 8px; color: #6e6e73; }
    .alt { margin-top: 8px; padding: 0; color: #0a7a6c; font-size: 14px; font-weight: 600; text-align: left; }
    .actions { display: flex; align-items: center; gap: 10px; margin-top: 12px; }
    .save { flex: 1; height: 38px; border-radius: 10px; background: #0a7a6c; color: #fff; font-weight: 600; }
    .save[disabled] { opacity: .7; cursor: default; }
    .save.done { background: rgba(10,122,108,.12); color: #0a7a6c; }
    .note { margin-top: 8px; font-size: 13px; color: #6e6e73; }
    .note.err { color: #c62828; }
    @media (prefers-color-scheme: dark) {
      .vc { color: #f2f2f7; background: #1c1c1e; border-color: rgba(255,255,255,.12); box-shadow: 0 10px 30px rgba(0,0,0,.6); }
      .ipa, .form, .missing, .note, .close { color: #a1a1a6; }
      .icon, .pos, .alt { color: #4fd1c0; } .icon { background: rgba(79,209,192,.14); }
      .save { background: #19a594; } .save.done { background: rgba(79,209,192,.16); color: #4fd1c0; }
      .note.err { color: #ff8a80; }
    }`;

  const ICON_SPEAK = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a10 10 0 0 1 0 14"/></svg>';
  const ICON_CLOSE = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  let host = null;
  let shadow = null;
  let current = null; // {box, onSave, shownAtScroll}

  function ensureHost() {
    if (host && host.isConnected) return;
    host = document.createElement('vocabcatcher-bubble');
    host.setAttribute('data-vocabcatcher', '');
    shadow = host.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = CSS;
    shadow.appendChild(style);
    document.documentElement.appendChild(host);
  }

  const posLabel = (pos) => root.VC.ext.posLabel(pos);

  /** Place the box under the anchor rect, or above it when there is no room; keep it on screen. */
  function place(box, rect) {
    const margin = 8;
    const gap = 10;
    const vw = document.documentElement.clientWidth || window.innerWidth;
    const vh = window.innerHeight;
    const w = box.offsetWidth;
    const h = box.offsetHeight;
    let left = rect.left + rect.width / 2 - w / 2;
    left = Math.max(margin, Math.min(left, vw - w - margin));
    // Below first: on iOS the system selection menu usually sits above the selection.
    let top = rect.bottom + gap;
    if (top + h > vh - margin && rect.top - gap - h >= margin) top = rect.top - gap - h;
    top = Math.max(margin, Math.min(top, vh - h - margin));
    box.style.left = `${Math.round(left)}px`;
    box.style.top = `${Math.round(top)}px`;
  }

  /**
   * Show the bubble.
   * @param {object} opts {rect, surface, result: {headword, surface, entry, alt?}|null, saved, savedAlt,
   *                       onSave(headword) -> Promise<{ok, error?, synced?, hasApp?}>, onSpeak(word)}
   */
  function show(opts) {
    ensureHost();
    hide();
    const box = document.createElement('div');
    box.className = 'vc';
    box.setAttribute('role', 'dialog');
    shadow.appendChild(box);
    current = { box, scrollY: window.scrollY };
    render(box, opts, opts.result, !!opts.saved, opts.result && opts.result.alt
      ? { result: Object.assign({ surface: opts.result.surface }, opts.result.alt), saved: !!opts.savedAlt } : null);
    place(box, opts.rect);
  }

  /** Fill the box for one result; `other` is the alternative headword the user can switch to. */
  function render(box, opts, r, saved, other) {
    const word = r ? r.headword : opts.surface;
    box.setAttribute('aria-label', word);
    const ipa = r && r.entry.i ? `<span class="ipa">/${esc(r.entry.i)}/</span>` : '';
    const form = r && r.surface.toLowerCase() !== r.headword
      ? `<div class="form">${esc(t('formOf', r.surface.toLowerCase()))}</div>` : '';
    const groups = r
      ? `<ul class="groups">${r.entry.s.map(([pos, glosses]) => `<li class="group">${pos && posLabel(pos)
        ? `<div class="pos">${esc(posLabel(pos))}</div>` : ''}<ol>${glosses.map((g) => `<li>${esc(g)}</li>`).join('')}</ol></li>`).join('')}</ul>`
      : `<div class="missing">${esc(t('notFound'))}</div>`;
    const alt = other ? `<button class="alt">${esc(t('alsoFormOf', other.result.headword))}</button>` : '';

    box.innerHTML = `
      <div class="head">
        <div class="title"><div class="word">${esc(word)}</div>${ipa}</div>
        <button class="icon speak" title="${esc(t('speak'))}" aria-label="${esc(t('speak'))}">${ICON_SPEAK}</button>
        <button class="icon close" title="${esc(t('close'))}" aria-label="${esc(t('close'))}">${ICON_CLOSE}</button>
      </div>
      ${form}${groups}${alt}
      <div class="actions"><button class="save"></button></div>
      <div class="note" hidden></div>`;

    const saveBtn = box.querySelector('.save');
    const note = box.querySelector('.note');
    const setSaved = (v) => {
      saveBtn.textContent = v ? `✓ ${t('saved')}` : `☆ ${t('save')}`;
      saveBtn.classList.toggle('done', v);
      saveBtn.disabled = v;
    };
    setSaved(saved);

    box.querySelector('.speak').addEventListener('click', () => opts.onSpeak && opts.onSpeak(word));
    box.querySelector('.close').addEventListener('click', hide);
    if (other) {
      box.querySelector('.alt').addEventListener('click', () => {
        render(box, opts, other.result, other.saved, { result: r, saved: saveBtn.disabled });
        if (current) place(box, opts.rect);
      });
    }
    saveBtn.addEventListener('click', async () => {
      saveBtn.disabled = true;
      saveBtn.textContent = t('saving');
      const res = await opts.onSave(r ? r.headword : opts.surface.toLowerCase());
      if (res && res.ok) {
        setSaved(true);
        if (res.synced === false && res.hasApp) {
          note.textContent = t('savedOffline');
          note.hidden = false;
        }
      } else {
        setSaved(false);
        note.textContent = t(res && res.error === 'limit' ? 'limitReached' : 'saveFailed');
        note.classList.add('err');
        note.hidden = false;
      }
    });
  }

  function hide() {
    if (current) {
      current.box.remove();
      current = null;
    }
  }

  const isOpen = () => !!current;
  const contains = (event) => !!host && event.composedPath().includes(host);
  const scrolledAway = () => !!current && Math.abs(window.scrollY - current.scrollY) > 50;

  root.VC.bubble = { show, hide, isOpen, contains, scrolledAway };
})(globalThis);
