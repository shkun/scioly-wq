// Taking a test: questions, timer, handing in, and the marked result.
import { esc } from './logic.js';
import { figures } from './figures.js';

export const points = n => String(Math.round(n * 100) / 100);
export const scored = q => q.type !== 'info';
export const answered = (q, a) => q.type === 'match' ? Array.isArray(a) && q.items.every((_, k) => a[k]) : Boolean(String(a ?? '').trim());
export const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), x => (x % 36).toString(36)).join('');
export const clock = s => { const t = Math.abs(s); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
// Tries of one test by one kid, oldest first. The first is the one that counts.
export const triesOf = (attempts, kid, n) => attempts.filter(a => a.kid === kid && a.test === n).sort((a, b) => a.tries - b.tries);

const LET = 'ABCD', num = q => q.id.replace(/([a-z])$/, ' $1');
const stem = q => `${q.fig?.startsWith('id-') ? `<figure>${figures[q.fig]()}</figure>` : q.fig ? `<figure class="scroll">${figures[q.fig]()}</figure><p class="swipe">Swipe the picture sideways to see all of it.</p>` : ''}${q.table ? `<div class="scroll"><table><thead><tr>${q.table[0].map(h => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${q.table[1].map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : ''}`;
const head = q => `<b>${num(q)}.</b> ${esc(q.q)} <small>${q.pts} ${q.pts === 1 ? 'point' : 'points'}${q.star ? ' · tiebreaker' : ''}</small>`;

export function question(q, a) {
  if (q.type === 'info') return `<div class="info"><p>${esc(q.q)}</p>${stem(q)}</div>`;
  if (q.type === 'mc') return `<fieldset class="q" id="q-${q.id}"><legend>${head(q)}</legend>${stem(q)}${q.opts.map((o, k) => `<label class="opt"><input type="radio" name="${q.id}" value="${LET[k]}"${a === LET[k] ? ' checked' : ''}><span>${LET[k]}. ${esc(o)}</span></label>`).join('')}</fieldset>`;
  if (q.type === 'match') return `<fieldset class="q" id="q-${q.id}"><legend>${head(q)}</legend>${stem(q)}${q.items.map((t, k) => `<label class="pair"><span>${esc(t)}</span><select data-m="${q.id}" data-k="${k}"><option value="">Choose…</option>${q.opts.map(o => `<option${a?.[k] === o ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select></label>`).join('')}</fieldset>`;
  if (q.type === 'num') return `<div class="q" id="q-${q.id}"><label for="in-${q.id}">${head(q)}</label><span class="unit"><input id="in-${q.id}" name="${q.id}" inputmode="decimal" autocomplete="off" value="${esc(a ?? '')}"><span>${esc(q.unit)}</span></span></div>`;
  return `<div class="q" id="q-${q.id}"><label for="in-${q.id}">${head(q)}</label><textarea id="in-${q.id}" name="${q.id}" rows="3" maxlength="1500">${esc(a ?? '')}</textarea></div>`;
}

export function marked(q, r) {
  if (q.type === 'info') return `<div class="info"><p>${esc(q.q)}</p>${stem(q)}</div>`;
  const say = v => q.type === 'mc' ? (v ? `${v}. ${q.opts[LET.indexOf(v)]}` : '') : q.type === 'num' && v ? `${v} ${/[a-z%]/i.test(v) ? '' : q.unit}` : v;
  const state = r.got === null ? 'wait' : r.got >= r.pts ? 'yes' : r.got > 0 ? 'half' : 'no';
  const word = { wait: 'Waiting for a parent', yes: 'Correct', half: 'Partly right', no: 'Missed' }[state];
  const body = q.type === 'match'
    ? `<ul>${q.items.map((t, k) => `<li>${esc(t)}: ${r.given?.[k] === r.good[k] ? `<b>${esc(r.good[k])}</b> ✓` : `${r.given?.[k] ? `<s>${esc(r.given[k])}</s> ` : ''}<b>${esc(r.good[k])}</b>`}</li>`).join('')}</ul>`
    : `<p>You said: ${r.given ? esc(say(r.given)) : 'nothing'}</p>${state === 'yes' && q.type !== 'text' ? '' : `<p>${q.type === 'text' ? 'Good answer' : 'Answer'}: <b>${esc(say(r.good))}</b></p>`}`;
  return `<section class="q done-q ${state}"><p>${head(q)}</p>${stem(q)}${body}<p class="mark">${word}${r.got === null ? '' : ` · ${points(r.got)} of ${r.pts}`}</p></section>`;
}

export function makeTests(api, { fetch = globalThis.fetch } = {}) {
  const call = async (url, options) => { const j = await (await fetch(url, options)).json(); if (!j.ok) throw Error(j.error); return j; };
  return {
    on: Boolean(api),
    list: async () => (await call(api)).attempts,
    review: async id => (await call(`${api}?attempt=${id}`)).review,
    submit: async body => (await call(api, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(body) })).review,
  };
}
