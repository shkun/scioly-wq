// Guards for new content: run these after adding lessons, cards, dates or plan days.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dayPlan, planRange, addDays } from '../site/js/logic.js';
import { figures, parts } from '../site/js/figures.js';
import { animals } from '../site/js/reef.js';
const site = new URL('../site/', import.meta.url);
const read = n => JSON.parse(readFileSync(new URL(`data/${n}.json`, site)));
const plan = read('plan'), settings = read('settings'), decks = read('cards'), lessons = read('lessons'), reef = read('reef');
const SECTIONS = ['e', 'r', 'w', 'h'];
const unique = a => assert.equal(new Set(a).size, a.length);

test('ids are unique', () => { unique(lessons.map(l => l.id)); unique(decks.flatMap(d => d.cards.map(c => c.id))); unique(decks.flatMap(d => d.cards.map(c => c.q + (c.pic ?? '')))); });
test('cards and lessons are complete', () => {
  for (const c of decks.flatMap(d => d.cards)) assert.ok(c.topic && c.q && c.a, c.id);
  for (const l of lessons) {
    assert.ok(l.title && l.mins && l.check.length, l.id);
    if (l.deep) assert.ok(l.deepMins && l.deepCheck.length, l.id);
    for (const [k, a, rows] of [...l.blocks, ...(l.deep ?? [])]) {
      assert.ok(['p', 'h', 'ul', 'ol', 'table', 'fig', 'key', 'fun', 'label', 'org'].includes(k), `${l.id} ${k}`);
      if (k === 'table') for (const r of rows) assert.equal(r.length, a.length, `${l.id} table row ${r[0]}`);
      if (k === 'label') assert.ok(parts[a], a);
      if (k === 'fig') assert.ok(figures[a], a);
      if (k === 'org') assert.ok(reef.some(o => o.id === a), a);
    }
  }
});
test('every task points at something that exists', () => {
  const [a, b] = planRange(plan);
  for (let d = a; d <= b; d = addDays(d, 1)) for (const t of dayPlan(plan, settings, d).tasks) {
    if (t.kind === 'lesson') assert.ok(lessons.some(l => l.id === t.id), `${d} ${t.id}`);
    else if (t.kind === 'cards') assert.ok(decks.some(x => x.id === t.deck), `${d} ${t.deck}`);
    else if (t.kind === 'test') assert.ok(settings.tests.some(x => x.n === t.n), d);
    else assert.ok(t.text, d);
  }
});
test('key dates are real, in order and inside the plan', () => {
  const [a, b] = planRange(plan); let last = '';
  for (const e of settings.dates.filter(e => e.date)) {
    for (const d of [e.date, e.end ?? e.date]) { assert.equal(addDays(d, 0), d); assert.ok(d >= a && d <= b && d >= last, e.title); last = d; }
  }
});
test('every lesson except a bonus is used in the plan', () => { const s = JSON.stringify(plan); for (const l of lessons.filter(l => !l.bonus)) assert.ok(s.includes(`"${l.id}"`), l.id); });
test('full chapters are complete and link to a source for more reading', () => {
  for (const l of lessons.filter(l => l.full)) {
    const f = JSON.parse(readFileSync(new URL(`data/full/${l.id}.json`, site)));
    assert.equal(f.mins, l.full);
    assert.ok(f.sections.length >= 5 && f.quiz.length >= 10, l.id);
    assert.match(f.book[1], /^https:\/\/((www|oceanservice|www\.fisheries)\.noaa\.gov|www\.(usgs|epa)\.gov|openstax\.org|www\.soinc\.org)\//);
    assert.equal(f.sections.flatMap(s => s[1]).filter(b => b[0] === 'fun').length, 1, `${l.id} light line`);
    for (const [title, blocks] of f.sections) for (const [k, a, rows] of blocks) {
      assert.ok(['p', 'sub', 'ul', 'ol', 'table', 'fig', 'key', 'fun', 'try'].includes(k), `${title} ${k}`);
      if (k === 'fig') assert.ok(figures[a], a);
      if (k === 'table') for (const r of rows) assert.equal(r.length, a.length, `${title}: ${r[0]}`);
      if (k === 'try') assert.ok(a && rows, title);
    }
  }
});
test('the topic checklist points at real lessons, cards and test questions', () => {
  const c = read('coverage'), topics = new Set(decks.flatMap(d => d.cards.map(k => `${d.id}:${k.topic}`)));
  assert.equal(c.length, 35);
  assert.deepEqual([...new Set(c.map(x => x.s))], SECTIONS);
  for (const x of c) {
    for (const l of x.lessons) assert.ok(lessons.some(y => y.id === l), `${x.topic}: ${l}`);
    for (const k of x.cards) assert.ok(topics.has(k), `${x.topic}: ${k}`);
    for (const [n, q] of Object.entries(x.tests)) {
      const nums = new Set(JSON.parse(readFileSync(new URL(`data/tests/${n}.json`, site))).filter(y => y.pts).map(y => parseInt(y.id)));
      for (const p of q.split(', ')) { const [a, b = a] = p.split(' to ').map(Number); for (let k = a; k <= b; k++) assert.ok(nums.has(k), `${x.topic}: test ${n}, question ${k}`); }
    }
    assert.ok(x.lessons.length && x.cards.length && Object.keys(x.tests).length, `topic not fully covered: ${x.topic}`);
  }
});
test('each lesson has one short light line', () => {
  for (const l of lessons) { const f = l.blocks.filter(b => b[0] === 'fun'); assert.equal(f.length, 1, l.id); assert.ok(f[0][1].length <= 110, l.id); }
});
test('every topic lesson has a deeper part', () => { for (const l of lessons) assert.ok(l.deep || l.bonus || l.s === 't', l.id); });
test('no answer key is stored in the public site', () => {
  for (const f of readdirSync(site, { recursive: true, withFileTypes: true }).filter(f => f.isFile())) {
    assert.doesNotMatch(f.name, /key|answer/i);
    assert.doesNotMatch(readFileSync(`${f.parentPath}/${f.name}`, 'utf8'), /answer key|"correct"|"answerKey"/i, f.name);
  }
});
test('online tests add up, are well formed and hold no answers', () => {
  const allowed = new Set(['id', 'sec', 'type', 'pts', 'q', 'opts', 'items', 'unit', 'fig', 'table', 'star']);
  for (const t of settings.tests) {
    const qs = JSON.parse(readFileSync(new URL(`data/tests/${t.n}.json`, site)));
    unique(qs.map(q => q.id));
    assert.equal(qs.reduce((n, q) => n + (q.pts ?? 0), 0), t.points, `test ${t.n}`);
    for (const q of qs) {
      for (const k in q) assert.ok(allowed.has(k), `test ${t.n}, question ${q.id} has "${k}"`);
      assert.ok(['info', 'mc', 'num', 'match', 'text'].includes(q.type) && SECTIONS.includes(q.sec), q.id);
      if (q.fig) assert.ok(figures[q.fig], q.fig);
      if (q.type === 'match') { unique(q.items); unique(q.opts); }
      if (q.fig?.startsWith('id-')) assert.deepEqual(q.opts, reef.map(o => o.name).sort(), 'an ID question offers every name');
    }
  }
});
test('the live site never shows sample numbers, and its Sheets are its own', () => {
  assert.equal(settings.sample, false);
  const url = /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/;
  for (const u of [settings.api, settings.testsApi]) if (u !== null) assert.match(u, url);
  if (settings.api) assert.notEqual(settings.api, settings.testsApi);
});
test('both Google scripts know the same nicknames as the site', () => {
  for (const f of ['Code.gs', 'Tests.gs']) assert.deepEqual(JSON.parse(readFileSync(new URL(`../backend/${f}`, import.meta.url), 'utf8').match(/KIDS = (\[.*?\])/)[1].replaceAll("'", '"')), settings.kids, f);
});
test('all 23 reef organisms are complete, drawn, taught once and on a naming card', () => {
  assert.deepEqual(['g', 'i', 'a'].map(r => reef.filter(o => o.region === r).length), [16, 4, 3]);
  assert.deepEqual(reef.map(o => o.id).sort(), [...animals].sort());
  const taught = lessons.flatMap(l => l.blocks.filter(b => b[0] === 'org').map(b => b[1]));
  assert.deepEqual(taught.sort(), [...animals].sort());
  for (const o of reef) {
    for (const k of ['name', 'photos', 'spot', 'eats', 'life', 'tells']) assert.ok(o[k], `${o.id} ${k}`);
    assert.ok(decks.find(d => d.id === 'r').cards.some(c => c.pic === o.id && c.a.startsWith(o.name)), o.id);
  }
});
test('a picture question never gives away its answer', () => { for (const id of animals) assert.deepEqual(figures[`id-${id}`]().match(/aria-label="[^"]*"|<text|<title/g), ['aria-label="Reef organism to identify"'], id); });
test('this site keeps its own saved progress, apart from the other study sites', () => assert.match(readFileSync(new URL('js/app.js', site), 'utf8'), /KEY = 'scioly-wq-v1'/));

test('the page checks every code file for updates before it starts', () => {
  const html = readFileSync(new URL('index.html', site), 'utf8'), listed = html.match(/\[('app'[^\]]*)\]/)[1].match(/\w+/g).sort();
  assert.deepEqual(listed, readdirSync(new URL('js/', site)).map(f => f.replace('.js', '')).sort());
});
