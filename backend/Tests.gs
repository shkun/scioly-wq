/**
 * @OnlyCurrentDoc
 * Grades online tests. Belongs in the PRIVATE answer-key Sheet, and can open only that Sheet.
 * Tabs: "Keys" (answers), "Attempts" (one row per test taken), "To grade" (written answers for a parent).
 */
var KIDS = ['Atharva', 'Yuvan'];
var ATT = ['Attempt', 'Nickname', 'Test', 'Try', 'Submitted', 'Minutes', 'Points scored by the site', 'Points possible', 'Data (do not edit)'];
var GRADE = ['Attempt', 'Nickname', 'Test', 'Question', 'Question text', 'Their answer', 'Good answer', 'Points possible', 'Points earned (type here)'];
var MAX_ATTEMPTS = 300;

function doGet(e) {
  return reply(function () {
    var id = e && e.parameter && e.parameter.attempt, all = attempts();
    if (!id) return { attempts: all.map(brief) };
    var one = all.filter(function (a) { return a.id === id; })[0];
    if (!one) throw new Error('No such attempt');
    return { review: review(one) };
  });
}

function doPost(e) {
  return reply(function () {
    var text = (e && e.postData && e.postData.contents) || '';
    if (text.length > 40000) throw new Error('Too much data');
    var body = JSON.parse(text), n = Number(body.test);
    if (KIDS.indexOf(body.kid) < 0) throw new Error('Unknown nickname');
    if (!/^[a-z0-9]{8,40}$/.test(body.id || '')) throw new Error('Bad attempt id');
    var keys = keysFor(n);
    if (!keys.length) throw new Error('No such test');
    var lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      var all = attempts(), same = all.filter(function (a) { return a.id === body.id; })[0];
      if (same) return { review: review(same) }; // the same test sent twice counts once
      if (all.length >= MAX_ATTEMPTS) throw new Error('The answer sheet is full');
      var got = {}, given = {}, auto = 0, of = 0, rows = [];
      keys.forEach(function (k) {
        var a = tidy((body.answers || {})[k.q]);
        given[k.q] = a;
        of += k.pts;
        if (k.type === 'text') {
          if (a) rows.push([body.id, body.kid, n, k.q, k.text, safe(a), k.answer, k.pts, '']);
          else got[k.q] = 0;
        } else { got[k.q] = grade(k, a); auto += got[k.q]; }
      });
      var tries = all.filter(function (a) { return a.kid === body.kid && a.test === n; }).length + 1;
      var minutes = Math.max(0, Math.min(600, Math.round(Number(body.minutes) || 0)));
      if (rows.length) add(tab('To grade', GRADE), rows);
      add(tab('Attempts', ATT), [[body.id, body.kid, n, tries, new Date(), minutes, round(auto), of, JSON.stringify({ given: given, got: got })]]);
      return { review: review(attempts().filter(function (a) { return a.id === body.id; })[0]) };
    } finally { lock.releaseLock(); }
  });
}

/** Points for one answer the site can mark by itself. */
function grade(k, a) {
  if (k.type === 'mc') return a === k.answer ? k.pts : 0;
  if (k.type === 'num') {
    var v = number(a);
    return v !== null && Math.abs(v - Number(k.answer)) <= Number(k.tol || 0) + 1e-9 ? k.pts : 0;
  }
  var want = k.answer.split(' | '), have = Array.isArray(a) ? a : [];
  var right = want.filter(function (w, i) { return have[i] === w; }).length;
  return round(k.pts * right / want.length);
}

function number(a) {
  var m = String(a == null ? '' : a).replace(/,/g, '').match(/-?\d*\.?\d+/);
  return m ? Number(m[0]) : null;
}
function round(x) { return Math.round(x * 100) / 100; }
function tidy(a) {
  if (Array.isArray(a)) return a.slice(0, 12).map(function (x) { return String(x == null ? '' : x).slice(0, 200); });
  return String(a == null ? '' : a).trim().slice(0, 1500);
}
/** Stops an answer that starts with = + - or @ from running as a formula in the Sheet. */
function safe(s) { return /^[=+\-@]/.test(s) ? "'" + s : s; }

function keysFor(n) {
  return keyRows().filter(function (k) { return k.test === n; });
}
var cache = null;
function keyRows() {
  if (cache) return cache;
  var book = SpreadsheetApp.getActiveSpreadsheet(), s = book.getSheetByName('Keys') || book.getSheets()[0];
  var last = s.getLastRow();
  return (cache = last < 2 ? [] : s.getRange(2, 1, last - 1, 7).getValues().filter(function (r) { return r[0] !== ''; }).map(function (r) {
    return { test: Number(r[0]), q: String(r[1]), type: r[2], pts: Number(r[3]), answer: String(r[4]), tol: r[5], text: String(r[6]) };
  }));
}

function attempts() {
  var s = tab('Attempts', ATT), last = s.getLastRow();
  if (last < 2) return [];
  var marks = {}, g = tab('To grade', GRADE), end = g.getLastRow();
  if (end > 1) g.getRange(2, 1, end - 1, GRADE.length).getValues().forEach(function (r) {
    var p = r[8] === '' || isNaN(Number(r[8])) ? null : Math.max(0, Math.min(Number(r[7]), Number(r[8])));
    (marks[r[0]] = marks[r[0]] || {})[String(r[3])] = p;
  });
  return s.getRange(2, 1, last - 1, ATT.length).getValues().map(function (r) {
    var d; try { d = JSON.parse(r[8]); } catch (err) { d = { given: {}, got: {} }; }
    return { id: String(r[0]), kid: r[1], test: Number(r[2]), tries: Number(r[3]), at: new Date(r[4]).getTime(), minutes: Number(r[5]), auto: Number(r[6]), of: Number(r[7]), given: d.given, got: d.got, marks: marks[r[0]] || {} };
  });
}
function brief(a) {
  var sum = 0, pending = 0;
  for (var q in a.marks) { if (a.marks[q] === null) pending++; else sum += a.marks[q]; }
  return { id: a.id, kid: a.kid, test: a.test, tries: a.tries, at: a.at, minutes: a.minutes, got: round(a.auto + sum), of: a.of, pending: pending };
}
/** Only for a test that was handed in: this is the one place answers leave the Sheet. */
function review(a) {
  var out = brief(a);
  out.questions = keysFor(a.test).map(function (k) {
    return { id: k.q, given: a.given[k.q], good: k.type === 'match' ? k.answer.split(' | ') : k.answer, pts: k.pts, got: k.q in a.got ? a.got[k.q] : (k.q in a.marks ? a.marks[k.q] : null) };
  });
  return out;
}

function tab(name, head) {
  var book = SpreadsheetApp.getActiveSpreadsheet(), s = book.getSheetByName(name);
  if (!s) { s = book.insertSheet(name); s.getRange(1, 1, 1, head.length).setValues([head]); s.setFrozenRows(1); }
  return s;
}
function add(s, rows) {
  var need = s.getLastRow() + rows.length - s.getMaxRows();
  if (need > 0) s.insertRowsAfter(s.getMaxRows(), need + 200);
  s.getRange(s.getLastRow() + 1, 1, rows.length, rows[0].length).setValues(rows);
}

function reply(work) {
  var out;
  try { out = work(); out.ok = true; } catch (err) { out = { ok: false, error: String(err.message || err) }; }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}
