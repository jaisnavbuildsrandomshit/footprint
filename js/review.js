// review.js: ?review, a short anonymous review of the film. No Google, no account, no free text.
//
// Each answer adds 1 to a named counter on the same no-signup counter the visit count uses
// (count.js). Nothing else is sent: no name, no device details, no referrer. A phone that has
// reviewed keeps one flag ("fp-reviewed") so it is not asked twice. ?stats shows the totals.

import { HOST, NS, enabled, local } from './count.js';

const FLAG = 'fp-reviewed';

export const QUESTIONS = [
  { id: 'overall', q: 'Overall, how was it?', type: 'one', required: true,
    options: [['1', '1'], ['2', '2'], ['3', '3'], ['4', '4'], ['5', '5']], ends: ['Meh', 'Unreal'] },
  { id: 'hacked', q: 'Did you think your phone was actually hacked?', type: 'one',
    options: [['yes', 'Yes, for a second'], ['little', 'A little'], ['no', 'No, I knew']] },
  { id: 'part', q: 'What got you the most?', type: 'many',
    options: [['whisper', 'The whisper'], ['location', 'It knew where I was'], ['flip', 'The camera flipping'],
      ['burst', 'The photo burst'], ['vibrate', 'The vibrations'], ['clipboard', '"I SEE YOU" in my clipboard'], ['ending', 'The ending']] },
  { id: 'check', q: 'Will you check your app permissions now?', type: 'one',
    options: [['yes', 'Yes'], ['maybe', 'Maybe'], ['no', 'No']] },
];

function hit(key) {
  if (!enabled() || local()) return;
  try {
    fetch(`${HOST}/hit/${NS}/${key}`, { mode: 'no-cors', credentials: 'omit', referrerPolicy: 'no-referrer', keepalive: true, cache: 'no-store' })
      .catch(() => {});
  } catch { /* offline: nothing happens */ }
}

const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};

export function review(root) {
  root.replaceChildren();
  const page = el('div', 'review');
  page.append(el('p', 'review__tag', 'TEAM 6-B'), el('h1', 'review__title', 'Leave a review of The Footprint pitch'),
    el('p', 'review__sub', 'Anonymous. Takes 20 seconds. Your answers are saved as part of the totals; nothing else about you is kept.'));
  root.append(page);

  let done = false;
  try { done = localStorage.getItem(FLAG) === '1'; } catch { /* storage blocked */ }
  if (done) {
    page.append(el('p', 'review__thanks', 'You already left a review from this phone. Thank you.'));
    return;
  }

  const picked = Object.fromEntries(QUESTIONS.map((x) => [x.id, new Set()]));
  const form = el('form', 'review__form');
  form.noValidate = true;
  for (const x of QUESTIONS) {
    const set = el('fieldset', `review__q review__q--${x.id}`);
    set.append(el('legend', null, x.q + (x.type === 'many' ? ' (pick any)' : '')));
    const opts = el('div', 'review__opts');
    const buttons = x.options.map(([value, label]) => {
      const b = el('button', 'review__opt', label);
      b.type = 'button';
      b.setAttribute('aria-pressed', 'false');
      b.addEventListener('click', () => {
        const s = picked[x.id];
        if (x.type === 'one') { s.clear(); s.add(value); }
        else if (s.has(value)) s.delete(value); else s.add(value);
        for (const [i, [v]] of x.options.entries()) buttons[i].setAttribute('aria-pressed', String(s.has(v)));
        if (x.required) err.hidden = true;
      });
      return b;
    });
    opts.append(...buttons);
    set.append(opts);
    if (x.ends) {
      const ends = el('p', 'review__ends');
      ends.append(el('span', null, x.ends[0]), el('span', null, x.ends[1]));
      set.append(ends);
    }
    form.append(set);
  }
  const err = el('p', 'review__err', 'Pick a number for "Overall" first.');
  err.hidden = true;
  err.setAttribute('role', 'alert');
  const send = el('button', 'review__send', 'SEND REVIEW');
  send.type = 'submit';
  form.append(err, send);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!picked.overall.size) { err.hidden = false; return; }
    hit('reviews');
    for (const x of QUESTIONS) for (const v of picked[x.id]) hit(`${x.id}-${v}`);
    try { localStorage.setItem(FLAG, '1'); } catch { /* fine */ }
    form.replaceWith(el('p', 'review__thanks', 'Sent. Thank you. Now go check one app’s permissions.'));
  });
  page.append(form);
}

// The review totals, for ?stats.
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
  const tb = el('b', null, total == null ? '?' : String(total));
  head.append(tb, el('span', null, 'reviews sent'));
  sec.append(head);
  for (const x of QUESTIONS) {
    const counts = await Promise.all(x.options.map(([v]) => get(`${x.id}-${v}`)));
    const block = el('div', 'stats__q');
    let title = x.q;
    if (x.id === 'overall') {
      const n = counts.reduce((a, c) => a + (c || 0), 0);
      const sum = counts.reduce((a, c, i) => a + (c || 0) * (i + 1), 0);
      title += n ? `  ·  average ${(sum / n).toFixed(1)} / 5` : '';
    }
    block.append(el('h3', null, title));
    x.options.forEach(([, label], i) => block.append(el('div', 'stats__row', `${counts[i] == null ? '?' : counts[i]}  ${label}`)));
    sec.append(block);
  }
}
