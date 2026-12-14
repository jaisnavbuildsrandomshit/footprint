// count.js: two anonymous numbers, and nothing else. No account, no cookie, no ID.
//
// It uses Abacus (https://abacus.jasoncameron.dev), a free public counter that needs no sign-up.
// When the film's gate opens it adds 1 to "visits". The first time a phone ever opens the film it
// also adds 1 to "phones", and keeps one flag in this browser's localStorage ("fp-seen") so the
// same phone is not counted as new again. That flag is the only thing stored, and it says only
// "this phone has been here". The requests carry no answers, no camera or microphone data, no
// device details, and no referrer. The counter service sees an IP address, as any server does.
//
// It is switched on by the Content-Security-Policy in index.html: connect-src must include
// https://abacus.jasoncameron.dev. Remove it there and this file does nothing.
// The ending reads wasCounted() / wasRemembered() so it says exactly what left and what stayed.

export const HOST = 'https://abacus.jasoncameron.dev';
export const NS = 'the-footprint-6b-q7k2x9';            // unique, so nobody else's counter collides
const FLAG = 'fp-seen';

let sent = false, remembered = false;

export function enabled() {
  const csp = document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.content || '';
  const c = csp.split(';').map((s) => s.trim()).find((s) => s.startsWith('connect-src')) || '';
  return c.includes(HOST);
}
export const local = () => /^(localhost|127\.|\[::1\]|0\.0\.0\.0)/.test(location.hostname);

function hit(key) {
  // no-cors: the count goes up even if the service does not allow cross-site reads. Nothing is read.
  try {
    fetch(`${HOST}/hit/${NS}/${key}`, { mode: 'no-cors', credentials: 'omit', referrerPolicy: 'no-referrer', keepalive: true, cache: 'no-store' })
      .catch(() => {});
  } catch { /* offline or blocked: nothing happens */ }
}

export function countVisit() {
  if (sent || !enabled() || local()) return;
  sent = true;
  hit('visits');
  let seen = false;
  try { seen = localStorage.getItem(FLAG) === '1'; } catch { /* storage blocked: count as a visit only */ return; }
  if (!seen) {
    try { localStorage.setItem(FLAG, '1'); remembered = true; } catch { return; }
    hit('phones');
  } else {
    remembered = true;
  }
}

export const wasCounted = () => sent;
export const wasRemembered = () => remembered;

// ?stats: the two numbers, for you. Opening it does not count as a visit.
export async function stats(root) {
  root.replaceChildren();
  const box = document.createElement('div');
  box.className = 'stats';
  const row = (label) => {
    const p = document.createElement('p');
    const b = document.createElement('b'); b.textContent = '…';
    const s = document.createElement('span'); s.textContent = label;
    p.append(b, s); box.append(p);
    return b;
  };
  const h = document.createElement('h2'); h.textContent = 'THE FOOTPRINT · COUNTS';
  box.append(h);
  const v = row('visits (films started)'), n = row('new phones (first visit on that phone)');
  const note = document.createElement('small');
  note.textContent = 'Rehearsals on localhost and this page are not counted. Refresh to update.';
  box.append(note);
  root.append(box);
  if (!enabled()) { v.textContent = n.textContent = 'off'; note.textContent = 'Counting is off: connect-src in index.html does not include the counter.'; return; }
  const { reviewStats } = await import('./review.js');
  for (const [key, el] of [['visits', v], ['phones', n]]) {
    try {
      const r = await fetch(`${HOST}/get/${NS}/${key}`, { credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' });
      const j = r.ok ? await r.json() : null;
      el.textContent = j && Number.isFinite(j.value) ? String(j.value) : r.status === 404 ? '0' : '?';
    } catch { el.textContent = '?'; }
  }
  await reviewStats(box);
}
