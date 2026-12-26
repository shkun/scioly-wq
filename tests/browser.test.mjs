// Opens the real site in Chromium at phone and desktop sizes.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { backend, grader } from './fake-sheet.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const types = { html: 'text/html', css: 'text/css', js: 'text/javascript', json: 'application/json' };
let server, browser, url;
before(async () => {
  server = createServer(async (q, r) => {
    const p = q.url === '/' ? '/index.html' : q.url.split('?')[0];
    try { const b = await readFile(new URL(`../site${p}`, import.meta.url)); r.writeHead(200, { 'content-type': types[p.split('.').pop()] ?? 'text/plain' }); r.end(b); } catch { r.writeHead(404); r.end(); }
  }).listen(0);
  await new Promise(r => server.once('listening', r));
  url = `http://localhost:${server.address().port}/`;
  browser = await chromium.launch();
});
after(async () => { await browser.close(); server.close(); });

async function open(t, { day = '2027-01-05', width = 390, who = 'Atharva', hash = '', sheet = null, grade = null } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: 800 }, timezoneId: 'America/Los_Angeles' });
  t.after(() => ctx.close());
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  t.after(() => assert.deepEqual(errors, []));
  await page.route(/fonts\./, r => r.abort());
  // Send the site's calls to the real script running on a pretend Sheet.
  // Tests never touch the real Sheet: its address is replaced here, and blocked as a backstop.
  await page.route('https://script.google.com/**', r => { errors.push('A test tried to reach the real Sheet'); return r.abort(); });
  await page.route('**/data/settings.json', async r => { const j = await (await r.fetch()).json(); await r.fulfill({ json: { ...j, sample: !sheet, api: sheet ? 'https://sheet.test/exec' : null, testsApi: grade ? 'https://grade.test/exec' : null } }); });
  if (grade) await page.route('https://grade.test/**', r => grade.down ? r.abort() : r.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: r.request().method() === 'POST' ? grade.post(r.request().postData()) : grade.get(new URL(r.request().url()).searchParams.get('attempt')) }));
  if (sheet) await page.route('https://sheet.test/**', r => sheet.down ? r.abort() : r.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: r.request().method() === 'POST' ? sheet.post(r.request().postData()) : sheet.get() }));
  await page.clock.setFixedTime(new Date(`${day}T17:00:00-08:00`));
  await page.goto(url + hash);
  if (who) await page.getByRole('button', { name: who }).click();
  if (who && hash) await page.goto(url + hash);
  return page;
}
const text = (p, s) => p.locator(s).innerText();

test('pick a name, no password, and it is remembered', async t => {
  const p = await open(t, { who: null });
  assert.equal(await p.locator('input[type=password]').count(), 0);
  await p.getByRole('button', { name: 'Yuvan' }).click();
  await p.reload();
  assert.equal(await text(p, '#who'), 'Yuvan');
});
test('today shows the right lesson and countdown', async t => {
  const p = await open(t);
  assert.equal(await text(p, 'h1'), 'Temperature and salinity');
  assert.match(await text(p, '#countdown'), /13[\s\S]*days to go[\s\S]*Horace Greeley/);
});
test('before the plan starts, the first day is shown', async t => {
  const p = await open(t, { day: '2026-12-26' });
  assert.equal(await text(p, 'h1'), 'Get set up');
  assert.match(await text(p, '.hero'), /In 2 days/);
});
test('ticks are saved separately for each kid', async t => {
  const p = await open(t);
  await p.locator('#k0').check();
  await p.reload();
  assert.ok(await p.locator('#k0').isChecked());
  await p.locator('#who').click();
  await p.getByRole('button', { name: 'Yuvan' }).click();
  assert.equal(await p.locator('#k0').isChecked(), false);
});
test('calendar highlights the event and opens a day', async t => {
  const p = await open(t, { hash: '#calendar' });
  assert.equal(await p.locator('.cal .key').count(), 7);
  assert.match(await text(p, '.dates'), /January 18 to January 24[\s\S]*February 14[\s\S]*February 27[\s\S]*March 13/);
  await p.locator('#next').click();
  assert.equal(await text(p, '#month'), 'February 2027');
  assert.equal(await p.locator('.cal .key').count(), 2);
  await p.locator('.cal a').first().click();
  await p.getByRole('heading', { name: 'Water tests in depth' }).waitFor();
});
test('cards flip, count as known, and can be hidden', async t => {
  const p = await open(t, { hash: '#cards-h' });
  const q = await text(p, '#card span');
  await p.locator('#card').click();
  assert.notEqual(await text(p, '#card span'), q);
  await p.locator('#know').click();
  assert.equal(await text(p, '#known'), '1 of 16 known');
  await p.locator('#hide').click();
  assert.match(await text(p, '#card small >> nth=0'), /1 of 15/);
});
test('a task opens its lesson, and the quick check reveals an answer', async t => {
  const p = await open(t);
  await p.getByRole('link', { name: 'Read', exact: true }).click();
  await p.waitForURL(/#guide-w1$/);
  await p.locator('summary').first().click();
  assert.ok(await p.locator('details p').first().isVisible());
});
test('parent sees both kids and cannot tick their tasks', async t => {
  const p = await open(t, { who: 'Parent' });
  assert.deepEqual(await p.locator('.report h2').allInnerTexts(), ['Atharva', 'Yuvan']);
  assert.equal(await p.locator('.decks-known').count(), 2);
  await p.goto(`${url}#day-2027-01-05`);
  await p.getByRole('heading', { name: 'Temperature and salinity' }).waitFor();
  assert.equal(await p.locator('input').count(), 0);
});
test('switching person always starts at the first page', async t => {
  const p = await open(t, { hash: '#cards-x' });
  await p.goto(`${url}#cards-x`);
  await p.getByRole('heading', { name: 'Flash cards' }).waitFor();
  await p.locator('#who').click();
  await p.getByRole('button', { name: 'Parent', exact: true }).click();
  await p.locator('.report').first().waitFor();
});
test('parent page does not scroll sideways on a phone', async t => {
  const p = await open(t, { who: 'Parent', width: 360 });
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
});
const until = async (f, m) => { for (let k = 0; k < 60; k++) { if (await f()) return; await new Promise(r => setTimeout(r, 100)); } assert.fail(m); };
test('with the Sheet: a tick reaches another device and the parent', async t => {
  const sheet = backend(), a = await open(t, { sheet });
  await a.locator('#k0').check();
  await until(() => sheet.get().kids.Atharva.done['2027-01-05:0'] > 0, 'never saved');
  const b = await open(t, { sheet });
  await until(() => b.locator('#k0').isChecked(), 'second device did not get the tick');
  const p = await open(t, { sheet, who: 'Parent' });
  await until(async () => /1 of 3/.test(await text(p, '.report >> nth=0')), 'parent did not see it');
  assert.equal(await p.locator('#sample').count(), 0);
});
test('with the Sheet down: ticks stay on the device and sync later', async t => {
  const sheet = backend(); sheet.down = true;
  const p = await open(t, { sheet });
  await p.locator('#k1').check();
  await until(async () => /on this device/.test(await text(p, '#saved')), 'no offline note');
  sheet.down = false;
  await p.reload();
  await until(() => sheet.get().kids.Atharva.done['2027-01-05:1'] > 0, 'did not sync after coming back');
});
test('a weekly task opens the deeper part of a lesson', async t => {
  const p = await open(t, { day: '2027-01-25' });
  await p.getByRole('link', { name: 'Read', exact: true }).click();
  await p.waitForURL(/#guide-r3-deep$/);
  await p.getByRole('heading', { name: 'Look-alikes' }).waitFor();
});
test('take a test: answer, leave, come back, hand in, see results', async t => {
  const grade = grader(), p = await open(t, { grade, hash: '#test-2' });
  await p.locator('#start').click();
  await p.locator('#q-1 .opt').first().click();
  await p.locator('#in-8').fill('42');
  await p.locator('#in-9').fill('My reason');
  assert.match(await text(p, '#count'), /^3 of 37/);
  await p.reload();
  await p.locator('#in-9').waitFor();
  assert.equal(await p.locator('#in-9').inputValue(), 'My reason');
  assert.ok(await p.locator('#q-1 input').first().isChecked());
  await p.locator('[data-m="7"]').first().selectOption({ index: 1 });
  await p.locator('#finish').click();
  assert.match(await text(p, '#end'), /34 questions not finished/);
  await p.locator('#send').click();
  await p.getByRole('heading', { name: '4 of 60 points' }).waitFor();
  assert.match(await text(p, '.hero, .field >> nth=0'), /1 written answer still to be graded/);
  assert.equal(grade.get().attempts.length, 1);
  await p.goto(`${url}#tests`);
  await p.getByText('Score: 4 of 60').waitFor();
});
test('if handing in fails, nothing is lost and a second try counts once', async t => {
  const grade = grader(), p = await open(t, { grade, hash: '#test-3' });
  await p.locator('#start').click();
  await p.locator('#in-8').fill('Keep me');
  grade.down = true;
  await p.locator('#send').click();
  await p.getByText('Your answers are safe').waitFor();
  grade.down = false;
  await p.locator('#send').click();
  await p.getByRole('heading', { name: /of 60 points/ }).waitFor();
  assert.equal(grade.get().attempts.length, 1);
  assert.equal(grade.book['To grade'].rows[1][5], 'Keep me');
});
test('a parent sees the first score, what is left to grade, and the answers', async t => {
  const grade = grader();
  grade.post({ id: 'firsttry1', kid: 'Yuvan', test: 2, answers: { 1: 'A', 2: 'A', 9: 'Because' } });
  grade.post({ id: 'secondtry2', kid: 'Yuvan', test: 2, answers: { 1: 'A' } });
  const p = await open(t, { who: 'Parent', sheet: backend(), grade });
  const row = p.locator('.report >> nth=1').locator('.scores li >> nth=1');
  await until(async () => /2\/60[\s\S]*1 to grade[\s\S]*Retake 1/.test(await row.innerText()), 'scores missing');
  await row.getByRole('link').click();
  await p.getByText('You said: Because').waitFor();
});
test('each kid has his own unfinished test', async t => {
  const p = await open(t, { grade: grader(), hash: '#test-2' });
  await p.locator('#start').click();
  await p.locator('#in-9').fill('Mine');
  await p.locator('#who').click();
  await p.getByRole('button', { name: 'Yuvan' }).click();
  await p.goto(`${url}#test-2`);
  await p.locator('#start').waitFor();
});
test('every test fits a phone and its pictures are complete', async t => {
  const p = await open(t, { grade: grader(), width: 360 });
  for (const n of [1, 2, 3, 4]) {
    await p.goto(`${url}#test-${n}`);
    await p.locator('#start').click();
    await p.locator('#send').waitFor();
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `test ${n}`);
    assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('figure svg text')].filter(x => { const b = x.getBoundingClientRect(), v = x.ownerSVGElement.getBoundingClientRect(); return b.left < v.left - 1 || b.right > v.right + 1; }).map(x => x.textContent)), []);
  }
});
test('the checklist lists topics and opens a lesson', async t => {
  const p = await open(t, { hash: '#guide' });
  await p.getByRole('link', { name: 'See the contest topic checklist' }).click();
  await p.locator('.topics li').first().waitFor();
  assert.match(await text(p, '.topics li >> nth=0'), /Flash cards: \d+[\s\S]*test 1/);
  await p.locator('.topics a').first().click();
  await p.waitForURL(/#guide-e2$/);
});
test('the reef page shows all 23 organisms and filters by region', async t => {
  const p = await open(t, { hash: '#reef' });
  assert.equal(await p.locator('.gallery .org').count(), 23);
  await p.getByRole('button', { name: 'Atlantic only' }).click();
  assert.deepEqual(await p.locator('.gallery h3').allInnerTexts(), ['Flamingo tongue snail', 'Gorgonian (sea fan)', 'Nassau grouper']);
});
test('a naming card shows a picture first and the name after a tap', async t => {
  const p = await open(t, { hash: '#cards-r' });
  await p.locator('#card .reef-pic').waitFor();
  assert.doesNotMatch(await text(p, '#card'), /shrimp/);
  await p.locator('#card').click();
  assert.match(await text(p, '#card'), /Banded coral shrimp\. Around the globe/);
});
test('a test asks for an organism by picture and marks the name', async t => {
  const grade = grader(), p = await open(t, { grade, hash: '#test-1' });
  await p.locator('#start').click();
  await p.locator('#q-11 .reef-pic').waitFor();
  assert.equal(await p.locator('#q-11 option').count(), 24);
  await p.locator('#q-11 select').selectOption('Banded coral shrimp');
  await p.locator('#send').click();
  await p.locator('.done-q .reef-pic').first().waitFor();
});
for (const width of [360, 1280]) test(`no page scrolls sideways at ${width}px`, async t => {
  const p = await open(t, { width });
  const ids = JSON.parse(await readFile(new URL('../site/data/lessons.json', import.meta.url))).flatMap(l => [`guide-${l.id}${l.deep ? '-deep' : ''}`, ...(l.full ? [`guide-${l.id}-full`] : [])]);
  for (const h of ['today', 'calendar', 'guide', 'reef', 'coverage', 'cards', 'tests', ...ids]) {
    await p.goto(`${url}#${h}`);
    await p.waitForFunction(() => document.querySelector('h1'));
    if (h.endsWith('-full')) await p.locator('#part-0').waitFor();
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), h);
    const cut = await p.evaluate(() => [...document.querySelectorAll('figure:not(.label) svg text')].filter(x => { const b = x.getBoundingClientRect(), v = x.ownerSVGElement.getBoundingClientRect(); return b.left < v.left - 1 || b.right > v.right + 1; }).map(x => x.textContent));
    assert.deepEqual(cut, [], `${h}: label cut off`);
  }
});

// A browser that visited minutes ago must still get new lessons, code and styles, all together.
// This uses its own server, because Playwright turns the browser's cache off when it intercepts calls.
test('a returning visitor gets an update right away', async t => {
  let version = 1;
  const srv = createServer(async (q, r) => {
    const p = q.url.split('?')[0] === '/' ? '/index.html' : q.url.split('?')[0];
    let b; try { b = await readFile(new URL(`../site${p}`, import.meta.url), 'utf8'); } catch { r.writeHead(404); return r.end(); }
    if (p === '/index.html') b = b.replace(/<link[^>]*googleapis[^>]*>/, '');
    if (p === '/data/settings.json') b = JSON.stringify({ ...JSON.parse(b), sample: false, api: null, testsApi: null });
    if (p === '/data/lessons.json') b = b.replace('"title":"Temperature and salinity"', `"title":"Temperature and salinity ${version}"`);
    if (p === '/js/figures.js') b += `\ndocument.documentElement.dataset.code = ${version};`;
    if (p === '/css/site.css') b += `\nbody{outline-offset:${version}px}`;
    const tag = `"${p}-${version}"`, head = { 'content-type': types[p.split('.').pop()] ?? 'text/plain', 'cache-control': 'max-age=600', etag: tag };
    if (q.headers['if-none-match'] === tag) { r.writeHead(304, head); return r.end(); }
    r.writeHead(200, head); r.end(b);
  }).listen(0);
  await new Promise(r => srv.once('listening', r));
  const ctx = await browser.newContext(), p = await ctx.newPage(), home = `http://localhost:${srv.address().port}/`;
  t.after(async () => { await ctx.close(); srv.closeAllConnections(); srv.close(); });
  const seen = async () => { await p.goto('about:blank'); await p.goto(home + '#guide-w1'); await p.locator('h1').waitFor(); };
  await p.goto(home); await p.getByRole('button', { name: 'Atharva' }).click();
  for (version of [1, 2]) {
    await seen();
    await p.waitForFunction(v => getComputedStyle(document.body).outlineOffset === `${v}px`, version, { timeout: 5000 });
    assert.equal(await text(p, 'h1'), `Temperature and salinity ${version}`);
    assert.equal(await p.evaluate(() => document.documentElement.dataset.code), String(version));
  }
});
