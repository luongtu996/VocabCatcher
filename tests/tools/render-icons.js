#!/usr/bin/env node
/* Render design/icon.svg into the PNG sizes the extension and the iOS app need.
 *   node tests/tools/render-icons.js
 * Uses playwright-core with a local Chromium (CHROME_PATH or the Playwright cache).
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { chromium } = require('playwright-core');

const ROOT = path.join(__dirname, '..', '..');
const svg = fs.readFileSync(path.join(ROOT, 'design', 'icon.svg'), 'utf8');

function chromePath() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const cache = path.join(os.homedir(), '.cache', 'ms-playwright');
  const dirs = fs.readdirSync(cache).filter((d) => /^chromium-\d+$/.test(d)).sort().reverse();
  for (const d of dirs) {
    const p = path.join(cache, d, 'chrome-linux64', 'chrome');
    if (fs.existsSync(p)) return p;
  }
  throw new Error('No Chromium found. Set CHROME_PATH.');
}

const targets = [
  ...[16, 32, 48, 64, 96, 128, 256, 512].map((s) => [s, `extension/icons/icon-${s}.png`]),
  ...[16, 19, 32, 38, 48, 72].map((s) => [s, `extension/icons/toolbar-${s}.png`]),
  [1024, 'design/icon-1024.png'], // iOS app icon: full-bleed square, no alpha (iOS applies the mask)
];

(async () => {
  const browser = await chromium.launch({ executablePath: chromePath() });
  const page = await browser.newPage();
  for (const [size, rel] of targets) {
    await page.setViewportSize({ width: size, height: size });
    const appIcon = rel.includes('1024');
    const art = (appIcon ? svg.replace('rx="224"', 'rx="0"') : svg).replace('<svg ', `<svg width="${size}" height="${size}" `);
    await page.setContent(`<html><body style="margin:0;background:transparent">${art}</body></html>`);
    const out = path.join(ROOT, rel);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    await page.screenshot({ path: out, omitBackground: !appIcon });
    console.log('wrote', rel);
  }
  await browser.close();
})();
