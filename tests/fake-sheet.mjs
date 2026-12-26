// The real Google scripts, running on a pretend Sheet.
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
const read = p => readFileSync(new URL(p, import.meta.url), 'utf8');

function run(file, tabs = {}) {
  const book = {}, locks = { held: 0 };
  // Like a real Sheet, a leading apostrophe marks text and is not part of the value.
  const store = v => typeof v === 'string' && v.startsWith("'") ? v.slice(1) : v;
  const make = (rows = [], max = 1000) => ({ rows, getMaxRows: () => max, insertRowsAfter: (_, n) => { max += n; }, setFrozenRows() {}, getLastRow: () => rows.length, getRange: (r, c, h, w) => ({
    getValues: () => Array.from({ length: h }, (_, i) => Array.from({ length: w }, (_, j) => rows[r - 1 + i]?.[c - 1 + j] ?? '')),
    setValues: v => v.forEach((row, i) => { if (r + i > max) throw Error('past the last row'); if (row.length !== w) throw Error('wrong width'); if (row.some(x => typeof x === 'string' && /^=/.test(x))) throw Error('a formula was written'); rows[r - 1 + i] = Array.from(row, store); }) }) });
  for (const [n, rows] of Object.entries(tabs)) book[n] = make(rows);
  const g = vm.createContext({
    SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: n => book[n] ?? null, getSheets: () => Object.values(book), insertSheet: n => (book[n] = make()) }) },
    LockService: { getScriptLock: () => ({ waitLock() { locks.held++; }, releaseLock() { locks.held--; } }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: t => ({ text: t, setMimeType() { return this; } }) },
  });
  vm.runInContext(read(`../backend/${file}`), g);
  return { g, book, locks,
    get: attempt => { g.cache = null; return JSON.parse(g.doGet({ parameter: attempt ? { attempt } : {} }).text); },
    post: b => { g.cache = null; return JSON.parse(g.doPost({ postData: { contents: typeof b === 'string' ? b : JSON.stringify(b) } }).text); } };
}
export const backend = () => run('Code.gs');

// Invented answers for the real questions, so no true answer is ever in this public repository.
export function madeUpKeys(n) {
  return JSON.parse(read(`../site/data/tests/${n}.json`)).filter(q => q.type !== 'info').map(q => [n, q.id, q.type, q.pts,
    { mc: 'A', num: 42, text: 'A made-up good answer' }[q.type] ?? q.items.map(() => q.opts[0]).join(' | '), q.type === 'num' ? 0.5 : '', q.q]);
}
export const grader = (rows = [1, 2, 3, 4].flatMap(madeUpKeys)) => run('Tests.gs', { 'SciOly answer keys': [['Test', 'Question', 'Type', 'Points', 'Answer', 'Allowed difference', 'Question text'], ...rows] });
