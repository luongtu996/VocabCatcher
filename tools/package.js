#!/usr/bin/env node
/*
 * Build the Chrome Web Store package from extension/.
 *   npm run package     -> dist/chrome/ (unpacked, for testing) and dist/VocabCatcher-chrome-<version>.zip
 *
 * extension/ is shared with Safari, which needs `nativeMessaging` to talk to the iOS app. Chrome has no app to talk
 * to, and the Web Store rejects packages that request permissions they do not use, so this build drops it.
 * `host_permissions` stays: without it Chrome hides tab URLs from the popup (per-site switch), and the content script's
 * <all_urls> match already shows the same install warning.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'extension');
const DIST = path.join(ROOT, 'dist');
const OUT = path.join(DIST, 'chrome');

const CHROME_DROP_PERMISSIONS = new Set(['nativeMessaging']);

/** The manifest as shipped to the Chrome Web Store. Exported for tests. */
function chromeManifest(manifest) {
  const m = JSON.parse(JSON.stringify(manifest));
  m.permissions = (m.permissions || []).filter((p) => !CHROME_DROP_PERMISSIONS.has(p));
  return m;
}

/** Files that never belong in a store package (editor and OS leftovers). */
const skip = (name) => name.startsWith('.') || name.endsWith('~') || name === 'Thumbs.db';

function main() {
  const manifest = JSON.parse(fs.readFileSync(path.join(SRC, 'manifest.json'), 'utf8'));
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(DIST, { recursive: true });
  fs.cpSync(SRC, OUT, { recursive: true, filter: (p) => !skip(path.basename(p)) });
  fs.writeFileSync(path.join(OUT, 'manifest.json'), `${JSON.stringify(chromeManifest(manifest), null, 2)}\n`);

  const zip = path.join(DIST, `VocabCatcher-chrome-${manifest.version}.zip`);
  fs.rmSync(zip, { force: true });
  execFileSync('zip', ['-qrX', zip, '.'], { cwd: OUT }); // manifest.json at the zip root, as the store expects
  const kb = Math.round(fs.statSync(zip).size / 1024);
  console.log(`${path.relative(ROOT, zip)} (${kb} KB), unpacked copy in ${path.relative(ROOT, OUT)}/`);
}

module.exports = { chromeManifest };
if (require.main === module) main();
