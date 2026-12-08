'use strict';
(function () {
  const { t, ask, localize, uiLang, posLabel } = VC.ext;
  const $ = (id) => document.getElementById(id);
  localize(document);

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  /** Regex matching the word or any saved surface form as a whole word, longest first. */
  function wordPattern(w) {
    const forms = [w.lemma, ...(w.surfaceForms || [])].sort((a, b) => b.length - a.length).map(reEsc);
    return new RegExp(`(^|[^A-Za-z])(${forms.join('|')})(?=[^A-Za-z]|$)`, 'gi');
  }
  const blanked = (sentence, w) => esc(sentence).replace(wordPattern(w), '$1<span class="blank">&nbsp;</span>');
  const bolded = (sentence, w) => esc(sentence).replace(wordPattern(w), '$1<b>$2</b>');

  let queue = [];
  let current = null;

  function showEmpty() {
    $('card').classList.add('hidden');
    $('empty').classList.remove('hidden');
    $('progress').textContent = '';
  }

  function render() {
    current = queue[0];
    if (!current) return showEmpty();
    const w = current;
    const ctx = w.contexts[0];
    $('progress').textContent = t('reviewLeft', queue.length);
    $('word').textContent = w.lemma;
    $('sentence').innerHTML = ctx ? blanked(ctx.sentence, w) : '';
    $('ipa').textContent = w.ipa ? `/${w.ipa}/` : '';

    const groups = new Map();
    for (const m of w.meanings) groups.set(m.pos, (groups.get(m.pos) || []).concat(m.text));
    $('meanings').innerHTML = [...groups].map(([pos, texts]) =>
      `<div class="pos">${esc(posLabel(pos))}</div><ol class="meanings">${texts.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>`).join('')
      + (w.userNote ? `<p class="muted">${esc(w.userNote)}</p>` : '');
    $('fullSentence').innerHTML = ctx ? bolded(ctx.sentence, w) : '';
    $('source').innerHTML = ctx && ctx.url
      ? `${esc(t('reviewSource'))}: <a href="${esc(ctx.url)}" target="_blank" rel="noopener">${esc(ctx.title || new URL(ctx.url).hostname)}</a>` : '';

    for (const b of document.querySelectorAll('#grade button')) {
      b.querySelector('small').textContent = VC.fsrs.formatInterval(w.preview[b.dataset.r], uiLang());
    }
    $('back').classList.add('hidden');
    $('grade').classList.add('hidden');
    $('show').classList.remove('hidden');
    $('card').classList.remove('hidden');
    $('empty').classList.add('hidden');
  }

  function flip() {
    $('back').classList.remove('hidden');
    $('grade').classList.remove('hidden');
    $('show').classList.add('hidden');
  }

  async function grade(rating) {
    if (!current) return;
    const res = await ask('ANSWER', { lemma: current.lemma, rating });
    if (!res.ok) return;
    await load(); // re-read: learning cards can come back in a few minutes
  }

  async function load() {
    const res = await ask('QUEUE');
    queue = res.ok ? res.words : [];
    render();
  }

  $('show').addEventListener('click', flip);
  $('speak').addEventListener('click', () => current && VC.speech.speak(current.lemma));
  $('grade').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-r]');
    if (b) grade(Number(b.dataset.r));
  });
  document.addEventListener('keydown', (e) => {
    if (!current) return;
    if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); flip(); }
    if (['1', '2', '3', '4'].includes(e.key) && !$('grade').classList.contains('hidden')) grade(Number(e.key));
  });

  load();
})();
