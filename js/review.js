// review.js: ?review, a public review wall for the pitch.
//
// A review is a name, a 1-5 rating, an optional "what got you" pick and an optional comment.
// Reviews are kept in ONE public JSON document on jsonblob.com (no account needed) and shown to
// everyone on this page, newest first, refreshed every few seconds. Everything shown is put in
// with textContent, never as HTML. The rating is also added to the anonymous counter (count.js),
// so ?stats keeps an average even if the JSON document is ever wiped.
//
// Honest limits (no-signup store): anyone who reads this code can rewrite or wipe the document,
// and two reviews sent in the same instant can overwrite each other (we re-check and retry once).
//
// SETUP: open ?review&setup once in a normal browser and tap CREATE. It shows an id: put it in
// BLOB below. While BLOB is empty the form still works for the counter but nothing is listed.

import { HOST, NS, enabled, local } from './count.js';

export const BLOB = '';
const API = 'https://jsonblob.com/api/jsonBlob';
const FLAG = 'fp-reviewed';
const POLL_MS = 5000;
const MAX_KEEP = 400, MAX_NAME = 40, MAX_TEXT = 280;

export const PARTS = [['whisper', 'The whisper'], ['location', 'It knew where I was'], ['flip', 'The camera flipping'],
  ['burst', 'The photo burst'], ['vibrate', 'The vibrations'], ['clipboard', '"I SEE YOU" in my clipboard'], ['ending', 'The ending']];
const PART_LABEL = Object.fromEntries(PARTS);

const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};
const clip = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

function count(key) {
  if (!enabled() || local()) return;
  try {
    fetch(`${HOST}/hit/${NS}/${key}`, { mode: 'no-cors', credentials: 'omit', referrerPolicy: 'no-referrer', keepalive: true, cache: 'no-store' })
      .catch(() => {});
  } catch { /* offline */ }
}

// Only well-formed entries survive: the document is public and anyone could put junk in it.
function clean(doc) {
  const list = Array.isArray(doc?.reviews) ? doc.reviews : [];
  return list.filter((r) => r && typeof r === 'object').map((r) => ({
    id: clip(r.id, 24), name: clip(r.name, MAX_NAME), rating: Math.min(5, Math.max(1, Math.round(Number(r.rating) || 0))),
    part: clip(r.part, 16), text: clip(r.text, MAX_TEXT), at: Number(r.at) || 0,
  })).filter((r) => r.name && r.rating >= 1);
}

async function load() {
  const r = await fetch(`${API}/${BLOB}`, { headers: { Accept: 'application/json' }, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
  if (!r.ok) throw new Error(`load ${r.status}`);
  return clean(await r.json());
}
async function save(list) {
  const r = await fetch(`${API}/${BLOB}`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ reviews: list.slice(-MAX_KEEP) }), credentials: 'omit', referrerPolicy: 'no-referrer',
  });
  if (!r.ok) throw new Error(`save ${r.status}`);
}
// Read, add, write; then read again to make sure it stuck (two people at once can collide).
async function add(entry) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const list = await load();
    if (list.some((r) => r.id === entry.id)) return true;
    await save([...list, entry]);
    await new Promise((res) => setTimeout(res, 400 + Math.random() * 600));
    if ((await load()).some((r) => r.id === entry.id)) return true;
  }
  return false;
}

const stars = (n) => '★★★★★'.slice(0, n) + '☆☆☆☆☆'.slice(0, 5 - n);
function ago(t) {
  const s = Math.max(0, (Date.now() - t) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return new Date(t).toLocaleDateString();
}

function card(r) {
  const c = el('article', 'rv-card');
  const head = el('header', 'rv-card__head');
  head.append(el('b', 'rv-card__name', r.name), el('span', 'rv-card__stars', stars(r.rating)));
  head.lastChild.setAttribute('aria-label', `${r.rating} out of 5`);
  c.append(head);
  if (r.text) c.append(el('p', 'rv-card__text', r.text));
  const meta = el('p', 'rv-card__meta', [PART_LABEL[r.part] ? `Got them: ${PART_LABEL[r.part]}` : '', r.at ? ago(r.at) : ''].filter(Boolean).join(' · '));
  c.append(meta);
  return c;
}

export function review(root) {
  root.replaceChildren();
  const page = el('div', 'review');
  root.append(page);
  if (new URLSearchParams(location.search).has('setup')) { setup(page); return; }

  page.append(el('p', 'review__tag', 'TEAM 6-B'), el('h1', 'review__title', 'Leave a review of The Footprint pitch'),
    el('p', 'review__sub', 'Your name and review are shown to everyone on this page.'));
  const back = el('a', 'review__back', '← Watch the film');
  back.href = './';
  page.append(back);

  let done = false;
  try { done = localStorage.getItem(FLAG) === '1'; } catch { /* storage blocked */ }

  // ---- the form
  const st = { rating: 0, part: '' };
  const form = el('form', 'review__form');
  form.noValidate = true;
  const nameLabel = el('label', 'review__label', 'Your name');
  const name = el('input', 'review__input');
  Object.assign(name, { type: 'text', maxLength: MAX_NAME, autocomplete: 'name', required: true, id: 'rv-name' });
  nameLabel.htmlFor = 'rv-name';

  const rateSet = el('fieldset', 'review__q review__q--overall');
  rateSet.append(el('legend', null, 'Overall, how was it?'));
  const rateOpts = el('div', 'review__opts');
  const rateBtns = [1, 2, 3, 4, 5].map((n) => {
    const b = el('button', 'review__opt', String(n));
    b.type = 'button';
    b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', () => { st.rating = n; rateBtns.forEach((x, i) => x.setAttribute('aria-pressed', String(i + 1 === n))); });
    return b;
  });
  rateOpts.append(...rateBtns);
  const ends = el('p', 'review__ends');
  ends.append(el('span', null, 'Meh'), el('span', null, 'Unreal'));
  rateSet.append(rateOpts, ends);

  const partSet = el('fieldset', 'review__q');
  partSet.append(el('legend', null, 'What got you the most? (optional)'));
  const partOpts = el('div', 'review__opts');
  const partBtns = PARTS.map(([v, label]) => {
    const b = el('button', 'review__opt', label);
    b.type = 'button';
    b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', () => { st.part = st.part === v ? '' : v; partBtns.forEach((x, i) => x.setAttribute('aria-pressed', String(PARTS[i][0] === st.part))); });
    return b;
  });
  partOpts.append(...partBtns);
  partSet.append(partOpts);

  const textLabel = el('label', 'review__label', 'Your review (optional)');
  const text = el('textarea', 'review__input review__text');
  Object.assign(text, { maxLength: MAX_TEXT, rows: 3, id: 'rv-text' });
  textLabel.htmlFor = 'rv-text';

  const err = el('p', 'review__err');
  err.hidden = true;
  err.setAttribute('role', 'alert');
  const send = el('button', 'review__send', 'POST REVIEW');
  send.type = 'submit';
  form.append(nameLabel, name, rateSet, partSet, textLabel, text, err, send);

  if (done) page.append(el('p', 'review__thanks', 'You already left a review from this phone. Thank you.'));
  else page.append(form);

  // ---- the wall
  const wall = el('section', 'rv-wall');
  const wallHead = el('h2', 'rv-wall__head', 'REVIEWS');
  const summary = el('p', 'rv-wall__sum', BLOB ? 'Loading…' : 'The review wall is not switched on yet.');
  const list = el('div', 'rv-wall__list');
  list.setAttribute('aria-live', 'polite');
  wall.append(wallHead, summary, list);
  page.append(wall);

  let shown = null;
  const paint = (items) => {
    const key = items.map((r) => r.id).join();
    if (key === shown) { [...list.children].forEach((c, i) => { const m = c.querySelector('.rv-card__meta'); const r = items[items.length - 1 - i]; if (m && r) m.textContent = [PART_LABEL[r.part] ? `Got them: ${PART_LABEL[r.part]}` : '', r.at ? ago(r.at) : ''].filter(Boolean).join(' · '); }); return; }
    shown = key;
    const avg = items.length ? items.reduce((a, r) => a + r.rating, 0) / items.length : 0;
    summary.textContent = items.length ? `${items.length} review${items.length === 1 ? '' : 's'} · average ${avg.toFixed(1)} / 5 · updates live` : 'No reviews yet. Be the first.';
    list.replaceChildren(...items.slice().reverse().map(card));
  };
  let timer = 0;
  const refresh = async () => {
    clearTimeout(timer);
    if (!BLOB) return;
    try { paint(await load()); } catch { if (shown === null) summary.textContent = 'Could not load reviews. Retrying…'; }
    timer = setTimeout(refresh, document.hidden ? POLL_MS * 4 : POLL_MS);
  };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  refresh();

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const who = clip(name.value, MAX_NAME);
    if (!who) { err.textContent = 'Add your name first.'; err.hidden = false; name.focus(); return; }
    if (!st.rating) { err.textContent = 'Pick a number for "Overall" first.'; err.hidden = false; return; }
    err.hidden = true;
    send.disabled = true;
    send.textContent = 'POSTING…';
    count('reviews'); count(`overall-${st.rating}`); if (st.part) count(`part-${st.part}`);
    const entry = { id: Math.random().toString(36).slice(2, 12) + Date.now().toString(36), name: who, rating: st.rating, part: st.part, text: clip(text.value, MAX_TEXT), at: Date.now() };
    let ok = false;
    if (BLOB) { try { ok = await add(entry); } catch { ok = false; } }
    if (!BLOB || ok) {
      try { localStorage.setItem(FLAG, '1'); } catch { /* fine */ }
      form.replaceWith(el('p', 'review__thanks', BLOB ? 'Posted. Thank you, it is on the wall below.' : 'Thank you. Your rating was counted.'));
      refresh();
    } else {
      send.disabled = false;
      send.textContent = 'POST REVIEW';
      err.textContent = 'Could not post. Check your connection and try again.';
      err.hidden = false;
    }
  });
}

// ?review&setup: create the public document once, from a normal browser, and show its id.
function setup(page) {
  page.append(el('h1', 'review__title', 'Set up the review wall'),
    el('p', 'review__sub', 'Tap once. It creates an empty public review list on jsonblob.com and shows its id. Send that id to whoever maintains the site.'));
  const go = el('button', 'review__send', 'CREATE REVIEW LIST');
  go.type = 'button';
  const out = el('p', 'review__thanks');
  page.append(go, out);
  go.addEventListener('click', async () => {
    go.disabled = true;
    out.textContent = 'Creating…';
    try {
      const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ reviews: [] }), credentials: 'omit' });
      const loc = r.headers.get('Location') || r.headers.get('X-jsonblob') || r.headers.get('X-jsonblob-id') || '';
      const id = (loc.match(/([0-9a-f-]{6,})\/?$/i) || [])[1] || '';
      out.textContent = r.ok && id ? `Done. Your review list id is: ${id}`
        : r.ok ? 'Created, but this browser hid the id. Use the manual way: open jsonblob.com, replace the text with {"reviews":[]}, press Save, and send the link it shows.'
          : `jsonblob.com said ${r.status}. Use the manual way: open jsonblob.com, replace the text with {"reviews":[]}, press Save, and send the link it shows.`;
    } catch (e) {
      out.textContent = 'Could not reach jsonblob.com from this page. Use the manual way: open jsonblob.com, replace the text with {"reviews":[]}, press Save, and send the link it shows.';
    }
    go.disabled = false;
  });
}

// The review totals for ?stats come from the counter (they survive even if the list is wiped).
export async function reviewStats(box) {
  const get = async (key) => {
    try {
      const r = await fetch(`${HOST}/get/${NS}/${key}`, { credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' });
      if (r.status === 404) return 0;
      const j = r.ok ? await r.json() : null;
      return j && Number.isFinite(j.value) ? j.value : null;
    } catch { return null; }
  };
  const sec = el('section', 'stats__reviews');
  sec.append(el('h2', null, 'REVIEWS'));
  box.append(sec);
  const total = await get('reviews');
  const head = el('p');
  head.append(el('b', null, total == null ? '?' : String(total)), el('span', null, 'reviews sent'));
  sec.append(head);
  const counts = await Promise.all([1, 2, 3, 4, 5].map((n) => get(`overall-${n}`)));
  const n = counts.reduce((a, c) => a + (c || 0), 0);
  const sum = counts.reduce((a, c, i) => a + (c || 0) * (i + 1), 0);
  const block = el('div', 'stats__q');
  block.append(el('h3', null, `Overall${n ? `  ·  average ${(sum / n).toFixed(1)} / 5` : ''}`));
  counts.forEach((c, i) => block.append(el('div', 'stats__row', `${c == null ? '?' : c}  × ${i + 1}`)));
  sec.append(block);
  const parts = await Promise.all(PARTS.map(([v]) => get(`part-${v}`)));
  const pb = el('div', 'stats__q');
  pb.append(el('h3', null, 'What got them the most'));
  PARTS.forEach(([, label], i) => pb.append(el('div', 'stats__row', `${parts[i] == null ? '?' : parts[i]}  ${label}`)));
  sec.append(pb);
  const link = el('a', null, 'See the review wall →');
  link.href = './?review';
  sec.append(link);
}
