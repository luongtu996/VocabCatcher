#!/usr/bin/env node
/*
 * Chrome Web Store images, captured from the real extension (dist/chrome) in Vietnamese.
 *   npm run package && npm run store:assets
 * Writes design/store/screenshot-{1..5}.png (1280x800) and promo-small.png (440x280).
 */
'use strict';
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { chromium } = require('playwright-core');

const ROOT = path.join(__dirname, '..', '..');
const EXT = path.join(ROOT, 'dist', 'chrome');
const OUT = path.join(ROOT, 'design', 'store');
const RAW = fs.mkdtempSync(path.join(os.tmpdir(), 'vc-store-'));

const CAPTIONS = [
  ['Bôi đen một từ là thấy nghĩa', 'Nghĩa tiếng Việt, phiên âm IPA và phát âm, ngay trên trang bạn đang đọc'],
  ['Bôi đen cả đoạn', 'Lọc ra những từ đáng học, mỗi từ lưu kèm đúng câu chứa nó'],
  ['Ôn lại bằng chính câu bạn đã đọc', 'Lịch ôn FSRS: từ nào nhớ chắc thì lâu mới phải ôn lại'],
  ['Kho từ của riêng bạn', 'Tìm kiếm, ghi chú, xem lại câu gốc, xuất CSV sang Excel hay Anki'],
  ['Miễn phí, chạy offline', 'Không tài khoản, không quảng cáo, không thu thập dữ liệu'],
];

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
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    fs.createReadStream(path.join(ROOT, 'tests', 'fixtures', 'store-article.html')).pipe(res);
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

async function select(page, target) {
  await page.evaluate(({ id, word }) => {
    const el = document.getElementById(id);
    // Paragraph near the top, so the bubble has room below it.
    window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 70);
    const r = document.createRange();
    if (word) {
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const i = n.textContent.indexOf(word);
        if (i !== -1) { r.setStart(n, i); r.setEnd(n, i + word.length); break; }
      }
    } else {
      r.selectNodeContents(el);
    }
    getSelection().removeAllRanges();
    getSelection().addRange(r);
  }, target);
}

const dataUrl = (file) => `data:image/png;base64,${fs.readFileSync(file).toString('base64')}`;
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const FRAME_CSS = `
  * { box-sizing: border-box; }
  body { margin: 0; width: 1280px; height: 800px; overflow: hidden; font-family: system-ui, "Segoe UI", Roboto, "Noto Sans", sans-serif;
    background: linear-gradient(160deg, #0d8f7f 0%, #0a6d61 100%); color: #fff; }
  .cap { text-align: center; padding: 34px 60px 0; }
  .cap h1 { margin: 0; font-size: 40px; font-weight: 800; letter-spacing: -.01em; }
  .cap p { margin: 8px 0 0; font-size: 21px; opacity: .92; }
  .shot { position: absolute; left: 50%; top: 172px; transform: translateX(-50%); width: 1040px; height: 660px;
    border-radius: 14px 14px 0 0; overflow: hidden; box-shadow: 0 24px 60px rgba(0,0,0,.35); background: #fff; }
  .shot img { display: block; width: 100%; }
  .popup { position: absolute; right: 150px; top: 196px; width: 348px; border-radius: 12px; overflow: hidden;
    box-shadow: 0 18px 50px rgba(0,0,0,.45); }
  .popup img { display: block; width: 100%; }`;

async function frame(browser, file, [title, sub], shot, popup) {
  const page = await browser.newPage();
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.setContent(`<style>${FRAME_CSS}</style>
    <div class="cap"><h1>${esc(title)}</h1><p>${esc(sub)}</p></div>
    <div class="shot"><img src="${dataUrl(shot)}"></div>
    ${popup ? `<div class="popup"><img src="${dataUrl(popup)}"></div>` : ''}`);
  await page.screenshot({ path: path.join(OUT, file) });
  await page.close();
}

async function promo(browser) {
  const page = await browser.newPage();
  await page.setViewportSize({ width: 440, height: 280 });
  await page.setContent(`<style>
    body { margin: 0; width: 440px; height: 280px; display: flex; align-items: center; gap: 22px; padding: 0 34px;
      box-sizing: border-box; background: linear-gradient(160deg, #0d8f7f 0%, #0a6d61 100%); color: #fff;
      font-family: system-ui, "Segoe UI", Roboto, "Noto Sans", sans-serif; }
    img { width: 108px; height: 108px; border-radius: 24px; box-shadow: 0 10px 30px rgba(0,0,0,.3); flex: none; }
    h1 { margin: 0; font-size: 34px; font-weight: 800; letter-spacing: -.01em; }
    p { margin: 8px 0 0; font-size: 18px; line-height: 1.35; opacity: .95; }
  </style><img src="${dataUrl(path.join(ROOT, 'design', 'icon-1024.png'))}">
  <div><h1>VocabCatcher</h1><p>Tra từ Anh–Việt ngay khi đọc web. Lưu kèm câu gốc, ôn bằng flashcard.</p></div>`);
  await page.screenshot({ path: path.join(OUT, 'promo-small.png') });
  await page.close();
}

(async () => {
  if (!fs.existsSync(path.join(EXT, 'manifest.json'))) throw new Error('Run `npm run package` first.');
  fs.mkdirSync(OUT, { recursive: true });
  const server = await serve();
  const url = `http://127.0.0.1:${server.address().port}/`;
  const userDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vc-store-profile-'));
  const context = await chromium.launchPersistentContext(userDir, {
    executablePath: chromePath(),
    headless: false,
    locale: 'vi-VN',
    viewport: { width: 1040, height: 660 },
    deviceScaleFactor: 1,
    env: Object.assign({}, process.env, { LANGUAGE: 'vi', LANG: 'vi_VN.UTF-8' }),
    args: ['--headless=new', `--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--lang=vi'],
  });
  try {
    let [worker] = context.serviceWorkers();
    if (!worker) worker = await context.waitForEvent('serviceworker');
    const extUrl = (p) => `chrome-extension://${new URL(worker.url()).host}/${p}`;
    const bubble = (page) => page.locator('vocabcatcher-bubble .vc');
    const page = await context.newPage();
    await page.goto(url);
    const raw = (n) => path.join(RAW, `${n}.png`);

    // Save a few words first, so the review, word list and popup have something to show.
    for (const [id, word] of [['p1', 'vulnerable'], ['p1', 'unprecedented'], ['p3', 'scarce'], ['p3', 'consensus']]) {
      await select(page, { id, word });
      await page.locator('vocabcatcher-bubble .save').waitFor();
      await page.locator('vocabcatcher-bubble .save').click();
      await page.locator('vocabcatcher-bubble .save.done').waitFor();
      await page.keyboard.press('Escape');
    }

    // 1. One word.
    await select(page, { id: 'p1', word: 'inevitable' });
    await bubble(page).waitFor();
    await page.mouse.move(0, 0);
    await page.screenshot({ path: raw(1) });
    await page.keyboard.press('Escape');

    // 2. A paragraph.
    await select(page, { id: 'p2' });
    await page.locator('vocabcatcher-bubble .plist').waitFor();
    await page.locator('vocabcatcher-bubble .prow', { hasText: 'mitigate' }).locator('.star').click();
    await page.locator('vocabcatcher-bubble .prow.saved', { hasText: 'mitigate' }).waitFor();
    await page.mouse.move(0, 0);
    await page.screenshot({ path: raw(2) });
    await page.keyboard.press('Escape');
    await page.evaluate(() => getSelection().removeAllRanges());

    // 3. Review, answer side.
    const review = await context.newPage();
    await review.goto(extUrl('src/pages/review.html'));
    await review.locator('#card:not(.hidden)').waitFor();
    await review.locator('#show').click();
    await review.screenshot({ path: raw(3) });
    await review.close();

    // 4. Word list with one word opened.
    const words = await context.newPage();
    await words.goto(extUrl('src/pages/words.html'));
    await words.locator('li[data-lemma="unprecedented"] summary').click();
    await words.screenshot({ path: raw(4) });
    await words.close();

    // 5. Popup over the article.
    const popup = await context.newPage();
    await popup.setViewportSize({ width: 320, height: 420 });
    await popup.goto(extUrl('src/popup/popup.html'));
    await popup.locator('#total', { hasText: /\d/ }).waitFor();
    // Opened as a tab, the popup has no current site; show it as it looks over the article.
    await popup.waitForTimeout(400); // let popup.js finish wiring the switch first
    await popup.evaluate(() => {
      document.documentElement.style.overflow = 'hidden';
      document.body.style.overflow = 'hidden';
      document.getElementById('host').textContent = 'weeklyreader.example';
      const sw = document.getElementById('siteEnabled');
      sw.disabled = false;
      sw.checked = true;
    });
    const size = await popup.evaluate(() => ({
      width: Math.ceil(document.body.getBoundingClientRect().width), height: Math.ceil(document.body.getBoundingClientRect().height),
    }));
    await popup.setViewportSize(size);
    await popup.waitForTimeout(400); // switch animation
    await popup.screenshot({ path: raw('5-popup') });
    await popup.close();
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: raw(5) });

    const browser = context; // frames are rendered as plain pages in the same browser
    for (let i = 1; i <= 5; i++) {
      await frame(browser, `screenshot-${i}.png`, CAPTIONS[i - 1], raw(i), i === 5 ? raw('5-popup') : null);
    }
    await promo(browser);
    console.log(`Store images written to ${path.relative(ROOT, OUT)}/`);
  } finally {
    await context.close();
    server.close();
    fs.rmSync(userDir, { recursive: true, force: true });
    fs.rmSync(RAW, { recursive: true, force: true });
  }
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
