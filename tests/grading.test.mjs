// Runs the real Tests.gs with invented answers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { grader } from './fake-sheet.mjs';
const KEYS = [[7, 1, 'mc', 1, 'B', '', 'Pick'], [7, 2, 'num', 2, 7.5, 0.05, 'Count'], [7, '3a', 'match', 4, 'x | y | z | x', '', 'Match'], [7, '3b', 'text', 2, 'Good one', '', 'Explain'], [7, '3c', 'text', 1, 'Other', '', 'Name']];
const sent = (id, answers, more) => ({ id: `attempt${id}`, kid: 'Atharva', test: 7, minutes: 12.4, answers, ...more });
const byId = r => Object.fromEntries(r.questions.map(q => [q.id, q]));

test('marks choices, numbers and partly right matches', () => {
  const b = grader(KEYS), r = b.post(sent(1, { 1: 'B', 2: '7.5 L/min', '3a': ['x', 'y', 'x', ''], '3b': 'My idea' })).review, q = byId(r);
  assert.deepEqual([q[1].got, q[2].got, q['3a'].got, q['3b'].got, q['3c'].got], [1, 2, 2, null, 0]);
  assert.deepEqual([r.got, r.of, r.pending, r.tries, r.minutes], [5, 10, 1, 1, 12]);
});
test('numbers accept commas and units, and refuse near misses', () => {
  const b = grader([[7, 1, 'num', 1, 4000, '', 'q'], [7, 2, 'num', 1, 7.5, 0.05, 'q'], [7, 3, 'num', 1, 20, '', 'q']]);
  const got = a => b.g.grade({ type: 'num', pts: 1, answer: String(a[0]), tol: a[1] }, a[2]);
  assert.deepEqual([[4000, '', '4,000 mL'], [7.5, .05, '7.52'], [7.5, .05, '7.6'], [20, '', 'about 20'], [20, '', ''], [20, '', 'twenty'], [0.5, '', '.5']].map(got), [1, 1, 0, 1, 0, 0, 1]);
});
test('a parent’s points in the Sheet raise the score, within limits', () => {
  const b = grader(KEYS); b.post(sent(1, { 1: 'B', '3b': 'My idea', '3c': 'A name' }));
  const rows = b.book['To grade'].rows;
  assert.deepEqual(rows[1].slice(1, 8), ['Atharva', 7, '3b', 'Explain', 'My idea', 'Good one', 2]);
  rows[1][8] = 1.5; rows[2][8] = 99;
  const a = b.get().attempts[0];
  assert.deepEqual([a.got, a.pending], [3.5, 0]);
  rows[1][8] = 'good';
  assert.equal(b.get().attempts[0].pending, 1);
});
test('the list of attempts never contains answers', () => {
  const b = grader(KEYS); b.post(sent(1, { 1: 'A', '3b': 'My idea' }));
  assert.deepEqual(Object.keys(b.get().attempts[0]).sort(), ['at', 'got', 'id', 'kid', 'minutes', 'of', 'pending', 'test', 'tries']);
  assert.doesNotMatch(JSON.stringify(b.get()), /Good one|My idea/);
});
test('answers come only with a test that was handed in', () => {
  const b = grader(KEYS);
  assert.equal(b.get('nothing11').ok, false);
  b.post(sent(1, {}));
  assert.equal(byId(b.get('attempt1').review)[1].good, 'B');
});
test('sending the same test twice counts once; a new one is a retake', () => {
  const b = grader(KEYS); b.post(sent(1, { 1: 'B' })); b.post(sent(1, { 1: 'B' }));
  assert.equal(b.get().attempts.length, 1);
  assert.equal(b.post(sent(2, { 1: 'B' })).review.tries, 2);
  assert.equal(b.post(sent(3, {}, { kid: 'Yuvan' })).review.tries, 1);
});
test('bad requests are refused and the lock is released', () => {
  const b = grader(KEYS);
  for (const x of [sent(1, {}, { kid: 'Nobody' }), sent(1, {}, { test: 9 }), sent(1, {}, { id: '../x' }), '{oops', 'x'.repeat(50000)]) assert.equal(b.post(x).ok, false);
  assert.equal(b.locks.held, 0);
  assert.equal(b.post(sent(1, null)).ok, true);
});
test('an answer that looks like a formula is stored as text', () => {
  const b = grader(KEYS); b.post(sent(1, { '3b': '=IMPORTXML("bad")' }));
  assert.equal(b.book['To grade'].rows[1][5], '=IMPORTXML("bad")');
});
test('the grading tab grows past 1,000 rows', () => {
  const many = Array.from({ length: 40 }, (_, k) => [7, k + 1, 'text', 1, 'ok', '', 'q']), b = grader(many), answers = Object.fromEntries(many.map(r => [r[1], 'mine']));
  for (let k = 10; k < 40; k++) assert.equal(b.post(sent(k, answers)).ok, true, `attempt ${k}`);
  assert.equal(b.book['To grade'].rows.length, 1201);
});
