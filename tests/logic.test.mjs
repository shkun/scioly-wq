import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as L from '../site/js/logic.js';
const read = n => JSON.parse(readFileSync(new URL(`../site/data/${n}.json`, import.meta.url)));
const plan = read('plan'), settings = read('settings'), decks = read('cards');

test('day counts survive month, year and daylight saving changes', () => {
  assert.equal(L.daysBetween('2026-12-24', '2027-01-18'), 25);
  assert.equal(L.daysBetween('2027-03-13', '2027-03-15'), 2);
  assert.equal(L.addDays('2026-12-31', 1), '2027-01-01');
});
test('countdown picks the next dated event and skips undated ones', () => {
  const s = { dates: [{ id: 'b', date: '2027-02-02' }, { id: 'a', date: '2027-01-18' }, { id: 'c', date: null }] };
  assert.equal(L.countdown(s, '2026-12-24').id, 'a');
  assert.equal(L.countdown(s, '2027-01-18').days, 0);
  assert.equal(L.countdown(s, '2027-01-19').id, 'b');
  assert.equal(L.countdown(s, '2027-02-03'), null);
});
test('opening day stays inside the plan', () => {
  const [a, b] = L.planRange(plan);
  assert.equal(L.openingDay(plan, '2026-12-24'), a);
  assert.equal(L.openingDay(plan, '2027-01-05'), '2027-01-05');
  assert.equal(L.openingDay(plan, '2027-06-01'), b);
});
test('an event replaces the study plan on its date', () => {
  const s = { dates: [{ date: '2027-01-05', title: 'Moved event' }] };
  assert.equal(L.dayPlan(plan, s, '2027-01-05').title, 'Moved event');
  assert.equal(L.dayPlan(plan, { dates: [] }, '2027-01-05').title, 'Temperature and salinity');
});
test('every day in the range has tasks', () => {
  const [a, b] = L.planRange(plan);
  for (let d = a; d <= b; d = L.addDays(d, 1)) assert.ok(L.dayPlan(plan, settings, d)?.tasks.length, d);
  assert.equal(L.dayPlan(plan, settings, L.addDays(b, 1)), null);
});
test('a week-long event covers every day and counts as on now', () => {
  const s = { dates: [{ id: 'w', date: '2027-01-18', end: '2027-01-24', title: 'Window' }, { id: 'n', date: '2027-02-14', title: 'Next' }] };
  assert.equal(L.dayPlan(plan, s, '2027-01-24').title, 'Window');
  assert.notEqual(L.dayPlan(plan, s, '2027-01-25').title, 'Window');
  assert.deepEqual([L.countdown(s, '2027-01-20').id, L.countdown(s, '2027-01-20').days], ['w', 0]);
  assert.equal(L.countdown(s, '2027-01-25').id, 'n');
});
test('the day before an event includes packing', () => {
  for (const e of settings.dates) assert.match(JSON.stringify(L.dayPlan(plan, settings, L.addDays(e.date, -1))), /goggles, salinometer, (two )?calculators, pencils and the note sheet/, e.id);
});
test('the plan starts Dec 28, ramps up, then rests for New Year', () => {
  const n = ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01'].map(d => L.dayPlan(plan, settings, d).tasks.length);
  assert.equal(L.planRange(plan)[0], '2026-12-28');
  assert.deepEqual(n, [3, 3, 4, 1, 1]);
});
test('from Jan 2: three tasks on school days, four or five on weekends', () => {
  for (let d = '2027-01-02'; d <= plan.end; d = L.addDays(d, 1)) {
    const e = L.eventOn(settings, d), n = L.dayPlan(plan, settings, d).tasks.length;
    if (e && !e.end) continue; // in-person event days stay light
    assert.ok(L.weekend(d) ? n === 4 || n === 5 : n === 3, `${d} has ${n}`);
  }
});
test('parent summary counts days, cards and scores', () => {
  const d = { plan, settings, cards: decks }, kid = { done: { '2026-12-28:0': 1, '2026-12-28:1': 1, '2026-12-28:2': 1, '2026-12-29:0': 1, '2026-12-31:0': -1, '2027-01-01:0': 1, '2027-01-02:0': 1 }, known: { e0: 1 }, scores: { 1: 70 } };
  const s = L.summary(d, kid, '2027-01-02');
  assert.deepEqual(s.days.map(x => x.state), ['full', 'some', 'none', 'none', 'full', 'open']);
  assert.deepEqual([s.full, s.today.done, s.today.total, s.known, s.cards], [2, 1, 4, 1, L.cardsIn(decks, 'all').length]);
  assert.deepEqual([s.scores[0].got, s.scores[1].got], [70, null]);
  assert.equal(s.weak, 'Reef ID');
});
test('parent summary copes with no progress and dates outside the plan', () => {
  const d = { plan, settings, cards: decks };
  assert.deepEqual([L.summary(d, L.blankKid(), '2026-12-24').today, L.summary(d, {}, '2026-12-24').weak], [null, null]);
  assert.equal(L.summary(d, {}, '2027-06-01').days.at(-1).day, plan.end);
});
test('merging devices: the latest change wins, in either order', () => {
  const phone = { a: 10, b: 20, c: 5 }, laptop = { a: -15, b: 12, d: 7 }, want = { a: -15, b: 20, c: 5, d: 7 };
  assert.deepEqual(L.merge(phone, laptop), want);
  assert.deepEqual(L.merge(laptop, phone), want);
});
test('month grid lines up with weekdays', () => {
  const g = L.monthGrid(2027, 0);
  assert.equal(g[0][5], '2027-01-01');
  assert.ok(g.every(w => w.length === 7));
  assert.equal(g.flat().filter(Boolean).length, 31);
});
test('damaged saves start fresh', () => {
  assert.deepEqual(L.readState('{oops'), { who: null, kids: {} });
  assert.deepEqual(L.readState(null), { who: null, kids: {} });
});
test('toggle keeps the time and does not change the original', () => {
  const a = { x: 1 };
  assert.deepEqual(L.toggle(a, 'y', true, 5), { x: 1, y: 5 });
  assert.equal(L.isOn(L.toggle(a, 'x', false, 5), 'x'), false);
  assert.deepEqual(a, { x: 1 });
});
test('text is escaped before formatting', () => assert.equal(L.rich('**a** <b>'), '<b>a</b> &lt;b&gt;'));
test('decks filter by id', () => { assert.equal(L.cardsIn(decks, 'h').length, 16); assert.equal(L.cardsIn(decks, 'all').length, decks.reduce((n, d) => n + d.cards.length, 0)); });
