// Shares progress through the Google Sheet. Without an address, everything stays on this device.
export function makeSync(api, { fetch = globalThis.fetch, wait = 1500, onState = () => {} } = {}) {
  let timer = null;
  const call = async (options) => {
    const r = await fetch(api, options), j = await r.json();
    if (!j.ok) throw Error(j.error);
    return j;
  };
  const send = async (kid, data) => {
    timer = null;
    onState('saving');
    // Plain text avoids a browser pre-check that Apps Script can't answer.
    try { await call({ method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ kid, done: data.done, known: data.known }), keepalive: true }); onState('saved'); return true; } catch { onState('offline'); return false; }
  };
  return {
    on: Boolean(api),
    load: async () => api ? (await call()).kids : null,
    save(kid, data) { if (!api) return; clearTimeout(timer); timer = setTimeout(send, wait, kid, data); },
    now: (kid, data) => { clearTimeout(timer); return api ? send(kid, data) : Promise.resolve(false); },
    get waiting() { return timer !== null; },
  };
}
