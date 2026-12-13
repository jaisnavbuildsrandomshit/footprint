// scenes.js — the script and the scene choreography for THE FOOTPRINT.
// The text is the only narrator (spec §3). Scenes receive a kit `k` from engine.js and never
// touch permission APIs directly: k.offer() owns the ALLOW shell and the requests.

import { wasCounted, wasRemembered } from './count.js';
import { confession, mark } from './haunt.js';
import { setCard, clear as clearCard } from './nowplaying.js';
import { whisper, stopWhisper } from './whisper.js';
const spokenTime = () => {
  const d = new Date(), h = d.getHours() % 12 || 12, m = d.getMinutes();
  return `${h} ${m === 0 ? "o'clock" : m < 10 ? `oh ${m}` : m}`;
};

// The reveal says exactly what left the device. With the visit counter on (count.js), one
// anonymous count did, so the claim narrows to what the viewer gave. Off, the original stands.
const REV = () => wasCounted()
  ? ['NOTHING YOU GAVE LEFT THIS DEVICE.', 'NONE OF IT WAS RECORDED.']
  : ['NOTHING LEFT THIS DEVICE.', 'NOTHING WAS RECORDED.'];

export const SCRIPT = {
  // open.2 is rewritten at runtime with the real number of fields read (never inflated).
  'open.1': 'You have not given me anything yet.',
  'open.2': 'I have read every one of them.',
  'open.3': 'Your battery. Your clock. How long you waited before you touched the screen.',
  'open.4': 'That was free. That was the polite part.',
  'open.x': 'You already gave these away. Not to me.',

  'tgt.1': 'One billion downloads. You probably have it.',
  'tgt.2': 'It wants your location. Your camera. Your microphone. Your contacts.',
  'tgt.3': 'It will never tell you why.',

  // Location is never requested (spec §20). It is asserted from a preloaded constant.
  'room.1': 'I did not ask.',
  'room.2': 'Asking is for things I do not already have.',
  'room.3': 'I was told where you would be sitting.',
  'room.4': 'Somebody always tells me where you are.',
  'geo.map.1': 'The streets are invented. The room is not.',
  'geo.mean.2': 'Kept for a month, that is not a point on a map. That is a routine.',
  'geo.mean.3': 'Home. Work. The gym. The clinic. Who you visit at eleven at night.',
  'geo.mean.4': 'Nobody watches you. They watch the pattern. Patterns are cheaper.',

  'cam.ask': 'Now it wants to see.',
  'cam.ask2': 'Do you want me looking at you.',
  'cam.allow': 'Thank you.',
  'cam.face': 'There you are.',
  'cam.human.1': 'I can see the wall behind you.',
  'cam.hold': 'Hold still.',
  'cam.sent': 'Got it.',
  'cam.photos': 'It is in your photos now.',
  'cam.grid': 'Nine of us are looking at you.',
  'cam.id': 'Now I know who you are.',
  'cam.flip.3': 'Still you.',
  'cam.flip.4': 'I can switch whenever I want.',
  'cam.flip.5': 'Look behind you.',
  'cam.flip.1': 'Now the other one.',
  'cam.flip.2': 'Who is that next to you.',
  'cam.deny': 'You kept the camera closed.',
  'cam.mean.1': 'One frame says what you own, who you are with, and what is on your wall.',
  'cam.mean.2': 'Stored with a time, it says what you do every evening.',

  'mic.ask': 'Now it wants to hear.',
  'mic.ask2': 'Not what you say to it. Everything else.',
  'mic.allow': 'That is you. Right now.',
  'mic.echo.1': 'Listen.',
  'mic.echo.2': 'That was you. Three seconds ago.',
  'mic.live.1': 'The fridge. The chair. Whoever is behind you.',
  'mic.live.2': 'Twenty seconds of that is enough to know what room you are in.',
  'mic.live.3': 'I will not keep it. Watch.',
  'mic.deny': 'Nothing was heard. Nothing was kept.',
  'mic.mean.2': 'Accents. Names. An argument. A television. A child.',
  'mic.mean.3': 'It does not need to be understood to be sold.',

  'whyp.1': 'Alone, none of that is much.',
  'whyp.2': 'Together, it is a schedule. A room. A habit. A person.',
  'whyp.3': 'That is the footprint. Not one bad app. All of them, added up.',
  'whyp.6': 'You cannot delete it. You can only stop adding to it.',

  get 'rev.1'() { return wasCounted() ? 'Nothing you gave left this device. None of it was recorded.' : 'Nothing left this device. Nothing was recorded.'; },
  get 'rev.fake'() { return confession(); },
  'rev.2': 'I am not the one watching you. The ones who are never introduce themselves.',
  'rev.3': 'Now go take the rest back.',
  'cta.1': 'One app. Tonight. Settings. Permissions.',
  'cta.2': 'Remove one thing it does not need to work.',
  'cta.3': 'Then do it again tomorrow.',
  'cred.2': 'Made by Jaisnav Mohapatra.',
  'cred.3': 'Tanishka Lagoo · Krishna Sharma · Daiwik Aggarwal',
  'cred.4': 'TEAM 6B',
};

// Cues that are always typeset clean, whatever was granted (spec §3/§4).
export const NEVER_CORRUPT = new Set([
  'cam.deny', 'mic.deny', 'open.4', 'rev.1', 'rev.fake', 'rev.2', 'rev.3', 'whyp.6', 'room.1', 'room.2', 'room.3', 'room.4',
  'cam.allow', 'cam.hold', 'cred.2', 'cred.3', 'cred.4',
]);

// FICTION. Drawn in-page by notify(). No Notification API, no permission, no real data.
const FAKE_NOTIFS = [
  { app: 'MESSAGES', glyph: 'msg', msg: '"where are you"', ttl: 5000 },
  { app: 'BANK', glyph: 'bank', msg: 'verification code 4192', ttl: 4300 },
  { app: 'PHOTOS', glyph: 'photo', msg: '12 new memories', ttl: 3600 },
];

const SVG = {
  barcode: '<svg viewBox="0 0 40 40" aria-hidden="true"><g class="bars"><rect x="6" y="8" width="2" height="24"/><rect x="10" y="8" width="1" height="24"/><rect x="13" y="8" width="3" height="24"/><rect x="18" y="8" width="1" height="24"/><rect x="21" y="8" width="2" height="24"/><rect x="25" y="8" width="1" height="24"/><rect x="28" y="8" width="3" height="24"/><rect x="33" y="8" width="1" height="24"/></g><rect class="redact" x="4" y="17" width="32" height="6"/></svg>',
  loc: '<svg viewBox="0 0 24 24"><path d="M12 21s-6-6.2-6-11a6 6 0 1 1 12 0c0 4.8-6 11-6 11z"/><circle cx="12" cy="10" r="2"/></svg>',
  cam: '<svg viewBox="0 0 24 24"><path d="M4 8h3l2-2h6l2 2h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>',
  mic: '<svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>',
  con: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="3.5"/><path d="M5 20c1-4 4-6 7-6s6 2 7 6"/></svg>',
  dev: '<svg viewBox="0 0 24 24"><rect x="4" y="5" width="16" height="14" rx="1"/><path d="M8 9h8M8 12h5M8 15h8"/></svg>',
  net: '<svg viewBox="0 0 24 24"><path d="M3 12h4l3-7 4 14 3-7h4"/></svg>',
  eyeOff: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><path d="M4 20L20 4"/></svg>',
  ring: '<svg viewBox="0 0 100 100" aria-hidden="true"><circle class="bg" cx="50" cy="50" r="44" pathLength="100"/><circle class="fg" cx="50" cy="50" r="44" pathLength="100"/></svg>',
};

const MANIFEST = [
  ['loc', 'LOCATION', '— always', 30],
  ['cam', 'CAMERA', '', 85],
  ['mic', 'MICROPHONE', '', 10],
  ['con', 'CONTACTS', '', 120],
  ['dev', 'DEVICE ID', '', 55],
  ['net', 'NETWORK HISTORY', '', 140],
];

// Honest reasons shown under a denial. Every one of them means: nothing was given.
const WHY = {
  button: 'YOU SAID NO.',
  timeout: 'YOU SAID NOTHING. THAT COUNTS.',
  os: 'DENIED AT THE SYSTEM PROMPT.',
  insecure: 'THIS PAGE IS NOT ON HTTPS. YOUR BROWSER REFUSED FOR YOU.',
  unsupported: 'YOUR BROWSER CANNOT ASK. NOTHING WAS GIVEN.',
  nodevice: 'NO DEVICE FOUND. NOTHING WAS GIVEN.',
  nohandshake: 'NO ANSWER AT THE PROMPT. TREATED AS NO.',
  released: 'REQUEST CANCELLED. NOTHING KEPT.',
  unavailable: 'UNAVAILABLE. NOTHING WAS GIVEN.',
};

const accRGB = () => getComputedStyle(document.body).getPropertyValue('--acc-c').trim().split(/[\s,]+/).join(',') || '56,240,255';

/* ------------------------------------------------------------- shared */
function rings(k, n = 3) {
  const r = k.h('div.rings', { 'aria-hidden': 'true' });
  for (let i = 1; i <= n; i++) r.append(k.h(`i.ring.r${i}`));
  return r;
}
function ringTimer(k) {
  return k.h('div.ring-t', { html: SVG.ring }, k.h('span.num', { text: '10' }), k.h('span.rl', { text: 'TIME LEFT' }));
}
function shell(k, { n, label, kind, q }) {
  const m = k.mount('ask', { cls: `ask-${kind}` });
  const deb = k.h('div.ask-debris', { 'aria-hidden': 'true' });
  const vis = k.h('div.ask-vis');
  const ring = ringTimer(k);
  const qEl = k.h('div.ask-q', null, ring, k.h('h2.ask-qt', { text: q }));
  const verdict = k.h('div.verdict', { role: 'status' });
  const head = k.h('div.ask-head', null,
    k.h('span', null, 'REQUEST ', k.h('b', { text: n }), ` / ${label}`),
    k.h('span.ask-src', { text: 'FROM ██████ ████' }));
  m.near.append(deb, vis);
  m.fore.append(head, qEl, verdict);
  k.fx.debris(deb, k.rm() ? 3 : 12, { radius: Math.min(innerWidth * 0.46, 260), spread: 220 });
  return { ...m, vis, ring, qEl, verdict };
}
function verdict(k, s, title, lines, cls) {
  s.verdict.textContent = '';
  s.verdict.className = `verdict ${cls}`;
  s.verdict.append(k.glow('h2', title, 'v-title'));
  for (const [c, t] of lines) if (t) s.verdict.append(k.h(`p.${c}`, { text: t }));
}
function denyBeat(k, s, kind, r, title) {
  k.cut('deny');                               // clean wipe, no flash
  k.record(kind, false);
  k.mood('calm');
  k.sfx('sting', 'deny');
  k.density(kind === 'mic' ? 0.3 : 0.6);       // refusing makes the world quieter
  s.root.classList.remove('waiting');
  s.root.classList.add('decided', 'denied');
  verdict(k, s, title, [['v-chip', `DECLINED ${k.S.declined}/${k.asks}`], ['v-why', WHY[r.reason] || WHY.button]], 'deny');
  if (r.reason === 'timeout') k.note('silence is the safer answer.');
}
function allowBeat(k, s, kind, title, sub, { sting = true } = {}) {
  k.record(kind, true);
  k.mood('alarm');
  if (sting) k.sfx('sting', 'allow');
  k.burst(2, 110);
  s.root.classList.remove('waiting');
  s.root.classList.add('decided', 'granted');
  verdict(k, s, title, [['v-chip', sub]], 'allow');
}
function proofPanel(k, kind, title) {
  return k.h(`div.panel.panel--${kind}`, null, k.h('p.panel__head', { text: title }));
}
function proofRow(k, key, value, alarm = false) {
  return k.h('div.panel__row', null, k.h('span.panel__key', { text: key }),
    k.h(`span.panel__val.mono-num${alarm ? '.panel__val--alarm' : ''}`, { text: k.display(value) }));
}
const formatted = (n, digits, unit) => Number.isFinite(n) ? `${n.toFixed(digits)}${unit}` : null;
const shortHash = (k, value) => value ? k.fx.hash(value).toString(16).toUpperCase().padStart(8, '0') : null;

// Lines are strings, or [text, holdMs] when one line has to land harder than the rest.
async function statements(k, s, lines, { mono = false, id, cls = '' } = {}) {
  const frame = k.h(`div.statement${mono ? '.statement--mono' : ''}${cls ? '.' + cls : ''}`, { 'data-cue': id, 'data-depth': '0', 'aria-live': 'polite', style: 'width:auto' });
  const stage = s.root.parentNode;
  const remove = () => { frame.remove(); s.root.hidden = false; };
  k.onEnd(remove);
  s.root.hidden = true;
  stage.append(frame);
  try {
    for (const entry of lines) {
      const [text, hold] = Array.isArray(entry) ? entry : [entry, mono ? 100 : 760];
      const line = k.h('p.statement__line', { text, style: `--letters:${text.length}` });
      if (mono) frame.append(line);
      else frame.replaceChildren(line);
      if (!mono || !k.rm()) await k.wait(hold);
    }
    if (id) await k.holdText(SCRIPT[id]);
  } finally { remove(); }
}
// The verdict: a statement frame whose lines ACCUMULATE (they do not replace each other) and then
// stay on screen, all at one type size, while the narration keeps going underneath.
function verdictFrame(k, s, cls = '') {
  const frame = k.h(`div.statement.statement--verdict${cls ? '.' + cls : ''}`, { 'data-depth': '0', 'aria-live': 'polite', style: 'width:auto' });
  const stage = s.root.parentNode;
  const remove = () => { frame.remove(); s.root.hidden = false; };
  k.onEnd(remove);
  s.root.hidden = true;
  stage.append(frame);
  return {
    frame, remove,
    add(text, letters = 24) {
      const line = k.h('p.statement__line', { text, 'data-line': String(frame.children.length), style: `--letters:${letters}` });
      frame.append(line);
      return line;
    },
    clear() { frame.replaceChildren(); },
  };
}
// Greedy wrap for the address so every verdict line fits one serial width (≤ 24 letters).
function wrapWords(text, max = 24) {
  const out = [];
  let line = '';
  for (const word of text.split(' ')) {
    if (line && (line + ' ' + word).length > max) { out.push(line); line = word; } else line = line ? `${line} ${word}` : word;
  }
  if (line) out.push(line);
  return out;
}
// Depth hooks for the stylesheet: 0 near, 1 mid, 2 far. Attributes only; no transforms from JS.
function depthBars(row) {
  const bars = [...row.children];
  const mid = (bars.length - 1) / 2 || 1;
  bars.forEach((b, i) => {
    const near = 1 - Math.abs(i - mid) / mid;            // 1 at the centre, 0 at the edges
    b.dataset.depth = near > 0.66 ? '0' : near > 0.33 ? '1' : '2';
    b.style.setProperty('--near', near.toFixed(2));
  });
}
async function meaning(k, host, ...ids) {
  const line = k.h('p.meaning__line');
  const frame = k.h('div.meaning', { 'aria-live': 'polite' }, line);
  host.append(frame);
  for (const id of ids) {
    frame.dataset.cue = id;
    line.textContent = SCRIPT[id];
    await k.holdText(SCRIPT[id]);
  }
  frame.remove();
}

/* --------------------------------------------------------------- scenes */
async function hijack(k) {
  // The sting already fired inside the tap. Nothing audible is scheduled in its ~0.67s gap.
  k.density(0, true);
  k.mood('neutral');
  await k.cut('flash');                              // the only cyan flash in the film: the takeover
  const { fore } = k.mount('hijack', { parallax: false });
  k.burst(3, 90);
  const box = k.h('div.hj', null, k.glow('h1', 'DISPLAY HIJACKED', 'hj-title chroma'), k.h('p.hj-sub', { text: 'HANDSHAKE ACCEPTED' }));
  fore.append(box);
  // Fullscreen may be refused (iPhone, in-app webviews, an embedding frame). That is not a failure
  // of the film, so nothing on screen says it is; the engine shows its own one-time notice.
  const fs = await k.guard(k.fsSettled());
  await k.wait(fs ? 650 : 1000);
}

async function open(k) {
  await k.cut('hard');
  const { near, fore } = k.mount('open');
  // Everything switches on at once, mid-beat. No build-up.
  k.hud('on');
  k.density(0.85, true);
  k.rain(true);
  k.sfx('drone', true, 0.6);
  k.burst(2, 80);
  let previous = [];
  k.quiet(k.priorGrants().then((grants) => { previous = grants; }));

  const cv = k.h('canvas.fp-print', { 'aria-hidden': 'true' });
  const board = k.h('div.fp-rows');
  const sigB = k.h('b.fp__id.mono-num', { text: '············' });
  const entropyB = k.h('span.fp__entropy.mono-num', { text: 'ENTROPY — BITS · ESTIMATE' });
  const uniqueB = k.h('span.fp__unique.mono-num', { text: 'UNIQUENESS 1 IN — · ESTIMATE' });
  const countB = k.h('b.mono-num', { text: '0' });
  const counter = k.h('p.fp__count', { 'aria-live': 'off', 'data-depth': '0' }, countB, ' FIELDS READ · ', k.h('span', { text: '0 PERMISSIONS GRANTED' }));
  const flow = k.h('div.fp-stream', { 'aria-hidden': 'true', 'data-depth': '1' });
  board.hidden = true;
  board.dataset.depth = '1';
  const panel = k.h('div.fp-panel.fp.fp-rig', { 'aria-label': 'Subject profile, read without asking' },
    counter,
    k.h('div.fp-head.fp__head', { 'data-depth': '0' }, k.h('span', { text: 'SUBJECT PROFILE' }),
      k.h('span.fp-perm.fp__val--alarm', { text: 'NO PERMISSION GRANTED' })),
    flow, board,
    k.h('div.fp-sig.fp__foot', { 'data-depth': '2' }, k.h('span.fp__label', { text: 'FINGERPRINT' }), sigB, entropyB, uniqueB, cv));
  near.append(panel);
  fore.append(k.h('p.fp-tag', { text: 'READ WITHOUT ASKING · NOTHING SENT' }));

  const { stream, groups, sig, entropy, unique } = await k.guard(k.fingerprint());
  // The footer is never empty: the hash is computed before a single row lands.
  sigB.textContent = sig;
  entropyB.textContent = `ENTROPY ${entropy} BITS · ESTIMATE`;
  uniqueB.textContent = `UNIQUENESS 1 IN ${unique} · ESTIMATE`;
  const seed = k.fx.hash(sig);
  const rgb = accRGB();
  try { k.fx.drawPrint(cv, seed, 1, rgb); } catch { /* decorative */ }
  const live = [];
  const liveIv = setInterval(() => {
    if (!document.hidden) for (const [el, read] of live) el.textContent = k.display(read());
  }, 100);
  k.onEnd(() => clearInterval(liveIv));

  // The whole board is laid out hidden on the first frame (no reflow later), then slammed in all at
  // once on the crush, as if the stream had just been filed into it.
  const reveal = [];
  for (const [title, rows] of groups) {
    const list = k.h('ul');
    const group = k.h('section.fp__group.pre', { style: `--n:${rows.length}` }, k.h('h2.fp__title', { text: title }), list);
    reveal.push(group);
    for (const [key, value] of rows) {
      const read = typeof value === 'function';
      const text = k.display(read ? value() : value);
      const v = k.h('span.v.fp__val.mono-num', { text });
      const li = k.h('li.fp__row.pre', null, k.h('span.k.fp__key', { text: key }), v);
      if (text === '—') li.classList.add('nx');
      list.append(li);
      reveal.push(li);
      if (read) live.push([v, value]);
    }
    board.append(group);
  }
  // 1. The collection stream: a file being dumped. Every field that was actually readable cascades
  //    into staggered columns (3 on a phone, 2 at 320px), accelerating, the counter climbing with it.
  //    No narration over it: the dump is the argument. The counter counts only rows that exist.
  const cols = Array.from({ length: innerWidth < 360 ? 2 : 3 }, (_, i) => k.h('div.fp-stream__col', { 'data-depth': String([1, 0, 2][i]) }));
  flow.append(...cols);
  const n = stream.length;
  for (let i = 0; i < n; i++) {
    const [key, value] = stream[i];
    cols[i % cols.length].append(k.h('div.fp-stream__row', null, k.h('span.k', { text: key }), k.h('span.v.mono-num', { text: value })));
    countB.textContent = String(i + 1);
    if (i % 3 === 0) k.sfx('tick');
    await k.wait(Math.round(82 - 68 * Math.pow(i / Math.max(1, n - 1), 0.6)));   // 82ms → 14ms
  }
  // 2. The count sits there, final, for a breath. Then the crush: one dead frame and it is filed.
  await k.wait(700);
  flow.classList.add('fp-stream--condense');
  k.sfx('noise', 0.12, 0.35);
  await k.wait(k.rm() ? 0 : 130);
  await k.cut('hard');
  flow.remove();
  board.hidden = false;
  for (const el of reveal) { el.classList.remove('pre'); el.classList.add('in'); }
  k.sfx('pop');
  k.burst(2, 70);
  try { k.fx.drawPrint(cv, seed, 28, rgb); } catch { /* decorative */ }
  panel.classList.add('fp--built');
  await k.wait(500);

  await k.cue('open.2', { text: `${n} things about you. I have read every one of them.`, instant: true });
  k.haunt.screenshot();                          // FAKE: nothing is saved. Confessed at the end.
  await k.wait(700);
  await k.cue('open.3');

  // Hard cut to one line, and nothing else, for long enough to be uncomfortable.
  await k.cut('hard');
  const L = k.mount('void');
  L.fore.append(k.h('div.void', null, k.glow('h2', 'YOU HAVE NOT GIVEN ME ANYTHING YET.', 'void-line chroma')));
  k.sfx('drone', false);
  // In the silence, the phone whispers to them in its own voice. On-device voices only.
  const said = k.F.speed ? Promise.resolve(false)
    : whisper(`${k.spokenModel() || 'this phone'}. It is ${spokenTime()}. I can see you.`);
  await Promise.all([k.wait(2200), Promise.race([said, k.wait(5200)])]);
  // FICTION: three fake OS notifications slide down from the top edge.
  for (let i = 0; i < FAKE_NOTIFS.length; i++) {
    k.notify(FAKE_NOTIFS[i]);
    if (i < FAKE_NOTIFS.length - 1) await k.wait(700);
  }
  await k.wait(900);
  k.sfx('drone', true, 0.6);
  await k.cue('open.4');
  const pg = previous;
  if (pg && pg.length) {
    L.fore.append(k.h('div.prior', null, ...pg.map((p) => k.h('span', { text: `${p.toUpperCase()} — ALREADY GRANTED TO THIS PAGE` }))));
    await k.cue('open.x');
  }
}

async function target(k) {
  await k.cut('hard');
  const { near, fore } = k.mount('target');
  k.mood('neutral');
  k.density(1);

  // the handset: six real faces in preserve-3d
  const hs = k.h('div.hs', { 'aria-hidden': 'true' },
    k.h('div.hs-face.hs-front', null,
      k.h('div.scr', null,
        k.h('i.notch'),
        k.h('div.scr-ico', { html: SVG.barcode }),
        k.h('b.redact', { text: '██████ ████' }),
        k.h('div.scr-dlg', null,
          k.h('span', { text: 'ALLOW ██████ TO ACCESS' }),
          k.h('span.lines', null, k.h('i'), k.h('i'), k.h('i')),
          k.h('span.btns', null, k.h('i', { text: 'ALLOW' }), k.h('i', { text: 'ALLOW' }))))),
    k.h('div.hs-face.hs-back', null, k.h('i.bump', null, k.h('b'), k.h('b')), k.h('span', { text: '████' })),
    k.h('div.hs-face.hs-l'), k.h('div.hs-face.hs-r'), k.h('div.hs-face.hs-t'), k.h('div.hs-face.hs-b'));
  const deb = k.h('div.hs-debris', { 'aria-hidden': 'true' });
  near.append(k.h('div.hs-zone', null, k.h('div.hs-orbit', null, rings(k, 3), deb, hs, k.h('i.hs-shadow'))));
  k.fx.debris(deb, k.rm() ? 4 : 14, { radius: Math.min(innerWidth * 0.32, 190), spread: 150 });

  // the anonymous tile
  const tile = k.h('div.tile', null,
    k.h('div.tile-ico', { html: SVG.barcode }),
    k.h('div.tile-txt', null,
      k.h('b.redact', { text: '██████ ████', 'aria-label': 'name redacted' }),
      k.h('span', { text: '1 BILLION DOWNLOADS' }),
      k.h('span.star', { text: '4.8 ★' })));
  // the manifest, beside the handset, tilted toward you
  const head = k.h('p.mf-head');
  const chips = MANIFEST.map(([ic, label, scope, z], i) => k.h(`div.chip${i === MANIFEST.length - 1 ? '.red' : ''}`, { style: `--z:${z}px` },
    k.h('span.ci', { html: SVG[ic] }), k.h('span.cl', null, label, scope ? k.h('em', { text: ` ${scope}` }) : null)));
  const foot = k.h('p.mf-foot');
  fore.append(tile, k.h('div.mf', null, head, ...chips, foot));
  k.sfx('pop');
  k.burst(2, 80);

  await k.cue('tgt.1');
  const unroll = (async () => {
    await k.type(head, 'REQUESTED AT FIRST LAUNCH', { cps: 50 });
    for (let i = 0; i < chips.length; i++) {
      chips[i].classList.add('in');
      if (i === chips.length - 1) { k.sfx('sting', 'alarm'); k.burst(2, 90); } else k.sfx('pop');
      await k.wait(520);
    }
    await k.type(foot, 'REASON GIVEN: NONE', { cps: 36 });
  })();
  unroll.catch(() => {});
  await k.cue('tgt.2');
  await unroll;
  await k.cue('tgt.3');
}

function drawCity(g, w, h, seed) {
  let state = seed;
  const next = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const xs = Array.from({ length: 14 }, (_, i) => i / 13 + (next() - 0.5) * 0.034);
  const ys = Array.from({ length: 11 }, (_, i) => i / 10 + (next() - 0.5) * 0.05);
  g.fillStyle = '#0a1116';
  g.fillRect(0, 0, w, h);
  for (let x = 1; x < xs.length; x++) {
    for (let y = 1; y < ys.length; y++) {
      g.fillStyle = next() < 0.28 ? '#16303a' : '#0e1a20';
      g.fillRect(xs[x - 1] * w + 2, ys[y - 1] * h + 2, (xs[x] - xs[x - 1]) * w - 4, (ys[y] - ys[y - 1]) * h - 4);
    }
  }
  function road(x1, y1, x2, y2, major) {
    g.strokeStyle = major ? '#42666b' : '#23434b';
    g.lineWidth = major ? 1.4 : 0.65;
    g.beginPath(); g.moveTo(x1 * w, y1 * h); g.lineTo(x2 * w, y2 * h); g.stroke();
  }
  xs.forEach((x, i) => road(x, 0, x + 0.015, 1, i % 4 === 0));
  ys.forEach((y, i) => road(0, y, 1, y - 0.035, i % 4 === 0));
  road(0, 0.34 + next() * 0.25, 1, 0.16, true);

  const bank = 0.65 + next() * 0.15;
  g.fillStyle = '#142f3a';
  g.beginPath();
  for (const [x, y] of [[bank, 0], [bank + 0.08, 0], [bank - 0.04, 0.41], [bank + 0.02, 0.71],
    [bank - 0.10, 1], [bank - 0.18, 1], [bank - 0.07, 0.70], [bank - 0.12, 0.40]]) {
    g.lineTo(x * w, y * h);
  }
  g.closePath(); g.fill();
  road(bank - 0.16, 0.71, bank + 0.07, 0.70, true);
}
// The pin is the preloaded venue coordinate, centred. There is no fix, so there is no accuracy
// ring and no bearing; the label says so. The streets are generated, seeded from the pin.
function positionMap(k) {
  const pin = k.venue.pin;
  const lat = pin.lat.toFixed(4), lon = pin.lon.toFixed(4);
  const canvas = k.h('canvas.map__canvas', { 'aria-hidden': 'true' });
  const scale = k.h('span.map__scale.mono-num');
  const span = 50;                                  // ground metres framed around the pin (view scale only)
  const frame = k.h('div.map__frame', null, canvas, k.h('i.map__crosshair'), k.h('i.map__sweep'),
    k.h('i.map__pin'), k.h('span.map__compass.mono-num', { text: 'N · BRG —' }), scale,
    k.h('span.map__label', { text: 'BASEMAP SYNTHETIC · NO FIX' }));
  const map = k.h('div.map', null, frame,
    k.h('p.map__coords.mono-num', { text: `VENUE ${lat} / ${lon} · ±— · PRELOADED` }));
  const g = canvas.getContext('2d');
  const seed = k.fx.hash(`${lat},${lon}`);
  const draw = () => {
    const w = frame.clientWidth, h = frame.clientHeight;
    if (!w || !h) return;
    const mpp = Math.max(0.5, span / (Math.min(w, h) * 0.33));
    const target = w * 0.25 * mpp;
    const unit = 10 ** Math.floor(Math.log10(target));
    const scaleMetres = unit * (target >= 5 * unit ? 5 : target >= 2 * unit ? 2 : 1);
    scale.style.width = `${scaleMetres / mpp}px`;
    scale.textContent = `${scaleMetres} m`;
    if (g) {
      const dpr = Math.min(devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawCity(g, w, h, seed);
    }
  };
  const events = new AbortController();
  addEventListener('resize', draw, { signal: events.signal });
  document.addEventListener('fullscreenchange', draw, { signal: events.signal });
  document.addEventListener('webkitfullscreenchange', draw, { signal: events.signal });
  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(draw) : null;
  observer?.observe(frame);
  const stop = () => { events.abort(); observer?.disconnect(); };
  k.onEnd(stop);
  return { map, draw, stop };
}

// The venue is preloaded, never derived (spec §19.3, §20). No fix exists, so no distance row:
// a distance here would be a fabricated number.
function venueBlock(k) {
  const { venue } = k;
  return k.h('div.venue', { role: 'status', 'data-depth': '0' },
    k.h('p.venue__head', { text: 'VENUE LOCK', 'data-depth': '1' }),
    k.h('h2.venue__name', { text: venue.name, 'data-depth': '0' }),
    k.h('p.venue__sub', { text: venue.campus, 'data-depth': '1' }),
    k.h('p.venue__row.mono-num', { 'data-depth': '2' }, k.h('span', { text: 'FLOOR' }), k.h('span', { text: `${venue.floor} · ${venue.city.toUpperCase()}` })),
    k.h('p.venue__row.venue__row--source', { 'data-depth': '2' }, k.h('span', { text: 'SOURCE PRELOADED · NOT DERIVED' })));
}

// LOCATION — not an ask. An assertion (spec §20). No location API is ever called, anywhere.
async function geo(k) {
  await k.cut('hard');
  const s = shell(k, { n: '—', label: 'LOCATION · NOT ASKED', kind: 'geo', q: '' });
  s.qEl.hidden = true;
  // Dead screen, dead air. Nothing for long enough that the audience checks the phone is still on.
  k.black(true);
  k.sfx('stopAll');
  k.hud('off');
  k.density(0, true);
  k.collapse(1, true);
  k.rain(false);
  k.mood('alarm');
  k.locate();                                        // FOOTPRINT rises. Nobody was asked.
  await k.wait(1600);

  const v = verdictFrame(k, s, 'statement--assert');
  v.add('I KNOW WHERE YOU ARE', 20);
  k.black(false);
  k.sfx('sting', 'alarm');
  await k.wait(2400);
  // Hard cut to the address. It is stamped line by line and it stays: a verdict, not a slideshow.
  k.black(true);
  v.clear();
  await k.wait(380);
  k.black(false);
  const address = ['YOU ARE ON THE 5TH FLOOR', 'OF VIOS TOWER', ...wrapWords(`INSIDE ${k.venue.campus}`)];
  for (const line of address) {
    v.add(line);
    k.sfx('pop');
    await k.wait(720);
  }
  v.frame.classList.add('statement--locked');
  // Everything stops moving. The address holds. The machine keeps talking under it, quietly.
  k.still(true);
  await k.wait(1900);
  for (const id of ['room.1', 'room.2', 'room.3', 'room.4']) await k.cue(id, { instant: true, duck: false });
  await k.wait(700);
  v.remove();
  k.still(false);

  // Straight to the venue register: no map. The place was told, not measured.
  await k.cut('hard');
  k.hud('on');
  k.mood('alarm');
  k.collapse(0);
  k.density(0.4);
  k.sfx('drone', true, 0.6);
  const block = venueBlock(k);
  s.vis.append(block);
  k.sfx('pop');
  await k.wait(1900);
  block.remove();

  k.density(0.12, true);
  // The real weekday on this phone, not a placeholder.
  let day = 'TUESDAY';
  try { day = new Date().toLocaleDateString('en-GB', { weekday: 'long' }).toUpperCase(); } catch { /* keep default */ }
  await statements(k, s, ['ONE POINT.', 'ONE ROOM.', [`ONE ${day}.`, 1100]]);
  const timeline = k.h('div.timeline', { 'data-depth': '1' });
  s.fore.append(timeline);
  const sequence = k.quiet((async () => {
    for (const [when, what] of [['1 HOUR', 'a position'], ['1 DAY', 'a route'], ['1 MONTH', 'a routine']]) {
      timeline.append(k.h('div.timeline__step.in', null, k.h('b.timeline__when', { text: when }), k.h('p.timeline__what', { text: what })));
      await k.wait(160);
    }
  })());
  await meaning(k, s.fore, 'geo.mean.2');
  await sequence;
  timeline.remove();
  await statements(k, s, ['Home.', 'Work.', 'The gym.', 'The clinic.', 'Who you visit at eleven at night.'], { mono: true, id: 'geo.mean.3' });
  await meaning(k, s.fore, 'geo.mean.4');
}

function trackInfo(track) {
  let settings = {}, caps = {};
  try { settings = track?.getSettings?.() || {}; } catch { /* not exposed */ }
  try { caps = track?.getCapabilities?.() || {}; } catch { /* not exposed */ }
  return (key) => {
    if (settings[key] != null) return settings[key];
    const range = caps[key];
    if (Array.isArray(range) && range.length === 1) return range[0];
    if (range?.min === range?.max) return range?.min;
    return undefined;
  };
}

// Map a region in normalised video coordinates onto a layer drawn with object-fit: cover.
function coverRect(layer, vw, vh, r, mirrored) {
  const L = layer.getBoundingClientRect();
  if (!vw || !vh) { vw = L.width; vh = L.height; }
  const sc = Math.max(L.width / vw, L.height / vh), dw = vw * sc, dh = vh * sc;
  const ox = (L.width - dw) / 2, oy = (L.height - dh) / 2;
  let x = ox + r.x * dw;
  const w = r.w * dw;
  if (mirrored) x = L.width - x - w;
  return { x, y: oy + r.y * dh, w, h: r.h * dh };
}
// Draw the current picture into a canvas the way the layer shows it (cover, mirrored if front).
function snapshot(canvas, source, mirrored) {
  const L = canvas.getBoundingClientRect();
  const dpr = Math.min(2, devicePixelRatio || 1);
  canvas.width = Math.round(L.width * dpr); canvas.height = Math.round(L.height * dpr);
  const g = canvas.getContext('2d');
  if (!g) return;
  const vw = source.videoWidth || source.width, vh = source.videoHeight || source.height;
  if (!vw || !vh) return;
  const sc = Math.max(canvas.width / vw, canvas.height / vh);
  g.save();
  if (mirrored) { g.translate(canvas.width, 0); g.scale(-1, 1); }
  g.filter = 'grayscale(1) contrast(1.35) brightness(.9)';
  try { g.drawImage(source, (canvas.width - vw * sc) / 2, (canvas.height - vh * sc) / 2, vw * sc, vh * sc); } catch { /* ignore */ }
  g.restore();
}

async function cam(k) {
  await k.cut('hard');
  const s = shell(k, { n: '01', label: 'CAMERA', kind: 'cam', q: 'Let it see your face?' });
  k.mood('neutral');
  k.density(1);
  const video = k.h('video', { playsinline: true, muted: true, autoplay: true, 'aria-hidden': 'true' });
  video.muted = true;
  const plane = k.h('div.cam-plane', { 'data-depth': '2' }, k.h('i.cam-scan'), k.h('div.cam-nosig', null, k.h('span', { text: 'CAM 0 // NO SIGNAL' })), k.h('i.cam-black'));
  const rig = k.h('div.cam-rig', null, plane);
  s.vis.append(k.h('div.cam', null, rig));

  const d = k.offer({ kind: 'cam', ring: s.ring, onWaiting: () => s.root.classList.add('waiting') });
  await k.cue('cam.ask');
  if (!d.decided) await k.cue('cam.ask2');
  d.countdown();
  const r = await k.guard(d.result);
  if (r.choice !== 'allow') {
    denyBeat(k, s, 'cam', r, 'NO CAMERA. NO FACE.');
    await k.cue('cam.deny', { duck: false });
    await k.wait(400);
    return;
  }

  allowBeat(k, s, 'cam', 'CAMERA LIVE', 'FOOTPRINT +28%');
  const H = k.haunt;
  H.barRed(true);                                // the browser's own top bar goes red
  k.sfx('heartbeat', true, 68);
  setCard({ title: 'Watching you' });            // iPhone lock screen, if they lock it now
  // ---- 1. Your face, the whole screen. No frame around it, nothing between you and it.
  s.root.classList.add('live', 'fullcam');
  const sim = k.h('canvas.hc-sim');
  const snap = k.h('canvas.hc-snap', { hidden: true });
  const lens = k.h('div.hc-lens', null, video, sim, snap);
  const boxLabel = k.h('span', { text: 'SUBJECT 01' });
  const box = k.h('div.hc-box', { hidden: true }, k.h('i'), k.h('i'), k.h('i'), k.h('i'), boxLabel);
  const tag = k.h('div.hc-tag', null, k.h('b', { text: '● LIVE' }), k.h('span', { text: ' FRONT CAMERA' }));
  const ts = k.h('div.hc-ts.mono-num');
  const up = k.h('div.hc-up', { hidden: true });
  const cross = k.h('i.hc-cross');
  const cam = k.h('div.hc', null, lens, cross, box, tag, ts, up);
  H.surface().append(cam);
  let facing = 'user', released = false, tracking = true, flipping = false;
  const mirrored = () => facing === 'user';
  const finder = H.skinFinder();
  let live = r.stream, feed = null;
  if (live) {
    video.srcObject = live;
    k.live.videos.add(video);
    k.quiet(video.play().catch(() => { if (!released) k.release(); }));
    live.getVideoTracks()[0]?.addEventListener('ended', () => { if (!released && live === r.stream && !flipping) k.release(); }, { once: true });
  } else {
    cam.classList.add('simulated');
    feed = k.fx.simFeed(sim);
  }
  const p2 = (n) => String(n).padStart(2, '0');
  const hhmm = () => { const d = new Date(); return `${p2(d.getHours())}:${p2(d.getMinutes())}`; };
  const t0 = performance.now();
  let match = 12, cur = null;
  const tick = setInterval(() => {
    const d8 = new Date();
    ts.textContent = `${p2(d8.getHours())}:${p2(d8.getMinutes())}:${p2(d8.getSeconds())} · ${((performance.now() - t0) / 1000).toFixed(1)}s${r.simulated ? ' · SIMULATED' : ''}`;
    if (!tracking) return;
    const found = live && !flipping ? finder.find(video) : null;
    if (facing !== 'user') {
      // Rear camera: only box what is really there. Somebody next to them, or nothing.
      if (!found) { box.hidden = true; cur = null; return; }
      boxLabel.textContent = 'SUBJECT 02 · UNKNOWN';
    }
    const t = performance.now() / 900;
    const target = found || { x: 0.3 + Math.sin(t) * 0.04, y: 0.24 + Math.cos(t * 1.3) * 0.03, w: 0.4, h: 0.5 };
    cur = cur ? { x: cur.x + (target.x - cur.x) * 0.45, y: cur.y + (target.y - cur.y) * 0.45, w: cur.w + (target.w - cur.w) * 0.3, h: cur.h + (target.h - cur.h) * 0.3 } : target;
    const R = coverRect(cam, video.videoWidth, video.videoHeight, cur, mirrored() && !!live);
    box.style.cssText = `left:${R.x}px;top:${R.y}px;width:${R.w}px;height:${R.h}px`;
    box.hidden = false;
    if (facing === 'user') {
      match = Math.min(97, match + Math.random() * 3.2);
      boxLabel.textContent = match < 90 ? `SUBJECT 01 · MATCHING ${match.toFixed(0)}%` : `SUBJECT 01 · ${k.venue.short} · ${hhmm()}`;
    }
  }, 110);
  let grid = null, map = null, stopTorch = () => {};
  k.live.stops.add(() => {
    released = true;
    clearInterval(tick);
    feed?.stop();
    finder.drop();
    grid?.stop();
    map?.stop();
    stopTorch();
    for (const c of [sim, snap]) { c.width = c.height = 0; }   // the picture is gone, not hidden
    s.root.classList.remove('live');
  });
  const source = () => (live ? video : sim);

  await k.cue('cam.allow', { instant: true });
  if (!released) await k.cue('cam.face', { instant: true });

  // ---- 2. Nine of them. The same face, each a little late.
  if (!released) {
    grid = H.faceGrid(source(), !!live);
    cam.append(grid.el);
    k.sfx('static', 0.25, 0.7);
    await k.cue('cam.grid', { instant: true });
    if (!released) await k.wait(600);
    grid.stop(); grid = null;
  }

  // ---- 3. Hold still. The lens crawls in on the face.
  if (!released) {
    k.sfx('heartbeat', true, 92);
    const B = box.getBoundingClientRect(), L = cam.getBoundingClientRect();
    const ox = B.width ? ((B.left + B.width / 2 - L.left) / L.width) * 100 : 50;
    const oy = B.height ? ((B.top + B.height / 2 - L.top) / L.height) * 100 : 40;
    lens.style.transformOrigin = `${ox}% ${oy}%`;
    tracking = false;
    box.hidden = true;
    lens.classList.add('zoom');
    await k.cue('cam.hold', { instant: true, duck: false });
    if (!released) await k.wait(1800);
  }

  // ---- 4. Burst: ten pictures in two seconds. FAKE: none of them is saved.
  if (!released) {
    mark('burst');
    snap.hidden = false;                         // visible first: a hidden canvas measures 0×0
    lens.classList.remove('zoom');
    for (let i = 0; i < 10 && !released; i++) {
      snapshot(snap, source(), mirrored() && !!live);
      tag.replaceChildren(k.h('b', { text: '■' }), k.h('span', { text: ` IMG_${String(417 + i).padStart(4, '0')}.JPG` }));
      k.quiet(k.cut('white'));
      k.sfx('noise', 0.05, 0.9);
      H.vibrate(18);
      await k.wait(k.F.speed ? 5 : 190);
    }
    k.burst(3, 140);
  }

  // ---- 5. It leaves. A bar, then twelve cities. FAKE: nothing moves. Confessed at the end.
  if (!released) {
    const bar = k.h('i.hc-bar');
    const pct = k.h('b.mono-num', { text: '0%' });
    const where = k.h('span', { text: 'UPLOADING 10 PHOTOS' });
    up.replaceChildren(where, k.h('div.hc-track', null, bar), pct);
    up.hidden = false;
    mark('upload');
    k.mood('alarm');
    map = H.uploadMap(k.venue, (city, n, of) => {
      where.textContent = `SENDING → ${city.toUpperCase()}`;
      const v = Math.round((n / of) * 100);
      bar.style.transform = `scaleX(${v / 100})`;
      pct.textContent = `${v}%`;
    });
    up.prepend(map.el);
    await k.wait(k.F.speed ? 50 : 3100);
    if (!released) {
      where.textContent = 'SENT · 12 SERVERS';
      H.banner('Uploads', '10 photos sent', { kind: 'upload' });
      await k.cue('cam.sent', { instant: true });
    }
    map?.stop(); map = null;
    up.hidden = true;
  }

  // ---- 6. Their face in a fake Recents grid. FAKE: the gallery was never touched.
  let face = '';
  try { if (snap.width && snap.height) face = snap.toDataURL('image/jpeg', 0.7); } catch { /* empty */ }
  if (!released) {
    const pg = H.photosGrid(face, `Today ${hhmm()}`);
    k.live.stops.add(() => pg.remove());
    await k.cue('cam.photos', { instant: true });
    pg.remove();
  }

  // ---- 7. The case file. Everything on it is real except the stamp.
  if (!released) {
    const card = H.idCard({ photo: face, model: k.model(), os: k.os(), place: k.venue.name, campus: k.venue.campus, when: `${new Date().toLocaleDateString('en-GB')} · ${hhmm()}` });
    cam.append(card);
    k.live.stops.add(() => card.remove());
    k.sfx('sting', 'alarm');
    H.vibrate([60, 40, 60]);
    await k.cue('cam.id', { instant: true });
    if (!released) await k.wait(900);
    card.remove();
  }
  face = '';
  snap.hidden = true;
  tracking = true;

  // ---- 8. The cameras switch by themselves. Faster each time.
  const retag = () => tag.replaceChildren(k.h('b', { text: '● LIVE' }),
    k.h('span', { text: `${facing === 'user' ? ' FRONT' : ' REAR'} CAMERA${facing === 'user' ? '' : ' · NIGHT'}${r.simulated ? ' · SIMULATED' : ''}` }));
  let flips = 0;
  const switchTo = async (to) => {
    if (released) return false;
    flips++;
    k.sfx('static', 0.18 + Math.min(flips, 6) * 0.03, 1);
    H.vibrate(Array.from({ length: Math.min(flips, 6) * 2 - 1 }, () => 40));   // more ticks each time
    H.tear(200);
    if (r.simulated || !live) {
      facing = to; cam.classList.toggle('rear', to !== 'user'); retag(); return true;
    }
    flipping = true;
    live.getTracks().forEach((t) => { try { t.stop(); } catch { /* ignore */ } });
    const f = await k.flip(to).catch(() => ({ ok: false }));
    if (released) return false;
    if (!f?.ok || !f.stream) {
      // No such camera (a laptop): put the front one back and stop flipping.
      if (to !== 'user') {
        const back = await k.flip('user').catch(() => ({ ok: false }));
        if (!released && back?.ok && back.stream) { live = back.stream; video.srcObject = live; k.quiet(video.play().catch(() => {})); }
      }
      flipping = false;
      return false;
    }
    live = f.stream;
    facing = to;
    video.srcObject = live;
    k.quiet(video.play().catch(() => {}));
    cam.classList.toggle('rear', to !== 'user');
    cur = null;
    box.hidden = true;
    retag();
    flipping = false;
    return true;
  };
  if (!released && await switchTo('environment')) {
    setCard({ title: 'Watching the room' });
    await k.cue('cam.flip.1', { instant: true });
    if (!released) await k.cue('cam.flip.2', { instant: true });
    if (await switchTo('user')) await k.cue('cam.flip.3', { instant: true });
    for (const [to, ms] of [['environment', 650], ['user', 420], ['environment', 260], ['user', 160]]) {
      if (!(await switchTo(to))) break;
      await k.wait(k.F.speed ? 5 : ms);
    }
    // The last switch stays on the back camera. On Android the torch spells it out, then stays lit.
    if (await switchTo('environment')) {
      stopTorch = H.torchMorse(live?.getVideoTracks()[0]);
      k.sfx('heartbeat', true, 120);
      await k.cue('cam.flip.4', { instant: true });
      if (!released) await k.cue('cam.flip.5', { instant: true, duck: false });
      if (!released) await k.wait(k.F.speed ? 50 : 2600);
    }
  }

  // ---- 9. Let go. Everything stops here, and the screen says so.
  k.sfx('heartbeat', false);
  k.release();
  H.clearSurface();
  s.root.classList.remove('fullcam');
  plane.classList.add('black');
  s.root.classList.add('released');
  k.mood('neutral');
  await k.wait(1200);
  const releasedCard = k.h('div.released', { role: 'status', 'data-depth': '0' },
    k.glow('b', 'BOTH CAMERAS RELEASED', 'rl-title'),
    k.h('span', { text: r.simulated ? 'Simulated feed closed.' : 'It was real. It was let go. Nothing was sent.' }));
  s.fore.append(releasedCard);
  k.sfx('pop');
  await k.wait(2400);
  releasedCard.hidden = true;
  await meaning(k, s.fore, 'cam.mean.1', 'cam.mean.2');
}

function microphoneProof(k, s, r, sp, label, disc) {
  const panel = proofPanel(k, 'mic', r.simulated ? 'SIGNAL · SAFE MODE' : 'LIVE SIGNAL');
  panel.dataset.depth = '1';
  const track = r.stream?.getAudioTracks()[0];
  const value = trackInfo(track);
  panel.append(proofRow(k, 'SAMPLE RATE', formatted(value('sampleRate'), 0, ' Hz')),
    proofRow(k, 'CHANNELS', value('channelCount')), proofRow(k, 'DEVICE', shortHash(k, value('deviceId')), true));
  const scope = k.h('canvas.scope', { width: 300, height: 60, 'aria-hidden': 'true' });
  const graph = scope.getContext('2d');
  function readout(key, initial) {
    const number = k.h('span.readout__value.mono-num', { text: initial });
    panel.append(k.h('div.readout', null, k.h('span', { text: key }), ' ', number));
    return number;
  }
  panel.append(scope);
  const peak = readout('PEAK', '—'), rms = readout('RMS', '—');
  const meters = ['LOW', 'MID', 'HIGH'].map((name) => {
    const bar = k.h('i.meter__bar', { style: '--v:0;transform:scaleX(0)' });
    panel.append(k.h('div.meter', null, k.h('span.meter__label', { text: name }), bar));
    return bar;
  });
  const vad = k.h('p.vad', { text: 'VOICE ACTIVITY · THRESHOLD' });
  panel.append(vad);
  const events = readout('EVENTS', '—');
  const captured = readout('CAPTURED', r.stream ? '0.00 s' : '—');
  const discarded = k.h('b.discard', { text: 'DISCARDED', hidden: true });
  panel.append(discarded);
  s.vis.append(panel);

  let analyser, source, bins, waveform, timer, interval, stopped = false;
  k.live.stops.add(() => {
    stopped = true;
    clearInterval(interval);
    clearTimeout(timer);
    try { source?.disconnect(); analyser?.disconnect(); } catch { /* already disconnected */ }
    bins?.fill(0);
    waveform?.fill(0);
    graph?.clearRect(0, 0, scope.width, scope.height);
    sp.drain();
    peak.textContent = rms.textContent = events.textContent = '—';
    for (const bar of meters) { bar.style.setProperty('--v', '0'); bar.style.transform = 'scaleX(0)'; }
    vad.classList.remove('vad--active');
    captured.textContent = r.stream ? '0.00 s' : '—';
    discarded.hidden = false;
    label.textContent = 'MICROPHONE RELEASED';
    panel.querySelector('.panel__head').textContent = 'SIGNAL DISCARDED';
    disc.hidden = true;
    s.root.classList.remove('live');
  });
  label.textContent = r.stream ? 'INPUT: THIS ROOM — LIVE' : 'SIMULATED INPUT — SAFE MODE';
  disc.textContent = r.stream ? 'LEVELS ONLY · SOUND ACTIVITY IS NOT SPEECH RECOGNITION' : 'SAFE MODE · NO LIVE AUDIO';
  disc.hidden = false;
  if (r.stream && r.actx) {
    try {
      source = r.actx.createMediaStreamSource(r.stream);
      analyser = r.actx.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.5;
      source.connect(analyser);                         // no playback connection
      waveform = new Float32Array(analyser.fftSize);
      bins = new Uint8Array(analyser.frequencyBinCount);
      sp.feed(() => bins);
    } catch { analyser = null; }
  }
  if (r.stream && !analyser) label.textContent = 'INPUT: THIS ROOM — LEVELS UNAVAILABLE';
  if (r.simulated) {
    const fake = new Uint8Array(128);
    sp.feed(() => {
      const phase = performance.now() / 280;
      for (let i = 0; i < 64; i++) fake[i] = Math.max(0, (120 + 100 * Math.sin(phase + i * 0.33)) * (1 - i / 64));
      return fake;
    });
  }
  const startedAt = r.openedAt ?? performance.now();
  let count = 0, active = false, quietSamples = 0;
  const db = (v) => v > 0 ? (20 * Math.log10(v)).toFixed(1) : '−∞';
  function sample() {
    if (r.stream) captured.textContent = `${((performance.now() - startedAt) / 1000).toFixed(2)} s`;
    if (!analyser || r.actx.state !== 'running') return;
    analyser.getFloatTimeDomainData(waveform);
    analyser.getByteFrequencyData(bins);
    let max = 0, energy = 0;
    for (const v of waveform) { max = Math.max(max, Math.abs(v)); energy += v * v; }
    const average = Math.sqrt(energy / waveform.length);
    peak.textContent = `${db(max)} dBFS`;
    rms.textContent = `${db(average)} dB`;
    if (!active && average >= 10 ** (-42 / 20)) {
      active = true;
      count++;
    }
    quietSamples = average < 10 ** (-48 / 20) ? quietSamples + 1 : 0;
    if (quietSamples >= 2) active = false;
    vad.classList.toggle('vad--active', active);
    events.textContent = String(count);

    const hzPerBin = r.actx.sampleRate / analyser.fftSize;
    const edge = [1, Math.ceil(250 / hzPerBin), Math.ceil(2500 / hzPerBin), bins.length];
    meters.forEach((bar, i) => {
      const start = Math.min(bins.length, edge[i]), end = Math.min(bins.length, edge[i + 1]);
      let sum = 0;
      for (let j = start; j < end; j++) sum += bins[j];
      const level = end > start ? sum / ((end - start) * 255) : 0;
      bar.style.setProperty('--v', level);
      bar.style.transform = `scaleX(${level})`;
    });
    if (!graph) return;
    graph.clearRect(0, 0, scope.width, scope.height);
    graph.strokeStyle = `rgb(${accRGB()})`;
    graph.beginPath();
    for (let x = 0; x < scope.width; x++) {
      const sampleY = waveform[Math.floor(x * waveform.length / scope.width)];
      graph.lineTo(x, (1 - sampleY) * scope.height / 2);
    }
    graph.stroke();
  }
  track?.addEventListener('ended', () => { if (!stopped) k.release({ keepMicSilent: true }); }, { once: true });
  sample();
  interval = setInterval(sample, 100);
  // The scene zeroes the counter on "Watch." This is only the backstop: never longer than 30s.
  timer = setTimeout(() => k.release({ keepMicSilent: true }), Math.max(0, 30000 - (performance.now() - startedAt)));
}

// Delay line: microphone -> 3 s DelayNode -> speaker. The browser's echo cancellation is on
// (the default for getUserMedia audio), and the gain stays under 1 so it cannot build up.
function echoRoom(k, r) {
  if (!r.stream || !r.actx || k.F.speed) return null;
  try {
    const src = r.actx.createMediaStreamSource(r.stream);
    const delay = r.actx.createDelay(4);
    delay.delayTime.value = 3;
    const gain = r.actx.createGain();
    gain.gain.value = 0.85;
    src.connect(delay).connect(gain).connect(r.actx.destination);
    const stop = () => { try { src.disconnect(); delay.disconnect(); gain.disconnect(); } catch { /* gone */ } };
    k.live.stops.add(stop);
    return { fade() { try { gain.gain.setTargetAtTime(0, r.actx.currentTime, 0.25); } catch { stop(); } } };
  } catch { return null; }
}

async function mic(k) {
  await k.cut('hard');
  const s = shell(k, { n: '02', label: 'MICROPHONE', kind: 'mic', q: 'Let it hear this room?' });
  k.silenceForMic();
  k.mood('neutral');
  k.density(1);
  const row = k.h('div.spec');
  const flags = k.h('div.flags', { 'aria-hidden': 'true' }, k.h('span.flag', { hidden: true }));
  const label = k.h('p.spec-label', { text: 'INPUT: NONE — STANDBY' });
  const disc = k.h('p.disc', { text: 'CLASSIFIER OUTPUT — ILLUSTRATIVE, NOTHING HEARD IS STORED' });
  disc.hidden = true;
  s.vis.append(k.h('div.mic', null, k.h('i.spec-bloom'), k.h('i.spec-floor'), k.h('div.spec-wrap', null, row, flags), k.h('i.spec-line')), label, disc);
  const sp = k.fx.spectrum(row, 48);
  try { depthBars(row); } catch { /* decorative hook */ }

  const d = k.offer({ kind: 'mic', ring: s.ring, hold: true, onWaiting: () => s.root.classList.add('waiting') });
  await k.cue('mic.ask');
  if (!d.decided) await k.cue('mic.ask2');
  d.countdown();
  const r = await k.guard(d.result);
  if (r.choice === 'allow') {
    allowBeat(k, s, 'mic', 'LISTENING', 'FOOTPRINT +32%', { sting: false });
    s.root.classList.add('live');
    microphoneProof(k, s, r, sp, label, disc);
    const H = k.haunt;
    // The phone starts to behave like it belongs to someone else. All fiction; see haunt.js.
    H.barRed(true);
    setCard({ title: 'Listening to this room' });   // iPhone lock screen; cleared at the reveal
    H.heartbeat(true);
    H.recPill(true);
    H.drain(true);
    await k.cue('mic.allow', { instant: true });
    // The room, played back three seconds late. Live only: nothing is recorded, the delay line
    // holds three seconds in memory and is torn down by release().
    const echo = echoRoom(k, r);
    H.banner('Contacts', 'Syncing 312 contacts…');
    if (echo) {
      await k.cue('mic.echo.1', { instant: true });
      H.tear(200);
      await k.wait(3600);
      await k.cue('mic.echo.2', { instant: true });
    }
    H.banner('Photos', 'Backing up 1,204 items…', { kind: 'sync' });
    H.tear(160);
    await k.cue('mic.live.1', { instant: true });
    await k.cue('mic.live.3', { instant: true, keep: true });
    echo?.fade();
    await k.wait(900);
    k.release({ keepMicSilent: true });          // zero. DISCARDED. Every track stopped.
    k.clearCue();
    await k.wait(1900);
    s.root.classList.add('released');
    const released = k.h('div.released', { role: 'status', 'data-depth': '0' },
      k.glow('b', 'MICROPHONE RELEASED', 'rl-title'),
      k.h('span', { text: 'Every track stopped. Nothing heard was stored.' }));
    s.fore.append(released);
    await k.wait(1800);
    released.hidden = true;
    await meaning(k, s.fore, 'mic.mean.2', 'mic.mean.3');
  } else {
    k.release();
    k.sfx('stopAll');
    sp.flat();
    label.textContent = 'INPUT: NONE';
    denyBeat(k, s, 'mic', r, 'NOTHING KEPT.');
    await k.cue('mic.deny', { duck: false });
    await k.wait(600);
  }
}

async function receipt(k) {
  const { fore } = k.mount('receipt', { parallax: false });
  k.mood('neutral');
  k.density(0.26, true);
  k.collapse(0.55, true);
  k.rain(false);
  k.hud('min');
  const why = k.h('div.why');
  // One of the three needed nothing from you. The chain says so. Geometry carries the meaning:
  // what was taken or given arrives nearer (depth 1) than what you kept (depth 2), and PROFILE
  // lands in front of all of them (depth 0). On merge the sources fall back (.why__chain.merged).
  const state = { loc: 'taken', cam: k.S.grant.cam ? 'given' : 'kept', mic: k.S.grant.mic ? 'given' : 'kept' };
  const depth = (st) => (st === 'kept' ? '2' : '1');
  const nodes = [
    k.h('div.why__node.why__node--unasked', { hidden: true, 'data-depth': depth(state.loc), 'data-state': state.loc }, 'LOCATION', k.h('small', { text: 'NO PERMISSION ASKED' })),
    k.h('div.why__node', { text: 'CAMERA', hidden: true, 'data-depth': depth(state.cam), 'data-state': state.cam }),
    k.h('div.why__node', { text: 'MICROPHONE', hidden: true, 'data-depth': depth(state.mic), 'data-state': state.mic }),
  ];
  // The arrow must stay the only <i> in the chain: the stylesheet spans it with :only-of-type.
  const arrow = k.h('i.why__arrow', { 'aria-hidden': 'true', hidden: true, 'data-depth': '1' });
  const result = k.h('div.why__node.why__node--profile', { text: 'PROFILE', hidden: true, 'data-depth': '0' });
  const chain = k.h('div.why__chain', null, ...nodes, arrow, result);
  why.append(chain);
  fore.append(why);
  const arriving = k.quiet((async () => {
    for (const node of nodes) {
      node.hidden = false;
      node.classList.add('in');
      await k.wait(300);
    }
  })());
  await k.cue('whyp.1', { instant: true });
  await arriving;
  arrow.hidden = false;
  await k.wait(350);
  result.hidden = false;
  result.classList.add('in');
  chain.classList.add('merged');
  k.sfx('pop');
  await k.cue('whyp.2', { instant: true });

  const flags = [['HOME', 0.91], ['ROUTINE', 0.84], ['HOUSEHOLD', 0.52], ['INCOME', 0.37]];
  const profile = k.h('div.profile', { 'data-depth': '1' }, k.h('p.profile__head', { text: 'INFERENCE MODEL · ILLUSTRATIVE' }));
  why.append(profile);
  for (const [name, confidence] of flags) {
    profile.append(k.h('div.profile__tag', null, k.h('span', { text: name }),
      k.h('span.profile__bar', { 'aria-hidden': 'true' },
        k.h('i.profile__bar--fill', { style: `--v:${confidence};transform:scaleX(${confidence})` })),
      k.h('span.profile__conf.mono-num', { text: confidence.toFixed(2) })));
    await k.wait(290);
  }
  await k.wait(1800);
  await k.cut('hard');
  why.replaceChildren(k.h('div.defn', { 'data-depth': '0' },
    k.h('h2.defn__term', { text: 'DIGITAL FOOTPRINT' }),
    k.h('p.defn__body', { text: 'the sum of what every app has ever asked you for' })));
  await k.cue('whyp.3', { instant: true });

  // The tally is about this session; the profile output above is illustrative.
  const num = k.h('b.rc-num.mono-num', { text: `${k.grants()} / ${k.asks}` });
  const bar = k.h('i');
  bar.style.transform = `scaleX(${k.grants() / k.asks})`;
  const items = [
    ['LOCATION', 'taken'],
    ['CAMERA', k.S.grant.cam ? 'given' : 'kept'],
    ['MICROPHONE', k.S.grant.mic ? 'given' : 'kept'],
  ];
  const status = { given: 'GIVEN · RELEASED', kept: 'KEPT', taken: 'NOT ASKED' };
  const grid = k.h('div.rc-grid.in', null, ...items.map(([name, st], i) => k.h(`div.rc-cell.${st}`, { style: `--d:${i * 90}ms` },
    st === 'given' ? k.h('span.eye', { html: SVG.eyeOff }) : null,
    k.h('b', { text: name }),
    k.h('span', { text: status[st] }))));
  const tally = k.h('div.rc.why__tally', null,
    k.h('p.rc-head.rc-fact', null, k.h('span.tag', { text: 'THIS SESSION' })),
    k.h('div.rc-meter', null, k.h('div.rc-n', null, num), k.h('div.rc-bar', null, bar), k.h('span.rc-cap', { text: 'GRANTED' })), grid);
  tally.dataset.depth = '2';
  const risk = k.h('ol.risk', { 'data-depth': '1' });
  await k.cut('hard');
  why.replaceChildren(tally, risk);
  // The report. No narration over it: three findings, stamped one at a time, each nearer than the
  // last, each held long enough to read. Silence between them is part of the report.
  const costs = [
    ['01', 'SOLD', 'Packaged as advertising. Bought by companies you have never heard of.'],
    ['02', 'KEPT', 'It outlives the app, the phone, and you changing your mind.'],
    ['03', 'LEAKED', 'When it leaks, it is not a hack. It was already there, waiting.'],
  ];
  for (let i = 0; i < costs.length; i++) {
    const [n, title, text] = costs[i];
    risk.append(k.h('li.risk__item.in', { 'data-depth': String(2 - i) }, k.h('span.risk__num', { text: n }),
      k.h('h2.risk__title', { text: title }), k.h('p.risk__text', { text })));
    k.sfx('pop');
    k.burst(1, 60);
    await k.wait(Math.round(k.readTime(`${title} ${text}`) * 0.78));
  }
  await k.wait(600);

  // The emptiest screen since the boot, and the sentence the whole piece exists to land.
  await k.cut('hard');
  why.replaceChildren();
  why.hidden = true;
  k.hud('off');
  k.density(0, true);
  k.collapse(1, true);
  k.sfx('stopAll');
  await k.wait(900);
  await k.cue('whyp.6', { pos: 'center', instant: true, duck: false });
  await k.wait(800);
}

async function reveal(k) {
  // Hard cut to near-black. Everything goes quiet. Cyan returns regardless of score.
  k.black(false);
  k.release();
  stopWhisper();
  clearCard();
  const { fore } = k.mount('reveal', { parallax: false });
  k.mood('reveal');
  k.density(0, true);
  k.collapse(1);
  k.rain(false);
  k.hud('min');
  k.sfx('drone', false);
  k.sfx('sting', 'reveal');
  const lines = k.h('div.rv-lines', null,
    k.h('h2.rv-line', { text: REV()[0] }),
    k.h('h2.rv-line', { text: REV()[1] }));
  lines.hidden = true;
  const fix = fixCard(k);
  fix.hidden = true;
  fore.append(k.h('div.rv', null, k.h('p.rv-tag', { text: 'SIMULATION ENDED' }), lines, fix));

  await k.cue('rev.1', { pos: 'center' });
  lines.hidden = false;
  if (confession()) await k.cue('rev.fake');
  await k.cue('rev.2');
  fix.hidden = false;
  fix.classList.add('stack');
  await k.cue('rev.3');

  // FINALE — on the signature, come back harder than anywhere else. Then cut to black.
  await k.cut('white');
  const f = k.mount('finale');
  k.mood('neutral');
  k.hud('on');
  k.density(1.25, true);
  k.collapse(0, true);
  k.rain(true);
  k.burst(3, 120);
  const deb = k.h('div.fin-debris', { 'aria-hidden': 'true' });
  f.near.append(k.h('div.fin-orbit', null, rings(k, 3), deb));
  k.fx.debris(deb, k.rm() ? 6 : 26, { radius: Math.min(innerWidth * 0.45, 300), spread: 260 });
  f.fore.append(k.h('div.fin', { 'data-depth': '0' }, k.glow('h1', 'MOTH // 0x4A1F', 'sig chroma'), k.h('p.fin-sub', { text: 'THIS PAGE IS CLOSED. YOUR APPS ARE NOT.' })));
  await k.wait(2400);
  k.sfx('stopAll');                                   // the hard cut to silence, on the last frame
  k.black(true);
  k.density(0, true);
  k.collapse(1, true);
  k.rain(false);
  k.hud('min');
  await k.wait(1300);
  k.wakeOff();
  await endCard(k);
}

function fixCard(k) {
  const rows = [
    ['iOS', 'Settings › Privacy & Security › check Location, Camera, Microphone, Contacts. Set to "While Using" or "Never".'],
    ['Android', 'Settings › Privacy › Permission manager. Revoke anything you don\'t remember granting.'],
    ['Both', 'if an app asks for a permission it doesn\'t need to work, that is the whole tell.'],
  ];
  return k.h('div.fix', null, ...rows.map(([os, txt], i) => {
    const b = k.h('button.fix-row', { type: 'button', 'aria-pressed': 'false', style: `--i:${i}` },
      k.h('b', { text: `${os} —` }), ' ', k.h('span', { text: txt }), k.h('em', { text: 'TAP WHEN DONE' }));
    b.addEventListener('click', () => {
      const on = b.getAttribute('aria-pressed') !== 'true';
      b.setAttribute('aria-pressed', String(on));
      b.querySelector('em').textContent = on ? 'DONE ✓' : 'TAP WHEN DONE';
    });
    return b;
  }));
}

async function endCard(k) {
  const { fore } = k.mount('end', { parallax: false });
  k.mood('reveal');
  const g = k.grants();
  const kids = [
    k.h('p.rv-tag', { text: 'SIMULATION ENDED' }),
    k.h('h2.rv-line', { text: REV()[0] }),
    k.h('h2.rv-line', { text: REV()[1] }),
    k.h('p.rv-body', { text: (k.F.safe
      ? 'This was a simulation. In safe mode every request was simulated.'
      : 'This was a simulation. The requests were real; your answers stayed on this phone.')
      + (wasCounted()
        ? ` Nothing you gave was stored, sent or kept. The only thing sent was one anonymous visit count when the page opened: no name, none of your answers.${wasRemembered() ? ' This phone keeps one flag saying it has been here, so it is counted as new only once.' : ''}`
        : ' Nothing was stored, sent or kept.')
      + (confession() ? ` ${confession()}` : '') }),
    k.h('p.rv-tally', { text: `GRANTED ${g}/${k.asks} · DECLINED ${k.S.declined}/${k.asks} · LOCATION NOT ASKED` }),
    k.h('p.end-sig', { text: 'MOTH // 0x4A1F' }),
    k.h('p.rv-kicker', { text: 'NOW GO TAKE THE REST BACK.' }),
    fixCard(k)];
  const cta = k.h('section.cta', { 'aria-live': 'polite', 'data-depth': '0' });
  fore.append(cta);
  k.black(false);                                     // out of the black, straight into the instruction
  const lines = [];
  for (const id of ['cta.1', 'cta.2', 'cta.3']) {
    const line = k.h('p.cta__line', { text: SCRIPT[id], 'data-cue': id });
    lines.push(line);
    cta.replaceChildren(line);
    await k.holdText(SCRIPT[id]);
  }
  cta.replaceChildren(...lines);
  // The final frame: the credit, alone, clean (never corrupted: it is not a cue). It is built once,
  // complete, with its two buttons, and nothing changes after it appears. Everything else is a scroll up.
  const credit = k.h('div.credit', { 'aria-live': 'polite' },
    k.h('p.credit__line.credit__line--by', { 'data-cue': 'cred.2', text: SCRIPT['cred.2'] }),
    k.h('p.credit__line.credit__line--team', { 'data-cue': 'cred.3', text: SCRIPT['cred.3'] }),
    k.h('p.credit__line.credit__line--unit', { 'data-cue': 'cred.4', text: SCRIPT['cred.4'] }));
  const buttons = k.h('div.end-btns', null,
    k.h('button.pbtn.ghost', { type: 'button', text: 'REPLAY', onclick: () => k.replay() }),
    k.h('button.pbtn.ghost', { type: 'button', text: 'SHARE', 'data-no-fs': true, onclick: () => k.share() }));
  cta.remove();
  const page = k.h('div.end-scroll', null, ...kids, cta, credit, buttons);
  await k.cut('hard');
  fore.append(page);
  // Land on the credit with the buttons under it.
  page.scrollTop = Math.max(0, credit.offsetTop - Math.max(0, page.clientHeight - credit.offsetHeight - buttons.offsetHeight - 24));
}

export const SCENES = [
  { id: 'hijack', run: hijack },
  { id: 'open', run: open },
  { id: 'target', run: target },
  { id: 'geo', run: geo },
  { id: 'cam', run: cam },
  { id: 'mic', run: mic },
  { id: 'receipt', run: receipt },
  { id: 'reveal', run: reveal },
];
