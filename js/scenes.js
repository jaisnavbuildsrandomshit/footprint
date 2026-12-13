// scenes.js — the script and the scene choreography for THE FOOTPRINT.
// The text is the only narrator (spec §3). Scenes receive a kit `k` from engine.js and never
// touch permission APIs directly: k.offer() owns the ALLOW/REFUSE shell and the requests.

export const SCRIPT = {
  'boot.1': 'Link established.',

  'open.1': 'You have not given me anything yet.',
  'open.2': 'Look at how much I have.',
  'open.3': 'Screen. Clock. Battery. How fast you scroll.',
  'open.4': 'That was free. That was the polite part.',
  'open.x': 'You already gave these away. Not to me.',

  'tgt.1': 'One hundred million downloads.',
  'tgt.2': 'It wants your location. Your camera. Your microphone. Your contacts.',
  'tgt.3': 'It will never tell you why.',

  'geo.ask': 'First. It wants to know where you are standing. What do you do.',
  'geo.allow': 'Noted. That is the last time you will know where you are and it will not.',
  'geo.deny': 'It does not know where you are.',
  'geo.map.1': 'The streets are invented. The position is not.',
  'geo.map.2': 'I did not need the map. I have the number.',
  'geo.reveal.1': 'Forty metres. That is how close it gets.',
  'geo.reveal.2': 'That address is not yours. I made it up. Just now, in front of you.',
  'geo.reveal.3': 'And you believed it. That is how cheap this is.',
  'geo.mean.1': 'One fix, in a room, on a Tuesday.',
  'geo.mean.2': 'Kept for a month, that is not a point on a map. That is a routine.',
  'geo.mean.3': 'Home. Work. The gym. The clinic. Who you visit at eleven at night.',
  'geo.mean.4': 'That is not surveillance of a person. It is surveillance of a pattern. Patterns are cheaper.',
  'room.1': 'You are on the fifth floor of Vios Tower, inside SP Jain Global School of Management.',
  'room.2': 'I did not need a map to know that. I was told where you would be sitting.',
  'room.3': 'That is the whole trick. Somebody always tells me where you are.',

  'cam.ask': 'Now it wants to see.',
  'cam.ask2': 'Do you want me looking at you.',
  'cam.allow': 'I am not the one holding this. Someone else is. Right now. From your pocket.',
  'cam.deny': 'You kept the camera closed.',
  'cam.human.1': 'Stupid human.',
  'cam.human.2': 'You did it for free.',
  'cam.mean.1': 'One frame says what you own, who you are with, and what is on your wall.',
  'cam.mean.2': 'Stored with a time, it says what you do every evening.',

  'mic.ask': 'Now it wants to hear.',
  'mic.ask2': 'Everything in this room.',
  'mic.ask3': 'Not the words you meant to say. The ones you did not.',
  'mic.allow': 'That is you. Right now. And this is everything it would have.',
  'mic.deny': 'Nothing was heard. Nothing was kept.',
  'mic.live.1': 'The fridge. The chair. Whoever is behind you.',
  'mic.live.2': 'Twenty seconds of that is enough to know which room you are in.',
  'mic.live.3': 'I will not keep it. Watch.',
  'mic.mean.1': 'None of this is a secret. That is the point.',
  'mic.mean.2': 'Accents. Names. An argument. A television. A child.',
  'mic.mean.3': 'It does not need to be understood to be sold.',

  'rec.1': 'Here is what you spent.',
  'rec.2': 'Contacts. No web page can ask. An installed app. One tap.',
  'whyp.1': 'Alone, none of that is much.',
  'whyp.2': 'Together, it is a schedule. A room. A habit. A person.',
  'whyp.3': 'That is the footprint. Not one bad app. All of them, added up.',
  'whyp.4': 'It is sold as advertising. It is stored as a file. It outlives the app, the phone, and you changing your mind.',
  'whyp.5': 'And when that file leaks, it is not a hack. It was already there, waiting.',
  'whyp.6': 'You cannot delete it. You can only stop adding to it.',

  'rev.1': 'Nothing left this device. Nothing was recorded.',
  'rev.2': 'I am not the one watching you. I am the one who noticed.',
  'rev.3': 'Now go take the rest back.',
  'cta.1': 'One app. Tonight. Settings. Permissions.',
  'cta.2': 'Remove one thing it does not need to work.',
  'cta.3': 'Then do it again tomorrow.',
  'cred.1': 'Thank you for watching.',
  'cred.2': 'A pitch by Team B6.',
};

// Cues that are always typeset clean, whatever was granted (spec §3/§4).
export const NEVER_CORRUPT = new Set([
  'geo.deny', 'cam.deny', 'mic.deny', 'open.4', 'rev.1', 'rev.2', 'rev.3', 'whyp.6', 'room.1', 'room.2', 'room.3',
  'cred.1', 'cred.2',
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
  return k.h('div.ring-t', { html: SVG.ring }, k.h('span.num', { text: '10' }), k.h('span.rl', { text: 'AUTO-REFUSE' }));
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
  verdict(k, s, title, [['v-chip', `DECLINED ${k.S.declined}/3`], ['v-why', WHY[r.reason] || WHY.button]], 'deny');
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

async function statements(k, s, lines, { mono = false, id } = {}) {
  const frame = k.h(`div.statement${mono ? '.statement--mono' : ''}`, { 'data-cue': id, 'aria-live': 'polite', style: 'width:auto' });
  const stage = s.root.parentNode;
  const remove = () => { frame.remove(); s.root.hidden = false; };
  k.onEnd(remove);
  s.root.hidden = true;
  stage.append(frame);
  try {
    for (const text of lines) {
      const line = k.h('p.statement__line', { text, style: `--letters:${text.length}` });
      if (mono) frame.append(line);
      else frame.replaceChildren(line);
      if (!mono || !k.rm()) await k.wait(mono ? 100 : 760);
    }
    if (id) await k.holdText(SCRIPT[id]);
  } finally { remove(); }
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
  await k.cut('flash');
  const { fore } = k.mount('hijack', { parallax: false });
  k.burst(3, 90);
  const box = k.h('div.hj', null, k.glow('h1', 'DISPLAY HIJACKED', 'hj-title chroma'), k.h('p.hj-sub', { text: 'HANDSHAKE ACCEPTED' }));
  fore.append(box);
  const fs = await k.guard(k.fsSettled());
  if (!fs && k.reportFSRefusal()) box.append(k.h('p.hj-partial', { text: 'partial handshake — display not surrendered' }));
  await k.wait(fs ? 650 : 1250);
}

async function open(k) {
  await k.cut('flash');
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
  const sigB = k.h('b.fp__id.mono-num', { text: '—' });
  const entropyB = k.h('span.fp__entropy.mono-num');
  const uniqueB = k.h('span.fp__unique.mono-num');
  const panel = k.h('div.fp-panel.fp.fp-rig', { style: 'height:auto' },
    k.h('div.fp-head.fp__head', null, k.h('span', { text: 'SUBJECT PROFILE' }),
      k.h('span.fp-perm.fp__val--alarm', { text: 'NO PERMISSION GRANTED' })),
    cv, board,
    k.h('div.fp-sig.fp__foot', null, k.h('span', null, 'FINGERPRINT ', sigB), entropyB, uniqueB));
  near.append(panel);
  fore.append(k.h('p.fp-tag', { text: 'READ WITHOUT ASKING · NOTHING SENT' }));

  const { groups, sig, entropy, unique } = await k.guard(k.fingerprint());
  const seed = k.fx.hash(sig);
  const rgb = accRGB();
  k.fx.drawPrint(cv, seed, 1, rgb);
  const live = [];
  const liveIv = setInterval(() => {
    if (!document.hidden) for (const [el, read] of live) el.textContent = k.display(read());
  }, 100);
  k.onEnd(() => clearInterval(liveIv));

  const asm = (async () => {
    for (const [title, rows] of groups) {
      const group = k.h('section.fp__group', null, k.h('h2.fp__title', { text: title }));
      const list = k.h('ul');
      group.append(list);
      board.append(group);
      k.sfx('pop');
      for (const [key, value] of rows) {
        const read = typeof value === 'function';
        const text = k.display(read ? value() : value);
        const v = k.h('span.v.fp__val.mono-num', { text });
        const li = k.h('li.in.fp__row', null, k.h('span.k.fp__key', { text: key }), v);
        if (text === '—') li.classList.add('nx');
        list.append(li);
        if (read) live.push([v, value]);
        await k.wait(50);
      }
    }
    k.fx.drawPrint(cv, seed, 28, rgb);
    sigB.textContent = sig;
    entropyB.textContent = `ENTROPY ${entropy} BITS · ESTIMATE`;
    uniqueB.textContent = `UNIQUENESS 1 IN ${unique} · ESTIMATE`;
    panel.classList.add('fp--built');
  })();
  asm.catch(() => {});

  await k.cue('boot.1');
  await k.cue('open.1');
  await k.cue('open.2');
  await k.cue('open.3');
  await asm;

  // Hard cut to one line.
  await k.cut('flash');
  const L = k.mount('void');
  L.fore.append(k.h('div.void', null, k.glow('h2', 'YOU HAVE NOT GIVEN ME ANYTHING YET.', 'void-line chroma')));
  await k.wait(900);
  // FICTION: three fake OS notifications slide down from the top edge.
  for (let i = 0; i < FAKE_NOTIFS.length; i++) {
    k.notify(FAKE_NOTIFS[i]);
    if (i < FAKE_NOTIFS.length - 1) await k.wait(800);
  }
  await k.wait(500);
  await k.cue('open.4');
  const pg = previous;
  if (pg && pg.length) {
    L.fore.append(k.h('div.prior', null, ...pg.map((p) => k.h('span', { text: `${p.toUpperCase()} — ALREADY GRANTED TO THIS PAGE` }))));
    await k.cue('open.x');
  }
}

async function target(k) {
  await k.cut('flash');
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
function positionMap(k, r) {
  const canvas = k.h('canvas.map__canvas', { 'aria-hidden': 'true' });
  const radius = k.h('i.map__radius');
  const scale = k.h('span.map__scale.mono-num');
  const accuracy = Number.isFinite(r.accuracy) ? r.accuracy : 50;
  const bearing = formatted(r.heading, 0, '°');
  const frame = k.h('div.map__frame', null, canvas, k.h('i.map__crosshair'), radius, k.h('i.map__sweep'),
    k.h('i.map__pin'), k.h('span.map__compass.mono-num', { text: `N · BRG ${k.display(bearing)}` }), scale,
    k.h('span.map__label', { text: r.simulated ? 'BASEMAP SYNTHETIC · SAFE MODE' : 'BASEMAP SYNTHETIC · FIX LIVE' }));
  const acc = Number.isFinite(r.accuracy) ? `±${r.accuracy.toFixed(0)} m` : '—';
  const map = k.h('div.map', null, frame,
    k.h('p.map__coords.mono-num', { text: `${k.display(r.latitude)} / ${k.display(r.longitude)} · ${acc}` }));
  const g = canvas.getContext('2d');
  const seed = k.fx.hash(r.simulated ? 'SAFE MODE' : `${r.latitude},${r.longitude}`);
  const metresPerLat = 111320;
  const metresPerLon = metresPerLat * Math.cos(Number(r.latitude ?? 0) * Math.PI / 180);
  const draw = () => {
    const w = frame.clientWidth, h = frame.clientHeight;
    if (!w || !h) return;
    // Project around the fix onto a local, square-metre grid. Degrees per pixel
    // differ by axis; both produce the same ground scale, including near the poles.
    const wanted = Math.max(0.5, accuracy / (Math.min(w, h) * 0.33));
    const latStep = wanted / metresPerLat;
    const lonStep = metresPerLon > 0.000001 ? wanted / metresPerLon : 0;
    const mpp = lonStep ? lonStep * metresPerLon : latStep * metresPerLat;
    const radiusPx = accuracy / mpp;
    radius.style.setProperty('--radius', `${radiusPx}px`);
    radius.style.width = radius.style.height = `${radiusPx * 2}px`;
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

function venueBlock(k, distance) {
  const { venue } = k;
  const block = k.h('div.venue', { style: Number.isFinite(distance) ? null : 'animation:none;--confirmation:var(--acc)' },
    k.h('p.venue__head', { text: 'VENUE LOCK' }),
    k.h('h2.venue__name', { text: venue.name }),
    k.h('p.venue__sub', { text: venue.campus }),
    k.h('p.venue__row.mono-num', null, k.h('span', { text: 'FLOOR' }), k.h('span', { text: `${venue.floor} · ${venue.city.toUpperCase()}` })),
    k.h('p.venue__row', null, k.h('span', { text: 'SOURCE PRELOADED · NOT DERIVED', style: 'grid-column:1/-1' })));
  if (Number.isFinite(distance)) {
    const close = distance < 400, alarm = distance >= 5000;
    const text = close ? `${Math.max(30, Math.ceil(distance))} M`
      : distance < 1000 ? `${Math.round(distance)} M` : `${(distance / 1000).toFixed(1)} KM`;
    block.append(k.h('p.venue__row.mono-num', { style: alarm ? '--confirmation:var(--alarm)' : null },
      k.h('span', { text: close ? 'MATCH WITHIN' : 'DISTANCE' }),
      k.h(`span${alarm ? '.panel__val--alarm' : ''}`, { text })));
  }
  return block;
}
async function venueBeat(k, s, distance) {
  const { venue } = k;
  const block = venueBlock(k, distance);
  s.vis.append(block);
  await k.wait(1000);
  block.remove();
  s.near.hidden = true;
  s.verdict.hidden = true;
  s.fore.querySelector('.ask-head').hidden = true;
  k.hud('off');
  k.density(0, true);
  k.collapse(1, true);
  k.rain(false);
  await statements(k, s, ['YOU ARE ON THE 5TH FLOOR', 'OF VIOS TOWER', `INSIDE ${venue.campus}`]);
  k.sfx('stopAll');
  for (const id of ['room.1', 'room.2', 'room.3']) await k.cue(id, { pos: 'center', instant: true, duck: false });
}

async function geo(k) {
  await k.cut('flash');
  const s = shell(k, { n: '01', label: 'LOCATION', kind: 'geo', q: 'Let it see where you are standing?' });
  k.mood('neutral');
  k.density(1);
  const rgs = [k.h('i.geo-ring'), k.h('i.geo-ring'), k.h('i.geo-ring')];
  const plane = k.h('div.geo-plane', null, ...rgs, k.h('i.geo-sweep'), k.h('div.geo-pin', null, k.h('i'), k.h('b')));
  const state = k.h('b', { text: 'NO FIX' });
  const read = k.h('div.geo-read', null,
    k.h('p', null, 'STATUS ', state),
    k.h('p', null, 'LAT ', k.h('span.redact', { text: '██.█████' })),
    k.h('p', null, 'LON ', k.h('span.redact', { text: '███.█████' })),
    k.h('p.acc', { text: 'ACCURACY —' }));
  const geoEl = k.h('div.geo', null, plane);
  s.vis.append(geoEl, read);

  const d = k.offer({ kind: 'geo', ring: s.ring, onWaiting: () => { s.root.classList.add('waiting'); state.textContent = 'AWAITING HANDSHAKE'; } });
  await k.cue('geo.ask');
  d.countdown();
  const r = await k.guard(d.result);
  if (r.choice === 'allow') {
    allowBeat(k, s, 'geo', 'LOCATION ACQUIRED', 'FOOTPRINT +24%');
    geoEl.classList.add('fixed');
    state.textContent = r.simulated ? 'FIX (SIMULATED)' : 'FIX ACQUIRED';
    read.querySelector('.acc').textContent = r.accuracy != null ? `ACCURACY ±${r.accuracy} M` : 'ACCURACY —';
    if (r.simulated || (r.latitude != null && r.longitude != null)) {
      const { map, draw, stop } = positionMap(k, r);
      s.root.classList.add('has-map');
      s.vis.append(map);
      draw();
      await k.cue('geo.map.1', { text: r.simulated ? 'These streets and this pin are for rehearsal.' : null });
      await k.cue('geo.map.2', { text: r.simulated ? 'With a live fix, the page would have your coordinates.' : null });
      stop();
      map.remove();
      s.root.classList.remove('has-map');
    }
    const panel = proofPanel(k, 'loc', r.simulated ? 'LOCATION FIX · SAFE MODE' : 'LOCATION FIX');
    const fields = [
      ['SOURCE', r.simulated ? 'SAFE MODE' : 'GEOLOCATION / WGS84'], ['LAT', r.latitude], ['LON', r.longitude],
      ['ACCURACY', formatted(r.accuracy, 0, ' m')], ['ALTITUDE', formatted(r.altitude, 1, ' m')],
      ['HEADING', formatted(r.heading, 1, '°')], ['SPEED', formatted(r.speed, 1, ' m/s')],
      ['FIX AGE', formatted(Number.isFinite(r.timestamp) ? Math.max(0, Date.now() - r.timestamp) / 1000 : null, 1, 's')],
      ['TIMEZONE', k.timeZone()], ['LOCALE', navigator.language], ['IP v4', k.fabricatedIP(), true],
    ];
    s.vis.append(panel);
    const rows = k.quiet((async () => {
      for (const [key, value, alarm] of fields) {
        const row = proofRow(k, key, null, alarm);
        panel.append(row);
        if (alarm) k.S.ipPending = true;
        await k.type(row.lastElementChild, k.display(value), { cps: 180, tick: false });
        await k.wait(50);
      }
    })());
    await k.cue('geo.allow', { instant: true });
    await rows;
    const accuracy = Number.isFinite(r.accuracy) ? Math.round(r.accuracy) : null;
    const accuracyLine = accuracy === 40 ? SCRIPT['geo.reveal.1'] : accuracy != null
      ? `${accuracy} metres. That is how close it gets.` : 'The device did not report how close.';
    await k.cue('geo.reveal.1', { instant: true, text: accuracyLine });
    await k.cue('geo.reveal.2', { instant: true });
    k.S.ipPending = false;
    await k.cue('geo.reveal.3', { instant: true });
    panel.remove();
    await venueBeat(k, s, r.venueDistance);
    k.hud('on');
    k.collapse(0);
    k.rain(true);
    k.density(0.12, true);
    await statements(k, s, ['ONE POINT.', 'ONE ROOM.', 'ONE TUESDAY.']);
    const timeline = k.h('div.timeline');
    s.fore.append(timeline);
    const sequence = k.quiet((async () => {
      for (const [when, what] of [['1 HOUR', 'a position'], ['1 DAY', 'a route'], ['1 MONTH', 'a routine']]) {
        timeline.append(k.h('div.timeline__step.in', null, k.h('b.timeline__when', { text: when }), k.h('p.timeline__what', { text: what })));
        await k.wait(160);
      }
    })());
    await meaning(k, s.fore, 'geo.mean.1', 'geo.mean.2');
    await sequence;
    timeline.remove();
    await statements(k, s, ['Home.', 'Work.', 'The gym.', 'The clinic.', 'Who you visit at eleven at night.'], { mono: true, id: 'geo.mean.3' });
    await meaning(k, s.fore, 'geo.mean.4');
  } else {
    geoEl.classList.add('dead');
    state.textContent = 'NO FIX';
    denyBeat(k, s, 'geo', r, 'ACCESS DENIED');
    s.vis.append(venueBlock(k));
    await k.cue('geo.deny', { duck: false });
  }
  if (r.choice === 'deny') await k.wait(500);
}

function cameraLock(source, plane, lock, label, mirrored) {
  const scratch = document.createElement('canvas');
  scratch.width = 32; scratch.height = 24;
  const g = scratch.getContext('2d', { willReadFrequently: true });
  const light = new Float32Array(32 * 24);
  let step = 0, x, y;
  const interval = setInterval(() => {
    if (!g || document.hidden) return;
    const w = source.videoWidth || (mirrored ? 0 : source.width);
    const h = source.videoHeight || (mirrored ? 0 : source.height);
    if (!w || !h) return;
    let pixels;
    try {
      g.drawImage(source, 0, 0, 32, 24);
      pixels = g.getImageData(0, 0, 32, 24).data;
    } catch { return; }
    let sum = 0, max = 0;
    for (let i = 0, p = 0; i < light.length; i++, p += 4) {
      const v = pixels[p] * 0.2126 + pixels[p + 1] * 0.7152 + pixels[p + 2] * 0.0722;
      light[i] = v;
      sum += v;
      max = Math.max(max, v);
    }
    const mean = sum / light.length, threshold = mean + (max - mean) * 0.6;
    let sx = 0, sy = 0, mass = 0;
    for (let i = 0; i < light.length; i++) {
      const weight = Math.max(0, light[i] - threshold);
      sx += weight * (i % 32 + 0.5);
      sy += weight * (Math.floor(i / 32) + 0.5);
      mass += weight;
    }
    if (!mass) return;
    const cx = sx / mass / 32, cy = sy / mass / 24;
    const fw = plane.clientWidth, fh = plane.clientHeight;
    const cover = Math.max(fw / w, fh / h);
    const px = fw / 2 + ((mirrored ? 1 - cx : cx) - 0.5) * w * cover;
    const py = fh / 2 + (cy - 0.5) * h * cover;
    const fittedX = Math.max(0, Math.min(fw, px));
    const fittedY = Math.max(0, Math.min(fh, py));
    x = x == null ? fittedX : x + (fittedX - x) * 0.55;
    y = y == null ? fittedY : y + (fittedY - y) * 0.55;
    lock.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) translate(-50%,-50%)`;
    lock.hidden = false;
    step++;
    if (step === 1 || step === 3 || step === 5) lock.dataset.lockStep = String(Math.floor(step / 2));
    if (step < 5) return;
    lock.classList.add('locked', 'lockon--locked');
    const confidence = Math.round((max - mean) / 255 * 100);
    const text = mirrored ? `SUBJECT · CLASS: HUMAN · CONFIDENCE ${confidence}% · HEURISTIC · TRACKED` : 'SUBJECT LOCKED · SIMULATED';
    if (label.textContent !== text) label.textContent = text;
  }, 125);
  return () => {
    clearInterval(interval);
    light.fill(0);
    scratch.width = scratch.height = 0;
  };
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

async function cam(k) {
  await k.cut('flash');
  const s = shell(k, { n: '02', label: 'CAMERA', kind: 'cam', q: 'Let it see your face?' });
  k.mood('neutral');
  k.density(1);
  const video = k.h('video', { playsinline: true, muted: true, autoplay: true, 'aria-hidden': 'true' });
  video.muted = true;
  const sim = k.h('canvas.sim', { 'aria-hidden': 'true' });
  const lockLabel = k.h('span.lockon__label', { text: 'ACQUIRING' });
  const bracket = k.h('div.bracket.lockon', { hidden: true },
    k.h('i'), k.h('i'), k.h('i'), k.h('i'),
    k.h('div.lockon__bracket', { 'aria-hidden': 'true' }), lockLabel);
  const ts = k.h('span.mono-num', { text: '' });
  const plane = k.h('div.cam-plane', null, video, sim, k.h('i.cam-scan'), k.h('div.cam-nosig', null, k.h('span', { text: 'CAM 0 // NO SIGNAL' })), k.h('i.cam-black'));
  const front = k.h('div.cam-front', null, k.h('span.rec', { text: '● REC' }),
    k.h('span.ts', null, k.h('span.cam-venue', { text: k.venue.name }), k.h('br'), ts), bracket);
  const rig = k.h('div.cam-rig', null, k.h('i.cam-bloom'), plane, front);
  s.vis.append(k.h('div.cam', null, k.h('i.cam-floor'), rig));

  const d = k.offer({ kind: 'cam', ring: s.ring, onWaiting: () => s.root.classList.add('waiting') });
  await k.cue('cam.ask');
  if (!d.decided) await k.cue('cam.ask2');
  d.countdown();
  const r = await k.guard(d.result);
  if (r.choice === 'allow') {
    allowBeat(k, s, 'cam', 'CAMERA LIVE', 'FOOTPRINT +28%');
    s.root.classList.add('live');
    const track = r.stream?.getVideoTracks()[0];
    const value = trackInfo(track);
    const panel = proofPanel(k, 'cam', r.simulated ? 'CAMERA · SAFE MODE' : 'CAMERA TELEMETRY');
    const resolution = () => {
      const w = value('width') || video.videoWidth, h = value('height') || video.videoHeight;
      return w && h ? `${w}×${h}` : null;
    };
    const res = proofRow(k, 'RES', resolution());
    panel.append(res, proofRow(k, 'FPS', formatted(value('frameRate'), 1, '')),
      proofRow(k, 'FACING', value('facingMode')), proofRow(k, 'LABEL', shortHash(k, track?.label)));
    s.vis.append(panel);
    let released = false;
    k.live.stops.add(() => {
      released = true;
      s.root.classList.remove('live');
      panel.hidden = true;
    });
    if (r.stream) {
      video.srcObject = r.stream;
      k.live.videos.add(video);
      video.addEventListener('loadedmetadata', () => { res.lastElementChild.textContent = k.display(resolution()); }, { once: true });
      k.quiet(video.play().catch(() => { if (!released) k.release(); }));
      k.live.stops.add(cameraLock(video, plane, bracket, lockLabel, true));
      track?.addEventListener('ended', () => { if (!released) k.release(); }, { once: true });
    } else {
      plane.classList.add('simulated');
      const feed = k.fx.simFeed(sim);
      k.live.stops.add(() => feed.stop());
      k.live.stops.add(cameraLock(sim, plane, bracket, lockLabel, false));
    }
    const t0 = performance.now();
    const tsIv = setInterval(() => {
      const d8 = new Date();
      const p = (n) => String(n).padStart(2, '0');
      ts.textContent = `${p(d8.getHours())}:${p(d8.getMinutes())}:${p(d8.getSeconds())} · T+${((performance.now() - t0) / 1000).toFixed(1)}S${r.simulated ? ' · SIMULATED' : ''}`;
    }, 100);
    k.live.stops.add(() => clearInterval(tsIv));
    await k.cue('cam.allow');
    if (!released) await k.cue('cam.human.1');
    if (!released) await k.cue('cam.human.2');
    k.sfx('stopAll');
    if (!released) await k.wait(1500);
    // freeze, then let go
    try { video.pause(); } catch { /* ignore */ }
    plane.classList.add('frozen');
    if (!released) { k.sfx('noise', 0.2, 0.2); await k.wait(300); }
    k.release();                                 // every track stopped, here, now
    plane.classList.add('black');
    s.root.classList.add('released');
    const releasedCard = k.h('div.released', { role: 'status' },
      k.glow('b', 'STREAM RELEASED — 0 SECONDS HELD', 'rl-title'),
      k.h('span', { text: r.simulated ? 'Simulated feed closed.' : 'It was real. It was let go.' }));
    s.fore.append(releasedCard);
    k.sfx('pop');
    await k.wait(1200);
    releasedCard.hidden = true;
    await meaning(k, s.fore, 'cam.mean.1', 'cam.mean.2');
  } else {
    denyBeat(k, s, 'cam', r, 'NO CAMERA. NO FACE.');
    await k.cue('cam.deny', { duck: false });
    await k.wait(400);
  }
}

function microphoneProof(k, s, r, sp, label, disc) {
  const panel = proofPanel(k, 'mic', r.simulated ? 'SIGNAL · SAFE MODE' : 'LIVE SIGNAL');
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
  timer = setTimeout(() => k.release({ keepMicSilent: true }), Math.max(0, 4000 - (performance.now() - startedAt)));
}

async function mic(k) {
  await k.cut('flash');
  const s = shell(k, { n: '03', label: 'MICROPHONE', kind: 'mic', q: 'Let it hear this room?' });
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

  const d = k.offer({ kind: 'mic', ring: s.ring, hold: true, onWaiting: () => s.root.classList.add('waiting') });
  await k.cue('mic.ask');
  if (!d.decided) await k.cue('mic.ask2');
  if (!d.decided) await k.cue('mic.ask3');
  d.countdown();
  const r = await k.guard(d.result);
  if (r.choice === 'allow') {
    allowBeat(k, s, 'mic', 'LISTENING', 'FOOTPRINT +32%', { sting: false });
    s.root.classList.add('live');
    microphoneProof(k, s, r, sp, label, disc);
    await k.cue('mic.allow', { instant: true });
    await k.cue('mic.live.1', { instant: true });
    await k.cue('mic.live.2', { instant: true });
    await k.cue('mic.live.3', { instant: true });
    k.release({ keepMicSilent: true });
    s.root.classList.add('released');
    const released = k.h('div.released', { role: 'status' },
      k.glow('b', 'MICROPHONE RELEASED', 'rl-title'),
      k.h('span', { text: 'Every track stopped. Nothing heard was stored.' }));
    s.fore.append(released);
    await k.wait(800);
    released.hidden = true;
    await meaning(k, s.fore, 'mic.mean.1', 'mic.mean.2', 'mic.mean.3');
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
  const nodes = ['LOCATION', 'CAMERA', 'MICROPHONE'].map((text) => k.h('div.why__node', { text, hidden: true }));
  const arrow = k.h('i.why__arrow', { 'aria-hidden': 'true', hidden: true });
  const result = k.h('div.why__node.why__node--profile', { text: 'PROFILE', hidden: true });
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
  await k.cue('whyp.2', { instant: true });

  const flags = [['HOME', 0.91], ['ROUTINE', 0.84], ['HOUSEHOLD', 0.52], ['INCOME', 0.37]];
  const profile = k.h('div.profile', null, k.h('p.profile__head', { text: 'INFERENCE MODEL · ILLUSTRATIVE' }));
  why.append(profile);
  for (const [name, confidence] of flags) {
    profile.append(k.h('div.profile__tag', null, k.h('span', { text: name }),
      k.h('span.profile__bar', { 'aria-hidden': 'true' },
        k.h('i.profile__bar--fill', { style: `--v:${confidence};transform:scaleX(${confidence})` })),
      k.h('span.profile__conf.mono-num', { text: confidence.toFixed(2) })));
    await k.wait(290);
  }
  await k.wait(2100);
  why.replaceChildren(k.h('div.defn', null,
    k.h('h2.defn__term', { text: 'DIGITAL FOOTPRINT' }),
    k.h('p.defn__body', { text: 'the sum of what every app has ever asked you for' })));
  await k.cue('whyp.3', { instant: true });

  // The tally is about this session; the profile output above is illustrative.
  const num = k.h('b.rc-num.mono-num', { text: `${k.grants()} / 3` });
  const bar = k.h('i');
  bar.style.transform = `scaleX(${k.grants() / 3})`;
  const items = [
    ['LOCATION', k.S.grant.geo ? 'given' : 'kept'],
    ['CAMERA', k.S.grant.cam ? 'given' : 'kept'],
    ['MICROPHONE', k.S.grant.mic ? 'given' : 'kept'],
  ];
  const grid = k.h('div.rc-grid.in', null, ...items.map(([name, st], i) => k.h(`div.rc-cell.${st}`, { style: `--d:${i * 90}ms` },
    st === 'given' ? k.h('span.eye', { html: SVG.eyeOff }) : null,
    k.h('b', { text: name }),
    k.h('span', { text: st === 'given' ? 'GIVEN · RELEASED' : 'KEPT' }))));
  const tally = k.h('div.rc.why__tally', null,
    k.h('p.rc-head.rc-fact', null, k.h('span.tag', { text: 'THIS SESSION' })),
    k.h('div.rc-meter', null, k.h('div.rc-n', null, num), k.h('div.rc-bar', null, bar), k.h('span.rc-cap', { text: 'GRANTED' })), grid);
  const risk = k.h('ol.risk');
  why.replaceChildren(tally, risk);
  const costs = [
    ['01', 'SOLD', 'It is collected as advertising and ends up in a file owned by someone you have never heard of.'],
    ['02', 'KEPT', 'It outlives the app, the phone, and you changing your mind.'],
    ['03', 'LEAKED', 'When that file goes, it is not a hack. It was already there, waiting.'],
  ];
  const showCost = ([n, title, text]) => {
    risk.append(k.h('li.risk__item.in', null, k.h('span.risk__num', { text: n }),
      k.h('h2.risk__title', { text: title }), k.h('p.risk__text', { text })));
  };
  showCost(costs[0]);
  const costCue = k.quiet(k.cue('whyp.4', { instant: true }));
  await k.wait(2200);
  showCost(costs[1]);
  await costCue;
  showCost(costs[2]);
  await k.cue('whyp.5', { instant: true });

  why.replaceChildren();
  why.hidden = true;
  k.hud('off');
  k.density(0, true);
  k.collapse(1, true);
  k.sfx('stopAll');
  await k.cue('whyp.6', { pos: 'center', instant: true, duck: false });
}

async function reveal(k) {
  // Hard cut to near-black. Everything goes quiet. Cyan returns regardless of score.
  k.black(false);
  k.release();
  const { fore } = k.mount('reveal', { parallax: false });
  k.mood('reveal');
  k.density(0, true);
  k.collapse(1);
  k.rain(false);
  k.hud('min');
  k.sfx('drone', false);
  k.sfx('sting', 'reveal');
  const lines = k.h('div.rv-lines', null,
    k.h('h2.rv-line', { text: 'NOTHING LEFT THIS DEVICE.' }),
    k.h('h2.rv-line', { text: 'NOTHING WAS RECORDED.' }));
  lines.hidden = true;
  const fix = fixCard(k);
  fix.hidden = true;
  fore.append(k.h('div.rv', null, k.h('p.rv-tag', { text: 'SIMULATION ENDED' }), lines, fix));

  if (k.S.ipPending) {
    await k.cue('geo.reveal.2', { pos: 'center', instant: true });
    k.S.ipPending = false;
  }
  await k.cue('rev.1', { pos: 'center' });
  lines.hidden = false;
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
  f.fore.append(k.h('div.fin', null, k.glow('h1', 'MOTH // 0x4A1F', 'sig chroma'), k.h('p.fin-sub', { text: 'I AM THE ONE WHO NOTICED.' })));
  await k.wait(2600);
  k.sfx('stopAll');                                   // the hard cut to silence, on the last frame
  k.black(true);
  k.density(0, true);
  k.collapse(1, true);
  k.rain(false);
  k.hud('min');
  await k.wait(900);
  k.black(false);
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
    k.h('h2.rv-line', { text: 'NOTHING LEFT THIS DEVICE.' }),
    k.h('h2.rv-line', { text: 'NOTHING WAS RECORDED.' }),
    k.h('p.rv-body', { text: k.F.safe
      ? 'This was a simulation. In safe mode every request was simulated. Nothing was stored, sent or kept.'
      : 'This was a simulation. The requests were real; your answers stayed on this phone. Nothing was stored, sent or kept.' }),
    k.h('p.rv-tally', { text: `GRANTED ${g}/3 · DECLINED ${k.S.declined}/3` }),
    k.h('p.end-sig', { text: 'MOTH // 0x4A1F' }),
    k.h('p.rv-kicker', { text: 'NOW GO TAKE THE REST BACK.' }),
    fixCard(k)];
  const cta = k.h('section.cta', { 'aria-live': 'polite' });
  fore.append(cta);
  const lines = [];
  for (const id of ['cta.1', 'cta.2', 'cta.3']) {
    const line = k.h('p.cta__line', { text: SCRIPT[id], 'data-cue': id });
    lines.push(line);
    cta.replaceChildren(line);
    await k.holdText(SCRIPT[id]);
  }
  cta.replaceChildren(...lines);
  const credit = k.h('div.credit', null, ...['cred.1', 'cred.2'].map((id) =>
    k.h('p.credit__line', { 'data-cue': id }, k.h('small', { text: SCRIPT[id] }))));
  const buttons = k.h('div.end-btns', null,
    k.h('button.pbtn', { type: 'button', text: 'REPLAY', onclick: () => k.replay() }),
    k.h('button.pbtn.ghost', { type: 'button', text: 'SHARE', onclick: () => k.share() }));
  const page = k.h('div.end-scroll', null, ...kids, cta, credit, buttons);
  fore.append(page);
  page.scrollTop = cta.offsetTop;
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
