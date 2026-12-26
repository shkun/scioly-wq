// Pure functions: no page access, so they can be tested directly in Node.
export const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
// Rounding absorbs the one-hour change at daylight saving.
export const daysBetween = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);
export const nice = (s, opts = { weekday: 'long', month: 'long', day: 'numeric' }) => parse(s).toLocaleDateString('en-US', opts);

const firstDay = plan => Object.keys(plan.days).sort()[0];
export const planRange = plan => [firstDay(plan), plan.end];

export const weekend = day => [0, 6].includes(parse(day).getDay());
// An event lasts one day unless it has an `end`.
export const eventOn = (settings, day) => settings.dates.find(e => e.date && day >= e.date && day <= (e.end ?? e.date));

// One day of the plan. Key dates win, then hand-written days, then the weekly pattern.
export function dayPlan(plan, settings, day) {
  const event = eventOn(settings, day);
  if (event?.end) return { title: event.title, s: 't', event, tasks: [{ kind: 'do', text: 'Take the test on the day your coach picks' }, { kind: 'cards', deck: ['x', 'c', 'r'][daysBetween(event.date, day) % 3] }, { kind: 'do', text: 'After your test, write down what surprised you' }, ...(weekend(day) ? [{ kind: 'do', text: 'Add anything new to the note sheet' }] : [])] };
  if (event) return { title: event.title, s: 't', event, tasks: [{ kind: 'do', text: 'Do your best and have fun' }, { kind: 'do', text: 'Afterward, write down what surprised you' }] };
  if (plan.days[day]) return plan.days[day];
  const week = plan.weeks.find(w => day >= w.start && day <= addDays(w.start, 6));
  if (!week || day > plan.end) return null;
  const [l1, l2, l3] = week.lessons, [c1, c2] = week.decks;
  const lesson = id => ({ kind: 'lesson', id, deep: true }), cards = deck => ({ kind: 'cards', deck }), to = text => ({ kind: 'do', text });
  // Three tasks on school days, four or five on weekends.
  const tasks = [
    [lesson(l3), cards(c1), to('Update the note sheet'), to('Fix three items in your mistake log')],
    [lesson(l1), cards(c1), to('Teach the lesson to your partner in two minutes')],
    [cards(c1), to('Redo the quick check from Monday’s lesson'), to('Draw one diagram from memory')],
    [lesson(l2), cards(c2), to('Write three facts for the note sheet')],
    [cards(c2), to('Redo the quick check from Wednesday’s lesson'), to('Name one reef animal, its food and what it tells us')],
    [cards('x'), to('Fix three items in your mistake log'), to('Quiz your partner on five facts')],
    [to('Timed practice test with your partner'), to('Review every miss together'), to('Add the misses to your mistake log'), cards('r')],
  ][parse(day).getDay()];
  // Around an event, one task makes way so the day stays the same length.
  if (eventOn(settings, addDays(day, 1))) tasks[tasks.length - 1] = to('Pack goggles, salinometer, calculators, pencils and the note sheet, then sleep early');
  if (eventOn(settings, addDays(day, -1))) tasks[tasks.length - 1] = to('Talk through the event: what went well, what to fix');
  return { title: week.title, s: week.s, tasks };
}

// The day to show when the site opens.
export function openingDay(plan, today) {
  const [a, b] = planRange(plan);
  return today < a ? a : today > b ? b : today;
}

export function countdown(settings, today) {
  const next = settings.dates.filter(e => e.date && (e.end ?? e.date) >= today).sort((a, b) => a.date.localeCompare(b.date))[0];
  return next ? { ...next, days: Math.max(0, daysBetween(today, next.date)) } : null;
}
export const eventDates = e => !e.date ? e.around : e.end ? `${nice(e.date, { month: 'long', day: 'numeric' })} to ${nice(e.end, { month: 'long', day: 'numeric' })}` : nice(e.date);

// Weeks (Sunday first) for one month; blanks are null.
export function monthGrid(year, month) {
  const pad = new Date(year, month, 1).getDay(), last = new Date(year, month + 1, 0).getDate();
  const cells = [...Array(pad).fill(null), ...Array.from({ length: last }, (_, i) => iso(new Date(year, month, i + 1)))];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
}

export const cardsIn = (decks, id) => decks.filter(d => id === 'all' || d.id === id).flatMap(d => d.cards.map(c => ({ ...c, s: d.id, deck: d.name })));

export const blankKid = () => ({ done: {}, known: {}, scores: {} });

// Everything the parent page shows about one kid, up to and including `today`.
export function summary({ plan, settings, cards }, kid, today) {
  const [first, last] = planRange(plan), days = [];
  for (let d = first; d <= today && d <= last; d = addDays(d, 1)) {
    const total = dayPlan(plan, settings, d).tasks.length, done = Array.from({ length: total }, (_, k) => isOn(kid.done, `${d}:${k}`)).filter(Boolean).length;
    days.push({ day: d, done, total, state: done === total ? 'full' : d === today ? 'open' : done ? 'some' : 'none' });
  }
  const decks = cards.map(d => ({ id: d.id, name: d.name, known: d.cards.filter(c => isOn(kid.known, c.id)).length, total: d.cards.length }));
  const low = Math.min(...decks.map(d => d.known / d.total)), started = decks.some(d => d.known);
  return {
    days, decks, today: days.find(d => d.day === today) ?? null,
    full: days.filter(d => d.state === 'full').length,
    known: decks.reduce((n, d) => n + d.known, 0), cards: decks.reduce((n, d) => n + d.total, 0),
    weak: started && low < 1 ? decks.find(d => d.known / d.total === low).name : null,
    scores: settings.tests.map(t => ({ n: t.n, of: t.points, got: kid.scores?.[t.n] ?? null })),
  };
}
export function readState(text) {
  let raw = null;
  try { raw = JSON.parse(text); } catch { /* damaged save: start fresh */ }
  return { who: raw?.who ?? null, kids: raw?.kids ?? {} };
}
// Ticks hold the time they were set; unticks hold minus that time. The latest change wins,
// so two devices can be combined in any order. backend/Code.gs has the same merge.
export const isOn = (map, key) => map?.[key] > 0;
export const toggle = (map, key, on, now = Date.now()) => ({ ...map, [key]: on ? now : -now });
export function merge(a = {}, b = {}) {
  const out = { ...a };
  for (const k in b) if (!(k in out) || Math.abs(b[k]) > Math.abs(out[k])) out[k] = b[k];
  return out;
}
export const mergeKid = (a, b) => ({ ...blankKid(), ...a, done: merge(a?.done, b?.done), known: merge(a?.known, b?.known) });

export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const rich = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
