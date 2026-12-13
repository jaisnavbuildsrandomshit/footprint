// count.js: one anonymous visit count, and nothing else.
//
// It sends a single request to GoatCounter (https://www.goatcounter.com) when the film's gate
// opens. That request carries the page path and, if there is one, the site that linked here.
// No cookie, no storage, no answers, no camera or microphone data, no screen size, no score.
// GoatCounter itself works out browser, OS and country from the request, and counts unique
// visitors from a hash that rotates daily, so it never holds a persistent ID for a device.
//
// It is switched on by the Content-Security-Policy in index.html, and only there: add your
// GoatCounter address (https://<code>.goatcounter.com) to img-src and this file finds it.
// With no such address in the policy it does nothing, and the browser would block it anyway.
// The ending reads wasCounted() so it says exactly what left the device.

let sent = false;

function endpoint() {
  const csp = document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.content || '';
  const img = csp.split(';').map((s) => s.trim()).find((s) => s.startsWith('img-src')) || '';
  const m = img.match(/https:\/\/([a-z0-9-]+)\.goatcounter\.com/i);
  return m ? `https://${m[1]}.goatcounter.com/count` : null;
}

export function countVisit() {
  if (sent) return;
  const url = endpoint();
  if (!url) return;
  // Rehearsals on your own machine are not audience visits.
  if (/^(localhost|127\.|\[::1\]|0\.0\.0\.0)/.test(location.hostname)) return;
  const q = new URLSearchParams({
    p: location.pathname || '/',
    t: 'THE FOOTPRINT',
    r: document.referrer || '',
    rnd: Math.random().toString(36).slice(2),
  });
  const img = new Image();
  img.referrerPolicy = 'no-referrer';
  img.src = `${url}?${q}`;
  sent = true;
}

export const wasCounted = () => sent;
