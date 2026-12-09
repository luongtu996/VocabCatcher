'use strict';
(async function () {
  const { api, t, localize } = VC.ext;
  localize(document);
  document.getElementById('version').textContent = t('aboutVersion', api.runtime.getManifest().version);
  try {
    const meta = await (await fetch(api.runtime.getURL('dict/meta.json'))).json();
    document.getElementById('dictStats').textContent = t('aboutDictStats', [meta.entries.toLocaleString(), meta.version]);
  } catch (_) { /* stats are optional */ }
})();
