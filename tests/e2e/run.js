#!/usr/bin/env node
/*
 * End-to-end test: loads the unpacked extension into Chromium and drives a real page.
 *   npm run test:e2e            (needs a display, or: xvfb-run -a npm run test:e2e)
 * Screenshots go to tests/e2e/screenshots/.
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { chromium } = require('playwright-core');

const ROOT = path.join(__dirname, '..', '..');
const EXT = process.env.EXT ? path.resolve(process.env.EXT) : path.join(ROOT, 'extension');
const SHOTS = path.join(__dirname, 'screenshots');

function chromePath() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const cache = path.join(os.homedir(), '.cache', 'ms-playwright');
  for (const d of fs.readdirSync(cache).filter((x) => /^chromium-\d+$/.test(x)).sort().reverse()) {
    const p = path.join(cache, d, 'chrome-linux64', 'chrome');
    if (fs.existsSync(p)) return p;
  }
  throw new Error('No Chromium found. Set CHROME_PATH.');
}

function serve() {
  const server = http.createServer((req, res) => {
    if (req.url === '/favicon.ico') { res.writeHead(204); return res.end(); }
    const file = path.join(ROOT, 'tests', 'fixtures', path.basename(req.url.split('?')[0]) || 'article.html');
    if (!fs.existsSync(file)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

/** Select the n-th occurrence of `word` inside element #id, like a user would. */
async function selectWord(page, id, word, nth = 0) {
  await page.evaluate(([id, word, nth]) => {
    const root = document.getElementById(id);
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let seen = 0;
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      let i = n.textContent.indexOf(word);
      while (i !== -1) {
        if (seen++ === nth) {
          n.parentElement.scrollIntoView({ block: 'center' });
          const r = document.createRange();
          r.setStart(n, i);
          r.setEnd(n, i + word.length);
          const sel = document.getSelection();
          sel.removeAllRanges();
          sel.addRange(r);
          return;
        }
        i = n.textContent.indexOf(word, i + 1);
      }
    }
    throw new Error(`word not found: ${word}`);
  }, [id, word, nth]);
}

/** Select all text of element #id (a whole paragraph). */
async function selectBlock(page, id) {
  await page.evaluate((id) => {
    const el = document.getElementById(id);
    el.scrollIntoView({ block: 'center' });
    const r = document.createRange();
    r.selectNodeContents(el);
    const sel = document.getSelection();
    sel.removeAllRanges();
    sel.addRange(r);
  }, id);
}

const clearSelection = (page) => page.evaluate(() => document.getSelection().removeAllRanges());
const bubble = (page) => page.locator('vocabcatcher-bubble .vc');

let step = 0;
async function check(name, fn) {
  step += 1;
  process.stdout.write(`${String(step).padStart(2)}. ${name} … `);
  await fn();
  console.log('ok');
}

(async () => {
  fs.rmSync(SHOTS, { recursive: true, force: true });
  fs.mkdirSync(SHOTS, { recursive: true });
  const server = await serve();
  const base = `http://127.0.0.1:${server.address().port}`;
  const userDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vc-e2e-'));
  const context = await chromium.launchPersistentContext(userDir, {
    executablePath: chromePath(),
    headless: false,
    locale: 'en-US',
    viewport: { width: 1100, height: 800 },
    args: ['--headless=new', `--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--lang=en-US'],
  });
  const errors = [];
  let failed = false;
  try {
    let [worker] = context.serviceWorkers();
    if (!worker) worker = await context.waitForEvent('serviceworker');
    worker.on('console', (m) => m.type() === 'error' && errors.push(`sw: ${m.text()}`));
    const extId = new URL(worker.url()).host;
    const extUrl = (p) => `chrome-extension://${extId}/${p}`;

    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(`page: ${e.message}`));
    page.on('console', (m) => m.type() === 'error' && errors.push(`page console: ${m.text()}`));
    await page.goto(`${base}/article.html`);

    await check('selecting a word shows its meaning, IPA and a Save button', async () => {
      await selectWord(page, 'p1', 'resilient');
      await bubble(page).waitFor({ timeout: 5000 });
      assert.equal(await page.locator('vocabcatcher-bubble .word').textContent(), 'resilient');
      assert.match(await page.locator('vocabcatcher-bubble .ipa').textContent(), /rɪˈzɪljənt/);
      assert.match(await bubble(page).textContent(), /phục hồi/);
      assert.match(await page.locator('vocabcatcher-bubble .save').textContent(), /Save/);
      await page.screenshot({ path: path.join(SHOTS, '01-bubble.png') });
    });

    await check('page CSS does not leak into the bubble', async () => {
      const bg = await page.locator('vocabcatcher-bubble .save').evaluate((b) => getComputedStyle(b).backgroundColor);
      assert.notEqual(bg, 'rgb(255, 0, 0)');
    });

    await check('saving marks the word as saved', async () => {
      await page.locator('vocabcatcher-bubble .save').click();
      await page.locator('vocabcatcher-bubble .save.done').waitFor({ timeout: 5000 });
      assert.match(await page.locator('vocabcatcher-bubble .save').textContent(), /Saved/);
    });

    await check('Escape closes the bubble', async () => {
      await page.keyboard.press('Escape');
      await bubble(page).waitFor({ state: 'detached', timeout: 2000 });
    });

    await check('an inflection with its own entry offers the base form ("running" -> run)', async () => {
      await clearSelection(page);
      await selectWord(page, 'p1', 'running');
      await page.locator('vocabcatcher-bubble .word', { hasText: /^running$/ }).waitFor({ timeout: 5000 });
      await page.locator('vocabcatcher-bubble .alt').click();
      await page.locator('vocabcatcher-bubble .word', { hasText: /^run$/ }).waitFor({ timeout: 5000 });
      assert.match(await page.locator('vocabcatcher-bubble .form').textContent(), /running/);
      await page.screenshot({ path: path.join(SHOTS, '01b-bubble-base-form.png') });
    });

    await check('re-selecting a saved word shows it as saved', async () => {
      await page.keyboard.press('Escape');
      await clearSelection(page);
      await selectWord(page, 'p1', 'resilient');
      await page.locator('vocabcatcher-bubble .save.done').waitFor({ timeout: 5000 });
    });

    await check('an irregular plural is found ("geese" -> goose) and saved with its sentence', async () => {
      await page.keyboard.press('Escape');
      await clearSelection(page);
      await selectWord(page, 'p2', 'geese');
      await page.locator('vocabcatcher-bubble .word', { hasText: /^goose$/ }).waitFor({ timeout: 5000 });
      await page.locator('vocabcatcher-bubble .save').click();
      await page.locator('vocabcatcher-bubble .save.done').waitFor({ timeout: 5000 });
    });

    await check('an unknown word says so and can still be saved', async () => {
      await page.keyboard.press('Escape');
      await clearSelection(page);
      await selectWord(page, 'p3', 'zyzzogeton');
      await page.locator('vocabcatcher-bubble .missing').waitFor({ timeout: 5000 });
      await page.keyboard.press('Escape');
    });

    await check('selections inside a textarea are ignored', async () => {
      await clearSelection(page);
      await page.locator('#ta').evaluate((ta) => { ta.focus(); ta.setSelectionRange(0, 9); });
      await page.waitForTimeout(900);
      assert.equal(await bubble(page).count(), 0);
      await page.locator('#ta').evaluate((ta) => ta.blur());
    });

    await check('near the bottom of the screen the bubble opens above the word', async () => {
      await clearSelection(page);
      await page.evaluate(() => {
        const el = document.getElementById('bottom');
        window.scrollTo(0, el.getBoundingClientRect().bottom + window.scrollY - window.innerHeight + 20);
      });
      await page.evaluate(() => {
        const n = document.getElementById('bottom').firstChild;
        const i = n.textContent.indexOf('ubiquitous');
        const r = document.createRange();
        r.setStart(n, i); r.setEnd(n, i + 10);
        document.getSelection().removeAllRanges();
        document.getSelection().addRange(r);
      });
      await bubble(page).waitFor({ timeout: 5000 });
      const [box, word] = await page.evaluate(() => {
        const b = document.querySelector('vocabcatcher-bubble').shadowRoot.querySelector('.vc').getBoundingClientRect();
        const r = document.getSelection().getRangeAt(0).getBoundingClientRect();
        return [{ top: b.top, bottom: b.bottom }, { top: r.top, bottom: r.bottom }];
      });
      assert.ok(box.bottom <= word.top, `bubble ${JSON.stringify(box)} should be above word ${JSON.stringify(word)}`);
      await page.screenshot({ path: path.join(SHOTS, '02-bubble-above.png') });
      await page.keyboard.press('Escape');
    });

    await check('phone-sized viewport: bubble fits on screen', async () => {
      const phone = await context.newPage();
      await phone.setViewportSize({ width: 390, height: 844 });
      await phone.goto(`${base}/article.html`);
      await selectWord(phone, 'p2', 'infrastructure');
      await bubble(phone).waitFor({ timeout: 5000 });
      const b = await bubble(phone).boundingBox();
      assert.ok(b.x >= 0 && b.x + b.width <= 390 && b.y >= 0 && b.y + b.height <= 844, JSON.stringify(b));
      await phone.screenshot({ path: path.join(SHOTS, '03-phone.png') });
      await phone.close();
    });

    await check('popup shows stats and the review button', async () => {
      const popup = await context.newPage();
      await popup.setViewportSize({ width: 340, height: 560 });
      await popup.goto(extUrl('src/popup/popup.html'));
      await popup.locator('#total', { hasText: '2' }).waitFor({ timeout: 5000 });
      assert.equal(await popup.locator('#savedToday').textContent(), '2');
      assert.match(await popup.locator('#review').textContent(), /Review \(2\)/);
      assert.ok(await popup.locator('#openApp').isHidden());
      assert.match(await popup.locator('#about').textContent(), /About/);
      await popup.screenshot({ path: path.join(SHOTS, '04-popup.png') });
      await popup.close();
    });

    await check('the extension can read the page URL (needed by the per-site switch)', async () => {
      const urls = await worker.evaluate(async () => (await chrome.tabs.query({})).map((t) => t.url || ''));
      assert.ok(urls.some((u) => u.startsWith('http://127.0.0.1')), JSON.stringify(urls));
    });

    await check('about page credits the dictionary sources and licences', async () => {
      const about = await context.newPage();
      await about.goto(extUrl('src/pages/about.html'));
      await about.locator('#dictStats', { hasText: /entries/ }).waitFor({ timeout: 5000 });
      const text = await about.locator('main').textContent();
      for (const s of ['Version 1.0.0', 'CC BY-SA 4.0', 'Wiktionary', 'CMU Pronouncing Dictionary', 'wordfreq', 'MIT', 'Privacy policy']) {
        assert.ok(text.includes(s), `about page mentions ${s}`);
      }
      assert.match(await about.locator('#dictStats').textContent(), /^[\d,.]+ entries, built \d{4}-\d{2}-\d{2}\.$/);
      await about.screenshot({ path: path.join(SHOTS, '05b-about.png'), fullPage: true });
      await about.close();
    });

    await check('word list shows saved words with their sentence', async () => {
      const words = await context.newPage();
      await words.goto(extUrl('src/pages/words.html'));
      await words.locator('li[data-lemma="goose"]').waitFor({ timeout: 5000 });
      await words.locator('li[data-lemma="goose"] summary').click();
      assert.match(await words.locator('li[data-lemma="goose"] blockquote').first().textContent(), /geese returned to the wetlands/);
      await words.screenshot({ path: path.join(SHOTS, '05-words.png'), fullPage: true });
      await words.close();
    });

    await check('review: blanked sentence, flip, grade until done', async () => {
      const review = await context.newPage();
      await review.goto(extUrl('src/pages/review.html'));
      await review.locator('#card:not(.hidden)').waitFor({ timeout: 5000 });
      assert.equal(await review.locator('#word').textContent(), 'resilient'); // saved first
      assert.ok(await review.locator('#sentence .blank').count() === 1);
      assert.doesNotMatch(await review.locator('#sentence').textContent(), /resilient/);
      await review.screenshot({ path: path.join(SHOTS, '06-review-front.png') });
      await review.locator('#show').click();
      assert.match(await review.locator('#grade [data-r="3"] small').textContent(), /10/);
      await review.screenshot({ path: path.join(SHOTS, '07-review-back.png') });
      await review.locator('#grade [data-r="3"]').click();
      await review.locator('#word', { hasText: 'goose' }).waitFor({ timeout: 5000 });
      await review.locator('#show').click();
      await review.locator('#grade [data-r="4"]').click();
      await review.locator('#empty:not(.hidden)').waitFor({ timeout: 5000 });
      await review.close();
    });

    await check('selecting a paragraph lists its harder words with short meanings', async () => {
      await page.bringToFront();
      await page.keyboard.press('Escape');
      await clearSelection(page);
      await selectBlock(page, 'p2');
      await page.locator('vocabcatcher-bubble .plist').waitFor({ timeout: 5000 });
      const words = await page.locator('vocabcatcher-bubble .pw').allTextContents();
      for (const w of ['expert', 'infrastructure', 'unprecedented', 'goose', 'wetlands']) assert.ok(words.includes(w), `${w} in ${words}`);
      for (const w of ['the', 'say', 'was']) assert.ok(!words.includes(w), `common word ${w} hidden`);
      assert.match(await page.locator('vocabcatcher-bubble .prow', { hasText: 'unprecedented' }).textContent(), /chưa từng/);
      assert.equal(await page.locator('vocabcatcher-bubble .prow.saved .pw').allTextContents().then((a) => a.join()), 'goose');
      await page.screenshot({ path: path.join(SHOTS, '08-passage.png') });
    });

    await check('common words can be shown on request', async () => {
      await page.locator('vocabcatcher-bubble .more').click();
      await page.locator('vocabcatcher-bubble .pw', { hasText: /^say$/ }).waitFor({ timeout: 2000 });
      await page.locator('vocabcatcher-bubble .more').click();
      await page.locator('vocabcatcher-bubble .pw', { hasText: /^say$/ }).waitFor({ state: 'detached', timeout: 2000 });
    });

    await check('saving from the list keeps only the sentence that word came from', async () => {
      await page.locator('vocabcatcher-bubble .prow', { hasText: 'unprecedented' }).locator('.star').click();
      await page.locator('vocabcatcher-bubble .prow.saved', { hasText: 'unprecedented' }).waitFor({ timeout: 5000 });
      const w = await worker.evaluate(() => new Promise((resolve) => chrome.storage.local.get(['words'], (d) => resolve(d.words.unprecedented))));
      assert.equal(w.contexts[0].sentence, 'Experts say the infrastructure was unprecedented in scale.');
    });

    await check('a word in the list opens its details, and Back returns to the list', async () => {
      await page.locator('vocabcatcher-bubble .pword', { hasText: 'infrastructure' }).click();
      await page.locator('vocabcatcher-bubble .word', { hasText: /^infrastructure$/ }).waitFor({ timeout: 5000 });
      assert.match(await bubble(page).textContent(), /hạ tầng/);
      await page.screenshot({ path: path.join(SHOTS, '09-passage-detail.png') });
      await page.locator('vocabcatcher-bubble .back').click();
      await page.locator('vocabcatcher-bubble .plist').waitFor({ timeout: 2000 });
      await page.keyboard.press('Escape');
      await clearSelection(page);
    });

    await check('turning the site off in the popup stops lookups there', async () => {
      await worker.evaluate((host) => new Promise((resolve) => {
        chrome.storage.local.get(['settings'], (d) => {
          const s = Object.assign({ disabledHosts: [] }, d.settings);
          s.disabledHosts = s.disabledHosts.concat(host);
          chrome.storage.local.set({ settings: s }, resolve);
        });
      }), '127.0.0.1');
      await page.reload();
      await selectWord(page, 'p2', 'unprecedented');
      await page.waitForTimeout(900);
      assert.equal(await bubble(page).count(), 0);
      await worker.evaluate(() => new Promise((resolve) => chrome.storage.local.get(['settings'], (d) => {
        d.settings.disabledHosts = [];
        chrome.storage.local.set({ settings: d.settings }, resolve);
      })));
    });

    await check('double-tap mode: plain selections are ignored, double-click looks up', async () => {
      await worker.evaluate(() => new Promise((resolve) => chrome.storage.local.get(['settings'], (d) => {
        chrome.storage.local.set({ settings: Object.assign({}, d.settings, { trigger: 'dblclick' }) }, resolve);
      })));
      await page.reload();
      await selectWord(page, 'p2', 'unprecedented');
      await page.waitForTimeout(900);
      assert.equal(await bubble(page).count(), 0);
      await clearSelection(page);
      const box = await page.evaluate(() => {
        const n = document.getElementById('p1').querySelector('strong').firstChild;
        const r = document.createRange();
        r.selectNodeContents(n);
        const b = r.getBoundingClientRect();
        return { x: b.left + b.width / 2, y: b.top + b.height / 2 };
      });
      await page.mouse.dblclick(box.x, box.y);
      await page.locator('vocabcatcher-bubble .word', { hasText: /^mitigate$/ }).waitFor({ timeout: 5000 });
    });

    await check('no errors in the page or the service worker', async () => {
      assert.deepEqual(errors, []);
    });
  } catch (err) {
    failed = true;
    console.log('FAILED');
    console.error(err);
    for (const p of context.pages()) {
      await p.screenshot({ path: path.join(SHOTS, `fail-${context.pages().indexOf(p)}.png`) }).catch(() => {});
    }
    if (errors.length) console.error('collected errors:', errors);
  } finally {
    await context.close();
    server.close();
    fs.rmSync(userDir, { recursive: true, force: true });
  }
  console.log(failed ? '\nE2E FAILED' : `\nE2E passed (${step} checks). Screenshots: ${path.relative(ROOT, SHOTS)}`);
  process.exit(failed ? 1 : 0);
})();
