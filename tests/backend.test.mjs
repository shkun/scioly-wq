// Runs the real Code.gs against a pretend Google Sheet.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../site/js/logic.js';
import { backend } from './fake-sheet.mjs';

const D = '2026-12-28:0', E = '2026-12-28:1';

test('first visit creates the sheet and returns empty progress', () => {
  const b = backend();
  assert.deepEqual(b.get(), { kids: { Atharva: { done: {}, known: {} }, Yuvan: { done: {}, known: {} } }, ok: true });
  assert.equal(b.book.Progress.rows[0][0], 'Nickname');
});
test('saves one kid without touching the other', () => {
  const b = backend();
  assert.equal(b.post({ kid: 'Yuvan', done: { [D]: 100 }, known: { r1: 100, r2: -100 } }).ok, true);
  const k = b.get().kids;
  assert.deepEqual(k.Yuvan, { done: { [D]: 100 }, known: { r1: 100, r2: -100 } });
  assert.deepEqual(k.Atharva.done, {});
  assert.deepEqual(b.book.Progress.rows[2].slice(2, 4), [1, 1]);
});
test('two devices are combined and the latest change wins', () => {
  const b = backend();
  b.post({ kid: 'Atharva', done: { [D]: 100, [E]: 100 } });
  b.post({ kid: 'Atharva', done: { [D]: -200, [E]: 50 } });
  assert.deepEqual(b.get().kids.Atharva.done, { [D]: -200, [E]: 100 });
});
test('the script and the website merge the same way', () => {
  const b = backend(), a = { x: 5, y: -9, z: 1 }, c = { x: -7, y: 3, w: 2 };
  assert.deepEqual({ ...b.g.merge(a, c) }, L.merge(a, c));
  assert.deepEqual({ ...b.g.merge(c, a) }, L.merge(c, a));
});
test('unknown names, broken data and huge data are refused', () => {
  const b = backend();
  assert.match(b.post({ kid: 'Someone', done: {} }).error, /Unknown/);
  assert.match(b.post({ kid: '__proto__', done: {} }).error, /Unknown/);
  assert.equal(b.post('{oops').ok, false);
  assert.match(b.post('x'.repeat(50000)).error, /Too much/);
  assert.equal(b.locks.held, 0);
});
test('odd entries are dropped and future times are capped', () => {
  const b = backend(), far = Date.now() * 2;
  b.post({ kid: 'Atharva', done: { [D]: far, '=HACK()': 5, [E]: 'yes' }, known: { r1: null, r2: 3 } });
  const k = b.get().kids.Atharva;
  assert.ok(k.done[D] <= Date.now());
  assert.deepEqual([Object.keys(k.done), k.known], [[D], { r2: 3 }]);
});
test('a full season fits in one cell', () => {
  const b = backend(), done = {}, known = {};
  for (let d = '2026-12-28'; d <= '2027-04-30'; d = L.addDays(d, 1)) for (let k = 0; k < 5; k++) done[`${d}:${k}`] = Date.now();
  for (const s of 'erwhxc') for (let k = 0; k < 60; k++) known[s + k] = Date.now();
  assert.equal(b.post({ kid: 'Atharva', done, known }).ok, true);
});
test('a damaged cell does not break the other kid', () => {
  const b = backend();
  b.post({ kid: 'Yuvan', done: { [D]: 1 } }); b.post({ kid: 'Atharva', done: { [D]: 1 } });
  b.book.Progress.rows[1][4] = 'typed over';
  assert.deepEqual(b.get().kids.Atharva.done, {});
  assert.deepEqual(b.get().kids.Yuvan.done, { [D]: 1 });
});
