'use strict';
(function () {
  const { t, ask, localize, uiLang, posLabel } = VC.ext;
  const $ = (id) => document.getElementById(id);
  localize(document);

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let words = [];
  let now = Date.now();

  function badge(w) {
    if (w.card.state === VC.fsrs.State.New) return t('wordsNew');
    if (w.card.due <= now) return t('wordsDueNow');
    return t('wordsDue', VC.fsrs.formatInterval(w.card.due - now, uiLang()));
  }

  function item(w) {
    const li = document.createElement('li');
    li.className = 'card';
    li.dataset.lemma = w.lemma;
    const first = w.meanings[0] ? w.meanings[0].text : '';
    li.innerHTML = `
      <details>
        <summary><span class="w">${esc(w.lemma)}</span><span class="first">${esc(first)}</span><span class="badge">${esc(badge(w))}</span></summary>
        <div class="detail">
          ${w.ipa ? `<div class="muted">/${esc(w.ipa)}/</div>` : ''}
          <ol class="meanings">${w.meanings.map((m) => `<li><span class="pos">${esc(posLabel(m.pos))}</span> ${esc(m.text)}</li>`).join('')}</ol>
          ${w.contexts.map((c) => `<blockquote>${esc(c.sentence)}${c.url ? ` <a href="${esc(c.url)}" target="_blank" rel="noopener">↗</a>` : ''}</blockquote>`).join('')}
          <label class="muted">${esc(t('wordsNote'))}<textarea class="note">${esc(w.userNote || '')}</textarea></label>
          <div><button class="btn danger delete">${esc(t('wordsDelete'))}</button></div>
        </div>
      </details>`;
    li.querySelector('.note').addEventListener('change', (e) => ask('UPDATE_WORD', { lemma: w.lemma, patch: { userNote: e.target.value || null } }));
    li.querySelector('.delete').addEventListener('click', async () => {
      if (!confirm(t('wordsDeleteConfirm', w.lemma))) return;
      await ask('DELETE', { lemma: w.lemma });
      words = words.filter((x) => x.lemma !== w.lemma);
      render();
    });
    return li;
  }

  function render() {
    const q = $('q').value.trim().toLowerCase();
    const shown = q
      ? words.filter((w) => w.lemma.includes(q) || w.meanings.some((m) => m.text.toLowerCase().includes(q)))
      : words;
    $('list').replaceChildren(...shown.map(item));
    $('count').textContent = `${shown.length} / ${words.length}`;
    $('empty').classList.toggle('hidden', words.length > 0);
  }

  $('q').addEventListener('input', render);
  $('export').addEventListener('click', async () => {
    const res = await ask('EXPORT_CSV');
    if (!res.ok) return;
    const url = URL.createObjectURL(new Blob(['﻿' + res.csv], { type: 'text/csv;charset=utf-8' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: 'vocabcatcher.csv' });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  (async () => {
    const res = await ask('WORDS');
    if (res.ok) { words = res.words; now = res.now; }
    render();
  })();
})();
