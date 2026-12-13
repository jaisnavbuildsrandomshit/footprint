// Synthesised score and sound effects. WebAudio only, no files, no DOM writes.
//
//   drone -> droneTrim -> dronePump -> duckGain -\
//   score (see startScore) ----------------------- bedGate -> master -> compressor -> muteGain
//   one-shots ------------------------------------------------/
//
// The score is 96 BPM, 4/4, scheduled on a 16th grid with a lookahead timer.
// Patterns and pitches are original to this piece.

const DUCK = Math.pow(10, -14 / 20);        // drone
const MUSIC_DUCK = Math.pow(10, -12 / 20);  // score: pad, bass, sub, metal, glitch, reverb
const PULSE_DUCK = Math.pow(10, -10 / 20);  // score: kick and ticks, so the pulse carries on
const DROP = 0.4;           // hijack: length of the sub drop, seconds
const HOLE = 0.26;          // hijack: dead silence after it

const STEP = 60 / 96 / 4;   // one 16th, seconds
const AHEAD = 0.12;         // how far the scheduler books into the future, seconds
const EVERY = 25;           // scheduler interval, ms
const FADE = 0.4;           // section crossfade, seconds
const SCORE_LEVEL = 0.9;    // overall score trim

// Layer gain per section. drone = how much of drone() is let through. ghost = 32nd ticks.
const SECTIONS = {
  boot:     { sub: 0.3,  tick: 0.45, pad: 0,    glitch: 0,   kick: 0,    bass: 0,   metal: 0,   drone: 0.18, ghost: 0 },
  coldopen: { sub: 0.55, tick: 0.8,  pad: 0.7,  glitch: 0.8, kick: 0,    bass: 0,   metal: 0,   drone: 0.3,  ghost: 0 },
  target:   { sub: 0.8,  tick: 0.8,  pad: 0.7,  glitch: 0.8, kick: 1,    bass: 0.9, metal: 0,   drone: 0.3,  ghost: 0 },
  ask:      { sub: 0.8,  tick: 1,    pad: 0.85, glitch: 1,   kick: 1,    bass: 1,   metal: 1,   drone: 0.3,  ghost: 1 },
  receipt:  { sub: 0.45, tick: 0,    pad: 0.4,  glitch: 0,   kick: 0,    bass: 0,   metal: 0,   drone: 0.18, ghost: 0 },
  reveal:   { sub: 0,    tick: 0,    pad: 0.3,  glitch: 0,   kick: 0,    bass: 0,   metal: 0,   drone: 0,    ghost: 0 },
  finale:   { sub: 1,    tick: 1.25, pad: 1.15, glitch: 1.5, kick: 1.15, bass: 1.2, metal: 1.3, drone: 0.35, ghost: 1 },
};
const LAYERS = ['sub', 'tick', 'pad', 'glitch', 'kick', 'bass', 'metal'];

// Two-bar patterns, indexed by 16th (0-31). Bass values are Hz: a minor second apart.
const LOW = 92.5;
const HIGH = 98;
const BASS = { 2: LOW, 7: LOW, 10: HIGH, 18: LOW, 23: HIGH, 26: LOW, 29: HIGH };
const METAL = new Set([6, 19, 27]);
const METAL_EXTRA = new Set([3, 11, 14, 22, 30]); // finale only
const GLITCH_PITCHES = [740, 784, 1480, 1568, 2960, 3136];

const env = () => globalThis.window || globalThis;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const num = (v, fallback) => (Number.isFinite(Number(v)) && v != null ? Number(v) : fallback);

let ctx = null;
let nodes = null;           // persistent graph, see build()
let holeUntil = 0;          // ctx time before which new one-shots are dropped
let bed = null;             // running drone
let resuming = false;
let muted = false;
let ducked = false;
let lastTick = 0;
const live = new Set();     // active one-shots

let score = null;           // running score graph, see startScore()
let timer = null;           // scheduler interval
let sectionName = null;
let energy = 0.5;           // intensity()
let hooked = false;
let lastResume = 0;

function safe(fn) {
  try { fn(); } catch { /* sound is never worth an exception */ }
}

function gainNode(value, to) {
  const g = ctx.createGain();
  g.gain.value = value;
  if (to) g.connect(to);
  return g;
}

function build() {
  const master = gainNode(0.8);
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14;
  comp.knee.value = 10;
  comp.ratio.value = 8;
  comp.attack.value = 0.003;
  comp.release.value = 0.25;
  const muteGain = gainNode(muted ? 0 : 1, ctx.destination);
  master.connect(comp);
  comp.connect(muteGain);

  const bedGate = gainNode(1, master);                  // closed by hijack
  const duckGain = gainNode(ducked ? DUCK : 1, bedGate);
  const dronePump = gainNode(1, duckGain);              // kick sidechain
  const droneTrim = gainNode(1, dronePump);             // set by the section

  const noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 2), ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

  // Reverb impulse: 2.5s of noise, -60dB by the end.
  const length = Math.floor(ctx.sampleRate * 2.5);
  const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const tail = impulse.getChannelData(ch);
    for (let i = 0; i < length; i++) tail[i] = (Math.random() * 2 - 1) * Math.exp((-6.9 * i) / length);
  }

  nodes = { master, muteGain, duckGain, dronePump, droneTrim, bedGate, noise, impulse };
}

function tryResume() {
  safe(() => { ctx.resume()?.catch?.(() => {}); });
}

// One-shots are dropped while suspended, so they never pile up and fire at once.
function canPlay() {
  if (!ctx || !nodes) return false;
  if (ctx.currentTime < holeUntil) return false;
  if (ctx.state === 'running' || resuming) return true;
  if (ctx.state !== 'closed') tryResume(); // iOS "interrupted" after backgrounding
  return false;
}

function ramp(param, target, tc) {
  const t = ctx.currentTime;
  param.cancelScheduledValues(t);
  param.setValueAtTime(param.value, t);
  param.setTargetAtTime(target, t, tc);
}

function slide(param, target, dur) {
  const t = ctx.currentTime;
  param.cancelScheduledValues(t);
  param.setValueAtTime(param.value, t);
  param.linearRampToValueAtTime(target, t + dur);
}

// A one-shot: any number of layers sharing one output, so it can be cut as a unit.
function voiceGroup(tag) {
  const out = ctx.createGain();
  out.connect(nodes.master);
  const group = { tag, out, sources: new Set() };
  live.add(group);
  return group;
}

function envelope(group, at, dur, peak, attack) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.linearRampToValueAtTime(peak, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  g.connect(group.out);
  return g;
}

function launch(group, source, at, stopAt, chain) {
  group.sources.add(source);
  source.onended = () => {
    safe(() => { source.disconnect(); chain.forEach((n) => n.disconnect()); });
    group.sources.delete(source);
    if (!group.sources.size) {
      safe(() => group.out.disconnect());
      live.delete(group);
    }
  };
  source.start(at);
  source.stop(stopAt);
}

function filterNode(type, freq, q) {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  return f;
}

function oscNode(type, freq) {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.value = freq;
  return o;
}

function tone(group, { type = 'sine', f, to, at = 0, dur, gain, attack = 0.005, lowpass }) {
  const t = ctx.currentTime + at;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(f, t);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t + dur);
  const g = envelope(group, t, dur, gain, attack);
  const chain = [g];
  if (lowpass) {
    const lp = filterNode('lowpass', lowpass, 0.7);
    osc.connect(lp);
    lp.connect(g);
    chain.push(lp);
  } else {
    osc.connect(g);
  }
  launch(group, osc, t, t + dur + 0.02, chain);
}

function hiss(group, { at = 0, dur, gain, type = 'bandpass', freq = 2000, q = 0.8, attack = 0.002 }) {
  const t = ctx.currentTime + at;
  const src = ctx.createBufferSource();
  src.buffer = nodes.noise;
  src.loop = true;
  const f = filterNode(type, freq, q);
  const g = envelope(group, t, dur, gain, attack);
  src.connect(f);
  f.connect(g);
  launch(group, src, t, t + dur + 0.02, [f, g]);
}

function cut(group, tc = 0.02) {
  safe(() => {
    ramp(group.out.gain, 0, tc);
    for (const src of group.sources) safe(() => src.stop(ctx.currentTime + tc * 5));
  });
  live.delete(group);
}

function cutRisers() {
  for (const group of [...live]) if (group.tag === 'riser') cut(group, 0.02);
}

const STINGS = {
  boot(g) {
    [110, 220, 330, 660].forEach((f, i) =>
      tone(g, { type: 'square', f, at: i * 0.07, dur: 0.16, gain: 0.07, lowpass: 1800 }));
    hiss(g, { dur: 0.3, gain: 0.05, freq: 3200 });
    tone(g, { f: 55, at: 0.1, dur: 0.9, gain: 0.2, attack: 0.05 });
  },
  // Wrong on purpose: semitone and tritone clash, sagging pitch, grit.
  allow(g) {
    tone(g, { type: 'sawtooth', f: 146.83, to: 134, dur: 0.95, gain: 0.11, lowpass: 1500 });
    tone(g, { type: 'sawtooth', f: 155.56, to: 139, dur: 0.95, gain: 0.1, lowpass: 1500 });
    tone(g, { type: 'square', f: 207.65, to: 190, at: 0.04, dur: 0.8, gain: 0.05, lowpass: 2200 });
    tone(g, { f: 73, to: 41, dur: 0.7, gain: 0.18 });
    hiss(g, { dur: 0.18, gain: 0.09, freq: 1100, q: 3 });
  },
  // Clean and resolving: a fifth that lands on a C major bell.
  deny(g) {
    tone(g, { f: 392, dur: 0.45, gain: 0.12, attack: 0.012 });
    [[523.25, 0.14], [659.25, 0.08], [783.99, 0.06], [1046.5, 0.03]].forEach(([f, gain]) =>
      tone(g, { f, at: 0.13, dur: 1.5, gain, attack: 0.012 }));
    tone(g, { f: 130.81, at: 0.13, dur: 1.2, gain: 0.1, attack: 0.03 });
  },
  alarm(g) {
    [0, 0.36].forEach((at) => {
      tone(g, { type: 'square', f: 880, at, dur: 0.16, gain: 0.09, attack: 0.01, lowpass: 2400 });
      tone(g, { type: 'square', f: 622.25, at: at + 0.17, dur: 0.16, gain: 0.09, attack: 0.01, lowpass: 2400 });
    });
  },
  reveal(g) {
    [[130.81, 0.13], [196, 0.09], [261.63, 0.08], [392, 0.04]].forEach(([f, gain]) =>
      tone(g, { f, dur: 3.2, gain, attack: 0.5 }));
  },
  // The takeover: crack, falling sub, then nothing at all.
  hijack(g) {
    for (const other of [...live]) if (other !== g) cut(other, 0.004);
    const t = ctx.currentTime + 0.01;

    // Held at full level and then chopped, so the silence has a hard edge.
    const drop = (type, from, to, peak) => {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(from, t);
      osc.frequency.exponentialRampToValueAtTime(to, t + DROP);
      const v = ctx.createGain();
      v.gain.setValueAtTime(0, t);
      v.gain.linearRampToValueAtTime(peak, t + 0.008);
      v.gain.setValueAtTime(peak, t + DROP - 0.1);
      v.gain.linearRampToValueAtTime(0, t + DROP);
      osc.connect(v);
      v.connect(g.out);
      launch(g, osc, t, t + DROP + 0.01, [v]);
    };
    drop('sine', 150, 30, 0.8);
    drop('triangle', 300, 60, 0.36); // the part a phone speaker can play
    hiss(g, { at: 0.01, dur: 0.09, gain: 0.75, freq: 2200, q: 0.6, attack: 0.002 });

    // Drone and score both pass through this gate, so nothing can fill the hole.
    const gate = nodes.bedGate.gain;
    gate.cancelScheduledValues(ctx.currentTime);
    gate.setValueAtTime(gate.value, ctx.currentTime);
    gate.linearRampToValueAtTime(0, t + 0.008);
    gate.setValueAtTime(0, t + DROP + HOLE);
    gate.linearRampToValueAtTime(1, t + DROP + HOLE + 0.15);
    holeUntil = t + DROP + HOLE;
  },
};

// ---------- drone ----------

function startBed(level) {
  const out = ctx.createGain();
  out.gain.value = 0;
  out.connect(nodes.droneTrim);
  const sources = [];
  const chain = [out];

  const layer = (source, gain, filter) => {
    const g = ctx.createGain();
    g.gain.value = gain;
    if (filter) { source.connect(filter); filter.connect(g); chain.push(filter); }
    else source.connect(g);
    g.connect(out);
    chain.push(g);
    sources.push(source);
  };

  layer(oscNode('sine', 46), 0.7);
  layer(oscNode('sine', 46.45), 0.45); // slow beat against the first
  // Phone speakers cannot reproduce 46Hz; these harmonics carry the bed on them.
  const body = filterNode('lowpass', 320, 1.2);
  layer(oscNode('triangle', 92.3), 0.3, body);
  layer(oscNode('sawtooth', 138), 0.07, filterNode('lowpass', 420, 0.7));
  const air = ctx.createBufferSource();
  air.buffer = nodes.noise;
  air.loop = true;
  layer(air, 0.06, filterNode('bandpass', 420, 0.9));

  const lfo = oscNode('sine', 0.09);
  const depth = ctx.createGain();
  depth.gain.value = 120;
  lfo.connect(depth);
  depth.connect(body.frequency);
  chain.push(depth);
  sources.push(lfo);

  for (const s of sources) s.start();
  bed = { out, sources, chain };
  ramp(out.gain, 0.28 * level, 0.6);
}

function stopBed(tc) {
  const old = bed;
  if (!old) return;
  bed = null;
  ramp(old.out.gain, 0, tc);
  old.sources[0].onended = () =>
    safe(() => { old.sources.forEach((s) => s.disconnect()); old.chain.forEach((n) => n.disconnect()); });
  for (const s of old.sources) s.stop(ctx.currentTime + tc * 6);
}

// ---------- score ----------

// finale always runs flat out, whatever intensity() says.
const drive = () => (sectionName === 'finale' ? 1 : energy);

//   kick, tick ----------------> pulseDuck -----------------------------\
//   metal, glitch -------------> musicDuck -----------------------------> hush -> out -> bedGate
//   sub, pad, bass --> pump ---> musicDuck
//   pad, glitch --> reverb ----> pump
function startScore() {
  const chain = [];
  const keep = (n) => { chain.push(n); return n; };
  const gain = (value, to) => keep(gainNode(value, to));

  const out = gain(SCORE_LEVEL * (0.8 + 0.2 * drive()), nodes.bedGate);
  const hush = gain(1, out);                                  // the breath after 'deny'
  const musicDuck = gain(ducked ? MUSIC_DUCK : 1, hush);
  const pulseDuck = gain(ducked ? PULSE_DUCK : 1, hush);
  const pump = gain(1, musicDuck);                            // kick sidechain

  const bus = {
    kick: gain(0, pulseDuck),
    tick: gain(0, pulseDuck),
    metal: gain(0, musicDuck),
    glitch: gain(0, musicDuck),
    sub: gain(0, pump),
    pad: gain(0, pump),
    bass: gain(0, pump),
  };

  // Wet send from pad and glitch only. Kick and ticks stay dry.
  const reverb = keep(ctx.createConvolver());
  reverb.buffer = nodes.impulse;
  reverb.connect(gain(0.55, pump));
  const send = (from, amount) => from.connect(gain(amount, reverb));
  send(bus.pad, 0.5);
  send(bus.glitch, 0.7);

  const sustained = [];
  const hold = (source, to) => { source.connect(to); source.start(); sustained.push(source); return source; };

  hold(oscNode('sine', 46.25), gain(0.15, bus.sub));

  const padFilter = keep(filterNode('lowpass', 200, 1.4));
  padFilter.connect(gain(0.045, bus.pad));
  for (const cents of [-11, 0, 9]) hold(oscNode('sawtooth', LOW), padFilter).detune.value = cents;
  const lfoDepth = gain(50);
  lfoDepth.connect(padFilter.frequency);
  hold(oscNode('sine', 0.071), lfoDepth);

  const bassFilter = keep(filterNode('lowpass', 150, 5));
  bassFilter.connect(bus.bass);

  // Ticks share one highpass and a few fixed pan positions.
  const tickFilter = [-0.3, -0.1, 0.12, 0.28].map((pan) => {
    const hp = keep(filterNode('highpass', 5200, 0.7));
    if (ctx.createStereoPanner) {
      const p = keep(ctx.createStereoPanner());
      p.pan.value = pan;
      hp.connect(p);
      p.connect(bus.tick);
    } else {
      hp.connect(bus.tick);
    }
    return hp;
  });

  return {
    chain, sustained, out, hush, musicDuck, pulseDuck, pump, bus,
    padFilter, lfoDepth, bassFilter, tickFilter,
    tail: {},                       // layer -> time its fade-out ends
    step: 0,
    next: Math.max(ctx.currentTime + 0.05, holeUntil),
  };
}

// Fire and forget: the chain disconnects itself when the source ends.
function shot(source, chain, at, stopAt, offset) {
  source.onended = () =>
    safe(() => { source.disconnect(); chain.forEach((n) => n.disconnect()); });
  if (offset) source.start(at, offset);
  else source.start(at);
  source.stop(stopAt);
}

function hit(source, to, at, dur, peak, attack = 0.002) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.linearRampToValueAtTime(peak, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  source.connect(g);
  g.connect(to);
  return g;
}

function noiseSource() {
  const src = ctx.createBufferSource();
  src.buffer = nodes.noise;
  src.loop = true;
  return src;
}

function kick(t) {
  const body = oscNode('sine', 55);
  body.frequency.setValueAtTime(55, t);
  body.frequency.exponentialRampToValueAtTime(38, t + 0.09);
  shot(body, [hit(body, score.bus.kick, t, 0.3, 0.5, 0.004)], t, t + 0.32);

  // Higher knock so the pulse survives a phone speaker.
  const knock = oscNode('triangle', 190);
  knock.frequency.setValueAtTime(190, t);
  knock.frequency.exponentialRampToValueAtTime(70, t + 0.05);
  shot(knock, [hit(knock, score.bus.kick, t, 0.08, 0.16)], t, t + 0.1);

  const click = noiseSource();
  const bp = filterNode('bandpass', 1900, 1);
  click.connect(bp);
  shot(click, [bp, hit(bp, score.bus.kick, t, 0.01, 0.2, 0.001)], t, t + 0.015, Math.random());

  // Sidechain: the bed drops under the kick and swells back.
  for (const p of [score.pump.gain, nodes.dronePump.gain]) {
    p.setTargetAtTime(0.3, t, 0.008);
    p.setTargetAtTime(1, t + 0.05, 0.11);
  }
}

function tickHit(t, level) {
  const src = noiseSource();
  const to = score.tickFilter[Math.floor(Math.random() * score.tickFilter.length)];
  shot(src, [hit(src, to, t, 0.022, 0.085 * level * (0.7 + 0.3 * drive()), 0.001)],
    t, t + 0.028, 0.01 + Math.random());
}

function bassNote(t, freq) {
  const osc = oscNode('sawtooth', freq);
  shot(osc, [hit(osc, score.bassFilter, t, STEP * 2.2, 0.13, 0.008)], t, t + STEP * 2.3);
}

// FM pair, dry.
function metal(t) {
  const carrier = oscNode('sine', 1800);
  const mod = oscNode('sine', 2547);
  const depth = gainNode(1500);
  mod.connect(depth);
  depth.connect(carrier.frequency);
  shot(mod, [depth], t, t + 0.09);
  shot(carrier, [hit(carrier, score.bus.metal, t, 0.08, 0.06, 0.001)], t, t + 0.09);
}

function glitchHit(t) {
  const f = GLITCH_PITCHES[Math.floor(Math.random() * GLITCH_PITCHES.length)];
  if (Math.random() < 0.5) {
    const osc = oscNode('square', f);
    shot(osc, [hit(osc, score.bus.glitch, t, 0.035, 0.035)], t, t + 0.04);
  } else {
    const src = noiseSource();
    const bp = filterNode('bandpass', f, 14);
    src.connect(bp);
    shot(src, [bp, hit(bp, score.bus.glitch, t, 0.045, 0.22)], t, t + 0.05, Math.random());
  }
}

function playStep(step, t) {
  const cfg = SECTIONS[sectionName];
  const on = (layer) => cfg[layer] > 0 || score.tail[layer] > t; // keep firing while it fades
  const i = drive();
  const s = step % 32;

  if (step % 4 === 0 && on('kick')) kick(t);
  if (on('tick')) {
    tickHit(t, step % 2 ? 0.55 : 1);
    if (cfg.ghost && (sectionName === 'finale' || Math.random() < i * 0.7)) tickHit(t + STEP / 2, 0.4);
  }
  if (BASS[s] && on('bass')) bassNote(t, BASS[s]);
  if (on('metal') && (METAL.has(s) || (sectionName === 'finale' && METAL_EXTRA.has(s)))) metal(t);
  if (on('glitch')) {
    const chance = (0.015 + 0.17 * i) * (sectionName === 'finale' ? 1.6 : 1);
    if (Math.random() < chance) glitchHit(t);
    if (Math.random() < chance) glitchHit(t + STEP / 2); // 32nds
  }
}

function schedule() {
  safe(() => {
    if (!score || !sectionName) return;
    if (ctx.state !== 'running') {
      if (ctx.state !== 'closed' && !resuming && Date.now() - lastResume > 1000) {
        lastResume = Date.now();
        tryResume();
      }
      return;
    }
    const now = ctx.currentTime;
    // Throttled tab or interruption: rejoin the grid, never replay the backlog.
    if (score.next < now) {
      const missed = Math.ceil((now - score.next) / STEP);
      score.step += missed;
      score.next += missed * STEP;
    }
    while (score.next < now + AHEAD) {
      playStep(score.step, score.next);
      score.step++;
      score.next += STEP;
    }
  });
}

function startClock() {
  if (timer === null) timer = setInterval(schedule, EVERY);
}

function stopClock() {
  if (timer !== null) clearInterval(timer);
  timer = null;
}

// Bring layer gains and drone trim in line with the current section.
function applyMix(dur = FADE) {
  if (!nodes) return;
  const cfg = SECTIONS[sectionName];
  slide(nodes.droneTrim.gain, cfg ? cfg.drone : 1, dur);
  if (!score || !cfg) return;
  for (const layer of LAYERS) {
    // Only one sub at a time: the drone stands in for the score's own.
    const target = layer === 'sub' && bed ? 0 : cfg[layer];
    slide(score.bus[layer].gain, target, dur);
  }
}

function applyIntensity(tc) {
  if (!score) return;
  const i = drive();
  const cutoff = 200 * Math.pow(15, i); // 200Hz -> 3kHz
  ramp(score.padFilter.frequency, cutoff, tc);
  ramp(score.lfoDepth.gain, cutoff * 0.25, tc);
  ramp(score.bassFilter.frequency, 150 + 900 * i, tc);
  ramp(score.out.gain, SCORE_LEVEL * (0.8 + 0.2 * i), tc);
}

function runSection(previous) {
  if (!score) score = startScore();
  const was = SECTIONS[previous];
  if (was) for (const layer of LAYERS) if (was[layer] > 0) score.tail[layer] = ctx.currentTime + FADE;
  applyMix();
  applyIntensity(0.1);
  startClock();
  schedule();
}

// Hard cut, reverb tail included.
function stopScore() {
  stopClock();
  const old = score;
  if (!old) return;
  score = null;
  ramp(old.out.gain, 0, 0.008);
  old.sustained[0].onended = () =>
    safe(() => { old.sustained.forEach((s) => s.disconnect()); old.chain.forEach((n) => n.disconnect()); });
  for (const s of old.sustained) s.stop(ctx.currentTime + 0.06);
}

// Outcome stings pull the score back so they can be heard. A refusal gets the
// deepest, longest room: it has to sound like the calm choice.
const ROOM = { deny: [0.22, 1.4], allow: [0.45, 0.8], alarm: [0.45, 0.7], reveal: [0.45, 1.5] };

function breathe([depth, hold]) {
  if (!score) return;
  const g = score.hush.gain;
  slide(g, depth, 0.08);
  g.setValueAtTime(depth, ctx.currentTime + hold);
  g.linearRampToValueAtTime(1, ctx.currentTime + hold + 0.8);
}

function onPageHide() {
  stopClock();
  if (nodes) safe(() => ramp(nodes.muteGain.gain, 0, 0.012));
}

function onPageShow() {
  if (!nodes) return;
  safe(() => ramp(nodes.muteGain.gain, muted ? 0 : 1, 0.05));
  if (score) startClock();
}

function hookPage() {
  if (hooked) return;
  const w = env();
  if (typeof w.addEventListener !== 'function') return;
  hooked = true;
  w.addEventListener('pagehide', onPageHide);
  w.addEventListener('pageshow', onPageShow);
}

// ---------- heartbeat ----------

const BEAT_EVERY = 50;      // heartbeat scheduler interval, ms
const BEAT_AHEAD = 0.2;     // how far it books into the future, seconds
let beat = null;            // running heartbeat, see startBeat()

function thump(t, peak) {
  const osc = oscNode('sine', 55);
  osc.frequency.setValueAtTime(55, t);
  osc.frequency.exponentialRampToValueAtTime(38, t + 0.09);
  shot(osc, [hit(osc, beat.lp, t, 0.09, peak, 0.006)], t, t + 0.11);
  const body = oscNode('triangle', 55);
  body.frequency.setValueAtTime(55, t);
  body.frequency.exponentialRampToValueAtTime(38, t + 0.09);
  shot(body, [hit(body, beat.lp, t, 0.09, peak * 0.4, 0.006)], t, t + 0.11);
}

function beatTick() {
  safe(() => {
    if (!beat) return;
    if (ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const period = 60 / beat.bpm;
    if (beat.next < now) beat.next = now + 0.02; // never replay a backlog
    while (beat.next < now + BEAT_AHEAD) {
      thump(beat.next, 1);          // lub
      thump(beat.next + 0.18, 0.7); // dub
      beat.next += period;
    }
  });
}

function startBeat(bpm) {
  const out = gainNode(0, nodes.master);
  const lp = filterNode('lowpass', 140, 0.7);
  lp.connect(out);
  ramp(out.gain, 0.5, 0.02);
  beat = { out, lp, bpm, next: ctx.currentTime + 0.05, timer: setInterval(beatTick, BEAT_EVERY) };
  beatTick();
}

function stopBeat(tc = 0.03) {
  const old = beat;
  if (!old) return;
  beat = null;
  clearInterval(old.timer);
  safe(() => ramp(old.out.gain, 0, tc));
  // Already-booked thumps end on their own and disconnect themselves.
  setTimeout(() => safe(() => { old.lp.disconnect(); old.out.disconnect(); }), 600);
}

export const Audio = {
  get ready() {
    return Boolean(ctx && nodes && ctx.state === 'running');
  },

  // Call synchronously inside a tap. Safe to call again to resume.
  init() {
    try {
      if (!ctx) {
        const Ctor = env().AudioContext || env().webkitAudioContext;
        if (!Ctor) return Promise.resolve();
        ctx = new Ctor();
        build();
      }
      safe(hookPage);
      safe(() => { // iOS unlock: start something inside the gesture
        const src = ctx.createBufferSource();
        src.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
        src.connect(ctx.destination);
        src.start(0);
      });
      // A section requested before init starts now.
      if (sectionName && !score) safe(() => runSection());
      if (ctx.state === 'running') return Promise.resolve();
      resuming = true;
      return new Promise((resolve) => {
        let wait = null;
        const done = () => {
          clearTimeout(wait);
          resuming = false;
          resolve();
        };
        wait = setTimeout(done, 1000); // resume() can hang outside a gesture
        try { Promise.resolve(ctx.resume()).then(done, done); } catch { done(); }
      });
    } catch {
      ctx = null;
      nodes = null;
      return Promise.resolve();
    }
  },

  mute(on) {
    muted = Boolean(on);
    if (nodes) safe(() => ramp(nodes.muteGain.gain, muted ? 0 : 1, 0.02));
  },

  drone(on, level) {
    if (!ctx || !nodes) return;
    safe(() => {
      if (!on) {
        stopBed(0.25);
      } else {
        const l = clamp(num(level, 0.7), 0, 1);
        if (bed) ramp(bed.out.gain, 0.28 * l, 0.3);
        else startBed(l);
      }
      if (score) applyMix(); // hand the sub between drone and score
    });
  },

  // Cheap to call on every cue: a repeat of the current state does nothing.
  duck(on) {
    if (ducked === Boolean(on)) return;
    ducked = Boolean(on);
    if (!nodes) return;
    const tc = ducked ? 0.025 : 0.25;
    safe(() => ramp(nodes.duckGain.gain, ducked ? DUCK : 1, ducked ? 0.08 : 0.25));
    if (!score) return;
    safe(() => ramp(score.musicDuck.gain, ducked ? MUSIC_DUCK : 1, tc));
    safe(() => ramp(score.pulseDuck.gain, ducked ? PULSE_DUCK : 1, tc));
  },

  /** @param {'boot'|'coldopen'|'target'|'ask'|'receipt'|'reveal'|'finale'} name */
  section(name) {
    if (!Object.hasOwn(SECTIONS, name) || name === sectionName) return;
    const previous = sectionName;
    sectionName = name;
    if (ctx && nodes) safe(() => runSection(previous)); // otherwise init() starts it
  },

  intensity(v) {
    const n = num(v, null);
    if (n === null) return;
    energy = clamp(n, 0, 1);
    safe(() => applyIntensity(0.13)); // about 400ms to arrive
  },

  tick() {
    if (!canPlay()) return;
    const t = Date.now();
    if (t - lastTick < 25) return;
    lastTick = t;
    safe(() => hiss(voiceGroup('tick'), {
      dur: 0.018, gain: 0.09, type: 'highpass', freq: 2600 + Math.random() * 1600,
    }));
  },

  pop() {
    if (!canPlay()) return;
    safe(() => {
      const g = voiceGroup('pop');
      tone(g, { f: 260, to: 55, dur: 0.14, gain: 0.3 });
      hiss(g, { dur: 0.025, gain: 0.08, freq: 1800 });
    });
  },

  noise(dur, level) {
    if (!canPlay()) return;
    safe(() => {
      const d = clamp(num(dur, 0.25), 0.02, 3);
      const l = clamp(num(level, 0.5), 0, 1);
      if (!l) return;
      hiss(voiceGroup('noise'), { dur: d, gain: 0.22 * l, freq: 1500 + Math.random() * 1500, q: 0.6 });
    });
  },

  /** @param {'boot'|'allow'|'deny'|'alarm'|'reveal'|'hijack'} kind */
  sting(kind) {
    if (!Object.hasOwn(STINGS, kind) || !canPlay()) return;
    safe(() => {
      cutRisers(); // an answer ends the countdown tension
      STINGS[kind](voiceGroup('sting'));
    });
    if (Object.hasOwn(ROOM, kind)) safe(() => breathe(ROOM[kind]));
  },

  riser(dur) {
    if (!canPlay()) return;
    safe(() => {
      cutRisers();
      const d = clamp(num(dur, 2), 0.2, 10);
      const g = voiceGroup('riser');
      const t = ctx.currentTime;
      const swell = (source, peak, filter) => {
        const env_ = ctx.createGain();
        env_.gain.setValueAtTime(0.0001, t);
        env_.gain.exponentialRampToValueAtTime(peak, t + d);
        env_.gain.linearRampToValueAtTime(0.0001, t + d + 0.08);
        source.connect(filter);
        filter.connect(env_);
        env_.connect(g.out);
        launch(g, source, t, t + d + 0.1, [filter, env_]);
      };
      const open = (f, from, to) => {
        f.frequency.setValueAtTime(from, t);
        f.frequency.exponentialRampToValueAtTime(to, t + d);
        return f;
      };
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(80, t);
      osc.frequency.exponentialRampToValueAtTime(640, t + d);
      swell(osc, 0.1, open(filterNode('lowpass', 200, 4), 200, 4000));
      const air = ctx.createBufferSource();
      air.buffer = nodes.noise;
      air.loop = true;
      swell(air, 0.09, open(filterNode('bandpass', 400, 1.5), 400, 6000));
    });
  },

  // Broken-TV static: a signal cutting in. Loud, crackly, hard cut.
  static(dur = 0.35, level = 1) {
    if (!canPlay()) return;
    safe(() => {
      const d = clamp(num(dur, 0.35), 0.05, 2.5);
      const l = clamp(num(level, 1), 0, 2);
      if (!l) return;
      const group = voiceGroup('static');
      const t = ctx.currentTime;
      const end = t + d;
      const src = ctx.createBufferSource();
      src.buffer = nodes.noise;
      src.loop = true;
      const bp = filterNode('bandpass', 2500, 1.4);
      const amp = ctx.createGain();
      const peak = 0.45 * l;
      amp.gain.setValueAtTime(0, t);
      amp.gain.linearRampToValueAtTime(peak, t + 0.004);
      // Crackle: a new level every 15-30ms.
      for (let at = t + 0.004 + 0.015; at < end - 0.005; at += 0.015 + Math.random() * 0.015) {
        amp.gain.setValueAtTime(peak * (0.3 + Math.random() * 0.7), at);
      }
      amp.gain.setValueAtTime(0, end); // hard cut
      // The band jumps between ~800Hz and ~6kHz a few times.
      const jumps = 3 + Math.floor(Math.random() * 4);
      for (let i = 0; i < jumps; i++) {
        const at = t + (d * i) / jumps;
        bp.frequency.setValueAtTime(800 * Math.pow(7.5, Math.random()), at);
      }
      src.connect(bp);
      bp.connect(amp);
      amp.connect(group.out);
      launch(group, src, t, end + 0.01, [bp, amp]);
    });
  },

  // Low lub-dub in the chest. on=false stops it; repeat calls just retime it.
  heartbeat(on, bpm = 62) {
    if (!on) {
      safe(() => stopBeat(0.06));
      return;
    }
    if (!ctx || !nodes) return;
    safe(() => {
      const b = clamp(num(bpm, 62), 40, 160);
      if (beat) beat.bpm = b;
      else startBeat(b);
    });
  },

  // Everything off, score and scheduler included. section() starts it again.
  stopAll() {
    ducked = false;
    holeUntil = 0;
    sectionName = null;
    stopClock();
    safe(() => stopBeat(0.008));
    if (!ctx || !nodes) return;
    for (const group of [...live]) cut(group, 0.008);
    safe(() => stopBed(0.008));
    safe(stopScore);
    safe(() => ramp(nodes.duckGain.gain, 1, 0.02));
    safe(() => ramp(nodes.bedGate.gain, 1, 0.02));
    safe(() => ramp(nodes.dronePump.gain, 1, 0.02));
    safe(() => ramp(nodes.droneTrim.gain, 1, 0.02));
  },
};
