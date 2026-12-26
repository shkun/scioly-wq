/**
 * @OnlyCurrentDoc
 * Saves study progress in this Google Sheet. It can open this one Sheet and nothing else in Drive.
 * Paste into Extensions > Apps Script, then deploy as a web app (see SETUP.md).
 */
var KIDS = ['Atharva', 'Yuvan'];
var SHEET = 'Progress';
var HEAD = ['Nickname', 'Last saved', 'Tasks ticked', 'Cards known', 'Data (do not edit)'];
var RULES = { done: /^\d{4}-\d\d-\d\d:\d{1,2}$/, known: /^[a-z]\d{1,3}$/ };
var MAX = 45000; // a Sheet cell holds 50,000 characters

function doGet() {
  return reply(function () { return { kids: readAll(sheet()) }; });
}

function doPost(e) {
  return reply(function () {
    var text = (e && e.postData && e.postData.contents) || '';
    if (text.length > MAX) throw new Error('Too much data');
    var body = JSON.parse(text);
    if (KIDS.indexOf(body.kid) < 0) throw new Error('Unknown nickname');
    var lock = LockService.getScriptLock();
    lock.waitLock(10000); // two devices saving at once take turns
    try {
      var s = sheet(), all = readAll(s), old = all[body.kid] || {}, now = Date.now();
      var kid = { done: merge(old.done, clean(body.done, RULES.done, now)), known: merge(old.known, clean(body.known, RULES.known, now)) };
      var data = JSON.stringify(kid);
      if (data.length > MAX) throw new Error('Too much data');
      s.getRange(KIDS.indexOf(body.kid) + 2, 1, 1, HEAD.length).setValues([[body.kid, new Date(now), count(kid.done), count(kid.known), data]]);
      return { kid: kid };
    } finally { lock.releaseLock(); }
  });
}

/** Each value is the time it was ticked, or minus the time it was unticked. The latest wins. */
function merge(a, b) {
  var out = {}, k;
  for (k in a || {}) out[k] = a[k];
  for (k in b || {}) if (!(k in out) || Math.abs(b[k]) > Math.abs(out[k])) out[k] = b[k];
  return out;
}

/** Keeps only entries that look right, and stops a wrong clock from winning forever. */
function clean(map, rule, now) {
  var out = {};
  for (var k in map || {}) {
    var v = map[k];
    if (rule.test(k) && typeof v === 'number' && isFinite(v)) out[k] = Math.max(-now, Math.min(now, v));
  }
  return out;
}

function count(map) { return Object.keys(map).filter(function (k) { return map[k] > 0; }).length; }

function readAll(s) {
  var rows = s.getRange(2, 1, KIDS.length, HEAD.length).getValues(), out = {};
  KIDS.forEach(function (name, i) {
    try { out[name] = JSON.parse(rows[i][4]); } catch (err) { out[name] = { done: {}, known: {} }; }
  });
  return out;
}

function sheet() {
  var book = SpreadsheetApp.getActiveSpreadsheet(), s = book.getSheetByName(SHEET);
  if (!s) { s = book.insertSheet(SHEET); s.getRange(1, 1, 1, HEAD.length).setValues([HEAD]); s.setFrozenRows(1); }
  return s;
}

function reply(work) {
  var out;
  try { out = work(); out.ok = true; } catch (err) { out = { ok: false, error: String(err.message || err) }; }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}
