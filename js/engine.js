// engine.js — scene machine, permission flow, branching, HUD, takeover, toasts.
// Ground rules this file enforces:
//  * Nothing the viewer gives leaves the device. State is in memory only. The one exception is
//    count.js: an anonymous visit count, and one "seen" flag in localStorage for new phones.
//  * The only permission API is getUserMedia (camera, microphone). Perm.start() is called only
//    from the ALLOW button's click handler. Perm.flip() is the one other call: after a camera
//    grant, it swaps to the rear camera (no new prompt). Both go through mediaRequest().
//    Location is never requested: the venue is a preloaded constant, asserted, never measured.
//  * Every capture is released by release(), which runs at the end of every scene, on skip,
//    replay, visibilitychange(hidden), pagehide, fullscreen exit is harmless, and on any error.

import * as FX from './fx.js';
import { SCRIPT, SCENES, NEVER_CORRUPT } from './scenes.js';
import { Audio } from './audio.js';
import { countVisit, wasCounted, stats } from './count.js';
import { review } from './review.js';
import * as Haunt from './haunt.js';
import { prime as primeWhisper, stopWhisper } from './whisper.js';
import * as NowPlaying from './nowplaying.js';

/* ------------------------------------------------------------------ env */
const Q = new URLSearchParams(location.search);
const flag = (k) => Q.has(k) && Q.get(k) !== '0' && Q.get(k) !== 'false';
const F = { present: Q.has('present'), safe: flag('safe'), test: flag('test'), speed: flag('speed'), perf: flag('perf'), play: Q.has('play') };
const VENUE = {
  name: '5F · VIOS TOWER',
  short: '5F · VIOS',
  campus: 'SP JAIN SCHOOL OF GLOBAL MANAGEMENT',
  city: 'Mumbai',
  floor: '05',
  // Exact venue pin. Replace it here, or pass ?venue=<lat>,<lon>. It is preloaded, never derived:
  // the page has no location fix to compare it with, so it never prints a distance.
  lat: 19.0398444,
  lon: 72.8791687,
};
function parseVenuePin(value) {
  const parts = value?.split(',');
  if (parts?.length !== 2 || parts.some((p) => !p.trim())) return null;
  const [lat, lon] = parts.map(Number);
  return Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null;
}
const venueOverride = parseVenuePin(Q.get('venue'));
VENUE.pin = venueOverride || { lat: VENUE.lat, lon: VENUE.lon };
// Two real asks: camera and microphone. Location is taken without one.
const ASKS = 1;                      // the camera. The microphone scene was cut.
const mqRM = matchMedia('(prefers-reduced-motion: reduce)');
let RM = mqRM.matches;
const UA = navigator.userAgent;
const IOS = /\b(?:iPhone|iPad|iPod)\b/i.test(UA) || (/Macintosh/i.test(UA) && navigator.maxTouchPoints > 1);
const IN_APP = /Instagram|FBAN|FBAV|FB_IAB|FB4A|FBIOS|WhatsApp|Snapchat|LinkedIn|TikTok|musical_ly|ByteDanceWebview|Aweme|TTWebView/i.test(UA)
  || (/Android/i.test(UA) && /;\s*wv\)/i.test(UA));
const EMBEDDED = window.self !== window.top;
const STANDALONE = navigator.standalone === true || matchMedia('(display-mode: fullscreen)').matches
  || (IOS && matchMedia('(display-mode: standalone)').matches);
const body = document.body;
const $ = (s, r = document) => r.querySelector(s);

/* -------------------------------------------------------------- modules */
// The film works even when WebAudio is unavailable. Nothing waits on audio.
function sfx(name, ...args) { try { return Audio[name](...args); } catch { /* audio must never break the film */ } }

/* ------------------------------------------------------------------ DOM */
export function h(tag, attrs, ...kids) {
  const [t, ...cls] = tag.split('.');
  const el = document.createElement(t || 'div');
  if (cls.length) el.className = cls.join(' ');
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'text') el.textContent = v;
      else if (k === 'html') el.innerHTML = v;            // static, author-written strings only
      else if (k === 'style') el.style.cssText = v;
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : String(v));
    }
  }
  for (const k of kids.flat()) if (k != null && k !== false) el.append(k.nodeType ? k : String(k));
  return el;
}
// Headline with a static bloom duplicate behind it (blur is never animated).
function glow(tag, text, cls = '') {
  return h(`${tag}.glow${cls ? '.' + cls : ''}`, null, h('span.bl', { 'aria-hidden': 'true', text }), h('span.tx', { text }));
}

const D = {
  app: $('#app'), stage: $('#stage'), far: $('#far'), mid: $('#mid'), crt: $('#crt'),
  scene3d: $('#fx-scene'), rain: $('#fx-rain'), glitch: $('#glitch'),
  cue: $('#cue'), cueBox: $('#cue-box'), choices: $('#choices'), chMeta: $('#ch-meta'),
  allow: $('#btn-allow'), notifs: $('#notifs'), toasts: $('#toasts'),
  flash: $('#flash'), wipe: $('#wipe'), perf: $('#perf'),
  clock: $('#sb-clock'), bat: $('#sb-bat'), foot: $('#chip-foot'), declined: $('#chip-trust'),
  mute: $('#btn-mute'), skip: $('#btn-skip'), fs: $('#btn-fs'),
};

/* ------------------------------------------------------- abort + timing */
const ABORT = Symbol('abort');
let epoch = 0;
const aborters = new Set();
function abortAll() {
  epoch++;
  const list = [...aborters]; aborters.clear();
  for (const f of list) { try { f(); } catch { /* ignore */ } }
}
function guard(p) {
  const my = epoch;
  return new Promise((res, rej) => {
    const f = () => rej(ABORT);
    aborters.add(f);
    Promise.resolve(p).then(
      (v) => { aborters.delete(f); if (my === epoch) res(v); else rej(ABORT); },
      (e) => { aborters.delete(f); rej(e); },
    );
  });
}
const quiet = (p) => { Promise.resolve(p).catch(() => {}); return p; };   // fire-and-forget safely
// A timer that only counts time while the page is visible.
function sleepRaw(ms) {
  return new Promise((res) => {
    let left = ms, since, timer;
    const update = () => {
      clearTimeout(timer);
      const now = performance.now();
      if (since != null) left -= now - since;
      since = undefined;
      if (left <= 0) {
        document.removeEventListener('visibilitychange', update);
        res();
      } else if (!document.hidden) {
        since = now;
        timer = setTimeout(update, left);
      }
    };
    document.addEventListener('visibilitychange', update);
    update();
  });
}
const wait = (ms) => guard(sleepRaw(F.speed ? Math.min(ms, 40) : ms));
const whenVisible = () => (document.hidden ? new Promise((r) => {
  const f = () => { if (!document.hidden) { document.removeEventListener('visibilitychange', f); r(); } };
  document.addEventListener('visibilitychange', f);
}) : Promise.resolve());
const frames = (n) => new Promise((r) => { const s = () => (--n <= 0 ? r() : requestAnimationFrame(s)); requestAnimationFrame(s); });

/* ---------------------------------------------------------------- state */
const S = {
  grant: { cam: false, mic: false },
  asked: { cam: false, mic: false },
  located: false, declined: 0, running: false, scene: 'gate',
};
const grants = () => (S.grant.cam ? 1 : 0) + (S.grant.mic ? 1 : 0);
// Location adds to the footprint without being granted: that is the point of the location beat.
const footprint = () => 12 + (S.located ? 24 : 0) + (S.grant.cam ? 60 : 0);
// corruption = grants / ASKS. Six type layers, three per grant (see Narr below).
const corruptLevel = () => [0, 2, 3][grants()] ?? 3;
function resetState() {
  Haunt.resetFakes();
  S.grant = { cam: false, mic: false };
  S.asked = { cam: false, mic: false };
  S.located = false;
  S.declined = 0;
  updateChips(); heat();
}
function locate() { S.located = true; updateChips(); }
function record(kind, allowed) {
  S.asked[kind] = true;
  S.grant[kind] = !!allowed;
  if (!allowed) S.declined++;
  updateChips(); heat();
}
function updateChips() {
  D.foot.textContent = `FOOTPRINT ${String(footprint()).padStart(2, '0')}%`;
  D.declined.textContent = `DECLINED ${S.declined}/${ASKS}`;
}
function heat() {
  const g = grants();
  body.dataset.heat = String(g);        // corruption = g / ASKS; the whole page reads it
  FX.Glitch.ambient(D.cue.classList.contains('on') && Narr.level === 0 ? 0 : corruptLevel());
  FX.Scene3D.set({ heat: g / ASKS });
}

/* --------------------------------------------------------------- moods */
function accRGB() {
  const v = getComputedStyle(body).getPropertyValue('--acc-c').trim().split(/[\s,]+/).map(Number);
  return v.length === 3 && v.every((n) => Number.isFinite(n)) ? v : [56, 240, 255];
}
function mood(m) {
  body.dataset.mood = m;
  const c = accRGB();
  FX.Scene3D.set({ tint: c.map((n) => n / 255) });
  FX.Rain.tint(c.join(','), m === 'calm' ? 0.55 : m === 'alarm' ? 1.35 : 1);
}
function density(v, snap = false) { FX.setDensity(v, { snap }); if (started) sfx('intensity', Math.min(1, v)); }
function hud(mode) { body.dataset.hud = mode; }

/* ------------------------------------------------------------------ cues */
// The text is the only narrator. A cue reveals its line, then holds it for its full read time:
// max(2200ms, chars × 55ms), long enough to read twice. Nothing waits on audio, ever.
//
// "Clean, then wrong" (spec §4). Six corruption layers over the two real asks, three per grant.
// The render level is corruptLevel(): 0 grants -> 0, 1 grant -> 2, 2 grants -> 3.
//   level 2 -> L1 chromate (CSS) + L2 glyph hold/flicker (JS) + L3 jitter ±1px (CSS) + L4 ▓ ░ █ ┼ (JS)
//   level 3 -> adds L5 baseline drop / uneven tracking (static) + L6 masked 3px slices (JS + CSS)
// *.deny and rev.* cues force level 0. The ALLOW button lives outside this and never corrupt.
const readTime = (text) => Math.max(2200, text.length * 55);
const holdText = (text) => guard(sleepRaw(readTime(text)));
const SUBS = ['▓', '░', '█', '┼'];
const FLICK = 'ABCDEFGHJKLMNPRSTUVWXYZ0123456789#%&*/<>';
const Narr = {
  chars: [], effectTimer: 0, resetTimer: 0, level: 0,
  render(text, level, pos) {
    this.stopFx();
    this.level = level;
    const box = D.cueBox;
    box.textContent = '';
    box.dataset.text = text;
    D.cue.dataset.lv = String(level);
    D.cue.dataset.pos = pos;
    D.cue.className = 'on';
    this.chars = [];
    const words = text.split(' ');
    words.forEach((word, wi) => {
      const w = h('span.w');
      if (level >= 3) {                                    // L5: off its axis, uneven tracking
        w.style.transform = `translateY(${(Math.random() * 2).toFixed(1)}px)`;
        w.style.letterSpacing = `${(0.04 + Math.random() * 0.04).toFixed(3)}em`;
      }
      for (const ch of word) {
        const c = h('span.ch.pre', { text: ch });
        c.style.setProperty('--i', String(this.chars.length));
        c.dataset.c = ch;
        w.append(c);
        this.chars.push(c);
      }
      box.append(w);
      if (wi < words.length - 1) box.append(' ');
    });
  },
  async reveal(my, msPerChar) {
    if (!msPerChar || RM || F.speed) { for (const c of this.chars) c.classList.remove('pre'); return; }
    for (let i = 0; i < this.chars.length; i++) {
      if (my !== epoch) throw ABORT;
      const c = this.chars[i];
      c.classList.remove('pre');
      if (i % 2 === 0 && c.dataset.c !== ' ') sfx('tick');
      await guard(sleepRaw(msPerChar));
    }
  },
  startFx() {
    if (RM || F.speed || this.level < 1) return;
    const letters = this.chars.filter((c) => /^[a-z0-9]$/i.test(c.dataset.c));
    if (!letters.length) return;
    let layer = 0;
    this.effectTimer = setInterval(() => {
      if (document.hidden || RM) return;
      const c = letters[Math.random() * letters.length | 0];
      if (layer === 0) {                                   // L2: 2–3 re-renders, then settle
        let rerenders = 2 + (Math.random() * 2 | 0);
        const flicker = () => {
          c.textContent = rerenders-- ? FLICK[Math.random() * FLICK.length | 0] : c.dataset.c;
          if (rerenders >= 0) this.resetTimer = setTimeout(flicker, 40);
        };
        flicker();
      } else if (layer === 1) {                            // L4: substitute a single glyph
        c.textContent = SUBS[Math.random() * SUBS.length | 0];
        this.resetTimer = setTimeout(() => { c.textContent = c.dataset.c; }, 200);
      } else {                                             // L6: displace a 3px text mask
        const box = D.cueBox;
        const char = c.getBoundingClientRect(), bounds = box.getBoundingClientRect();
        const band = char.top - bounds.top + char.height * (0.2 + Math.random() * 0.6);
        box.style.setProperty('--st', `${Math.max(0, Math.min(bounds.height - 3, band))}px`);
        box.style.setProperty('--sx', Math.random() < 0.5 ? '-4px' : '4px');
        box.classList.add('sl');
        this.resetTimer = setTimeout(() => box.classList.remove('sl'), 110);
      }
      layer = (layer + 1) % this.level;
    }, 650);
  },
  stopFx() {
    clearInterval(this.effectTimer);
    clearTimeout(this.resetTimer);
    D.cueBox.classList.remove('sl');
    for (const c of this.chars) if (c.textContent !== c.dataset.c) c.textContent = c.dataset.c;
  },
  clear() { this.stopFx(); D.cue.className = ''; D.cueBox.textContent = ''; this.chars = []; },
};

async function cue(id, { pos = 'low', keep = false, text: override = null, duck = true, instant = false } = {}) {
  const my = epoch;
  const text = override || SCRIPT[id];
  if (!text) return;
  if (my !== epoch) throw ABORT;
  await guard(whenVisible());
  const clean = NEVER_CORRUPT.has(id) || id.endsWith('.deny') || id.startsWith('rev.');
  const level = clean || RM ? 0 : corruptLevel();
  duck = duck && !Live.micSilenced;                         // never duck around a sting (they compose badly)
  if (duck) sfx('duck', true);
  FX.setHush(true);                                         // the tunnel backs off, resentfully
  try {
    Narr.render(text, level, pos);
    if (clean) {
      FX.Glitch.ambient(0);
      body.classList.remove('glitch-1', 'glitch-2', 'glitch-3');
    }
    await Narr.reveal(my, instant ? 0 : id.startsWith('rev.') ? 62 : level ? 24 : 34);
    Narr.startFx();
    await holdText(text);                                  // full read time, even under ?speed
  } finally {
    if (my === epoch) {
      if (duck && !Live.micSilenced) sfx('duck', false);
      FX.setHush(false);
      if (!keep) Narr.clear(); else Narr.stopFx();
      if (clean) heat();
    }
  }
}
// A short non-script line (e.g. the countdown timeout). Clean, not awaited by the film.
function note(text) {
  const n = h('p.note', { text });
  D.cue.parentNode.insertBefore(n, D.cue);
  setTimeout(() => n.remove(), readTime(text));
}

/* ----------------------------------------------------------- typewriter */
async function type(el, text, { cps = 40, tick = true } = {}) {
  const my = epoch;
  if (RM || F.speed) { el.textContent = text; return; }
  el.textContent = '';
  el.classList.add('typing');
  const step = 1000 / cps;
  for (let i = 1; i <= text.length; i++) {
    if (my !== epoch) throw ABORT;
    el.textContent = text.slice(0, i);
    if (tick && i % 2 === 0 && text[i - 1] !== ' ') sfx('tick');
    await guard(sleepRaw(step));
  }
  el.classList.remove('typing');
}

/* ---------------------------------------------------------- transitions */
let lastFlash = -Infinity;
function hideFlash() {
  D.flash.style.opacity = '0';
  D.flash.hidden = true;
  D.flash.className = '';
}
// Black is either pinned by a scene (a held silence) or a two-frame dropout from a hard cut.
let blackPinned = false, dropToken = 0;
function black(on) {
  blackPinned = !!on;
  body.classList.toggle('black', blackPinned);
}
// Stillness: the whole machine stops moving (CSS animations paused, see index.html) while the
// text keeps going. Used for the location verdict and the camera freeze.
function still(on) { body.classList.toggle('still', !!on); }
async function cut(kind = 'hard') {
  if (RM || F.speed || document.hidden) return;
  if (kind === 'deny') {                                  // clean 90ms wipe, no flash
    D.wipe.classList.remove('go'); void D.wipe.offsetWidth; D.wipe.classList.add('go');
    return;
  }
  if (kind === 'hard') {                                  // a dead frame, not a flash: the screen drops out
    const my = ++dropToken;
    body.classList.add('black');
    await guard(frames(1));
    setTimeout(() => { if (my === dropToken && !blackPinned) body.classList.remove('black'); }, 70);
    return;
  }
  const now = performance.now();
  if (now - lastFlash < 340) return;
  await guard(frames(1));
  if (document.hidden || RM) return;
  lastFlash = now;
  D.flash.hidden = false;
  D.flash.style.removeProperty('opacity');
  D.flash.className = kind === 'white' ? 'on white' : 'on';
  FX.Glitch.burst(3, 60);
  try { await guard(frames(2)); } finally { hideFlash(); }
}

/* ---------------------------------------------------------------- mount */
let sceneEnds = new Set();
function onEnd(fn) { sceneEnds.add(fn); }
function runEnds() { const l = [...sceneEnds]; sceneEnds = new Set(); for (const f of l) { try { f(); } catch { /* ignore */ } } }
const SCORE_SECTIONS = { hijack: 'boot', open: 'coldopen', void: 'coldopen', target: 'target', ask: 'ask', receipt: 'receipt', reveal: 'reveal', finale: 'finale' };
function mount(name, { cls = '', parallax = true } = {}) {
  const prev = [...D.stage.querySelectorAll('.scene')];
  const root = h(`section.scene.scene-${name}${cls ? '.' + cls : ''}`, { 'data-scene': name });
  const near = h('div.d-near'), fore = h('div.d-fore');
  root.append(near, fore);
  D.stage.append(root);
  for (const p of prev) p.remove();                       // hard cut: same frame
  body.dataset.scene = name;
  S.scene = name;
  if (SCORE_SECTIONS[name]) sfx('section', SCORE_SECTIONS[name]);
  FX.Parallax.setScene(parallax && !RM ? [{ el: near, f: 0.45 }, { el: fore, f: 1 }] : []);
  return { root, near, fore };
}

/* -------------------------------------------------------------- toasts */
function toast(text, kind = '') {
  const t = h(`div.toast${kind ? '.' + kind : ''}`, { role: 'status', text });
  D.toasts.append(t);
  setTimeout(() => t.remove(), 2400);
}

/* ------------------------------------------------- fictional notifications */
// FICTION. These are drawn by this page. No Notification API, no permission, no real data.
function notify({ app, glyph, msg, ttl = 4000 }) {
  const n = h('div.notif', { 'aria-hidden': 'true' },
    h('span.n-ico', { 'data-g': glyph, html: NOTIF_GLYPHS[glyph] || '' }),
    h('div.n-body', null,
      h('div.n-head', null, h('b', { text: app }), h('time', { text: 'now' })),
      h('p', { text: msg })));
  D.notifs.prepend(n);
  sfx('pop');
  requestAnimationFrame(() => n.classList.add('in'));
  setTimeout(() => { n.classList.add('out'); setTimeout(() => n.remove(), 280); }, F.speed ? 300 : ttl);
}
const NOTIF_GLYPHS = {
  msg: '<svg viewBox="0 0 24 24"><path d="M4 5h16v11H9l-4 4v-4H4z"/></svg>',
  bank: '<svg viewBox="0 0 24 24"><path d="M3 9l9-5 9 5M5 10v7M9.5 10v7M14.5 10v7M19 10v7M3 19h18"/></svg>',
  photo: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M12 3v5M12 16v5M3 12h5M16 12h5M5.6 5.6l3.5 3.5M14.9 14.9l3.5 3.5M5.6 18.4l3.5-3.5M14.9 9.1l3.5-3.5"/></svg>',
};

/* ------------------------------------------------------------- takeover */
const fsRoot = document.documentElement;
const standardFS = typeof fsRoot.requestFullscreen === 'function';
const fsSupported = standardFS || typeof fsRoot.webkitRequestFullscreen === 'function';
const isFS = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
const canRequestFS = () => fsSupported && !STANDALONE
  && !(EMBEDDED && (document.fullscreenEnabled ?? document.webkitFullscreenEnabled) === false);
let fsPromise = Promise.resolve(false);
let fsPending = false, lastFSRequest = -Infinity;
// Never trust the return value: Safari's webkitRequestFullscreen returns undefined, and some
// browsers resolve before the change lands. Success = a fullscreenchange, or isFS() ~500ms later.
// Must be called synchronously inside a trusted gesture handler.
function requestFS() {
  if (isFS()) return Promise.resolve(true);
  if (!canRequestFS() || document.hidden) return Promise.resolve(false);
  const now = performance.now();
  if (fsPending || now - lastFSRequest < 600) return fsPromise;
  lastFSRequest = now;
  fsPending = true;
  fsPromise = new Promise((resolve) => {
    const changes = ['fullscreenchange', 'webkitfullscreenchange'];
    const errors = ['fullscreenerror', 'webkitfullscreenerror'];
    let settled = false;
    const finish = (entered) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      for (const name of changes) document.removeEventListener(name, checkEntered);
      for (const name of errors) document.removeEventListener(name, checkEntered);
      fsPending = false;
      resolve(entered);
    };
    const checkEntered = () => { if (isFS()) finish(true); };
    const timer = setTimeout(() => finish(isFS()), 500);
    for (const name of changes) document.addEventListener(name, checkEntered);
    for (const name of errors) document.addEventListener(name, checkEntered);
    try {
      // WebKit's prefixed method takes no options and can return nothing at all.
      const result = standardFS ? fsRoot.requestFullscreen({ navigationUI: 'hide' }) : fsRoot.webkitRequestFullscreen();
      lockPortrait();                                  // same gesture, not in .then()
      if (result && typeof result.then === 'function') result.then(checkEntered, () => {});
    } catch { /* refused: the 500ms re-check settles it */ }
  });
  return fsPromise;
}
// iPhone Safari has no element fullscreen at all; in-app webviews block it. Say so once, plainly.
const fsGuide = $('#fs-guide');
let fsGuideShown = false, fsGuideTimer = 0;
function hideFSGuide() { clearTimeout(fsGuideTimer); fsGuide.hidden = true; }
function showFSGuide() {
  if (fsGuideShown || isFS() || STANDALONE || EMBEDDED) return;
  const needsHomeScreen = IOS && !fsSupported;
  if (!IN_APP && !needsHomeScreen) return;
  fsGuideShown = true;
  $('#fs-guide-title').textContent = IN_APP ? 'OPEN IN SAFARI / CHROME FOR FULL SCREEN' : 'FULL SCREEN NEEDS HOME SCREEN';
  const detail = $('#fs-guide-detail');
  detail.textContent = IN_APP ? 'Menu → Open in browser.' : 'Share → Add to Home Screen.';
  detail.hidden = false;
  fsGuide.hidden = false;
  fsGuideTimer = setTimeout(hideFSGuide, 12000);
}
$('#fs-guide-dismiss').addEventListener('click', hideFSGuide);

function retryFSOnGesture(e) {
  if (!started || !e.isTrusted || isFS() || STANDALONE || e.target.closest?.('#btn-fs, #fs-guide, [data-no-fs]')) return;
  // Controls get their own click first, so a retry cannot consume an Allow or Share gesture.
  if (e.type === 'pointerup' && (e.button !== 0 || !e.isPrimary || e.target.closest?.('button, a, input, select, textarea, [role="button"]'))) return;
  quiet(requestFS());
  if (IOS) window.scrollTo(0, 1);                      // legacy iOS address-bar collapse
}
addEventListener('pointerup', retryFSOnGesture);
addEventListener('click', retryFSOnGesture);
function exitFS() {
  try {
    const fn = document.exitFullscreen || document.webkitExitFullscreen;
    if (fn && isFS()) quiet(Promise.resolve(fn.call(document)));
  } catch { /* never trap the user, never throw */ }
}
function lockPortrait() {
  try { const p = screen.orientation && screen.orientation.lock && screen.orientation.lock('portrait'); if (p && p.catch) p.catch(() => {}); } catch { /* Android only */ }
}
let wakeLock = null, wakePending = false, wantWake = false;
async function wakeOn() {
  wantWake = true;
  if (!('wakeLock' in navigator) || document.hidden || wakePending || (wakeLock && !wakeLock.released)) return;
  wakePending = true;
  try {
    const lock = await navigator.wakeLock.request('screen');
    if (!wantWake || document.hidden) { quiet(lock.release()); return; }
    wakeLock = lock;
    lock.addEventListener('release', () => { if (wakeLock === lock) wakeLock = null; });
  } catch { /* optional */ }
  finally { wakePending = false; }
}
function wakeOff() {
  wantWake = false;
  try { if (wakeLock) quiet(wakeLock.release()); } catch { /* ignore */ }
  wakeLock = null;
}
function onFSChange() {
  body.classList.toggle('fs', isFS());
  D.fs.hidden = !isFS() && !canRequestFS();
  if (isFS()) { hideFSGuide(); lockPortrait(); }       // the lock only takes once fullscreen is real
  D.fs.setAttribute('aria-label', isFS() ? 'Exit full screen' : 'Enter full screen');
  D.fs.textContent = isFS() ? '⤢' : '⤡';
  requestAnimationFrame(() => { FX.Scene3D.resize(); FX.Rain.resize(); });
}

/* ---------------------------------------------------- live media registry */
const Live = { streams: new Set(), ctxs: new Set(), videos: new Set(), stops: new Set(), token: 0, micSilenced: false };
// While a microphone is live, the score is silenced so the phone's speaker cannot feed back
// into the waveform. Restored only by release(), after every track has been stopped.
function silenceForMic() {
  if (Live.micSilenced) return;
  Live.micSilenced = true;
  sfx('mute', true);
  sfx('drone', false);
  sfx('duck', true);
}
function restoreAfterMic() {
  if (!Live.micSilenced || Live.streams.size) return;    // never restore while a stream is live
  Live.micSilenced = false;
  sfx('duck', false);
  if (S.running && S.scene === 'ask') sfx('drone', true, 0.6);
  sfx('mute', muted || document.hidden);
}
function stopStream(s) {
  try { s.getTracks().forEach((t) => { try { t.stop(); } catch { /* ignore */ } }); } catch { /* ignore */ }
  Live.streams.delete(s);
}
// The one function that lets go of everything. Idempotent. Safe to call any time.
function release({ keepMicSilent = false } = {}) {
  Live.token++;                                       // any in-flight permission result is now stale
  current?.cancelPending();
  for (const s of [...Live.streams]) stopStream(s);
  for (const f of [...Live.stops]) { try { f(); } catch { /* ignore */ } }
  Live.stops.clear();
  for (const v of [...Live.videos]) { try { v.pause(); v.srcObject = null; } catch { /* ignore */ } }
  Live.videos.clear();
  for (const c of [...Live.ctxs]) { try { quiet(c.close()); } catch { /* ignore */ } }
  Live.ctxs.clear();
  Haunt.stopAll();                                    // takeover fiction ends with the capture
  if (!keepMicSilent) restoreAfterMic();
}

/* ------------------------------------------------------------- permissions */
// THE ONLY CALL SITE of getUserMedia in the whole project. There is no location request at all.
// Perm.start() is invoked only from onAllowTap(), i.e. inside the ALLOW click handler.
const Perm = {
  start(kind) {
    if (F.safe) return simulate();                    // ?safe=1: never touches a real API
    if (kind === 'cam') return mediaRequest({ video: { facingMode: 'user' } });
    if (kind === 'mic') {
      const actx = analysisContext();                 // created inside the tap so iOS lets it run
      if (actx) Live.ctxs.add(actx);
      return mediaRequest({ audio: true }).then((r) => {
        if (r.ok && Live.ctxs.has(actx)) r.actx = actx;
        else if (Live.ctxs.delete(actx)) { try { quiet(actx.close()); } catch { /* ignore */ } }
        return r;
      });
    }
    return Promise.resolve({ ok: false, reason: 'unsupported' });
  },
  // Only after a camera grant. The caller stops the current camera first (most phones cannot
  // hold both). A laptop has no rear camera: OverconstrainedError, and the scene skips the beat.
  flip(facing = 'environment') {
    if (F.safe) return simulate();
    return mediaRequest({ video: { facingMode: facing === 'user' ? 'user' : { exact: 'environment' } } });
  },
};
function analysisContext() {
  // MediaStreamSource -> AnalyserNode for the meters. The mic scene also plays the room back
  // through a 3-second DelayNode for a few seconds. Nothing is ever recorded or stored.
  try {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    const c = new C();
    if (c.resume) quiet(c.resume());
    return c;
  } catch { return null; }
}
function simulate() {
  return sleepRaw(F.speed ? 50 : 900).then(() => ({ ok: true, simulated: true }));
}
function mediaRequest(constraints) {
  return new Promise((res) => {
    if (!window.isSecureContext) return res({ ok: false, reason: 'insecure' });
    const md = navigator.mediaDevices;
    if (!md || typeof md.getUserMedia !== 'function') return res({ ok: false, reason: 'unsupported' });
    const tok = Live.token;
    let done = false, to = 0;
    const fin = (r) => { if (done) return false; done = true; clearTimeout(to); res(r); return true; };
    to = setTimeout(() => fin({ ok: false, reason: 'nohandshake' }), 20000);
    let p;
    try { p = md.getUserMedia(constraints); } catch { fin({ ok: false, reason: 'unsupported' }); return; }
    p.then((stream) => {
      // A stream that arrives after we gave up (timeout, skip, tab hidden) is stopped on arrival.
      if (done || tok !== Live.token) { stopStream(stream); fin({ ok: false, reason: 'released' }); return; }
      Live.streams.add(stream);
      fin({ ok: true, stream, openedAt: performance.now() });
    }, (err) => {
      const n = err && err.name;
      fin({ ok: false, reason: n === 'NotAllowedError' || n === 'SecurityError' || n === 'PermissionDeniedError' ? 'os'
        : n === 'NotFoundError' || n === 'OverconstrainedError' || n === 'DevicesNotFoundError' ? 'nodevice' : 'unavailable' });
    });
  });
}

/* ------------------------------------------------------- decision shell */
let current = null;      // the live offer, if any
function offer({ kind, ring, onWaiting, seconds = 10, hold = false }) {
  const total = (F.speed ? 2 : seconds) * 1000;
  const prompt = F.safe ? 'SAFE MODE — NOTHING REAL IS REQUESTED' : 'REAL REQUEST — YOUR BROWSER ASKS NEXT. NOTHING IS STORED.';
  let decided = false, pending = false, counting = false, left = total, iv = 0, riser = false, lastWhole = Math.ceil(total / 1000);
  let last = 0;
  const resetClock = () => { last = performance.now(); };
  let resolveR;
  const result = new Promise((r) => { resolveR = r; });
  const num = ring && ring.querySelector('.num');
  const arc = ring && ring.querySelector('.fg');
  const paint = () => {
    if (num) num.textContent = String(Math.max(0, Math.ceil(left / 1000)));
    if (arc) arc.style.strokeDashoffset = String((1 - left / total) * 100);
    if (ring) ring.classList.toggle('late', left <= 3000);
  };
  const hide = () => {
    clearInterval(iv);
    document.removeEventListener('visibilitychange', resetClock);
    aborters.delete(cancel);
    if (current !== api) return;
    D.choices.hidden = true;
    D.choices.classList.remove('waiting');
    body.classList.remove('has-choices');
    current = null;
  };
  const finish = (r) => { decided = true; pending = false; hide(); resolveR(r); };
  const cancel = () => finish({ choice: 'deny', reason: 'released' });
  const api = {
    get decided() { return decided; },
    get result() {
      return result.then((r) => r.stream && !Live.streams.has(r.stream) ? { choice: 'deny', reason: 'released' } : r);
    },
    cancelPending() { if (pending) cancel(); },
    allowTap() {
      if (decided || (hold && !counting)) return;
      decided = pending = true;
      clearInterval(iv);
      if (kind === 'mic') silenceForMic();              // mute before asking, including a remembered grant
      let p;
      try { p = Perm.start(kind); } catch { p = Promise.resolve({ ok: false, reason: 'unsupported' }); }
      sfx('pop');
      D.choices.classList.add('waiting');
      D.allow.disabled = true;
      D.chMeta.textContent = F.safe ? 'SIMULATING HANDSHAKE — SAFE MODE' : 'AWAITING HANDSHAKE — YOUR MOVE';
      if (onWaiting) { try { onWaiting(); } catch { /* ignore */ } }
      p.then((r) => {
        if (pending) finish(r?.ok ? { choice: 'allow', ...r } : { choice: 'deny', reason: r?.reason || 'unavailable' });
      }, () => { if (pending) finish({ choice: 'deny', reason: 'unavailable' }); });
    },
    countdown() {
      if (decided || counting) return;
      counting = true;
      D.allow.disabled = false;
      D.chMeta.textContent = prompt;
      if (ring) ring.classList.add('run');
      resetClock();
      document.addEventListener('visibilitychange', resetClock);
      iv = setInterval(() => {
        const now = performance.now(), dt = now - last; last = now;
        if (document.hidden || decided) return;
        left = Math.max(0, left - dt);
        paint();
        const whole = Math.ceil(left / 1000);
        if (whole !== lastWhole) { lastWhole = whole; if (whole > 0) sfx('tick'); }
        if (!riser && left <= 2000) { riser = true; sfx('riser', 2); }
        if (left <= 0) {
          finish({ choice: 'deny', reason: 'timeout' });
        }
      }, 100);
    },
  };
  current = api;
  D.chMeta.textContent = hold ? 'DECISION OPENS AFTER THE TEXT' : prompt;
  D.allow.disabled = hold;
  D.choices.hidden = false;
  body.classList.add('has-choices');
  paint();
  aborters.add(cancel);
  return api;
}
D.allow.addEventListener('click', (e) => { if (!e.isTrusted) return; Haunt.stampClipboard(); current?.allowTap(); });

/* ----------------------------------------------------------- fingerprint */
// Everything here is readable by any web page without asking. Read locally, shown, never sent.
const motion = { peak: 0, y: 0, last: 0, firstTouch: null, tapAt: null };
addEventListener('touchstart', (e) => {
  if (!e.isTrusted || !e.touches.length) return;
  const now = performance.now();
  motion.firstTouch ??= now;
  motion.last = now;
  motion.y = e.touches[0].clientY;
}, { passive: true });
addEventListener('touchmove', (e) => {
  const touch = e.touches[0];
  if (!e.isTrusted || !touch) return;
  const t = performance.now();
  motion.peak = Math.max(motion.peak, 1000 * Math.abs(touch.clientY - motion.y) / Math.max(1, t - motion.last));
  motion.last = t;
  motion.y = touch.clientY;
}, { passive: true });
let lastWheel = 0;
addEventListener('wheel', (e) => {
  if (!e.isTrusted) return;
  const now = performance.now(), unit = [1, 16, innerHeight][e.deltaMode] || 1;
  const elapsed = Math.min(120, now - lastWheel);
  if (lastWheel && elapsed > 0) motion.peak = Math.max(motion.peak, 1000 * Math.abs(e.deltaY) * unit / elapsed);
  lastWheel = now;
}, { passive: true });

const display = (v) => v == null || v === '' || (typeof v === 'number' && !Number.isFinite(v)) ? '—' : String(v);
const limit = (s, n) => s?.length > n ? `${s.slice(0, n - 1)}…` : s;
function timeZone() {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { return undefined; }
}
function region(zone) {
  const place = zone?.split('/').at(-1)?.replaceAll('_', ' ');
  const city = place === 'Calcutta' ? 'Kolkata' : place;
  if (!zone?.includes('/') || zone.startsWith('Etc/') || !city) return undefined;
  const country = { Kolkata: 'IN', London: 'GB', Paris: 'FR', Berlin: 'DE', Tokyo: 'JP', Seoul: 'KR',
    'New York': 'US', 'Los Angeles': 'US', Toronto: 'CA', Sydney: 'AU', Singapore: 'SG' }[city];
  return `${country ? `${country} / ` : ''}${city} · DERIVED`;
}
function localClock() {
  const d = new Date(), offset = -d.getTimezoneOffset();
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())} UTC${offset < 0 ? '−' : '+'}${pad(Math.floor(Math.abs(offset) / 60))}:${pad(Math.abs(offset) % 60)}`;
}
async function optionalRead(read) {
  let timer;
  try {
    return await Promise.race([read(), new Promise((r) => { timer = setTimeout(r, 650); })]);
  } catch { return undefined; }
  finally { clearTimeout(timer); }
}
let batteryInfo = null;
async function readBattery() {
  if (batteryInfo) return batteryInfo;
  const b = await optionalRead(() => navigator.getBattery?.());
  if (Number.isFinite(b?.level)) {
    batteryInfo = b;
    const upd = () => { D.bat.textContent = `${Math.round(b.level * 100)}%`; };
    upd();
    b.addEventListener?.('levelchange', upd);
    return b;
  }
}
// ---- phone model. Everything here is read on the phone and never sent.
// Chrome on Android hides the model in the user agent ("K"), but hands it to any page that asks
// through userAgentData. Asked once at start-up; no permission, no prompt.
let hiModel = null, hiPlatform = null, camKind = null;
try {
  navigator.userAgentData?.getHighEntropyValues?.(['model', 'platformVersion'])
    .then((v) => { hiModel = v?.model || null; hiPlatform = v?.platformVersion || null; }, () => {});
} catch { /* not Chromium */ }

// Samsung model codes to names, for the phones most likely in the room. Unknown codes are shown as
// they are: "CPH2581" is just as specific, and looks worse.
const SAMSUNG = [
  [/^SM-S93[18]/, (c) => `Galaxy S25${c.includes('S938') ? ' Ultra' : ''}`], [/^SM-S936/, () => 'Galaxy S25+'],
  [/^SM-S92[18]/, (c) => `Galaxy S24${c.includes('S928') ? ' Ultra' : ''}`], [/^SM-S926/, () => 'Galaxy S24+'], [/^SM-S721/, () => 'Galaxy S24 FE'],
  [/^SM-S91[18]/, (c) => `Galaxy S23${c.includes('S918') ? ' Ultra' : ''}`], [/^SM-S916/, () => 'Galaxy S23+'], [/^SM-S711/, () => 'Galaxy S23 FE'],
  [/^SM-S90[18]/, (c) => `Galaxy S22${c.includes('S908') ? ' Ultra' : ''}`], [/^SM-S906/, () => 'Galaxy S22+'],
  [/^SM-F95/, () => 'Galaxy Z Fold6'], [/^SM-F94/, () => 'Galaxy Z Fold5'], [/^SM-F74/, () => 'Galaxy Z Flip6'], [/^SM-F73/, () => 'Galaxy Z Flip5'],
  [/^SM-A(\d)(\d)6/, (c, m) => `Galaxy A${m[1]}${m[2]}`], [/^SM-A(\d)(\d)5/, (c, m) => `Galaxy A${m[1]}${m[2]}`],
  [/^SM-A(\d)(\d)4/, (c, m) => `Galaxy A${m[1]}${m[2]}`], [/^SM-M(\d)(\d)/, (c, m) => `Galaxy M${m[1]}${m[2]}`],
];
function androidName(code) {
  if (!code) return null;
  for (const [re, name] of SAMSUNG) { const m = code.match(re); if (m) return name(code, m); }
  return code;
}
function modelFromUA() {
  const fromUA = UA.match(/Android [^;)]+;\s*([^;)]+?)(?:\s+Build\/[^;)]+)?[;)]/i)?.[1].trim();
  if (/Android/i.test(UA)) return androidName(hiModel || (fromUA && fromUA !== 'K' ? fromUA : null));
  const apple = UA.match(/\b(iPhone|iPad|iPod)\b/)?.[0];
  return apple === 'iPhone' ? iphoneModel() || apple : apple;
}
// Safari never names the model. Three things it does give away, all on the phone:
//  1. the screen, in CSS pixels and pixel density: each generation has its own (Display Zoom
//     shrinks it, so a zoomed phone reads as a smaller model);
//  2. after the camera is allowed, the camera names: "Back Triple Camera" is only on Pro models,
//     "Back Dual Wide Camera" on the regular ones, a single "Back Camera" on SE, XR, 16e and Air;
//  3. the iOS version, which rules out phones too new for it. Safari on iOS 26 still reports 18.6.
// What is left is one name. Where two phones are identical on all three (iPhone 15 and 16), the
// more common one is named first in the list below and wins.
// cam: T = triple, W = dual wide, D = dual with telephoto (X era), S = single.
const IPHONES = {
  '320x568@2': [['iPhone SE (1st generation)', 'S', 9]],
  '375x667@2': [['iPhone SE (3rd generation)', 'S', 15], ['iPhone SE (2nd generation)', 'S', 13], ['iPhone 8', 'S', 11]],
  '414x736@3': [['iPhone 8 Plus', 'D', 11]],
  '375x812@3': [['iPhone 13 mini', 'W', 15], ['iPhone 12 mini', 'W', 14], ['iPhone 11 Pro', 'T', 13], ['iPhone XS', 'D', 12], ['iPhone X', 'D', 11]],
  '414x896@2': [['iPhone 11', 'W', 13], ['iPhone XR', 'S', 12]],
  '414x896@3': [['iPhone 11 Pro Max', 'T', 13], ['iPhone XS Max', 'D', 12]],
  '390x844@3': [['iPhone 13', 'W', 15], ['iPhone 14', 'W', 16], ['iPhone 12', 'W', 14], ['iPhone 13 Pro', 'T', 15], ['iPhone 12 Pro', 'T', 14], ['iPhone 16e', 'S', 18]],
  '428x926@3': [['iPhone 14 Plus', 'W', 16], ['iPhone 13 Pro Max', 'T', 15], ['iPhone 12 Pro Max', 'T', 14]],
  '393x852@3': [['iPhone 15', 'W', 17], ['iPhone 16', 'W', 18], ['iPhone 15 Pro', 'T', 17], ['iPhone 14 Pro', 'T', 16]],
  '430x932@3': [['iPhone 15 Plus', 'W', 17], ['iPhone 16 Plus', 'W', 18], ['iPhone 15 Pro Max', 'T', 17], ['iPhone 14 Pro Max', 'T', 16]],
  '402x874@3': [['iPhone 16 Pro', 'T', 18], ['iPhone 17', 'W', 26], ['iPhone 17 Pro', 'T', 26]],
  '440x956@3': [['iPhone 16 Pro Max', 'T', 18], ['iPhone 17 Pro Max', 'T', 26]],
  '420x912@3': [['iPhone Air', 'S', 26]],
};
function iphoneModel() {
  const w = Math.min(screen.width, screen.height), h = Math.max(screen.width, screen.height);
  const all = IPHONES[`${w}x${h}@${Math.round(devicePixelRatio || 1)}`];
  if (!all) return null;
  const major = parseInt(UA.match(/OS (\d+)_/)?.[1], 10);
  const ceiling = !Number.isFinite(major) ? 99 : major >= 18 ? 99 : major;   // 18.6 may really be 26
  let pick = all.filter(([, , ios]) => ios <= ceiling);
  if (camKind) { const byCam = pick.filter(([, cam]) => cam === camKind); if (byCam.length) pick = byCam; }
  return (pick[0] || all[0])[0];
}
// Called once the camera is allowed: camera names are only readable after a grant.
async function refineModel() {
  try {
    const list = await navigator.mediaDevices?.enumerateDevices?.();
    const labels = (list || []).filter((d) => d.kind === 'videoinput').map((d) => d.label || '');
    if (labels.some((l) => /triple/i.test(l))) camKind = 'T';
    else if (labels.some((l) => /dual wide/i.test(l))) camKind = 'W';
    else if (labels.some((l) => /dual/i.test(l))) camKind = 'D';
    else if (labels.some((l) => /back/i.test(l))) camKind = 'S';
  } catch { /* labels hidden: keep the screen-only guess */ }
  return modelFromUA();
}
const spokenModel = () => modelFromUA() || '';
function osFromUA() {
  // Chrome freezes the Android version in the user agent at 10; userAgentData has the real one.
  if (/Android/i.test(UA) && hiPlatform) return `Android ${hiPlatform.split('.')[0]}`;
  const match = UA.match(/(Android|Windows NT|CPU(?: iPhone)? OS|Mac OS X) ([\d._]+)/);
  if (!match) return undefined;
  return `${match[1].startsWith('CPU') ? 'iOS' : match[1]} ${match[2].replaceAll('_', '.')}`;
}
function networkText(c) {
  return [c?.effectiveType?.toUpperCase(), Number.isFinite(c?.downlink) ? `${c.downlink} Mbps` : '',
    Number.isFinite(c?.rtt) ? `${c.rtt} ms` : ''].filter(Boolean).join(' · ');
}
// Small deterministic string hash (FNV-1a), local so the board never depends on another module.
function hash32(s) {
  let x = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 0x01000193); }
  return x >>> 0;
}
const hexHash = (s) => hash32(String(s)).toString(16).toUpperCase().padStart(8, '0');
// WebGL facts any page can read: unmasked vendor/renderer, limits, extension count.
function glInfo() {
  const out = {};
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
    if (!gl) return out;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    out.vendor = ext ? gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR);
    out.rawRenderer = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    out.maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    out.ext = gl.getSupportedExtensions()?.length;
    out.version = gl.getParameter(gl.VERSION);
    out.glsl = gl.getParameter(gl.SHADING_LANGUAGE_VERSION);
    const vp = gl.getParameter(gl.MAX_VIEWPORT_DIMS);
    if (vp && vp.length === 2) out.viewport = `${vp[0]} × ${vp[1]}`;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  } catch { /* not exposed */ }
  const r = out.rawRenderer;
  if (r) {
    const m = r.match(/^ANGLE \(([^,]+),\s*([^,(]+)/);
    out.renderer = (m?.[2] || r).replace(/\s*(Direct3D|OpenGL|Vulkan|Metal).*$/i, '').replace(/\(0x[0-9a-f]+\)/ig, '').trim()
      || r.match(/\bSwiftShader\b/i)?.[0] || r.trim();
    if (m && !out.vendor?.trim()) out.vendor = m[1];
  }
  return out;
}
// A canvas render hash: fixed text and shapes, drawn offscreen, pixels hashed here, 8 hex chars shown.
// A real tracking technique. The pixels never leave this function; only the hash is displayed.
function canvasHash() {
  try {
    const c = document.createElement('canvas');
    c.width = 240; c.height = 60;
    const x = c.getContext('2d', { willReadFrequently: true });
    if (!x) return undefined;
    x.textBaseline = 'alphabetic';
    x.fillStyle = '#f60'; x.fillRect(100, 1, 62, 20);
    x.fillStyle = '#069'; x.font = '15px Arial, sans-serif'; x.fillText('THE FOOTPRINT 0x4A1F, ¿ÿ', 2, 18);
    x.fillStyle = 'rgba(102,204,0,0.7)'; x.font = '17px Georgia, serif'; x.fillText('Cwm fjordbank glyphs vext quiz', 4, 42);
    x.globalCompositeOperation = 'multiply';
    for (const [cx, col] of [[40, '#f0f'], [70, '#0ff'], [55, '#ff0']]) {
      x.fillStyle = col; x.beginPath(); x.arc(cx, 40, 18, 0, Math.PI * 2); x.closePath(); x.fill();
    }
    const px = x.getImageData(0, 0, c.width, c.height).data;
    let hsh = 0x811c9dc5;
    for (let i = 0; i < px.length; i++) { hsh ^= px[i]; hsh = Math.imul(hsh, 0x01000193); }
    c.width = c.height = 0;
    return (hsh >>> 0).toString(16).toUpperCase().padStart(8, '0');
  } catch { return undefined; }
}
const CODECS = ['video/webm', 'video/webm;codecs=vp8', 'video/webm;codecs=vp9', 'video/webm;codecs=av1', 'video/webm;codecs=h264',
  'video/mp4', 'video/mp4;codecs=avc1', 'audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'];
function codecCount() {
  try {
    if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') return undefined;
    return `${CODECS.filter((t) => { try { return MediaRecorder.isTypeSupported(t); } catch { return false; } }).length} / ${CODECS.length}`;
  } catch { return undefined; }
}
// Installed-font probe: measure a fixed string in each candidate font against the generic fallback.
// A width change means the font is installed. Local measurement only; the list is never sent.
const FONTS = ['Arial', 'Helvetica Neue', 'Times New Roman', 'Courier New', 'Verdana', 'Georgia', 'Tahoma', 'Trebuchet MS',
  'Segoe UI', 'Roboto', 'Noto Sans', 'SF Pro Text', 'Menlo', 'Consolas', 'Calibri', 'Cambria', 'Ubuntu', 'DejaVu Sans',
  'Futura', 'Avenir', 'Gill Sans', 'Palatino', 'Optima', 'Comic Sans MS', 'Impact', 'Lucida Grande', 'Apple Color Emoji', 'Segoe UI Emoji'];
function fontCount() {
  try {
    const x = document.createElement('canvas').getContext('2d');
    if (!x) return undefined;
    const probe = 'mmmmmmmmmmlli1WQ@#', base = ['monospace', 'sans-serif', 'serif'], width = {};
    for (const b of base) { x.font = `72px ${b}`; width[b] = x.measureText(probe).width; }
    let n = 0;
    for (const f of FONTS) {
      for (const b of base) { x.font = `72px "${f}", ${b}`; if (x.measureText(probe).width !== width[b]) { n++; break; } }
    }
    return `${n} / ${FONTS.length} INSTALLED`;
  } catch { return undefined; }
}
// Audio-stack hash: render one silent offline buffer (never played, never heard) and hash it.
// A well-known tracking technique; the samples stay inside this function.
async function audioHash() {
  const C = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!C) return undefined;
  const ctx = new C(1, 4500, 44100);
  const osc = ctx.createOscillator();
  osc.type = 'triangle'; osc.frequency.value = 10000;
  const comp = ctx.createDynamicsCompressor();
  for (const [k, v] of [['threshold', -50], ['knee', 40], ['ratio', 12], ['attack', 0], ['release', 0.25]]) { try { comp[k].value = v; } catch { /* ignore */ } }
  osc.connect(comp); comp.connect(ctx.destination); osc.start(0);
  const done = new Promise((r) => { ctx.oncomplete = (e) => r(e.renderedBuffer); });
  const p = ctx.startRendering();
  const buf = await (p && typeof p.then === 'function' ? p : done);
  const d = buf.getChannelData(0);
  let s = 0;
  for (let i = 4000; i < d.length; i++) s += Math.abs(d[i]);
  return hexHash(s.toPrecision(12));
}
async function keyboardLayout() {
  const map = await navigator.keyboard?.getLayoutMap?.();
  if (!map?.get) return undefined;
  const q = map.get('KeyQ'), w = map.get('KeyW'), y = map.get('KeyY');
  return q === 'a' ? 'AZERTY' : y === 'z' ? 'QWERTZ' : q === 'q' && w === 'w' ? 'QWERTY' : q ? `${q}${w}${map.get('KeyE') || ''}`.toUpperCase() : undefined;
}
function dstObserved() {
  try {
    const y = new Date().getFullYear();
    return new Date(y, 0, 1).getTimezoneOffset() !== new Date(y, 6, 1).getTimezoneOffset() ? 'YES' : 'NO';
  } catch { return undefined; }
}
// Reading a permission STATE is not a request: no prompt, nothing asked. It still tells the page
// what you are about to say yes to.
async function permissionStates() {
  const out = {};
  if (!navigator.permissions || typeof navigator.permissions.query !== 'function') return out;
  await Promise.all([['cam', 'camera'], ['mic', 'microphone'], ['loc', 'geolocation'], ['notif', 'notifications']].map(async ([k, name]) => {
    const st = await optionalRead(() => navigator.permissions.query({ name }));
    if (st?.state) out[k] = st.state.toUpperCase();
  }));
  return out;
}
const mq = (q) => { try { return matchMedia(q).matches; } catch { return false; } };
const mqPick = (pairs) => { for (const [q, label] of pairs) if (mq(q)) return label; return undefined; };
const mins = (s) => Number.isFinite(s) && s > 0 ? `${Math.round(s / 60)} MIN` : undefined;
const yesNo = (v) => typeof v === 'boolean' ? (v ? 'YES' : 'NO') : undefined;

async function fingerprint() {
  const uad = navigator.userAgentData;
  const [b, hi, devices, perms, est, audio, keys] = await Promise.all([
    readBattery(),
    optionalRead(() => uad?.getHighEntropyValues?.(['model', 'platformVersion', 'architecture', 'bitness', 'uaFullVersion', 'fullVersionList'])),
    optionalRead(() => navigator.mediaDevices?.enumerateDevices?.()),
    permissionStates(),
    optionalRead(() => navigator.storage?.estimate?.()),
    optionalRead(audioHash),
    optionalRead(keyboardLayout),
  ]);
  const fonts = fontCount();
  const nav = (() => { try { return performance.getEntriesByType('navigation')[0]?.type?.replace('_', ' ').toUpperCase(); } catch { return undefined; } })();
  const heap = performance.memory?.jsHeapSizeLimit;
  const tap = motion.firstTouch ?? motion.tapAt;
  const zone = timeZone(), dpr = window.devicePixelRatio;
  const lang = navigator.language, langs = navigator.languages?.join(', ');
  const platform = uad?.platform || navigator.platform;
  const os = uad?.platform && hi?.platformVersion ? `${uad.platform} ${hi.platformVersion}` : osFromUA() || platform;
  const gl = glInfo(), canvas = canvasHash();
  const cores = navigator.hardwareConcurrency, memory = navigator.deviceMemory, touch = navigator.maxTouchPoints;
  const c = navigator.connection;
  const count = (kind) => devices ? devices.filter((d) => d.kind === kind).length : undefined;
  const sensors = devices ? `${count('videoinput')} CAM · ${count('audioinput')} MIC` : undefined;
  let intl = {};
  try { intl = Intl.DateTimeFormat().resolvedOptions(); } catch { /* ignore */ }
  const hour12 = (() => {
    try {
      const hc = new Intl.DateTimeFormat(undefined, { hour: 'numeric' }).resolvedOptions().hourCycle;
      return hc ? (hc === 'h23' || hc === 'h24' ? '24-HOUR' : '12-HOUR') : undefined;
    } catch { return undefined; }
  })();
  const offset = (() => { const o = -new Date().getTimezoneOffset(); const p = (n) => String(n).padStart(2, '0'); return `UTC${o < 0 ? '−' : '+'}${p(Math.floor(Math.abs(o) / 60))}:${p(Math.abs(o) % 60)}`; })();
  const brands = uad?.brands?.filter((x) => !/not.?a.?brand/i.test(x.brand)).map((x) => `${x.brand} ${x.version}`).join(' · ');
  const fullVersion = hi?.fullVersionList?.find((x) => !/not.?a.?brand/i.test(x.brand))?.version || hi?.uaFullVersion;
  const orient = screen.orientation ? `${screen.orientation.type?.toUpperCase()} ${screen.orientation.angle ?? ''}°`.trim() : undefined;
  const scrollbar = Math.max(0, innerWidth - document.documentElement.clientWidth);
  const dnt = navigator.doNotTrack ?? window.doNotTrack;
  const permRow = (a, b2) => perms[a] || perms[b2] ? `${perms[a] || '—'} / ${perms[b2] || '—'}` : undefined;

  // Everything below is read, not asked. The stream shows only what was actually readable;
  // the counter counts only those. Order = order of appearance in the stream.
  const stream = [
    ['USER AGENT', limit(UA, 64)], ['UA BRANDS', limit(brands, 44)], ['UA PLATFORM', uad?.platform], ['UA MOBILE', yesNo(uad?.mobile)],
    ['FULL VERSION', fullVersion], ['OS VERSION', hi?.platformVersion], ['ARCH', hi?.architecture ? `${hi.architecture}${hi.bitness ? ` ${hi.bitness}-bit` : ''}` : undefined],
    ['MODEL', modelFromUA() || hi?.model], ['VENDOR', navigator.vendor], ['APP VERSION', limit(navigator.appVersion, 40)],
    ['OSCPU', navigator.oscpu], ['PLATFORM', navigator.platform],
    ['CORES', cores], ['MEMORY', Number.isFinite(memory) ? `${memory} GB` : undefined], ['TOUCH POINTS', touch],
    ['GL VENDOR', limit(gl.vendor, 32)], ['GL RENDERER', limit(gl.renderer, 32)], ['GL VERSION', limit(gl.version, 24)],
    ['MAX TEXTURE', gl.maxTex], ['GL EXTENSIONS', gl.ext],
    ['SCREEN', `${screen.width} × ${screen.height}`], ['AVAILABLE', `${screen.availWidth} × ${screen.availHeight}`],
    ['WINDOW', `${innerWidth} × ${innerHeight}`], ['DPR', dpr], ['COLOUR DEPTH', screen.colorDepth], ['PIXEL DEPTH', screen.pixelDepth],
    ['ORIENTATION', orient], ['SCROLLBAR', `${scrollbar} PX`],
    ['CANVAS HASH', canvas],
    ['TIMEZONE', zone], ['UTC OFFSET', offset], ['LANGUAGES', limit(langs, 32)], ['LOCALE', intl.locale], ['CLOCK', hour12],
    ['CALENDAR', intl.calendar?.toUpperCase()], ['NUMERALS', intl.numberingSystem?.toUpperCase()],
    ['NET TYPE', c?.effectiveType?.toUpperCase()], ['DOWNLINK', Number.isFinite(c?.downlink) ? `${c.downlink} Mbps` : undefined],
    ['RTT', Number.isFinite(c?.rtt) ? `${c.rtt} ms` : undefined], ['SAVE DATA', yesNo(c?.saveData)], ['ONLINE', yesNo(navigator.onLine)],
    ['BATTERY', b ? `${Math.round(b.level * 100)}%` : undefined], ['CHARGING', b ? yesNo(b.charging) : undefined],
    ['CHARGE TIME', b?.charging ? mins(b.chargingTime) : undefined], ['DISCHARGE', b && !b.charging ? mins(b.dischargingTime) : undefined],
    ['VIDEO IN', count('videoinput')], ['AUDIO IN', count('audioinput')], ['AUDIO OUT', count('audiooutput')], ['CODECS', codecCount()],
    ['COLOUR SCHEME', mqPick([['(prefers-color-scheme: dark)', 'DARK'], ['(prefers-color-scheme: light)', 'LIGHT']])],
    ['REDUCED MOTION', mqPick([['(prefers-reduced-motion: reduce)', 'REDUCE'], ['(prefers-reduced-motion: no-preference)', 'NO PREFERENCE']])],
    ['CONTRAST', mqPick([['(prefers-contrast: more)', 'MORE'], ['(prefers-contrast: less)', 'LESS'], ['(prefers-contrast: no-preference)', 'NO PREFERENCE']])],
    ['GAMUT', mqPick([['(color-gamut: rec2020)', 'REC2020'], ['(color-gamut: p3)', 'P3'], ['(color-gamut: srgb)', 'SRGB']])],
    ['HDR', mqPick([['(dynamic-range: high)', 'YES'], ['(dynamic-range: standard)', 'NO']])],
    ['POINTER', mqPick([['(pointer: coarse)', 'COARSE'], ['(pointer: fine)', 'FINE']])],
    ['DO NOT TRACK', dnt == null ? undefined : dnt === '1' ? 'ON' : 'OFF'], ['COOKIES', yesNo(navigator.cookieEnabled)],
    ['PDF VIEWER', yesNo(navigator.pdfViewerEnabled)], ['STORAGE QUOTA', Number.isFinite(est?.quota) ? `${(est.quota / 2 ** 30).toFixed(1)} GB` : undefined],
    ['HISTORY', `${history.length} PAGE${history.length === 1 ? '' : 'S'} THIS TAB`],
    ['OUTER WINDOW', outerWidth && outerHeight ? `${outerWidth} × ${outerHeight}` : undefined],
    ['ZOOM', Number.isFinite(window.visualViewport?.scale) ? window.visualViewport.scale.toFixed(2) : undefined],
    ['HOVER', mqPick([['(hover: hover)', 'YES'], ['(hover: none)', 'NO']])],
    ['FORCED COLOURS', mqPick([['(forced-colors: active)', 'ACTIVE'], ['(forced-colors: none)', 'NONE']])],
    ['DAYLIGHT SAVING', dstObserved()], ['PLUGINS', navigator.plugins?.length],
    ['GLSL', limit(gl.glsl, 26)], ['MAX VIEWPORT', gl.viewport],
    ['JS HEAP LIMIT', Number.isFinite(heap) ? `${Math.round(heap / 2 ** 20)} MB` : undefined],
    ['EXTENDED DISPLAY', yesNo(screen.isExtended)], ['AUTOMATION', yesNo(navigator.webdriver)],
    ['KEYBOARD', keys], ['ARRIVED BY', nav],
    ['FONTS', fonts], ['AUDIO HASH', audio],
    ['HESITATION', Number.isFinite(tap) ? `${(tap / 1000).toFixed(2)} S BEFORE TAP` : undefined],
    ['CAMERA STATE', perms.cam], ['MIC STATE', perms.mic], ['LOCATION STATE', perms.loc], ['NOTIFY STATE', perms.notif],
  ].filter(([, v]) => display(v) !== '—').map(([k, v]) => [k, String(v)]);

  const groups = [
    ['YOU', [
      ['REGION', region(zone)], ['LOCALE', lang], ['LANGUAGES', limit(langs, 26)], ['CLOCK', localClock], ['PLATFORM', platform],
    ]],
    ['DEVICE', [
      ['MODEL', limit(modelFromUA() || hi?.model, 40)], ['SO', os],
      ['SCREEN', `${display(screen.width)} × ${display(screen.height)} @ ${display(dpr)}`],
      ['COLOUR', Number.isFinite(screen.colorDepth) ? `${screen.colorDepth}-bit` : null],
      ['CORES', cores], ['MEMORY', Number.isFinite(memory) ? `${memory} GB` : null], ['GPU', limit(gl.renderer, 26)],
      ['CANVAS', canvas],
    ]],
    ['ROOM', [
      ['BATTERY', b ? () => `${Math.round(b.level * 100)}% · ${b.charging ? 'CHARGING' : 'ON BATTERY'}` : null],
      ['NETWORK', networkText(c)], ['SAVER', typeof c?.saveData === 'boolean' ? (c.saveData ? 'ON' : 'OFF') : null],
      ['SENSORS', sensors], ['TOUCH', touch], ['VENUE', VENUE.name], ['CAMPUS', VENUE.campus],
    ]],
    ['BEHAVIOUR', [
      ['SCROLL', () => `${Math.round(Math.min(motion.peak, 3200))} PX/S`], ['DWELL', () => `${(performance.now() / 1000).toFixed(1)} S`],
      ['HESITATION', () => { const t = motion.firstTouch ?? motion.tapAt; return t == null ? '—' : `${(t / 1000).toFixed(2)} S`; }],
      ['CAM / MIC', permRow('cam', 'mic')], ['LOC / NOTIFY', permRow('loc', 'notif')],
    ]],
  ];
  // Stable identity: the same phone gets the same hash. No canvas pixels, only its hash.
  const stableFields = [screen.width, screen.height, dpr, screen.colorDepth, cores, memory, platform, gl.rawRenderer, gl.vendor,
    zone, langs, touch, canvas, gl.maxTex, gl.ext, UA].map(display);
  const stable = stableFields.join('|');
  const sig = hexHash(stable) + hexHash(`FP|${stable}`).slice(0, 4);
  // ENTROPY: a rough estimate. Per-field bit weights in the spirit of published browser-fingerprint
  // studies, counted only for fields that were actually read. Labelled ESTIMATE on screen.
  const weights = { 'USER AGENT': 10, 'CANVAS HASH': 8, 'GL RENDERER': 6, 'GL VENDOR': 1, 'SCREEN': 4, 'AVAILABLE': 2, 'DPR': 2,
    'TIMEZONE': 3, 'LANGUAGES': 4, 'CORES': 2, 'MEMORY': 2, 'TOUCH POINTS': 1, 'COLOUR DEPTH': 1, 'GL EXTENSIONS': 2,
    'MAX TEXTURE': 1, 'CODECS': 1, 'STORAGE QUOTA': 2, 'COLOUR SCHEME': 1, 'MODEL': 3, 'FULL VERSION': 2 };
  const entropy = stream.reduce((n, [k]) => n + (weights[k] || 0), 0);
  const unique = 2 ** entropy >= 8e9 ? '8,000,000,000+' : (10 ** Math.max(1, Math.round(Math.log10(2 ** entropy)))).toLocaleString('en-US');
  try { FX.Chatter.seed(sig); } catch { /* decorative only */ }
  return { stream, groups, sig, entropy, unique };
}
async function priorGrants() {
  if (F.safe) return [];
  const out = [];
  try {
    if (!navigator.permissions || typeof navigator.permissions.query !== 'function') return out;
    for (const name of ['camera', 'microphone']) {
      try { const st = await navigator.permissions.query({ name }); if (st && st.state === 'granted') out.push(name); } catch { /* unsupported name */ }
    }
  } catch { /* ignore */ }
  return out;
}

/* ------------------------------------------------------------------ HUD */
function clockTick() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  D.clock.textContent = `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}
let muted = false;
D.mute.addEventListener('click', () => {
  if (!started) return;
  muted = !muted;
  sfx('mute', muted || Live.micSilenced);           // never unmute into a live microphone
  D.mute.setAttribute('aria-pressed', String(muted));
  D.mute.textContent = muted ? 'MUTED' : 'SND';
});
D.skip.addEventListener('click', () => skipToEnd());
D.fs.addEventListener('click', (e) => { if (!started || !e.isTrusted) return; if (isFS()) exitFS(); else quiet(requestFS()); });

/* ---------------------------------------------------------------- share */
function pageURL() {
  const url = new URL(location.pathname, location.href);
  if (venueOverride) url.search = `?venue=${venueOverride.lat},${venueOverride.lon}`;
  return url.href;
}
async function share() {
  const url = pageURL();
  try {
    if (navigator.share) { await navigator.share({ title: 'THE FOOTPRINT', text: wasCounted() ? 'It read my phone before I tapped anything. None of it leaves your phone.' : 'It read my phone before I tapped anything. Nothing leaves your phone.', url }); return; }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(url); toast('LINK COPIED'); return; } catch { /* no clipboard */ }
  toast(url);
}

/* ----------------------------------------------------------------- kit */
const kit = {
  h, glow, $, F, S, IOS, venue: VENUE, asks: ASKS,
  rm: () => RM,
  mount, cue, note, holdText, wait, type, cut, mood, density, hud, sfx,
  offer, release, silenceForMic, flip: (f) => Perm.flip(f), os: () => osFromUA(), haunt: Haunt, model: () => modelFromUA(), spokenModel: () => spokenModel(), refineModel: () => refineModel(), record, locate, grants, footprint, notify, toast, onEnd,
  fingerprint, priorGrants, display, timeZone, live: Live, fx: FX, quiet, guard,
  burst: (n, ms) => FX.Glitch.burst(n, ms),
  rain: (on) => FX.Rain.on(on),
  collapse: (v, snap = false) => FX.Scene3D.set({ collapse: v, snap }),
  fsSettled: () => fsPromise.then(() => isFS() || STANDALONE),
  share, wakeOff,
  replay: () => replay(),
  black, still, readTime,
  clearCue: () => Narr.clear(),
  alive: () => S.running,
};

/* --------------------------------------------------------------- runner */
const byId = (id) => SCENES.find((s) => s.id === id);
async function runFrom(ids) {
  const my = epoch;
  S.running = true;
  try {
    for (const id of ids) {
      const sc = byId(id);
      if (!sc) continue;
      await sc.run(kit);
      if (my !== epoch) throw ABORT;
      runEnds();
      release();
    }
    S.running = false;
  } catch (e) {
    if (my !== epoch) return;            // superseded (skip/replay): hardStop() already cleaned up
    runEnds();
    release();
    if (e === ABORT) return;
    try { console.warn('[footprint] scene failed, jumping to the reveal:', e); } catch { /* ignore */ }
    // Any real failure: the reveal is mandatory.
    if (S.scene === 'reveal' || S.scene === 'finale' || S.scene === 'end') return staticReveal();
    abortAll();
    return runFrom(['reveal']);
  }
}
function hardStop() {
  stopWhisper();
  NowPlaying.clear();
  abortAll();
  runEnds();
  release();
  Narr.clear();
  document.querySelectorAll('.note').forEach((n) => n.remove());
  D.choices.hidden = true; body.classList.remove('has-choices');
  D.notifs.textContent = '';
  hideFlash();
  FX.setHush(false);
  blackPinned = false;
  body.classList.remove('black', 'still');
}
function skipToEnd() {
  if (!S.running || S.scene === 'reveal' || S.scene === 'end') return;
  hardStop();
  quiet(runFrom(['reveal']));
}
function replay() {
  hardStop();
  resetState();
  wakeOn();
  mood('neutral');
  sfx('init');
  sfx('sting', 'hijack');              // REPLAY is a tap, so this is in-gesture too
  quiet(runFrom(SCENES.map((s) => s.id)));
}
function staticReveal() {
  NowPlaying.clear();
  // Last-resort reveal with no timing: the statement must always appear.
  release();
  S.running = false;
  Narr.clear();
  sfx('stopAll');
  wakeOff();
  hud('min');
  const { fore } = mount('end', { parallax: false });
  mood('reveal'); density(0, true);
  fore.append(h('div.end-scroll', null,
    h('p.rv-tag', { text: 'SIMULATION ENDED' }),
    h('h2.rv-line', { text: wasCounted() ? 'NOTHING YOU GAVE LEFT THIS DEVICE.' : 'NOTHING LEFT THIS DEVICE.' }),
    h('h2.rv-line', { text: wasCounted() ? 'NONE OF IT WAS RECORDED.' : 'NOTHING WAS RECORDED.' })));
}

/* --------------------------------------------------------- global exits */
document.addEventListener('visibilitychange', () => {
  if (!started) return;
  if (document.hidden) {
    hideFlash();
    release();                       // camera / mic never survive the page going away
    sfx('mute', true);
  } else {
    sfx('mute', muted || Live.micSilenced);
    if (wantWake) quiet(wakeOn());   // the system drops wake locks when hidden; take it back
  }
});
addEventListener('pagehide', () => { if (started) { hideFlash(); release(); wakeOff(); sfx('stopAll'); } });
addEventListener('error', () => { if (started) release(); });
addEventListener('unhandledrejection', (e) => {
  if (e.reason === ABORT) { e.preventDefault(); return; }
  if (started) release();
});
document.addEventListener('fullscreenchange', onFSChange);
document.addEventListener('webkitfullscreenchange', onFSChange);
const onRM = () => {
  RM = mqRM.matches;
  body.classList.toggle('rm', RM);
  FX.setReducedMotion(RM);
  FX.Parallax.enable(false);
  if (RM) { hideFlash(); Narr.stopFx(); FX.Scene3D.stop(); }
  else if (fxStarted) startSceneFX();
};
if (mqRM.addEventListener) mqRM.addEventListener('change', onRM);

/* ------------------------------------------------------------- presenter */
function presenter() {
  body.dataset.scene = 'present';
  hud('off');
  density(0.35, true);
  const url = pageURL();
  let qr = null;
  try { qr = FX.qrSVG(url); } catch { qr = null; }
  const https = location.protocol === 'https:';
  const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  const { fore } = mount('present', { parallax: false });
  const play = (safe) => { if (safe) F.safe = true; body.classList.toggle('safe', F.safe); gate(); };
  fore.append(h('div.pr', null,
    h('div.pr-l', null,
      h('p.pr-kicker', { text: 'MOTH // 0x4A1F' }),
      glow('h1', 'THE FOOTPRINT', 'pr-title chroma'),
      h('p.pr-scan', { text: 'SCAN TO BEGIN · ~3 MINUTES' }),
      h('ul.pr-check', null,
        h('li', null, h('b', { text: 'SOUND ON' }), ' — silent switch off, volume up.'),
        h('li', null, h('b', { text: 'DO NOT LOCK THE SCREEN' }), ' — it runs hands-free.'),
        h('li', { class: https || local ? 'ok' : 'bad' }, h('b', { text: 'HTTPS REQUIRED' }),
          https ? ' — this origin is HTTPS. Camera and mic will work.' : local ? ' — localhost works on this machine only. Phones need HTTPS.' : ' — this origin is NOT HTTPS. Phones will refuse camera and mic.')),
      h('p.pr-note', { text: 'shortcut: phones connected is not tracked — there is no server, by design.' }),
      h('div.pr-btns', null,
        h('button.pbtn', { type: 'button', onclick: () => play(false), text: 'PLAY ON THIS SCREEN' }),
        h('button.pbtn.ghost', { type: 'button', onclick: () => play(true), text: 'REHEARSE (SAFE MODE)' }))),
    h('div.pr-r', null,
      qr ? h('div.pr-qr', { html: qr.svg }) : h('p', { text: 'URL TOO LONG FOR QR' }),
      h('p.pr-url', { text: url }))));
}

/* -------------------------------------------------------------- test card */
function testCard() {
  body.dataset.scene = 'test';
  hud('off');
  const { fore } = mount('test', { parallax: false });
  const yes = (b) => (b ? 'YES' : 'no');
  const md = navigator.mediaDevices;
  const rows = [
    ['getUserMedia', yes(md && typeof md.getUserMedia === 'function')],
    ['navigator.permissions', yes(!!(navigator.permissions && navigator.permissions.query))],
    ['Notification (API present; never used)', yes('Notification' in window)],
    ['navigator.wakeLock', yes('wakeLock' in navigator)],
    ['fullscreen API', yes(fsSupported)],
    ['secure context', yes(window.isSecureContext)],
    ['100dvh', yes(!!(window.CSS && CSS.supports && CSS.supports('height', '100dvh')))],
    ['prefers-reduced-motion', yes(RM)],
    ['WebGL API', yes('WebGLRenderingContext' in window)],
    ['audio.js loaded', yes(!!Audio)],
    ['safe mode', yes(F.safe)],
  ];
  const ul = h('ul.test-list');
  for (const [k, v] of rows) ul.append(h('li', null, h('span', { text: k }), h('b', { text: v })));
  fore.append(h('div.test', null, h('h1', { text: 'DIAGNOSTICS' }), ul,
    h('p', { text: 'Nothing on this card requests a permission. It only checks what exists.' }),
    h('button.pbtn', { type: 'button', text: 'RUN FILM', onclick: () => gate() })));
}

/* -------------------------------------------------------------------- gate */
let started = false;
function gate() {
  started = false;
  hud('off');
  body.dataset.scene = 'gate';
  density(0, true);
  FX.Scene3D.set({ collapse: 0, snap: true });
  const { root, fore } = mount('gate', { parallax: false });
  const l1 = h('span.gate-line', { text: '[ ESTABLISHING UPLINK ]' });
  const l2 = h('span.gate-line.gate-tap', null, 'TAP ANYWHERE TO SYNC', h('b.cur'));
  const btn = h('button.gate', { type: 'button', 'aria-label': 'Tap anywhere to sync and begin' }, l1, l2);
  fore.append(btn, h('p.corner.c-bl', { text: 'NO PERMISSIONS REQUESTED' }));
  // Top of the start screen: straight to the review wall. It is a link, so it never starts the film.
  fore.append(h('a.gate-review', { href: './?review', text: 'LEAVE A REVIEW →', 'data-no-fs': true }));
  if (F.safe) fore.append(h('p.corner.c-br', { text: 'SAFE MODE — SIMULATED' }));
  root.classList.add('tap');
  const onTap = (e) => {
    if (!e.isTrusted || started || S.scene !== 'gate' || !btn.isConnected) return;
    started = true;
    motion.tapAt ??= performance.now();              // how long they looked before they touched it
    // Ordering matters: everything that needs the user gesture runs before any await.
    // Takeover first, then Audio.init() and the hijack sting back to back. Nothing is awaited.
    const entered = requestFS();
    primeWhisper();                                    // iPhone: speech must be unlocked inside this tap
    NowPlaying.prime();                                // iPhone: lock-screen card needs a media element started here
    sfx('init');
    sfx('sting', 'hijack');
    quiet(wakeOn());
    if (IOS && !STANDALONE) setTimeout(() => { if (!isFS()) window.scrollTo(0, 1); }, 0);
    quiet(entered.then(() => { onFSChange(); showFSGuide(); }));
    initFX();
    clockTick();
    setInterval(clockTick, 1000);
    quiet(runFrom(SCENES.map((s) => s.id)));
  };
  btn.addEventListener('click', onTap);
  btn.focus({ preventScroll: true });
}

/* --------------------------------------------------------------------- boot */
let fxStarted = false;
function startSceneFX() {
  if (RM) body.classList.add('no-gl');
  else if (FX.Scene3D.init(D.scene3d, { onLowPower: () => body.classList.add('lowfx') })) body.classList.remove('no-gl');
}
function initFX() {
  if (fxStarted) return;
  fxStarted = true;
  FX.Parallax.enable(false);                 // no tilt: text must never move under the reader
  FX.Glitch.init(D.glitch);
  FX.Parallax.setFixed([{ el: D.mid, f: 0.18 }, { el: D.crt, f: -1.6 }]);
  startSceneFX();
  FX.Rain.init(D.rain);
  FX.Chatter.init([$('#chat-l'), $('#chat-r')]);
  // Keep the decorative telemetry legible with either version of the FX module.
  const geoStatus = $('#telemetry .trace span')?.lastChild;
  if (geoStatus?.nodeType === Node.TEXT_NODE) geoStatus.data = geoStatus.data.replace('GEO NULL', 'GEO NO FIX');
  if (F.perf) FX.perfMeter(D.perf);
}
function main() {
  body.classList.toggle('rm', RM);
  body.classList.toggle('safe', F.safe);
  FX.setReducedMotion(RM);
  FX.Parallax.enable(false);
  density(0, true);
  mood('neutral');
  updateChips();
  $('#hud-venue').textContent = VENUE.short;
  if (F.perf) { D.perf.hidden = false; D.perf.textContent = 'FPS — · GL DRAWS — · DPR —'; }
  if (F.test) { testCard(); return; }
  if (Q.has('stats')) { body.dataset.scene = 'stats'; quiet(stats(D.stage)); return; }
  if (Q.has('review')) { body.dataset.scene = 'review'; review(D.stage); return; }
  const wide = innerWidth > 900;
  if (F.present || (wide && !F.play && !F.safe && !F.speed)) { initFX(); presenter(); }
  else { if (!F.speed) countVisit(); gate(); }
}
main();
