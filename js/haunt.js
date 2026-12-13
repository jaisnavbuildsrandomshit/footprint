// haunt.js — the phone looks like it is being taken over. All of it is fiction drawn by this
// page: no recording, no upload, no sync. The reveal names every fake this file showed (fakes()).
// Physical effects (vibration) are Android only; iPhone browsers do not expose navigator.vibrate.

const app = () => document.getElementById('app');
const shown = new Set();               // which fakes the viewer actually saw, for the confession
let layer = null, pill = null, beat = 0, drainIv = 0, batSaved = null, tearT = 0;

export const fakes = () => new Set(shown);
export const resetFakes = () => shown.clear();
export const mark = (kind) => shown.add(kind);

// The confession, in the order the fakes appeared. Empty when the viewer saw none of them.
export function confession() {
  const names = { upload: 'the upload', rec: 'the screen recording', sync: 'the contact sync', battery: 'the battery drain' };
  const list = ['upload', 'rec', 'sync', 'battery'].filter((x) => shown.has(x)).map((x) => names[x]);
  if (!list.length) return '';
  const said = list.length === 1 ? list[0] : `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`;
  return `${said[0].toUpperCase()}${said.slice(1)}: fake. This page cannot do ${list.length === 1 ? 'that' : 'those'}. An app you installed can.`;
}

// One full-screen layer between the stage and the CRT grain. The camera scene draws into it.
export function surface() {
  if (!layer) {
    layer = document.createElement('div');
    layer.id = 'haunt';
    layer.setAttribute('aria-hidden', 'true');
    app().append(layer);
  }
  return layer;
}
export function clearSurface() { if (layer) layer.replaceChildren(); }

export function vibrate(pattern) {
  try { if (navigator.vibrate) navigator.vibrate(pattern); } catch { /* not allowed yet */ }
}
// A slow double pulse in the hand, like a heartbeat. Repeats until stopped.
export function heartbeat(on) {
  clearInterval(beat);
  beat = 0;
  if (!on) { vibrate(0); return; }
  const pulse = () => vibrate([70, 110, 50]);
  pulse();
  beat = setInterval(pulse, 1100);
}

// A red pill in the status bar, the way phones show screen recording. FAKE: nothing records.
export function recPill(on, text = 'Screen recording') {
  if (!on) { pill?.remove(); pill = null; return; }
  shown.add('rec');
  if (pill) return;
  pill = document.createElement('div');
  pill.className = 'sys-pill';
  pill.textContent = text;
  app().append(pill);
}

// A system-style banner, plainer than the app notifications. FAKE.
export function banner(title, body, { ttl = 3400, kind = 'sync' } = {}) {
  shown.add(kind);
  const b = document.createElement('div');
  b.className = 'sys-banner';
  b.setAttribute('aria-hidden', 'true');
  const t = document.createElement('b'); t.textContent = title;
  const p = document.createElement('span'); p.textContent = body;
  b.append(t, p);
  app().append(b);
  requestAnimationFrame(() => b.classList.add('in'));
  vibrate(35);
  setTimeout(() => { b.classList.remove('in'); setTimeout(() => b.remove(), 300); }, ttl);
  return b;
}

// The battery figure in the status bar drops fast, as if something heavy is running. FAKE.
export function drain(on) {
  const el = document.getElementById('sb-bat');
  clearInterval(drainIv);
  drainIv = 0;
  if (!el) return;
  if (!on) { if (batSaved != null) el.textContent = batSaved; batSaved = null; el.classList.remove('draining'); return; }
  if (batSaved == null) batSaved = el.textContent;
  let v = parseInt(batSaved, 10);
  if (!Number.isFinite(v)) v = 64;
  el.classList.add('draining');
  shown.add('battery');
  drainIv = setInterval(() => { v = Math.max(1, v - 1); el.textContent = `${v}%`; }, 650);
}

// The screen tears for a moment.
export function tear(ms = 220) {
  const b = document.body;
  b.classList.add('tear');
  clearTimeout(tearT);
  tearT = setTimeout(() => b.classList.remove('tear'), ms);
}

export function stopAll() {
  heartbeat(false);
  recPill(false);
  drain(false);
  clearTimeout(tearT);
  document.body.classList.remove('tear');
  for (const b of document.querySelectorAll('.sys-banner')) b.remove();
  clearSurface();
}

// Face tracking, on this device only. It reads a tiny 40x30 copy of each frame and finds the
// skin-toned region. Nothing is kept: the copy is overwritten every tick and dropped at stop.
// Returns the region in normalised video coordinates {x, y, w, h}, or null.
export function skinFinder() {
  const W = 40, H = 30;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true });
  return {
    find(source) {
      if (!g) return null;
      try { g.drawImage(source, 0, 0, W, H); } catch { return null; }
      const d = g.getImageData(0, 0, W, H).data;
      let n = 0, x0 = W, y0 = H, x1 = 0, y1 = 0, sx = 0, sy = 0;
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const i = (y * W + x) * 4, r = d[i], gr = d[i + 1], bl = d[i + 2];
          if (r > 95 && gr > 40 && bl > 20 && r > gr && r > bl && r - gr > 15 && r - Math.min(gr, bl) > 15) {
            n++; sx += x; sy += y;
            if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
          }
        }
      }
      if (n < W * H * 0.03) return null;
      // Centre on the mass, not the extremes, so a hand at the edge does not stretch the box.
      const cx = sx / n / W, cy = sy / n / H;
      const w = Math.min(0.62, Math.max(0.26, (x1 - x0) / W * 0.8)), h = w * 1.25;
      return { x: cx - w / 2, y: cy - h / 2, w, h };
    },
    drop() { c.width = c.height = 0; },
  };
}
