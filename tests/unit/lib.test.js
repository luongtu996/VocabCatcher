/* Unit tests for extension/src/lib. Run: npm test (node --test). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..', '..');
const LIB = path.join(ROOT, 'extension', 'src', 'lib');
const segment = require(path.join(LIB, 'segment.js'));
const lemma = require(path.join(LIB, 'lemma.js'));
const dict = require(path.join(LIB, 'dict.js'));
const fsrs = require(path.join(LIB, 'fsrs.js'));
const store = require(path.join(LIB, 'store.js'));

const DICT_DIR = path.join(ROOT, 'extension', 'dict');
const fileLoader = async (name) => JSON.parse(fs.readFileSync(path.join(DICT_DIR, `${name}.json`), 'utf8'));

// ------------------------------------------------------------------ segment

test('segment.wordAt finds the word under an offset', () => {
  const t = 'Communities proved remarkably resilient after the storm.';
  assert.deepEqual(segment.wordAt(t, t.indexOf('resilient') + 3), { word: 'resilient', index: 30 });
  assert.equal(segment.wordAt('one - two', 4), null); // on the dash, away from both words
});

test('segment.sentenceAt returns only the sentence containing the index', () => {
  const t = 'First one here. Communities proved remarkably resilient. Last one.';
  assert.equal(segment.sentenceAt(t, t.indexOf('resilient')), 'Communities proved remarkably resilient.');
});

test('segment.sentenceAt ignores line breaks from HTML source formatting', () => {
  const t = 'Coastal cities live with the sea. Higher tides\n      and stronger storms make them more vulnerable every\n  year. Next one.';
  assert.equal(segment.sentenceAt(t, t.indexOf('vulnerable')),
    'Higher tides and stronger storms make them more vulnerable every year.');
});

test('segment.sentenceAt clips long sentences around the word', () => {
  const long = 'word '.repeat(100) + 'target ' + 'word '.repeat(100) + '.';
  const s = segment.sentenceAt(long, long.indexOf('target'));
  assert.ok(s.length <= segment.MAX_CONTEXT + 2);
  assert.ok(s.includes('target'));
  assert.ok(s.startsWith('…') && s.endsWith('…'));
});

test('segment.wordsIn lists lookup-able words with their offsets', () => {
  const t = 'In 2024, the “resilient” town—rebuilt fast.';
  assert.deepEqual(segment.wordsIn(t).map((x) => x.word), ['In', 'the', 'resilient', 'town', 'rebuilt', 'fast']);
  const r = segment.wordsIn(t).find((x) => x.word === 'resilient');
  assert.equal(t.slice(r.index, r.index + 9), 'resilient');
});

test('segment.isPassage: several words yes; one word, numbers only or a whole page no', () => {
  assert.equal(segment.isPassage('The geese returned to the wetlands.'), true);
  assert.equal(segment.isPassage('take after'), true);
  assert.equal(segment.isPassage(' resilient, '), false);
  assert.equal(segment.isPassage('12 34'), false);
  assert.equal(segment.isPassage('word '.repeat(segment.MAX_PASSAGE)), false);
});

test('segment.fromSelection accepts one word with punctuation, rejects phrases and numbers', () => {
  assert.equal(segment.fromSelection(' resilient, '), 'resilient');
  assert.equal(segment.fromSelection('“Hello”'), 'Hello');
  assert.equal(segment.fromSelection("don't"), "don't");
  assert.equal(segment.fromSelection('take after'), null);
  assert.equal(segment.fromSelection('2026'), null);
  assert.equal(segment.fromSelection(''), null);
});

// ------------------------------------------------------------------ lemma

test('lemma.normalize handles case, apostrophes and contractions', () => {
  assert.equal(lemma.normalize('Resilient'), 'resilient');
  assert.equal(lemma.normalize('Don’t'), 'do');
  assert.equal(lemma.normalize("won't"), 'will');
  assert.equal(lemma.normalize("children's"), 'children');
  assert.equal(lemma.normalize("it's"), 'it');
  assert.equal(lemma.normalize("teachers'"), 'teachers');
});

test('lemma.candidates covers common inflections', () => {
  for (const [form, base] of [['running', 'run'], ['making', 'make'], ['studies', 'study'], ['went', 'go'],
    ['bigger', 'big'], ['rapidly', 'rapid'], ['boxes', 'box'], ['stole', 'steal'], ['happier', 'happy']]) {
    assert.ok(lemma.candidates(form).includes(base), `${form} -> ${base}`);
  }
});

test('lemma IRREGULAR matches tools/dict-build/common.py', () => {
  const py = execFileSync('python3', ['-I', '-c',
    'import sys,json; sys.path.insert(0, sys.argv[1]); from common import IRREGULAR; print(json.dumps(IRREGULAR))',
    path.join(ROOT, 'tools', 'dict-build')]).toString();
  assert.deepEqual(Object.assign({}, lemma.IRREGULAR), JSON.parse(py));
});

test('lemma.candidates agrees with the Python lemmatiser', () => {
  const words = ['running', 'studies', 'happier', 'stopped', 'boxes', 'quickly', 'went', 'makes', 'tried', 'biggest'];
  const py = execFileSync('python3', ['-I', '-c',
    'import sys,json; sys.path.insert(0, sys.argv[1]); from common import lemma_candidates as c; ' +
    'print(json.dumps({w: c(w) for w in json.loads(sys.argv[2])}))',
    path.join(ROOT, 'tools', 'dict-build'), JSON.stringify(words)]).toString();
  const expected = JSON.parse(py);
  for (const w of words) assert.deepEqual(lemma.candidates(w), expected[w], w);
});

// ------------------------------------------------------------------ dict

test('dict.lookup: direct hit, inflection, irregular, forms map, contraction, miss', async () => {
  const d = dict.createDictionary(fileLoader);
  const cases = [['resilient', 'resilient'], ['Stopped', 'stop'], ['went', 'go'], ['geese', 'goose'],
    ['neighbors', 'neighbour'], ['Don’t', 'do'], ['happier', 'happy']];
  for (const [surface, head] of cases) {
    const r = await d.lookup(surface);
    assert.ok(r, `no result for ${surface}`);
    assert.ok(r.headword === head || (r.alt && r.alt.headword === head), `${surface} -> ${r.headword}/${r.alt && r.alt.headword}`);
    assert.equal(r.surface, surface);
    assert.ok(r.entry.s.length > 0);
  }
  assert.equal(await d.lookup('qwrtzx'), null);
  assert.equal(await d.lookup('constructor'), null);
  assert.equal(await d.lookup('__proto__'), null);
});

test('dict.lookup offers the base form when an inflection has its own entry', async () => {
  const d = dict.createDictionary(fileLoader);
  const r = await d.lookup('running');
  assert.equal(r.headword, 'running');
  assert.equal(r.alt.headword, 'run');
  assert.equal((await d.lookup('resilient')).alt, undefined);
  assert.equal((await d.lookup('went')).headword, 'go');
});

test('dict loads each shard once and retries after a failure', async () => {
  let calls = 0;
  let fail = true;
  const d = dict.createDictionary(async (name) => {
    calls += 1;
    if (fail && name === 'r') { fail = false; throw new Error('boom'); }
    return fileLoader(name);
  });
  await assert.rejects(d.lookup('resilient'));
  assert.ok(await d.lookup('resilient'));
  assert.ok(await d.lookup('run'));
  assert.equal(calls, 3); // r (failed), then r + forms; everything cached for 'run'
});

test('dict.summarize flattens meanings', async () => {
  const d = dict.createDictionary(fileLoader);
  const s = dict.summarize((await d.lookup('run')).entry);
  assert.equal(s.ipa, 'rʌn');
  assert.equal(s.pos, 'n');
  assert.ok(s.meanings.length >= 2 && s.meanings.length <= 6);
  assert.ok(s.meanings.every((m) => m.pos && m.text));
});

// ------------------------------------------------------------------ fsrs

test('fsrs reproduces the fixture vectors', () => {
  const v = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'fsrs-vectors.json'), 'utf8'));
  for (const [name, steps] of Object.entries(v.scenarios)) {
    let card = fsrs.newCard(v.t0);
    for (const st of steps) {
      const res = fsrs.review(card, st.rating, st.now);
      assert.deepEqual(res.card, st.card, `${name} step`);
      assert.deepEqual(res.log, st.log);
      card = res.card;
    }
  }
});

test('fsrs intervals grow with better ratings and never go below one day in review', () => {
  let card = fsrs.newCard(0);
  card = fsrs.review(card, 3, 0).card;
  card = fsrs.review(card, 3, card.due).card;
  const p = fsrs.preview(card, card.due);
  assert.ok(p[1] < p[2] && p[2] < p[3] && p[3] < p[4], JSON.stringify(p));
  assert.ok(p[2] >= fsrs.DAY);
  assert.throws(() => fsrs.review(card, 5, 0), RangeError);
});

test('fsrs.formatInterval', () => {
  assert.equal(fsrs.formatInterval(fsrs.MINUTE, 'vi'), '1 phút');
  assert.equal(fsrs.formatInterval(10 * fsrs.MINUTE, 'vi'), '10 phút');
  assert.equal(fsrs.formatInterval(3 * fsrs.DAY, 'vi'), '3 ngày');
  assert.equal(fsrs.formatInterval(45 * fsrs.DAY, 'vi'), '1,5 tháng');
  assert.equal(fsrs.formatInterval(400 * fsrs.DAY, 'en'), '1.1y');
});

// ------------------------------------------------------------------ store

const NOW = Date.UTC(2026, 5, 1, 12, 0, 0);
const sample = (extra) => Object.assign({ lemma: 'resilient', surface: 'resilient', ipa: 'rɪˈzɪljənt', pos: 'adj',
  meanings: [{ pos: 'adj', text: 'Kiên cường' }], sentence: 'They were resilient.', url: 'https://a.example', title: 'A' }, extra);

test('store.saveWord creates once, then merges surface forms and contexts', async () => {
  const s = store.createStore(store.memoryStorage());
  assert.equal((await s.saveWord(sample(), NOW)).isNew, true);
  const r = await s.saveWord(sample({ surface: 'Resiliently', sentence: 'Second sentence.' }), NOW + 1);
  assert.equal(r.isNew, false);
  assert.deepEqual(r.word.surfaceForms, ['resiliently']);
  assert.deepEqual(r.word.contexts.map((c) => c.sentence), ['Second sentence.', 'They were resilient.']);
  await s.saveWord(sample({ sentence: 'They were resilient.' }), NOW + 2); // duplicate sentence ignored
  assert.equal((await s.getWord('resilient')).contexts.length, 2);
  for (let i = 0; i < 10; i++) await s.saveWord(sample({ sentence: `S${i}` }), NOW + 10 + i);
  assert.equal((await s.getWord('resilient')).contexts.length, store.MAX_CONTEXTS);
});

test('store serialises concurrent saves', async () => {
  const s = store.createStore(store.memoryStorage());
  await Promise.all(['a1', 'b2', 'c3', 'd4', 'e5'].map((l) => s.saveWord(sample({ lemma: l }), NOW)));
  assert.deepEqual((await s.savedLemmas()).sort(), ['a1', 'b2', 'c3', 'd4', 'e5']);
});

test('store review queue: due cards first, then limited new cards; stats and streak', async () => {
  const s = store.createStore(store.memoryStorage());
  await s.updateSettings({ newPerDay: 2 });
  for (const [i, l] of ['alpha', 'beta', 'gamma', 'delta'].entries()) await s.saveWord(sample({ lemma: l }), NOW + i);
  assert.deepEqual(await s.reviewQueue(NOW + 10), ['alpha', 'beta']);
  await s.answer('alpha', 3, NOW + 20); // learning, due in 10 min
  assert.deepEqual(await s.reviewQueue(NOW + 30), ['beta']); // one new left today
  assert.deepEqual(await s.reviewQueue(NOW + 20 + 11 * fsrs.MINUTE), ['alpha', 'beta']);
  const st = await s.stats(NOW + 40);
  assert.equal(st.total, 4);
  assert.equal(st.reviewedToday, 1);
  assert.equal(st.streak, 1);
  assert.equal(st.dueCount, 1); // alpha not due yet, one new card left
  // next day: new-card budget resets
  assert.deepEqual((await s.reviewQueue(NOW + fsrs.DAY)).slice(-2), ['beta', 'gamma']);
});

test('store settings ignore unknown keys; delete; update; csv; pending outbox', async () => {
  const s = store.createStore(store.memoryStorage());
  const st = await s.updateSettings({ trigger: 'dblclick', evil: 1 });
  assert.equal(st.trigger, 'dblclick');
  assert.equal(st.evil, undefined);
  await s.saveWord(sample({ sentence: 'He said "hi", then left.' }), NOW);
  assert.ok((await s.exportCsv()).includes('"He said ""hi"", then left."'));
  await s.updateWord('resilient', { userNote: 'note', card: 'ignored' });
  assert.equal((await s.getWord('resilient')).userNote, 'note');
  assert.equal(await s.deleteWord('resilient'), true);
  assert.equal(await s.deleteWord('resilient'), false);
  await s.addPending({ type: 'SAVE_WORD' });
  await s.addPending({ type: 'DELETE_WORD' });
  assert.equal((await s.takePending()).length, 2);
  assert.equal((await s.takePending()).length, 0);
});

// ------------------------------------------------------------------ packaging

test('Chrome package drops nativeMessaging and keeps everything else', () => {
  const { chromeManifest } = require(path.join(__dirname, '..', '..', 'tools', 'package.js'));
  const src = JSON.parse(require('fs').readFileSync(path.join(__dirname, '..', '..', 'extension', 'manifest.json'), 'utf8'));
  const m = chromeManifest(src);
  assert.deepEqual(m.permissions, src.permissions.filter((p) => p !== 'nativeMessaging'));
  assert.ok(!m.permissions.includes('nativeMessaging'));
  assert.deepEqual(m.host_permissions, src.host_permissions);
  assert.deepEqual(m.content_scripts, src.content_scripts);
  assert.ok(src.permissions.includes('nativeMessaging'), 'Safari source manifest is left untouched');
});
