// fx.js — visual machinery for THE FOOTPRINT.
// Everything here is local and visual. No network, no storage, nothing captured is kept.
// One rAF loop (Ticker) drives: the WebGL tunnel, parallax easing, rain, spectrum, perf readout.

let RM = false;                       // reduced motion, set by the engine
export function setReducedMotion(on) {
  RM = !!on;
  Rain.on(Rain.wanted);
  Chatter.density(DEN);
  Watcher.sync();
  Ambient.sync();
}

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const rnd = (a = 0, b = 1) => a + Math.random() * (b - a);

/* ------------------------------------------------------------------ hash */
export function hash(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}

/* ---------------------------------------------------------------- Ticker */
// The single animation loop. rAF stops by itself when the tab is hidden; we also cancel it.
export const Ticker = (() => {
  const subs = new Set();
  let raf = 0, last = 0, frames = 0, fpsT = 0, fps = 0;
  function loop(now) {
    raf = requestAnimationFrame(loop);
    const dt = last ? Math.min(now - last, 100) : 16.7;
    last = now;
    frames++;
    if (now - fpsT >= 500) { fps = Math.round(frames * 1000 / (now - fpsT || 1)); frames = 0; fpsT = now; }
    for (const f of subs) { try { f(now, dt); } catch { subs.delete(f); } }
  }
  function kick() { if (!raf && !document.hidden && subs.size) { last = 0; fpsT = performance.now(); frames = 0; raf = requestAnimationFrame(loop); } }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { cancelAnimationFrame(raf); raf = 0; } else kick();
  });
  return {
    add(f) { subs.add(f); kick(); },
    remove(f) { subs.delete(f); if (!subs.size && raf) { cancelAnimationFrame(raf); raf = 0; } },
    get fps() { return fps; },
  };
})();

/* -------------------------------------------------------------- Parallax */
// One eased pointer value. Five depth factors. translate3d only.
// shortcut: touch/pointer only. Device motion/orientation is deliberately NOT used:
// on iOS it needs a permission dialog, and this piece only asks for what it is about.
export const Parallax = (() => {
  const A = 12;                       // px of travel at factor 1.0
  let tx = 0, ty = 0, x = 0, y = 0, awake = false, enabled = true;
  let fixed = [], scene = [];
  function target(cx, cy) {
    if (!enabled || RM) return;
    tx = clamp((cx / innerWidth) * 2 - 1, -1, 1);
    ty = clamp((cy / innerHeight) * 2 - 1, -1, 1);
    wake();
  }
  function apply(list) {
    for (const L of list) L.el.style.transform = `translate3d(${(-x * A * L.f).toFixed(2)}px,${(-y * A * L.f).toFixed(2)}px,0)`;
  }
  function step() {
    x += (tx - x) * 0.075; y += (ty - y) * 0.075;
    apply(fixed); apply(scene);
    if (Math.abs(tx - x) < 0.002 && Math.abs(ty - y) < 0.002) sleep();
  }
  function wake() {
    if (awake) return; awake = true;
    for (const L of [...fixed, ...scene]) L.el.style.willChange = 'transform';
    Ticker.add(step);
  }
  function sleep() {
    awake = false; Ticker.remove(step);
    for (const L of [...fixed, ...scene]) L.el.style.willChange = '';
  }
  addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') target(e.clientX, e.clientY); }, { passive: true });
  addEventListener('pointerdown', (e) => target(e.clientX, e.clientY), { passive: true });
  addEventListener('touchmove', (e) => { const t = e.touches[0]; if (t) target(t.clientX, t.clientY); }, { passive: true });
  addEventListener('touchend', () => { tx *= 0.4; ty *= 0.4; wake(); }, { passive: true });
  return {
    setFixed(list) { fixed = [...list, { el: document.getElementById('far'), f: 0.04 }].filter((l) => l.el); apply(fixed); },
    setScene(list) { scene = list.filter((l) => l.el); apply(scene); if (awake) for (const L of scene) L.el.style.willChange = 'transform'; },
    enable(on) { enabled = !!on; if (!on) { tx = ty = x = y = 0; apply(fixed); apply(scene); } },
    value() { return [x, y]; },
  };
})();

/* --------------------------------------------------------------- Scene3D */
// The one WebGL layer: a single fullscreen triangle, one draw call per frame.
// §21.1: a dark city seen from above at a tilt — an isometric street grid on a receding ground
// plane, lots with rim-lit blocks and a few lit windows, network links that snap between street
// intersections and vanish, constant-speed traffic dots (never in the middle third, where text
// lands), and faint code columns at peak density. Everything scales from one uniform: uDen.
// Lines thin with distance in-shader instead of a CSS blur on an animated canvas.
const VERT = 'attribute vec2 aP;void main(){gl_Position=vec4(aP,0.0,1.0);}';
const FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 uRes; uniform float uTime; uniform float uPhase; uniform vec2 uPtr; uniform vec2 uDrift;
uniform float uDen; uniform float uHush; uniform float uCol; uniform float uHeat; uniform vec3 uTint;
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float code(vec2 uv,float n,float spd,float seed,float th){
  float ci=floor(uv.x*n);
  float rc=h21(vec2(ci,seed));
  float yy=uv.y+uPhase*spd*(0.4+rc)+rc*9.0;
  float tr=pow(1.0-fract(yy*0.9),7.0);
  float rows=n*1.7;
  float gi=floor(yy*rows);
  float g=step(0.28,fract(yy*rows))*step(0.32,h21(vec2(ci+seed,gi+floor(uTime*3.0+rc*5.0))));
  float cx=abs(fract(uv.x*n)-0.5);
  return step(th,rc)*tr*g*smoothstep(0.36,0.14,cx);
}
float seg(vec2 p,vec2 a,vec2 b){vec2 pa=p-a,ba=b-a;float h=clamp(dot(pa,ba)/max(dot(ba,ba),1e-4),0.0,1.0);return length(pa-ba*h);}
vec2 ground(vec2 s){float z=1.0/(0.95-s.y);vec2 g=vec2(s.x*z,z)*30.0;return vec2(g.x-g.y,g.x+g.y)*0.7071;}
void main(){
  vec2 uv=gl_FragCoord.xy/uRes;
  vec2 p=(gl_FragCoord.xy-0.5*uRes)/uRes.y;
  float tick=floor(uTime*14.0);
  float tear=step(0.9,h21(vec2(floor(gl_FragCoord.y/7.0),tick)))*uHush;
  p.x+=tear*0.03*(h21(vec2(tick,3.0))-0.5);
  vec2 c=uPtr*vec2(-0.05,0.05)+uDrift*0.025;
  vec2 s=p-c;
  s.y*=1.0+uCol*30.0;
  s.y=min(s.y,0.9);
  float z=1.0/(0.95-s.y);
  vec2 dr=vec2(uPhase*0.9,uPhase*0.35);
  vec2 r=ground(s)+dr;
  float pw=30.0*z*max(z,1.0)/uRes.y;
  float fog=min(1.0,exp(-(z-0.69)*0.8));
  vec2 fs=abs(fract(r*0.25+0.5)-0.5)*4.0;
  float street=1.0-smoothstep(pw*0.5,pw*1.5,min(fs.x,fs.y));
  vec2 fl=abs(fract(r+0.5)-0.5);
  float lot=(1.0-smoothstep(pw*0.3,pw*1.1,min(fl.x,fl.y)))*0.09;
  vec2 id=floor(r);
  float hb=h21(id+vec2(17.0,3.0));
  vec2 lf=fract(r)-0.5;
  float d=max(abs(lf.x),abs(lf.y));
  float bld=step(0.22,hb)*step(0.16,h21(floor(r*0.25)+5.0));   // some blocks are parks: no buildings
  float dist=0.55+0.9*h21(floor(r*0.125)+11.0);                   // districts: some brighter than others
  float rim=(1.0-smoothstep(pw*0.4,pw*1.3,abs(d-0.34)))*bld*(0.2+0.6*hb)*dist;
  // Extrusion: tall lots get a roof outline sampled one storey up the screen (nearer = taller),
  // so footprint + roof read as wireframe blocks. Two tiers. No geometry, two extra samples.
  float roof=0.0;
  for(int t=0;t<2;t++){
    vec2 r2=ground(s-vec2(0.0,(0.026+float(t)*0.03)/z))+dr;
    vec2 i2=floor(r2);
    float h2=h21(i2+vec2(17.0,3.0))*step(0.16,h21(floor(r2*0.25)+5.0));
    vec2 l2=fract(r2)-0.5;
    float d2=max(abs(l2.x),abs(l2.y));
    float tall=step(0.62+float(t)*0.22,h2);
    roof=max(roof,tall*(1.0-smoothstep(pw*0.4,pw*1.4,abs(d2-0.34)))+tall*step(d2,0.34)*0.07);
  }
  float fill=step(d,0.34)*bld*(0.03+0.08*hb);
  vec2 wq=(lf+0.34)*6.0;
  vec2 wf=fract(wq)-0.5;
  float win=step(0.94,h21(id*7.1+floor(wq)+floor(uTime*0.25+hb*9.0)))*step(d,0.3)*bld
           *step(max(abs(wf.x),abs(wf.y)),0.22)*smoothstep(2.3,1.1,z);
  vec2 cn=floor((ground(vec2(0.0,0.05))+dr)*0.25)*4.0;
  float lk=0.0, nd=0.0;
  for(int k=0;k<3;k++){
    float fk=float(k);
    float tt=uTime*(0.55+fk*0.17)+fk*0.37;
    float sl=floor(tt), f=fract(tt);
    float vis=step(f,0.3)*(f<0.08?1.0:0.5);
    vec2 a=cn+(floor(vec2(h21(vec2(sl,fk)),h21(vec2(fk,sl+1.0)))*7.0)-3.0)*4.0;
    vec2 b=cn+(floor(vec2(h21(vec2(sl,fk+9.0)),h21(vec2(fk+9.0,sl+2.0)))*7.0)-3.0)*4.0;
    vec2 m=vec2(b.x,a.y);
    float dd=k==2?seg(r,a,b):min(seg(r,a,m),seg(r,m,b));
    lk=max(lk,(1.0-smoothstep(pw*0.5,pw*1.6,dd))*vis);
    vec2 da=abs(r-a), db=abs(r-b);
    float dn=min(max(da.x,da.y),max(db.x,db.y));
    nd=max(nd,(step(dn,0.12)+step(abs(dn-0.42),0.04))*vis);
  }
  float ia=floor(r.x*0.25+0.5);
  float pa=3.0+5.0*h21(vec2(ia,2.0));
  float sa=h21(vec2(ia,1.0))>0.5?1.0:-1.0;
  float ca=fract((r.y-sa*uTime*1.4+h21(vec2(ia,3.0))*pa)/pa)*pa;
  float ib=floor(r.y*0.25+0.5);
  float pb=3.0+5.0*h21(vec2(ib,5.0));
  float sb=h21(vec2(ib,4.0))>0.5?1.0:-1.0;
  float cb=fract((r.x-sb*uTime*1.4+h21(vec2(ib,6.0))*pb)/pb)*pb;
  float car=max(step(fs.x,0.09)*step(ca,0.2),step(fs.y,0.09)*step(cb,0.2));
  car*=step(0.1667,abs(uv.y-0.5))*smoothstep(2.4,1.2,z);
  float cd=code(uv+uPtr*0.02,20.0,0.16,37.0,0.9-uDen*0.08)*smoothstep(0.65,0.9,uDen);
  float breath=0.85+0.15*sin(uTime*0.45);
  float line=exp(-abs(p.y)*160.0)*smoothstep(0.95,0.1,abs(p.x))*(0.6+0.4*sin(uTime*0.9));
  float k2=1.0-uCol;
  float on=smoothstep(0.0,0.2,uDen);
  float city=(street*0.6*breath+lot+rim*0.5+roof*0.75*dist+fill+win*0.8)*fog;
  float L=(city+(lk*1.1+nd)*(0.4+0.6*fog)+car*0.85)*on*k2+cd*0.3*k2;
  float gain=mix(0.22,0.6,uDen)*(1.0-uHush*0.45);
  vec3 col=uTint*min(L,1.4)*gain+uTint*line*0.38*uCol;
  col+=vec3(1.0,0.18,0.33)*uHeat*street*fog*on*0.14*k2;
  col*=smoothstep(1.3,0.25,length(p));
  col=min(col,vec3(0.55));
  gl_FragColor=vec4(col,max(col.r,max(col.g,col.b)));
}`;

export const Scene3D = (() => {
  let gl = null, canvas = null, ok = false, U = {}, scale = 1, halved = false, paused = false;
  let avg = 16.7, slowFor = 0, warm = 0, drawsLast = 0, phase = 0;
  const cur = { den: 0, hush: 0, col: 0, heat: 0, tint: [0.22, 0.94, 1] };
  const tgt = { den: 0, hush: 0, col: 0, heat: 0, tint: [0.22, 0.94, 1] };
  let onLow = null;
  const dpr = () => Math.min(window.devicePixelRatio || 1, 1.5) * scale;

  function resize() {
    if (!ok) return;
    const w = Math.max(1, Math.round(innerWidth * dpr())), h = Math.max(1, Math.round(innerHeight * dpr()));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h);
  }
  function fail() {
    ok = false; Ticker.remove(frame);
    document.body.classList.add('no-gl');
  }
  function frame(now, dt) {
    if (!ok || paused) return;
    // fps guard: rolling average below ~40fps for 2s -> halve resolution, once. Never spirals.
    warm += dt;
    avg = avg * 0.92 + dt * 0.08;
    if (warm > 1500 && !halved) {
      slowFor = avg > 25 ? slowFor + dt : 0;
      if (slowFor > 2000) { halved = true; scale = 0.5; resize(); if (onLow) onLow(); }
    }
    const e = Math.min(1, dt / 400);
    cur.den += (tgt.den - cur.den) * Math.min(1, e * 2.5);
    cur.hush += (tgt.hush - cur.hush) * Math.min(1, e * (tgt.hush > cur.hush ? 0.9 : 3));  // drops back slowly, resentfully
    cur.col += (tgt.col - cur.col) * e * 1.4;
    cur.heat += (tgt.heat - cur.heat) * e;
    for (let i = 0; i < 3; i++) cur.tint[i] += (tgt.tint[i] - cur.tint[i]) * Math.min(1, e * 4);
    phase = (phase + (dt / 1000) * (0.2 + cur.den * 1.25) * (1 - cur.hush * 0.55)) % 1000;
    const t = (now / 1000) % 900;
    const [px, py] = Parallax.value();
    gl.uniform2f(U.uRes, canvas.width, canvas.height);
    gl.uniform1f(U.uTime, t);
    gl.uniform1f(U.uPhase, phase);
    gl.uniform2f(U.uPtr, px, py);
    gl.uniform2f(U.uDrift, Math.sin(t * 0.07), Math.cos(t * 0.053));
    gl.uniform1f(U.uDen, cur.den);
    gl.uniform1f(U.uHush, cur.hush);
    gl.uniform1f(U.uCol, cur.col);
    gl.uniform1f(U.uHeat, cur.heat);
    gl.uniform3f(U.uTint, cur.tint[0], cur.tint[1], cur.tint[2]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);   // the one draw call
    drawsLast = 1;
  }
  function init(c, { onLowPower } = {}) {
    canvas = c; onLow = onLowPower || null;
    try {
      gl = c.getContext('webgl', { alpha: true, antialias: false, depth: false, stencil: false,
        premultipliedAlpha: true, preserveDrawingBuffer: false, powerPreference: 'default' });
    } catch { gl = null; }
    if (!gl) { fail(); return false; }
    try {
      const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('shader'); return s; };
      const prog = gl.createProgram();
      gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
      gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('link');
      gl.useProgram(prog);
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, 'aP');
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      for (const n of ['uRes', 'uTime', 'uPhase', 'uPtr', 'uDrift', 'uDen', 'uHush', 'uCol', 'uHeat', 'uTint']) U[n] = gl.getUniformLocation(prog, n);
    } catch { fail(); return false; }
    c.addEventListener('webglcontextlost', (e) => { e.preventDefault(); fail(); }, false);
    ok = true;
    resize();
    addEventListener('resize', resize, { passive: true });
    document.addEventListener('visibilitychange', () => { paused = document.hidden; warm = 0; slowFor = 0; avg = 16.7; });
    Ticker.add(frame);
    return true;
  }
  return {
    init,
    resize,
    set(o) {
      if (o.density != null) tgt.den = clamp(o.density, 0, 1.25);
      if (o.hush != null) tgt.hush = clamp(o.hush, 0, 1);
      if (o.collapse != null) tgt.col = clamp(o.collapse, 0, 1);
      if (o.heat != null) tgt.heat = clamp(o.heat, 0, 1);
      if (o.tint) tgt.tint = o.tint.slice(0, 3);
      if (o.snap) { cur.den = tgt.den; cur.hush = tgt.hush; cur.col = tgt.col; cur.heat = tgt.heat; cur.tint = tgt.tint.slice(); }
    },
    stop() { if (ok) fail(); },
    get ok() { return ok; },
    stats() { return { draws: ok ? drawsLast : 0, dpr: ok ? dpr() : 0, halved }; },
    gpu() {
      if (!gl) return null;
      try {
        let r = gl.getParameter(gl.RENDERER) || '';
        if (/^(webkit webgl|mozilla)$/i.test(r) && !/firefox/i.test(navigator.userAgent)) {
          const ext = gl.getExtension('WEBGL_debug_renderer_info');
          if (ext) r = gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || r;
        }
        return r;
      } catch { return null; }
    },
  };
})();

/* ------------------------------------------------------------------ Rain */
// Mid layer: hex rain, ~20fps. Column count and speed follow density.
export const Rain = (() => {
  let c = null, g = null, cols = [], acc = 0, rgb = '56,240,255', speed = 1, den = 0.5, active = false;
  const CH = '0123456789ABCDEF';
  const LH = 15;
  function build() {
    if (!c || !g) return;
    const d = Math.min(window.devicePixelRatio || 1, 1.5);
    c.width = Math.round(innerWidth * d); c.height = Math.round(innerHeight * d);
    g.setTransform(d, 0, 0, d, 0, 0);
    g.font = '600 11px ui-monospace, Menlo, Consolas, monospace';
    g.textBaseline = 'top';
    const n = Math.ceil(innerWidth / 22);
    cols = Array.from({ length: n }, (_, i) => ({
      x: i * 22 + 4, y: rnd(-innerHeight, innerHeight), v: rnd(0.6, 1.9), gate: Math.random(),
      len: 4 + (Math.random() * 7 | 0),
      chars: Array.from({ length: 11 }, () => CH[Math.random() * 16 | 0]),
    }));
  }
  function step(now, dt) {
    acc += dt;
    if (acc < 50) return;
    const k = acc / 50; acc = 0;
    g.clearRect(0, 0, innerWidth, innerHeight);
    const live = 0.12 + den * 0.7, churn = 0.04 + den * 0.3;
    for (const col of cols) {
      if (col.gate > live) continue;
      col.y += col.v * 7 * k * speed * (0.5 + den);
      if (col.y - col.len * LH > innerHeight) { col.y = rnd(-200, 0); col.v = rnd(0.6, 1.9); }
      if (Math.random() < churn) col.chars[Math.random() * 11 | 0] = CH[Math.random() * 16 | 0];
      for (let i = 0; i < col.len; i++) {
        const a = (i === 0 ? 0.42 : 0.2 * (1 - i / col.len)) * (0.5 + den * 0.6);
        g.fillStyle = `rgba(${rgb},${a.toFixed(3)})`;
        g.fillText(col.chars[i], col.x, col.y - i * LH);
      }
    }
  }
  const api = {
    wanted: false,
    init(canvas) {
      c = canvas; g = c.getContext('2d');
      if (!g) return;
      build();
      addEventListener('resize', build, { passive: true });
    },
    on(v) {
      api.wanted = !!v;
      const want = api.wanted && !RM && !!g;
      if (want === active) return;
      active = want;
      if (active) Ticker.add(step); else { Ticker.remove(step); if (g) g.clearRect(0, 0, innerWidth, innerHeight); }
    },
    tint(r, s = 1) { rgb = r; speed = s; },
    density(d) { den = clamp(d, 0, 1.25); },
    resize: build,
  };
  return api;
})();

/* ---------------------------------------------------------------- Glitch */
// RGB split / slice displacement. Transform + text-shadow + blend slices only. Max ~3Hz.
export const Glitch = (() => {
  let slices = [], last = 0, ambTimer = 0, level = 0;
  function burst(n = 2, ms = 90) {
    if (RM) return;
    const now = performance.now();
    if (now - last < 340) return;
    last = now;
    const b = document.body;
    b.style.setProperty('--gx', `${(rnd(-1, 1) * n * 3).toFixed(1)}px`);
    for (const s of slices) {
      s.style.top = `${rnd(0, 96).toFixed(1)}%`;
      s.style.height = n === 3 ? '3px' : '2px';
      s.style.transform = `translate3d(${(rnd(-1, 1) * n * 14).toFixed(1)}px,0,0)`;
    }
    b.classList.add(`glitch-${n}`);
    setTimeout(() => b.classList.remove(`glitch-${n}`), ms);
  }
  function schedule() {
    clearTimeout(ambTimer);
    if (!level || RM) return;
    const gap = level >= 3 ? rnd(1800, 3400) : level === 2 ? rnd(3200, 5600) : rnd(5600, 9000);
    ambTimer = setTimeout(() => { if (!document.hidden) burst(Math.min(3, level), rnd(60, 140)); schedule(); }, gap);
  }
  return {
    init(root) { slices = [...root.querySelectorAll('i')]; },
    burst,
    ambient(n) { level = n | 0; schedule(); },
  };
})();

/* --------------------------------------------------------------- Chatter */
// MOTH's internal readouts at the screen edges. Machine chatter only — it never claims to be
// data about you. Update rate and glyph churn follow density.
export const Chatter = (() => {
  let lines = [], den = 0, acc = 0, seed = '00000000', on = false;
  const OPS = ['SCAN', 'HASH', 'DIFF', 'PROBE', 'INDEX', 'TRACE', 'WEIGH', 'SORT', 'MAP', 'SYNC', 'LINK', 'ROUTE'];
  let state = 0x4a1f;
  const next = () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296);
  const hx = (n) => Array.from({ length: n }, () => '0123456789ABCDEF'[next() * 16 | 0]).join('');
  const t0 = performance.now();
  function line() {
    const r = next();
    if (r < 0.22) return `0x${hx(4)} ▸ ${OPS[next() * OPS.length | 0]}`;
    if (r < 0.4) return `PID X${hx(3)} ${OPS[next() * OPS.length | 0]}`;
    if (r < 0.55) return `VEC ${hx(2)}:${hx(2)}:XX`;
    if (r < 0.68) return `FP ${seed}`;
    if (r < 0.8) return `T+${((performance.now() - t0) / 1000).toFixed(2)}`;
    if (r < 0.9) return `REG ${hx(6)}`;
    return `${'▓'.repeat(1 + next() * 5 | 0)}${'░'.repeat(1 + next() * 4 | 0)}`;
  }
  function step(now, dt) {
    acc += dt;
    const gap = Math.max(70, 520 - den * 450);
    if (acc < gap) return;
    acc = 0;
    const n = 1 + Math.round(den * 3);
    for (let i = 0; i < n; i++) { const el = lines[next() * lines.length | 0]; if (el) el.textContent = line(); }
  }
  return {
    init(cols) {
      telemetry();
      lines = [];
      for (const col of cols) {
        if (!col) continue;
        col.textContent = '';
        for (let i = 0; i < 9; i++) { const s = document.createElement('span'); s.textContent = line(); col.appendChild(s); lines.push(s); }
      }
    },
    seed(s) { seed = s; },
    density(d) {
      den = clamp(d, 0, 1.25);
      const want = den > 0.05 && !RM && lines.length > 0;
      if (want !== on) { on = want; if (on) Ticker.add(step); else Ticker.remove(step); }
    },
  };
})();

// Fictional instrument strip. Its seed is fixed, never derived from the fingerprint.
let scope;
function telemetry() {
  if (scope) return;
  const hex = i => hash(`SIM/${i}`).toString(16).toUpperCase().slice(0, 4);
  scope = document.createElement('aside');
  scope.id = 'telemetry';
  scope.setAttribute('aria-hidden', 'true');
  scope.innerHTML = `<div class="trace">
    <i class="radar"></i><span>SIM // IP 3${String(hash('net') % 100).padStart(2, '0')}.XX.██.X<br>GEO NO FIX / GRID X-${hex(1)}</span>
    <b></b><i class="codebar"></i></div>
    <div class="interrupt"></div><div class="kernel"></div>`;
  document.body.append(scope);
  const count = scope.querySelector('b'), log = scope.querySelector('.kernel');
  const messages = ['init / display', 'mount / volatile', 'irq / input', 'trace / vector', 'sync / clock', 'flush / buffer'];
  let start = 0, last = -1;
  function tick(now) {
    if (now - last < (RM ? 1000 : 450 - DEN * 240)) return;
    last = now;
    const ms = Math.max(0, now - start);
    const pad = n => String(Math.floor(n)).padStart(2, '0');
    count.textContent = `T+${pad(ms / 60000)}:${pad(ms / 1000 % 60)}\nPKT ${String(Math.floor(ms / 14)).padStart(6, '0')}`;
    if (RM) return;
    const i = Math.floor(ms / 500);
    if (log.dataset.index === String(i)) return;
    log.dataset.index = i;
    const line = document.createElement('div');
    line.textContent = `[ OK ] 0x${hex(i)}  PID X${hex(i + 1)}  ${messages[i % messages.length]}`;
    log.append(line);
    if (log.children.length > 3) log.firstChild.remove();
  }
  scope.sync = () => {
    const scene = document.body.dataset.scene;
    if (scene === 'open') {
      start = performance.now();
      log.replaceChildren();
    }
    if (DEN > .05 && document.body.dataset.hud === 'on') Ticker.add(tick);
    else Ticker.remove(tick);
    const message = { open: 'HANDSHAKE ACCEPTED', target: 'INTRUSION IN PROGRESS', finale: 'SIGNAL TERMINATED' }[scene]
      || (scene === 'ask' && DEN === 1 && document.body.dataset.mood === 'neutral' ? 'INTRUSION IN PROGRESS' : '');
    scope.banner(message);
  };
  scope.banner = message => {
    const strip = scope.querySelector('.interrupt');
    strip.textContent = message;
    strip.getAnimations?.().forEach(a => { a.cancel(); a.play(); });
  };
}

/* --------------------------------------------------------------- Ambient */
// §21.1 far-layer furniture the shader cannot do cheaply: 3–4 tiny CCTV tiles and a hex packet
// strip. The tiles only ever show GENERATED static and wireframe silhouettes — no camera, no
// person, no scene. 12fps, tiny 2D canvases, one Ticker subscriber. Decorative DOM on <body>.
export const Ambient = (() => {
  let el = null, on = false, acc = 0, secAcc = 0, t0 = 0, resolveAt = 0, frameN = 0;
  const tiles = [], TW = 56, TH = 38;
  function build() {
    document.body.classList.add('city');
    el = document.createElement('div');
    el.id = 'ambient';
    el.setAttribute('aria-hidden', 'true');
    const n = innerWidth < 520 ? 3 : 4;
    for (let i = 0; i < n; i++) {
      const f = document.createElement('figure');
      f.className = `feed f${i + 1}`;
      const c = document.createElement('canvas');
      c.width = TW; c.height = TH;
      const cap = document.createElement('figcaption');
      f.append(c, cap);
      el.append(f);
      const g = c.getContext('2d');
      tiles.push({ g, cap, img: g ? g.createImageData(TW, TH) : null, id: i + 1, res: 0, kind: i % 3 });
    }
    const strip = document.createElement('div');
    strip.className = 'packets';
    const span = document.createElement('span');
    let s = '';
    for (let i = 0; i < 80; i++) s += `${hash(`PKT/${i}`).toString(16).toUpperCase().padStart(8, '0').slice(0, 4)}\n`;
    span.textContent = s + s;                      // two copies: the loop at -50% is seamless
    strip.append(span);
    el.append(strip);
    document.body.append(el);
    t0 = performance.now(); resolveAt = t0 + rnd(2500, 5000);
    for (const t of tiles) { noise(t, 0.55); label(t, 0); }
  }
  function noise(t, amp) {
    if (!t.img) return;
    const d = new Uint32Array(t.img.data.buffer), roll = (frameN * 2) % TH;
    for (let y = 0, i = 0; y < TH; y++) {
      const band = Math.abs(y - roll) < 2 ? 1.7 : 1;
      for (let x = 0; x < TW; x++, i++) {
        const v = Math.min(255, Math.random() * amp * band * 255) | 0;
        d[i] = 0xff000000 | (((v * 0.9) | 0) << 16) | (((v * 0.86) | 0) << 8) | ((v * 0.5) | 0);  // ABGR: cold grey-cyan
      }
    }
    t.g.putImageData(t.img, 0, 0);
  }
  // Wireframe only: a frame, a head, shoulders, a lock box. Generated geometry, never footage.
  function silhouette(t) {
    noise(t, 0.22);
    const g = t.g, x = 18 + (t.id * 11) % 22;
    g.strokeStyle = 'rgba(56,240,255,.9)';
    g.lineWidth = 1;
    g.beginPath();
    if (t.kind === 1) { g.moveTo(0, 6); g.lineTo(20, 14); g.moveTo(56, 6); g.lineTo(36, 14); g.moveTo(0, 36); g.lineTo(20, 26); g.moveTo(56, 36); g.lineTo(36, 26); g.rect(20.5, 14.5, 16, 12); }
    else g.rect(x - 12.5, 4.5, 25, 34);
    g.moveTo(x + 4, 12); g.arc(x, 12, 4, 0, Math.PI * 2);
    g.moveTo(x - 9, 33); g.quadraticCurveTo(x - 8, 19, x, 19); g.quadraticCurveTo(x + 8, 19, x + 9, 33);
    g.stroke();
    g.strokeStyle = 'rgba(201,226,226,.95)';
    g.strokeRect(x - 6.5, 5.5, 13, 13);
  }
  function label(t, ms) {
    const sec = Math.floor(ms / 1000);
    t.cap.textContent = `0${t.id}·5F ${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
  }
  function step(now, dt) {
    acc += dt; secAcc += dt;
    if (acc < 83) return;
    acc = 0; frameN++;
    if (now > resolveAt) {
      const t = tiles[Math.random() * tiles.length | 0];
      if (t) t.res = now + rnd(600, 900);
      resolveAt = now + rnd(4000, 9000);
    }
    for (const t of tiles) { if (t.res > now) silhouette(t); else noise(t, 0.55); }
    if (secAcc >= 1000) { secAcc = 0; for (const t of tiles) label(t, now - t0); }
  }
  return {
    sync() {
      const want = DEN > 0.05;
      if (want && !el) build();
      if (!el) return;
      el.hidden = !want;
      const run = want && !RM;
      if (run === on) return;
      on = run;
      if (on) Ticker.add(step); else Ticker.remove(step);
    },
  };
})();

/* --------------------------------------------------------------- Watcher */
// §21.1: the machine looking back. A reticle that hard-cuts between positions at the screen
// edges (never the centre third, where text lands), dragging two full-frame hairlines with it.
// setTimeout, not rAF: it moves a few times a minute. Transform only, no easing, no red.
// Decorative DOM lives on <body>, outside the markup shell. It names nodes, never the viewer.
export const Watcher = (() => {
  let el = null, ret = null, tag = null, timer = 0, on = false;
  const WORDS = ['INDEXED', 'LINKED', 'OBSERVED', 'CORRELATED', 'QUEUED', 'MATCHED', 'RESOLVED'];
  function build() {
    el = document.createElement('div');
    el.id = 'watch';
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = '<i class="w-h"></i><i class="w-v"></i><div class="w-ret"><b></b><span></span></div>';
    document.body.append(el);
    ret = el.querySelector('.w-ret'); tag = el.querySelector('span');
  }
  function jump() {
    if (!el || document.hidden) return;
    const left = Math.random() < 0.5;
    const x = Math.round(innerWidth * (left ? rnd(0.08, 0.27) : rnd(0.73, 0.92)));
    const y = Math.round(innerHeight * rnd(0.2, 0.8));
    el.style.setProperty('--wx', `${x}px`);
    el.style.setProperty('--wy', `${y}px`);
    el.classList.toggle('w-l', !left);           // label always points inward
    tag.textContent = `NODE ${hash(`${x}/${y}/${performance.now() | 0}`).toString(16).toUpperCase().slice(0, 4)} · ${WORDS[Math.random() * WORDS.length | 0]}`;
    try { ret.animate([{ opacity: 1 }, { opacity: 0.6 }], { duration: 260, easing: 'steps(2,end)' }); } catch { /* decorative */ }
  }
  function loop() {
    clearTimeout(timer);
    if (!on) return;
    jump();
    timer = setTimeout(loop, rnd(1700, 4200) * (1.35 - Math.min(DEN, 1) * 0.6));
  }
  return {
    sync() {
      const want = DEN > 0.05 && !RM;
      if (want === on) return;
      on = want;
      if (on) { if (!el) build(); el.hidden = false; loop(); }
      else { clearTimeout(timer); if (el) el.hidden = true; }
    },
  };
})();

/* --------------------------------------------------------------- Density */
// One dial for the whole piece. The engine drives it per scene; every system reads it.
let DEN = 0;
export function setDensity(d, { snap = false } = {}) {
  DEN = clamp(d, 0, 1.25);
  Scene3D.set({ density: DEN, snap });
  Rain.density(DEN);
  Chatter.density(DEN);
  Watcher.sync();
  Ambient.sync();
  const b = document.body;
  b.style.setProperty('--den', DEN.toFixed(2));
  b.dataset.den = DEN < 0.1 ? '0' : DEN < 0.45 ? '1' : DEN < 0.9 ? '2' : '3';
  scope?.sync();
}
export function getDensity() { return DEN; }
export function setHush(on) { Scene3D.set({ hush: on ? 1 : 0 }); }

/* ---------------------------------------------------------------- Debris */
// Orbiting slabs for 3D scenes. Pure CSS animation (transform only); count follows density.
export function debris(host, n, { radius = 160, spread = 140 } = {}) {
  host.textContent = '';
  const count = RM ? Math.min(n, 4) : n;
  for (let i = 0; i < count; i++) {
    const o = document.createElement('span');
    o.className = 'orb';
    o.style.setProperty('--dur', `${rnd(9, 22).toFixed(1)}s`);
    o.style.setProperty('--del', `${(-rnd(0, 20)).toFixed(1)}s`);
    o.style.setProperty('--dir', Math.random() < 0.5 ? 'normal' : 'reverse');
    const s = document.createElement('i');
    s.style.setProperty('--r', `${(radius * rnd(0.75, 1.25)).toFixed(0)}px`);
    s.style.setProperty('--y', `${(rnd(-1, 1) * spread).toFixed(0)}px`);
    s.style.setProperty('--rx', `${rnd(-60, 60).toFixed(0)}deg`);
    s.style.setProperty('--w', `${rnd(10, 46).toFixed(0)}px`);
    s.style.setProperty('--h', `${rnd(3, 18).toFixed(0)}px`);
    if (Math.random() < 0.3) s.className = 'hot';
    o.appendChild(s);
    host.appendChild(o);
  }
}

/* ----------------------------------------------------------------- Print */
// Draws a fingerprint whose ridges come from a hash of what the page could read.
export function drawPrint(canvas, seed, ridges, rgb) {
  const g = canvas.getContext('2d');
  if (!g) return;
  const d = Math.min(window.devicePixelRatio || 1, 2);
  const W = canvas.clientWidth || 140, H = canvas.clientHeight || 170;
  if (canvas.width !== Math.round(W * d) || canvas.height !== Math.round(H * d)) {
    canvas.width = Math.round(W * d); canvas.height = Math.round(H * d);
  }
  g.setTransform(d, 0, 0, d, 0, 0);
  g.clearRect(0, 0, W, H);
  let s = seed >>> 0 || 1;
  const rand = () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 10000) / 10000; };
  const cx = W / 2, cy = H * 0.54, k1 = 2 + rand() * 2, ph = rand() * 6.28;
  g.lineCap = 'round';
  for (let i = 0; i < ridges; i++) {
    const base = 4 + i * (Math.min(W, H) / 56);
    const open = 0.045 + i * 0.008;
    const a0 = Math.PI * (0.5 + open), a1 = Math.PI * (2.5 - open);
    g.strokeStyle = `rgba(${rgb},${(0.85 - i * 0.022).toFixed(3)})`;
    g.lineWidth = 1.15;
    g.beginPath();
    let pen = false;
    for (let a = a0; a <= a1; a += 0.05) {
      if (rand() < 0.018) { pen = false; continue; }      // ridge breaks (minutiae)
      const rr = base * (1 + 0.055 * Math.sin(a * k1 + ph + i * 0.18)) + Math.sin(a * 7 + i) * 0.35;
      const x = cx + Math.cos(a) * rr * 0.82 + Math.sin(a * 2) * rr * .11;
      const y = cy + Math.sin(a) * rr * 1.04;
      if (!pen) { g.moveTo(x, y); pen = true; } else g.lineTo(x, y);
    }
    g.stroke();
  }
}

/* --------------------------------------------------------------- Tracker */
// Brightest-region centroid of a 32x24 downscale at ~8fps. The tiny canvas lives only in
// memory, is never attached, never encoded, never saved, and is wiped on stop().
export function track(src, plane, bracket, { mirror = true, onLock } = {}) {
  const c = document.createElement('canvas');
  c.width = 32; c.height = 24;
  const g = c.getContext('2d', { willReadFrequently: true });
  let sx = 0.5, sy = 0.45, n = 0, locked = false, alive = !!g;
  const L = new Float32Array(32 * 24);
  const id = setInterval(() => {
    if (!alive || document.hidden) return;
    const vw = src.videoWidth || src.width, vh = src.videoHeight || src.height;
    if (!vw || !vh) return;
    let d;
    try { g.drawImage(src, 0, 0, 32, 24); d = g.getImageData(0, 0, 32, 24).data; } catch { return; }
    let max = 0, sum = 0;
    for (let i = 0, j = 0; i < L.length; i++, j += 4) {
      const v = d[j] * 0.2126 + d[j + 1] * 0.7152 + d[j + 2] * 0.0722;
      L[i] = v; sum += v; if (v > max) max = v;
    }
    const mean = sum / L.length, th = mean + (max - mean) * 0.6;
    let wx = 0, wy = 0, ws = 0;
    for (let i = 0; i < L.length; i++) {
      const w = L[i] - th;
      if (w > 0) { wx += w * ((i % 32) + 0.5); wy += w * (((i / 32) | 0) + 0.5); ws += w; }
    }
    if (ws > 0) {
      let cx = wx / ws / 32; const cy = wy / ws / 24;
      if (mirror) cx = 1 - cx;
      sx += (cx - sx) * 0.55; sy += (cy - sy) * 0.55;
    }
    const fw = plane.offsetWidth, fh = plane.offsetHeight;
    const sc = Math.max(fw / vw, fh / vh), dw = vw * sc, dh = vh * sc;
    const px = (fw - dw) / 2 + sx * dw, py = (fh - dh) / 2 + sy * dh;
    bracket.style.transform = `translate3d(${clamp(px, 52, fw - 52).toFixed(1)}px,${clamp(py, 42, fh - 54).toFixed(1)}px,0) translate(-50%,-50%)`;
    n++;
    if (!locked && n >= 5) { locked = true; scope?.banner('SUBJECT ACQUIRED'); if (onLock) onLock(); }
  }, 125);
  return {
    stop() {
      alive = false; clearInterval(id);
      if (g) g.clearRect(0, 0, 32, 24);
      L.fill(0); c.width = 0; c.height = 0;
    },
  };
}

/* --------------------------------------------------------------- SimFeed */
// ?safe=1 only: a synthetic, obviously-fake camera feed so the tracker has something to follow.
export function simFeed(canvas) {
  const g = canvas.getContext('2d');
  canvas.width = 160; canvas.height = 120;
  let t = 0, acc = 0;
  function step(now, dt) {
    acc += dt; if (acc < 66) return; acc = 0; t += 0.066;
    g.fillStyle = 'rgb(10,17,22)'; g.fillRect(0, 0, 160, 120);
    for (let i = 0; i < 220; i++) { g.fillStyle = `rgba(201,226,226,${(Math.random() * 0.08).toFixed(3)})`; g.fillRect(Math.random() * 160, Math.random() * 120, 2, 2); }
    const x = 80 + Math.sin(t * 0.9) * 34, y = 56 + Math.cos(t * 0.7) * 16;
    const rg = g.createRadialGradient(x, y, 2, x, y, 30);
    rg.addColorStop(0, 'rgba(201,226,226,.9)'); rg.addColorStop(1, 'rgba(201,226,226,0)');
    g.fillStyle = rg; g.fillRect(0, 0, 160, 120);
  }
  Ticker.add(step);
  return { stop() { Ticker.remove(step); g.clearRect(0, 0, 160, 120); } };
}

/* -------------------------------------------------------------- Spectrum */
// 48-bar symmetric 3D spectrum. Each bar sits on its own translateZ from its own value.
export function spectrum(row, n = 48) {
  row.textContent = '';
  const bars = [];
  for (let i = 0; i < n; i++) {
    const b = document.createElement('span');
    b.className = 'b';
    b.style.setProperty('--i', i);
    b.innerHTML = '<i></i><u></u>';
    row.appendChild(b);
    bars.push(b);
  }
  const half = n / 2;
  const vals = new Float32Array(n), shown = new Float32Array(n).fill(-1);
  let src = null, live = false, lvl = 0;
  const Z = () => (RM ? 0 : 150);
  function write(i, v) {
    if (Math.abs(shown[i] - v) < 0.004) return;
    shown[i] = v;
    bars[i].style.transform = `translate3d(0,0,${(v * Z()).toFixed(1)}px) scaleY(${(0.03 + v * 0.97).toFixed(3)})`;
  }
  function step() {
    if (!live || !src) return;
    const f = src();
    if (!f) return;
    const used = Math.min(f.length, 64);
    let e = 0;
    for (let k = 0; k < half; k++) {
      const lo = Math.max(1, Math.floor(Math.pow(used, k / half))), hi = Math.max(lo + 1, Math.floor(Math.pow(used, (k + 1) / half)));
      let s = 0;
      for (let j = lo; j < hi; j++) s += f[j];
      let v = s / (hi - lo) / 255;
      v = clamp(Math.pow(v, 1.25) * (1 + k / half * 0.9), 0, 1);
      const a = half - 1 - k, bI = half + k;     // mirrored around the centre
      vals[a] = Math.max(v, vals[a] * 0.86);
      vals[bI] = vals[a];
      e += vals[a];
    }
    lvl = e / half;
    for (let i = 0; i < n; i++) write(i, vals[i]);
  }
  function setAll(v) { vals.fill(v); for (let i = 0; i < n; i++) write(i, v); }
  setAll(0.05);
  return {
    feed(fn) { src = fn; if (!live) { live = true; row.classList.add('live'); for (const b of bars) b.style.willChange = 'transform'; Ticker.add(step); } },
    level() { return lvl; },
    standby() { this.halt(); setAll(0.05); },
    flat() { this.halt(); row.classList.add('flat'); setAll(0.012); },
    halt() {
      live = false; src = null; Ticker.remove(step); row.classList.remove('live');
      for (const b of bars) b.style.willChange = '';
    },
    drain() { this.halt(); row.classList.add('drain'); setAll(0.02); },
    barX(i) { const b = bars[i]; return b ? b.offsetLeft + b.offsetWidth / 2 : 0; },
  };
}

/* ------------------------------------------------------------------ Perf */
export function perfMeter(el) {
  let acc = 0;
  Ticker.add((now, dt) => {
    acc += dt; if (acc < 500) return; acc = 0;
    const s = Scene3D.stats();
    el.textContent = `FPS ${String(Ticker.fps).padStart(2, '0')} · GL DRAWS ${s.draws}/f · DPR ${s.dpr ? s.dpr.toFixed(2) : 'off'}${s.halved ? ' · HALVED' : ''}`;
  });
}

/* -------------------------------------------------------------------- QR */
// Compact QR encoder: byte mode, EC level M, versions 1-10, all 8 masks scored by penalty.
// Structure follows ISO/IEC 18004 (format/version BCH, RS over GF(256) poly 0x11D).
const ECC_M = [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26];
const BLK_M = [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5];

function rawModules(v) {
  let r = (16 * v + 128) * v + 64;
  if (v >= 2) { const na = Math.floor(v / 7) + 2; r -= (25 * na - 10) * na - 55; if (v >= 7) r -= 36; }
  return r;
}
const dataCodewords = (v) => Math.floor(rawModules(v) / 8) - ECC_M[v] * BLK_M[v];
function gfMul(x, y) { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11d); z ^= ((y >>> i) & 1) * x; } return z & 255; }
function rsDivisor(deg) {
  const r = new Array(deg).fill(0); r[deg - 1] = 1;
  let root = 1;
  for (let i = 0; i < deg; i++) {
    for (let j = 0; j < r.length; j++) { r[j] = gfMul(r[j], root); if (j + 1 < r.length) r[j] ^= r[j + 1]; }
    root = gfMul(root, 2);
  }
  return r;
}
function rsRemainder(data, div) {
  const r = div.map(() => 0);
  for (const b of data) {
    const f = b ^ r.shift(); r.push(0);
    div.forEach((c, i) => { r[i] ^= gfMul(c, f); });
  }
  return r;
}
function alignPos(v, size) {
  if (v === 1) return [];
  const na = Math.floor(v / 7) + 2;
  const step = Math.ceil((v * 4 + 4) / (na * 2 - 2)) * 2;
  const out = [6];
  for (let p = size - 7; out.length < na; p -= step) out.splice(1, 0, p);
  return out;
}
const MASKS = [
  (x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, (x) => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => (x * y) % 2 + (x * y) % 3 === 0,
  (x, y) => ((x * y) % 2 + (x * y) % 3) % 2 === 0, (x, y) => ((x + y) % 2 + (x * y) % 3) % 2 === 0,
];

export function qrEncode(text, forceMask = -1) {
  const bytes = Array.from(new TextEncoder().encode(text));
  let ver = 0;
  for (let v = 1; v <= 10; v++) {
    const bits = 4 + (v < 10 ? 8 : 16) + bytes.length * 8;
    if (bits <= dataCodewords(v) * 8) { ver = v; break; }
  }
  if (!ver) throw new Error('QR: text too long for version 10-M');
  const cap = dataCodewords(ver);
  const bb = [];
  const put = (val, n) => { for (let i = n - 1; i >= 0; i--) bb.push((val >>> i) & 1); };
  put(4, 4); put(bytes.length, ver < 10 ? 8 : 16); for (const b of bytes) put(b, 8);
  put(0, Math.min(4, cap * 8 - bb.length));
  put(0, (8 - bb.length % 8) % 8);
  for (let pad = 0xec; bb.length < cap * 8; pad ^= 0xec ^ 0x11) put(pad, 8);
  const data = [];
  for (let i = 0; i < bb.length; i += 8) { let b = 0; for (let j = 0; j < 8; j++) b = (b << 1) | bb[i + j]; data.push(b); }

  // ECC + interleave
  const nb = BLK_M[ver], eccLen = ECC_M[ver], raw = Math.floor(rawModules(ver) / 8);
  const nShort = nb - raw % nb, shortLen = Math.floor(raw / nb);
  const div = rsDivisor(eccLen), blocks = [];
  for (let i = 0, k = 0; i < nb; i++) {
    const dat = data.slice(k, k + shortLen - eccLen + (i < nShort ? 0 : 1));
    k += dat.length;
    const ecc = rsRemainder(dat, div);
    if (i < nShort) dat.push(0);
    blocks.push(dat.concat(ecc));
  }
  const cw = [];
  for (let i = 0; i < blocks[0].length; i++) blocks.forEach((b, j) => { if (i !== shortLen - eccLen || j >= nShort) cw.push(b[i]); });

  // function patterns
  const size = ver * 4 + 17;
  const M = Array.from({ length: size }, () => new Array(size).fill(false));
  const F = Array.from({ length: size }, () => new Array(size).fill(false));
  const set = (x, y, d) => { M[y][x] = d; F[y][x] = true; };
  for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  const finder = (x, y) => {
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const dist = Math.max(Math.abs(dx), Math.abs(dy)), xx = x + dx, yy = y + dy;
      if (xx >= 0 && xx < size && yy >= 0 && yy < size) set(xx, yy, dist !== 2 && dist !== 4);
    }
  };
  finder(3, 3); finder(size - 4, 3); finder(3, size - 4);
  const ap = alignPos(ver, size), na = ap.length;
  for (let i = 0; i < na; i++) for (let j = 0; j < na; j++) {
    if ((i === 0 && j === 0) || (i === 0 && j === na - 1) || (i === na - 1 && j === 0)) continue;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(ap[i] + dx, ap[j] + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  }
  const drawFormat = (mask) => {
    const d = (0 << 3) | mask;               // EC level M = 00
    let rem = d;
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    const bits = ((d << 10) | rem) ^ 0x5412;
    const bit = (i) => ((bits >>> i) & 1) !== 0;
    for (let i = 0; i <= 5; i++) set(8, i, bit(i));
    set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8));
    for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i));
    set(8, size - 8, true);
  };
  drawFormat(0);
  if (ver >= 7) {
    let rem = ver;
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    const bits = (ver << 12) | rem;
    for (let i = 0; i < 18; i++) {
      const b = ((bits >>> i) & 1) !== 0, a = size - 11 + (i % 3), c = Math.floor(i / 3);
      set(a, c, b); set(c, a, b);
    }
  }
  // codewords (zig-zag)
  let bi = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++) for (let j = 0; j < 2; j++) {
      const x = right - j, up = ((right + 1) & 2) === 0, y = up ? size - 1 - vert : vert;
      if (!F[y][x] && bi < cw.length * 8) { M[y][x] = ((cw[bi >>> 3] >>> (7 - (bi & 7))) & 1) !== 0; bi++; }
    }
  }
  const applyMask = (m) => { const fn = MASKS[m]; for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!F[y][x] && fn(x, y)) M[y][x] = !M[y][x]; };
  let best = forceMask;
  if (best < 0) {
    let min = Infinity;
    for (let m = 0; m < 8; m++) {
      applyMask(m); drawFormat(m);
      const p = penalty(M, size);
      if (p < min) { min = p; best = m; }
      applyMask(m);
    }
  }
  applyMask(best); drawFormat(best);
  return { size, version: ver, mask: best, modules: M };
}

function penalty(M, n) {
  let p = 0;
  const line = (get) => {
    for (let a = 0; a < n; a++) {
      let run = 1;
      for (let b = 1; b < n; b++) {
        if (get(a, b) === get(a, b - 1)) { run++; if (run === 5) p += 3; else if (run > 5) p++; } else run = 1;
      }
      for (let b = 0; b + 10 < n; b++) {             // finder-like 1011101 with 4 light either side
        const s = []; for (let k = 0; k < 11; k++) s.push(get(a, b + k) ? 1 : 0);
        const t = s.join('');
        if (t === '10111010000' || t === '00001011101') p += 40;
      }
    }
  };
  line((r, c) => M[r][c]);
  line((c, r) => M[r][c]);
  let dark = 0;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (M[y][x]) dark++;
    if (x < n - 1 && y < n - 1) { const c = M[y][x]; if (c === M[y][x + 1] && c === M[y + 1][x] && c === M[y + 1][x + 1]) p += 3; }
  }
  const total = n * n;
  p += Math.floor(Math.abs(dark * 20 - total * 10) / total) * 10;
  return p;
}

export function qrSVG(text, quiet = 4) {
  const q = qrEncode(text);
  const N = q.size + quiet * 2;
  let d = '';
  for (let y = 0; y < q.size; y++) for (let x = 0; x < q.size; x++) if (q.modules[y][x]) d += `M${x + quiet} ${y + quiet}h1v1h-1z`;
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${N} ${N}" shape-rendering="crispEdges" role="img" aria-label="QR code"><rect class="qr-bg" width="${N}" height="${N}"/><path class="qr-ink" d="${d}"/></svg>`, version: q.version };
}
