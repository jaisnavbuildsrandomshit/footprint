// motion.js — reads how the phone is held (tilt, shake, lying flat, which hand). Everything is
// read locally from the browser's motion sensors; nothing is kept or sent, only running averages.
// iPhone asks first (a permission prompt, on a tap). Android and desktop need no prompt.

const SHAKE_JERK = 14;        // m/s² change between two samples
const SHAKE_ACCEL = 12;       // m/s² of acceleration without gravity
const TILT_DEG = 25, PICKUP_DEG = 20, FLAT_DEG = 10;
const BASE_MS = 1000, FLAT_MS = 2000, HAND_MS = 3000, GAP_MS = 6000;

export const motionSupported = () =>
  typeof window !== 'undefined' && ('DeviceMotionEvent' in window || 'DeviceOrientationEvent' in window);

// Call this first thing in a tap handler: iOS only shows the prompt inside the gesture.
export function requestMotion() {
  try {
    const asks = [];
    for (const name of ['DeviceMotionEvent', 'DeviceOrientationEvent']) {
      const E = window[name];
      if (E && typeof E.requestPermission === 'function') {
        // Called synchronously, inside the tap. Deferring it even one microtask loses the gesture on iOS.
        let p;
        try { p = E.requestPermission(); } catch { p = 'denied'; }
        asks.push(Promise.resolve(p).catch(() => 'denied'));
      }
    }
    if (!asks.length) return Promise.resolve(motionSupported() ? 'granted' : 'unsupported');
    return Promise.all(asks).then((r) => (r.includes('granted') ? 'granted' : 'denied'), () => 'denied');
  } catch {
    return Promise.resolve('denied');
  }
}

const mag = (v) => Math.hypot(v.x || 0, v.y || 0, v.z || 0);
const has = (v) => v && (v.x != null || v.y != null || v.z != null);

export function watchMotion(onEvent) {
  let last = {}, handDone = false;
  let prev = null, hits = 0;                       // shake
  let base = null, sb = 0, sg = 0, sn = 0, t0 = 0; // tilt baseline
  let flatSince = 0, flatDone = false;             // flat / pickup
  let hT0 = 0, hSum = 0, hN = 0;                   // hand

  const emit = (name, detail) => {
    const now = performance.now();
    if (name === 'hand' ? handDone : last[name] != null && now - last[name] < GAP_MS) return;
    last[name] = now;
    if (name === 'hand') handDone = true;
    try { onEvent(name, detail || {}); } catch { /* never break the listener */ }
  };

  const onMotion = (e) => {
    try {
      const g = e.accelerationIncludingGravity, a = e.acceleration;
      let hit = false;
      if (has(g)) {
        if (prev) hit = Math.hypot((g.x || 0) - prev.x, (g.y || 0) - prev.y, (g.z || 0) - prev.z) > SHAKE_JERK;
        prev = { x: g.x || 0, y: g.y || 0, z: g.z || 0 };
      } else prev = null;
      if (has(a) && mag(a) > SHAKE_ACCEL) hit = true;
      if (!has(g) && !has(a)) return;
      hits = hit ? hits + 1 : Math.max(0, hits - 1);
      if (hits >= 2) { hits = 0; emit('shake'); }
    } catch { /* ignore */ }
  };

  const onOrient = (e) => {
    try {
      if (e.beta == null && e.gamma == null) return;
      const b = e.beta || 0, g = e.gamma || 0, now = performance.now();

      // Baseline over the first second (and again after each tilt).
      if (!base) {
        if (!t0) t0 = now;
        sb += b; sg += g; sn++;
        if (now - t0 >= BASE_MS) base = { b: sb / sn, g: sg / sn };
      } else if (Math.abs(b - base.b) > TILT_DEG || Math.abs(g - base.g) > TILT_DEG) {
        emit('tilt');
        base = null; t0 = 0; sb = sg = sn = 0;
      }

      // Lying face-up and still, then lifted.
      if (Math.abs(b) < FLAT_DEG && Math.abs(g) < FLAT_DEG) {
        if (!flatSince) flatSince = now;
        if (!flatDone && now - flatSince >= FLAT_MS) { flatDone = true; emit('flat'); }
      } else {
        flatSince = 0;
        if (flatDone && (Math.abs(b) > PICKUP_DEG || Math.abs(g) > PICKUP_DEG)) { flatDone = false; emit('pickup'); }
      }

      // Which hand: the average lean over the first three seconds.
      if (!handDone) {
        if (!hT0) hT0 = now;
        hSum += g; hN++;
        if (now - hT0 >= HAND_MS) {
          const avg = hSum / hN;
          if (Math.abs(avg) > 4) emit('hand', { side: avg < 0 ? 'left' : 'right' });
          else handDone = true;
        }
      }
    } catch { /* ignore */ }
  };

  window.addEventListener('devicemotion', onMotion);
  window.addEventListener('deviceorientation', onOrient);
  return () => {
    window.removeEventListener('devicemotion', onMotion);
    window.removeEventListener('deviceorientation', onOrient);
    last = {}; prev = null; base = null; handDone = true;
  };
}
