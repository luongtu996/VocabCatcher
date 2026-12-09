'use strict';
(async function () {
  const { api, t, ask, localize } = VC.ext;
  const $ = (id) => document.getElementById(id);
  localize(document);

  const [tab] = await api.tabs.query({ active: true, currentWindow: true }).catch(() => []);
  let host = '';
  try {
    const u = new URL((tab && tab.url) || '');
    if (u.protocol === 'http:' || u.protocol === 'https:') host = u.hostname;
  } catch (_) { /* no page */ }

  $('about').addEventListener('click', (e) => {
    e.preventDefault();
    api.tabs.create({ url: api.runtime.getURL('src/pages/about.html') });
    window.close();
  });

  const state = await ask('STATE');
  if (!state.ok) return;
  const s = state.stats;
  $('due').textContent = s.dueCount;
  $('savedToday').textContent = s.savedToday;
  $('total').textContent = s.total;
  if (s.streak == null) $('streakBox').classList.add('hidden');
  else $('streak').textContent = s.streak;

  if (state.pending > 0) {
    $('pending').textContent = t('popupPending', state.pending);
    $('pending').classList.remove('hidden');
  }

  // Site toggle
  if (host) {
    $('host').textContent = host;
    $('siteEnabled').checked = !state.settings.disabledHosts.includes(host);
    $('siteEnabled').addEventListener('change', (e) => ask('SET_HOST_ENABLED', { host, enabled: e.target.checked }));
  } else {
    $('host').textContent = t('popupNoPage');
    $('siteEnabled').disabled = true;
  }

  // Trigger mode
  $('trigger').value = state.settings.trigger;
  $('trigger').addEventListener('change', (e) => ask('SET_SETTINGS', { patch: { trigger: e.target.value } }));

  // Actions: the iOS app owns review on Safari; elsewhere the extension's own pages do.
  if (state.hasApp) {
    $('openApp').classList.remove('hidden');
    $('openApp').addEventListener('click', async (e) => {
      e.preventDefault();
      try {
        await api.tabs.create({ url: 'vocabcatcher://review' });
        window.close();
      } catch (_) {
        window.location.href = 'vocabcatcher://review'; // some Safari versions refuse custom schemes in tabs.create
      }
    });
  } else {
    const open = (page) => {
      api.tabs.create({ url: api.runtime.getURL(`src/pages/${page}.html`) });
      window.close();
    };
    $('review').textContent = `${t('popupReview')} (${s.dueCount})`;
    $('review').classList.remove('hidden');
    $('review').addEventListener('click', () => open('review'));
    $('words').classList.remove('hidden');
    $('words').addEventListener('click', () => open('words'));
  }
})();
