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
// One eased pointer value. Five depth factors. translate3d only (plus a degree of rotation on the
// scene layers, so panels sit in space). Device tilt drives it where the browser hands it over
// without asking (Android); everywhere else, pointer/touch.
// shortcut: tilt is only ever LISTENED for. DeviceOrientationEvent.requestPermission() is never
// called, so iOS shows no dialog and simply falls back to touch. This piece only asks for what it is about.
export const Parallax = (() => {
  const A = 14;                       // px of travel at factor 1.0
  let tx = 0, ty = 0, x = 0, y = 0, awake = false, enabled = true;
  let fixed = [], scene = [], gb = null, bb = null;
  function target(nx, ny) {
    if (!enabled || RM) return;
    if (Math.abs(nx - tx) < 0.006 && Math.abs(ny - ty) < 0.006) return;   // hand tremor is not input
    tx = nx; ty = ny;
    wake();
  }
  function point(cx, cy) { target(clamp((cx / innerWidth) * 2 - 1, -1, 1), clamp((cy / innerHeight) * 2 - 1, -1, 1)); }
  function apply(list) {
    for (const L of list) {
      let t = `translate3d(${(-x * A * L.f).toFixed(2)}px,${(-y * A * L.f).toFixed(2)}px,${L.z || 0}px)`;
      if (L.r) t += ` rotateX(${(y * L.r).toFixed(3)}deg) rotateY(${(-x * L.r).toFixed(3)}deg)`;
      L.el.style.transform = t;
    }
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
  addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') point(e.clientX, e.clientY); }, { passive: true });
  addEventListener('pointerdown', (e) => point(e.clientX, e.clientY), { passive: true });
  addEventListener('touchmove', (e) => { const t = e.touches[0]; if (t) point(t.clientX, t.clientY); }, { passive: true });
  addEventListener('touchend', () => { if (gb == null) target(tx * 0.4, ty * 0.4); }, { passive: true });
  addEventListener('deviceorientation', (e) => {
    if (e.gamma == null || e.beta == null) return;
    if (gb == null) { gb = e.gamma; bb = e.beta; }
    gb += (e.gamma - gb) * 0.006; bb += (e.beta - bb) * 0.006;        // slow re-centre on how it is held
    target(clamp((e.gamma - gb) / 16, -1, 1), clamp((e.beta - bb) / 16, -1, 1));
  }, { passive: true });
  return {
    setFixed(list) { fixed = [...list, { el: document.getElementById('far'), f: 0.04 }].filter((l) => l.el); apply(fixed); },
    // Scene layers sit at depth: near behind fore, each turning a little toward the viewer.
    setScene(list) {
      scene = list.filter((l) => l.el).map((l) => ({ ...l, z: l.z ?? (l.f < 1 ? -36 : 0), r: l.r ?? (l.f < 1 ? 0.9 : 1.5) }));
      apply(scene);
      if (awake) for (const L of scene) L.el.style.willChange = 'transform';
    },
    enable(on) { enabled = !!on; if (!on) { tx = ty = x = y = 0; apply(fixed); apply(scene); } },
    value() { return [x, y]; },
  };
})();

/* --------------------------------------------------------------- Scene3D */
// The one WebGL layer: a single fullscreen triangle, one draw call per frame (capped at 30/s;
// the drift is slow enough that nobody can see the difference, and a phone GPU can).
// §21.1: a city at night seen from a tower, in perspective. Every pixel traces a ray through an
// isometric heightfield of lots: podiums, towers with setback crowns, a lit face and a dark face,
// window grids that switch on and off over minutes. Streets at two weights with streetlights and
// constant-speed traffic, a river with bridges, parks, districts at different densities. Haze far,
// crisp near. The machine works on top of it: links that snap between intersections, lock and
// vanish; a stepped scan band crossing a district; a ground ring that acquires a vehicle and loses it.
// Tilt/pointer changes the viewing angle itself, so towers move against the streets (real parallax).
// Everything scales from one uniform: uDen. Nothing here is a real place.
const VERT = 'attribute vec2 aP;void main(){gl_Position=vec4(aP,0.0,1.0);}';
const FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 uRes; uniform float uTime; uniform vec2 uCam; uniform vec2 uLean;
uniform float uDen; uniform float uHush; uniform float uCol; uniform float uHeat; uniform vec3 uTint;
uniform vec4 uTgt; uniform vec4 uScan; uniform vec4 uL[6];
const float A=0.866, B=0.5, EY=0.84, HM=4.4, ZM=20.0, KP=0.5;
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*0.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float riverV(float u){return 5.0+5.0*sin(u*0.067)+2.0*sin(u*0.18+2.0);}
float setb(float i){return mod(i,12.0)<0.5?0.42:(mod(i,3.0)<0.5?0.22:0.06);}
float seg(vec2 p,vec2 a,vec2 b){vec2 pa=p-a,ba=b-a;float h=clamp(dot(pa,ba)/max(dot(ba,ba),1e-6),0.0,1.0);return length(pa-ba*h);}
// Lot c: footprint fp, and hk = (podium h, tower h, tower inset, class). class: 1 industrial,
// 2 housing, 3 commercial; -1 water/bank, -2 park, -3 open lot.
void lot(vec2 c,out vec4 fp,out vec4 hk){
  float dh=h21(floor(c/12.0)+71.0);
  vec2 co=floor(c/36.0);
  vec2 dd=c+0.5-(co+0.5)*36.0-(vec2(h21(co+3.0),h21(co+8.0))-0.5)*16.0;
  float core=step(0.3,h21(co+5.0))*exp(-dot(dd,dd)/160.0);
  float hl=h21(c), h2=h21(c+13.7);
  fp=vec4(c.x+setb(c.x),c.y+setb(c.y),c.x+1.0-setb(c.x+1.0),c.y+1.0-setb(c.y+1.0));
  hk=vec4(0.0);
  if(abs(c.y+0.5-riverV(c.x+0.5))<2.4){hk.w=-1.0;return;}
  if(dh<0.11&&core<0.3){hk.w=-2.0;return;}
  if(hl<0.05){hk.w=-3.0;return;}
  if(dh<0.27&&core<0.3){hk.x=0.07+0.13*hl;hk.w=1.0;return;}
  if(core>0.18&&h2>0.22){hk.x=0.22+0.22*h2;hk.y=min(HM-0.1,0.6+core*(0.9+3.1*hl*hl));hk.z=0.09+0.13*h2;hk.w=3.0;return;}
  hk.x=0.1+0.62*hl*hl*hl+0.16*h2+core*0.75;hk.w=2.0;
}
float box(vec2 g,vec2 D,vec2 b0,vec2 b1,float h,out float f){
  vec2 lo=(g-b1)/D, hi=(g-b0)/D;
  float zt=min(hi.x,hi.y);
  float zh=min(h,zt), zl=max(0.0,max(lo.x,lo.y));
  f=h<=zt?0.0:(hi.x<hi.y?1.0:2.0);
  return zl<=zh?zh:-1.0;
}
void main(){
  vec2 p=(gl_FragCoord.xy-0.5*uRes)/uRes.y;
  float tick=floor(uTime*12.0);
  float tear=step(0.93,h21(vec2(floor(gl_FragCoord.y/6.0),tick)))*uHush;
  p.x+=tear*0.02*(h21(vec2(tick,3.0))-0.5);
  vec2 sp=p;
  p.y*=1.0+uCol*30.0;
  float on=smoothstep(0.0,0.2,uDen)*(1.0-uCol);
  vec3 col=vec3(0.0);
  if(on>0.002){
  vec2 q=vec2(p.x*(1.0+KP*p.y),p.y+0.5*KP*p.y*p.y)*ZM;
  float pxq=ZM*(1.0+KP*p.y)/uRes.y, pg=pxq*1.05, pz=pxq/EY;
  vec2 g0=uCam+vec2(q.x/(2.0*A)+q.y/(2.0*B),-q.x/(2.0*A)+q.y/(2.0*B));
  float ex=uLean.x+p.x*0.55, ey=EY+uLean.y;
  vec2 D=vec2(ex/(2.0*A)+ey/(2.0*B),-ex/(2.0*A)+ey/(2.0*B));
  vec2 ro=g0-D*HM, rd=D*HM;
  vec2 cell=floor(ro), tD=1.0/rd, tM=(cell+1.0-ro)*tD;
  float hz=-1.0, fc=0.0, bh=0.0, kc=0.0, tw=0.0;
  vec2 b0=vec2(0.0), b1=vec2(0.0), hcell=vec2(0.0);
  vec4 fp, hk;
  for(int i=0;i<13;i++){
    lot(cell,fp,hk);
    if(hk.x>0.0){
      float f1,f2=0.0,z2=-1.0;
      float z1=box(g0,D,fp.xy,fp.zw,hk.x,f1);
      if(hk.y>0.0) z2=box(g0,D,fp.xy+hk.z,fp.zw-hk.z,hk.y,f2);
      if(max(z1,z2)>=0.0){
        hcell=cell;kc=hk.w;
        if(z2>z1){hz=z2;fc=f2;bh=hk.y;b0=fp.xy+hk.z;b1=fp.zw-hk.z;tw=1.0;}
        else{hz=z1;fc=f1;bh=hk.x;b0=fp.xy;b1=fp.zw;}
        break;
      }
    }
    if(min(tM.x,tM.y)>1.0)break;
    if(tM.x<tM.y){cell.x+=1.0;tM.x+=tD.x;}else{cell.y+=1.0;tM.y+=tD.y;}
  }
  float surf=0.0, edge=0.0, win=0.0, warm=0.0, glow=0.0, hud=0.0;
  float fog=smoothstep(-0.12,0.6,p.y);
  vec2 gp=g0;
  float scan=0.0, sfront=0.0;
  if(hz>=0.0){
    gp=g0-D*hz;
    if(fc<0.5){                                   // roof
      vec2 e2=min(gp-b0,b1-gp);
      float e=min(e2.x,e2.y);
      float fr=min(gp.x-b0.x,gp.y-b0.y);
      surf=0.022+0.05*h21(hcell+2.0)*h21(hcell+6.0)+bh*0.006;
      edge=(1.0-smoothstep(pg*0.4,pg*1.5,e))*0.3+(1.0-smoothstep(pg*0.4,pg*1.5,fr))*0.45;
      if(tw>0.5){
        float cr=abs(e-0.07);                       // setback crown
        edge+=(1.0-smoothstep(pg*0.3,pg*1.3,cr))*0.22;
        vec2 cc=(b0+b1)*0.5;                        // beacon on the tallest, slow, white, never red
        float bk=step(3.0,bh)*step(fract(uTime*0.5+h21(hcell)),0.12);
        glow+=bk*(1.0-smoothstep(pg*0.8,pg*2.6,length(gp-cc)))*1.4;
      }
    }else{
      float lit=fc<1.5?1.0:0.0;
      float al=lit>0.5?gp.y-b0.y:gp.x-b0.x;
      float wl=lit>0.5?b1.y-b0.y:b1.x-b0.x;
      surf=lit>0.5?0.074:0.026;
      surf*=0.7+0.3*clamp(hz/max(bh,0.01),0.0,1.0)+0.25*(1.0-smoothstep(0.0,0.06,hz));
      edge=(1.0-smoothstep(pg*0.4,pg*1.5,al))*(lit>0.5?0.6:0.42)
          +(1.0-smoothstep(pz*0.4,pz*1.5,bh-hz))*(lit>0.5?0.5:0.3)
          +(1.0-smoothstep(pg*0.4,pg*1.5,wl-al))*0.12;
      float FH=kc<1.5?0.15:0.095, CW=kc<1.5?0.2:0.1;
      vec2 wc=vec2(al/CW,hz/FH), wf=fract(wc), wi=floor(wc);
      float inw=step(0.26,wf.x)*step(wf.x,0.74)*step(0.3,wf.y)*step(wf.y,0.74)
               *step(0.9,wi.y)*step(CW*0.5,al)*step(CW*0.5,wl-al)*step(FH*0.6,bh-hz);
      vec2 wid=wi+hcell*vec2(7.13,3.71)+fc*17.0+tw*31.0;
      float rate=kc>2.5?0.5:(kc>1.5?0.36:0.08);
      rate*=0.75+0.5*h21(hcell+9.0);
      float slot=floor(uTime/(9.0+26.0*h21(wid+2.0))+h21(wid)*9.0);
      float flo=h21(vec2(wi.y,hcell.x*3.0+hcell.y+fc+slot*0.31));
      float isOn=step(1.0-rate,0.55*flo+0.45*h21(wid+slot*1.37));
      float wsz=CW/pg;
      win=inw*isOn*smoothstep(1.4,3.2,wsz)*(0.55+0.45*h21(wid+5.0))*(lit>0.5?1.0:0.8);
      warm=step(0.8,h21(wid+11.0))*step(kc,2.5);
    }
  }else{                                          // ground
    vec2 c0=floor(g0), f0=fract(g0);
    float bu=f0.x<0.5?c0.x:c0.x+1.0, du=min(f0.x,1.0-f0.x);
    float bv=f0.y<0.5?c0.y:c0.y+1.0, dv=min(f0.y,1.0-f0.y);
    float su=setb(bu), sv=setb(bv);
    float onU=step(du,su)*step(0.1,su), onV=step(dv,sv)*step(0.1,sv);
    float artU=onU*step(0.3,su), artV=onV*step(0.3,sv);
    float rdd=abs(g0.y-riverV(g0.x));
    float water=1.0-smoothstep(1.9-pg,1.9+pg,rdd);
    float art=max(artU,artV);
    float street=max(onU,onV)*(1.0-water*(1.0-art));
    lot(c0,fp,hk);
    surf=0.011;
    if(hk.w<-1.5&&hk.w>-2.5){                     // park: tree canopy, dark and dotted
      vec2 tc=g0/0.21, tf=fract(tc)-0.5, ti=floor(tc);
      vec2 jo=(vec2(h21(ti),h21(ti+4.0))-0.5)*0.5;
      surf=0.016+0.03*(1.0-smoothstep(0.18,0.34,length(tf-jo)))*step(0.25,h21(ti+7.0));
    }
    if(hk.w<-2.5) surf=0.02+0.025*step(0.9,fract(g0.x*7.0))*step(0.2,fract(g0.y*2.0));   // open lot
    float curb=max(onU*(1.0-smoothstep(pg*0.3,pg*1.3,abs(du-su))),onV*(1.0-smoothstep(pg*0.3,pg*1.3,abs(dv-sv))));
    float cl=max(artU*(1.0-smoothstep(pg*0.2,pg*1.1,abs(du-0.035))),artV*(1.0-smoothstep(pg*0.2,pg*1.1,abs(dv-0.035))));
    surf+=street*(0.055+art*0.07);
    edge+=curb*0.16+cl*0.18*(0.5+0.5*step(0.5,fract((onU>0.5?g0.y:g0.x)*3.0)));
    // streetlights along the kerb
    float ls=onU>0.5?g0.y:g0.x, ld=onU>0.5?abs(du-su*0.8):abs(dv-sv*0.8);
    float lp=length(vec2((fract(ls/0.55)-0.5)*0.55,ld));
    glow+=street*(1.0-smoothstep(pg*0.6,pg*1.8,lp))*(0.35+art*0.4);
    glow+=street*(1.0-smoothstep(0.0,0.16,lp))*0.06;
    // traffic: constant speed, no easing, dim; heavier on the arterials
    float o=onU>0.5?g0.x-bu:g0.y-bv, sb=onU>0.5?su:sv, alg=onU>0.5?g0.y:g0.x;
    float dir=sign(o), lane=abs(abs(o)-sb*0.5);
    float pr=art>0.5?2.0:4.6, sh=h21(vec2(onU>0.5?bu:bv,onU>0.5?3.0:9.0)+dir);
    float pc=fract((alg-dir*uTime*(art>0.5?0.95:0.6))/pr+sh)*pr;
    float car=street*(1.0-smoothstep(0.03,0.05,lane))*step(pc,0.17)*step(0.15,sh+art);
    glow+=car*(0.45+0.9*step(0.12,pc));
    // the target, on the ground: a vehicle and the ring that acquires it
    vec2 tg=uTgt.xy-g0;
    float tdist=length(tg);
    if(uTgt.z>0.5){
      glow+=(1.0-smoothstep(0.03,0.06,tdist))*1.6;
      float rr=uTgt.w;
      hud+=(1.0-smoothstep(pg*0.4,pg*1.5,abs(tdist-rr)))*0.9;
      hud+=step(1.5,uTgt.z)*(1.0-smoothstep(pg*0.4,pg*1.5,abs(tdist-rr*2.2)))*step(0.5,fract(atan(tg.y,tg.x)*3.8))*0.5;
    }
    // water: near black, bank lines, glints, the bridges carry the arterials
    float bank=(1.0-smoothstep(pg*0.3,pg*1.4,abs(rdd-1.9)))*(1.0-art);
    float gl=step(0.985,h21(floor(vec2(g0.x*2.6-g0.y*0.6,g0.y*11.0))+floor(uTime*1.3)));
    surf=mix(surf,0.006+gl*0.12,water*(1.0-street));
    edge+=bank*0.22;
  }
  // scan band: a stepped front crossing one district; edges, floors and lot lines light up inside it
  float sline=0.0;
  if(uScan.y>0.5){
    float x=gp.x;
    scan=step(uScan.x-1.6,x)*step(x,uScan.x)*step(abs(gp.y-uScan.z),uScan.w);
    sfront=scan*(1.0-smoothstep(pg*0.4,pg*1.6,uScan.x-x));
    if(hz>=0.0&&fc>0.5){float fh=fract(hz/0.19);sline=1.0-smoothstep(pz*0.3,pz*1.3,min(fh,1.0-fh)*0.19);}
    else{vec2 lf=fract(gp);sline=1.0-smoothstep(pg*0.3,pg*1.3,min(min(lf.x,1.0-lf.x),min(lf.y,1.0-lf.y)));}
  }
  // haze far, crisp near
  float det=1.0-fog*0.6;
  vec3 steel=vec3(0.5,0.74,0.86);
  vec3 wcol=mix(mix(uTint,vec3(1.0),0.72),vec3(1.0,0.74,0.42),warm);
  col=steel*surf*(1.0-fog*0.35)
     +mix(steel,uTint,0.4)*edge*0.58*det
     +wcol*win*0.62*det
     +mix(vec3(0.9,0.96,1.0),uTint,0.25)*glow*0.5*det
     +uTint*(hud*0.7+scan*(edge*0.9+sline*0.3+0.02)+sfront*0.6);
  col=mix(col,vec3(0.016,0.027,0.036)+uTint*0.01,fog*0.5);
  col*=mix(0.7,1.12,clamp(uDen,0.0,1.0))*(1.0-uHush*0.4)*(1.0+0.15*clamp(uDen-1.0,0.0,0.25)*4.0)*on;
  }
  // network links: drawn in screen space, routed along the street axes, then a lock, then gone
  float lk=0.0;
  float px1=1.0/uRes.y;
  for(int k=0;k<3;k++){
    vec4 L0=uL[k*2], L1=uL[k*2+1];
    float f=L1.z;
    if(f<0.0) continue;
    vec2 a=L0.xy, c=L0.zw, b=L1.xy;
    float l1=length(c-a), l2=length(b-c);
    float R=(l1+l2)*min(1.0,floor(f/0.12*3.0+1.0)/3.0);
    float d=seg(sp,a,a+(c-a)*clamp(R/max(l1,1e-4),0.0,1.0));
    if(R>l1) d=min(d,seg(sp,c,c+(b-c)*clamp((R-l1)/max(l2,1e-4),0.0,1.0)));
    float vis=step(f,0.8);
    lk+=(1.0-smoothstep(px1*0.4,px1*1.4,d))*vis*0.55;
    float pt=fract((f-0.12)/0.34)*(l1+l2);
    vec2 pk=pt<l1?a+(c-a)*pt/max(l1,1e-4):c+(b-c)*(pt-l1)/max(l2,1e-4);
    vec2 dk=abs(sp-pk);
    lk+=step(0.12,f)*step(f,0.62)*step(max(dk.x,dk.y),px1*1.6)*1.2;
    vec2 da=abs(sp-a), db=abs(sp-b);
    lk+=vis*step(max(da.x,da.y),px1*2.0)*0.9;
    float m=max(db.x,db.y), s=px1*7.0;
    float bl=step(0.6,f)*vis*step(0.5,fract((f-0.6)*10.0+0.5));
    lk+=bl*(1.0-smoothstep(px1*0.3,px1*1.3,abs(m-s)))*step(s*0.45,min(db.x,db.y))*1.1;
    lk+=step(0.62,f)*vis*step(m,px1*2.2)*1.0;
  }
  col+=uTint*lk*(0.55+0.45*on)*smoothstep(0.0,0.2,uDen)*(1.0-uHush*0.5)*(1.0-uCol);
  float line=exp(-abs(sp.y)*160.0)*smoothstep(0.95,0.1,abs(sp.x));
  col+=uTint*line*0.38*uCol;
  col*=smoothstep(1.25,0.3,length(sp*vec2(1.25,1.0)));
  col=min(col,vec3(0.85));
  gl_FragColor=vec4(col,max(col.r,max(col.g,col.b)));
}`;

// The same projection on the CPU, so the DOM reticle and the links land exactly where the shader
// draws. Ground (u,v) at street level -> canvas p-space (y up, units of canvas height).
const CITY = { A: 0.866, B: 0.5, ZM: 20, KP: 0.5 };
function cityP(cam, gu, gv, col = 0) {
  const du = gu - cam[0], dv = gv - cam[1];
  const qx = CITY.A * (du - dv) / CITY.ZM, qy = CITY.B * (du + dv) / CITY.ZM;
  const py = (-1 + Math.sqrt(Math.max(0, 1 + 2 * CITY.KP * qy))) / CITY.KP;
  return [qx / (1 + CITY.KP * py), py / (1 + col * 30)];
}
function cityG(cam, px, py) {                    // inverse: p-space -> ground at street level
  const qx = px * (1 + CITY.KP * py) * CITY.ZM, qy = (py + 0.5 * CITY.KP * py * py) * CITY.ZM;
  return [cam[0] + qx / (2 * CITY.A) + qy / (2 * CITY.B), cam[1] - qx / (2 * CITY.A) + qy / (2 * CITY.B)];
}

export const Scene3D = (() => {
  let gl = null, canvas = null, ok = false, U = {}, scale = 1, halved = false, paused = false;
  let avg = 16.7, slowFor = 0, warm = 0, drawsLast = 0, lastDraw = 0, blank = false;
  const cam = [3.5, -6.5], ce = [3.5, -6.5];      // cam drifts; ce = cam + the parallax offset actually drawn
  const cur = { den: 0, hush: 0, col: 0, heat: 0, tint: [0.22, 0.94, 1] };
  const tgt = { den: 0, hush: 0, col: 0, heat: 0, tint: [0.22, 0.94, 1] };
  let onLow = null;
  const dpr = () => Math.min(window.devicePixelRatio || 1, 1.5) * scale;
  // The surveillance director: three link slots, one target, one scan band. Times in ms.
  const links = [0, 1, 2].map((i) => ({ t0: 0, dur: 1, next: 600 + i * 1300, a: [0, 0], b: [0, 0] }));
  const T = { t0: -1e9, g: [0, 0], dir: [0, 0], period: 12000, id: '0000', left: false };
  const S = { t0: -1e9, u0: 0, vc: 0 };
  const LU = new Float32Array(24);
  const snap3 = (n) => Math.round(n / 3) * 3;
  function startTarget(now) {
    const top = Math.random() < 0.6;
    const aspect = (canvas.clientWidth || innerWidth) / (canvas.clientHeight || innerHeight);
    const px = rnd(-0.5, 0.5) * aspect * 0.7, py = top ? rnd(0.18, 0.34) : rnd(-0.36, -0.22);
    const g = cityG(ce, px, py);
    const alongV = Math.random() < 0.5, d = Math.random() < 0.5 ? 1 : -1;
    const lane = 0.075 * d;
    T.g = alongV ? [snap3(g[0]) + lane, g[1]] : [g[0], snap3(g[1]) + lane];
    T.dir = alongV ? [0, d] : [d, 0];
    T.t0 = now;
    T.period = rnd(10500, 14000) * (1 - cur.heat * 0.3);
    T.id = hash(`${now | 0}`).toString(16).toUpperCase().slice(0, 4);
  }
  function direct(now) {
    // links
    const active = cur.den < 0.3 ? 1 : cur.den < 0.8 ? 2 : 3;
    for (let i = 0; i < 3; i++) {
      const L = links[i];
      let f = -1;
      if (i < active && now >= L.next && now > L.t0 + L.dur) {
        const ax = snap3(ce[0] + rnd(-7, 7)), ay = snap3(ce[1] + rnd(-7, 7));
        let bx = snap3(ce[0] + rnd(-7, 7)), by = snap3(ce[1] + rnd(-7, 7));
        if (bx === ax) bx += 6; if (by === ay) by -= 6;
        L.a = [ax, ay]; L.b = [bx, by]; L.t0 = now; L.dur = rnd(2600, 3600);
        L.next = now + L.dur + rnd(400, 2200) * (1.3 - cur.heat * 0.5);
      }
      if (now >= L.t0 && now <= L.t0 + L.dur) f = (now - L.t0) / L.dur;
      const a = cityP(ce, L.a[0], L.a[1], cur.col), c = cityP(ce, L.a[0], L.b[1], cur.col), b = cityP(ce, L.b[0], L.b[1], cur.col);
      LU.set([a[0], a[1], c[0], c[1], b[0], b[1], f, 0], i * 8);
    }
    // target: idle -> acquire in three hard steps -> locked -> lost (blinks where it was) -> idle
    let el = now - T.t0;
    if (el > T.period) { startTarget(now); el = 0; }
    const speed = 0.5;
    const g = [T.g[0] + T.dir[0] * speed * el / 1000, T.g[1] + T.dir[1] * speed * el / 1000];
    let state = 0, ring = 0, wsz = 0, word = '';
    if (el > 1600 && el < 2600) { const s = Math.min(2, Math.floor((el - 1600) / 330)); state = 1; ring = [1.3, 0.85, 0.5][s]; wsz = [44, 32, 22][s]; word = 'ACQUIRING'; }
    else if (el >= 2600 && el < 6600) { state = 2; ring = 0.36; wsz = 18; word = 'LOCKED'; }
    else if (el >= 6600 && el < 7600) { state = Math.floor((el - 6600) / 300) % 2 ? 0 : 3; ring = 0.36; wsz = 18; word = 'LOST'; }
    if (state === 3) { const lt = 6600 / 1000 * speed; g[0] = T.g[0] + T.dir[0] * lt; g[1] = T.g[1] + T.dir[1] * lt; }
    gl.uniform4f(U.uTgt, g[0], g[1], state === 3 ? 1 : state, ring);
    const tp = cityP(ce, g[0], g[1], cur.col);
    const cw = canvas.clientWidth || innerWidth, ch = canvas.clientHeight || innerHeight;
    const on = (state || (el >= 6600 && el < 7600)) && cur.col < 0.05 && cur.den > 0.05;
    Watcher.follow(on ? { x: cw / 2 + tp[0] * ch - 2, y: ch / 2 - tp[1] * ch - 2, state: el >= 6600 ? (state ? 'lost' : 'lost off') : state === 2 ? 'lock' : 'acq', size: wsz, label: `VEH ${T.id} · ${word}` } : null);
    // scan band: every ~12s, a stepped front crosses one district along the avenues
    let se = now - S.t0;
    if (se > 12500) { S.t0 = now; se = 0; S.u0 = ce[0] - 9; S.vc = ce[1] + rnd(-4, 4); }
    const sOn = se < 5400 && cur.den > 0.25;
    gl.uniform4f(U.uScan, S.u0 + Math.floor(se / 160) * 0.36, sOn ? 1 : 0, S.vc, 4.5);
  }
  function resize() {
    if (!ok) return;
    const w = Math.max(1, Math.round(innerWidth * dpr())), h = Math.max(1, Math.round(innerHeight * dpr()));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h);
    lastDraw = 0;
  }
  function fail() {
    ok = false; Ticker.remove(frame);
    Watcher.follow(null);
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
    // the drift: forward over the city at constant speed, slower while a line is being read
    const v = (0.1 + Math.min(cur.den, 1.25) * 0.42) * (1 - cur.hush * 0.5) * dt / 1000;
    cam[0] += v * 0.62; cam[1] += v * 0.38;
    if (cam[0] > 4000) { cam[0] -= 3600; cam[1] -= 3600 * 0.38 / 0.62; }
    if (now - lastDraw < 31) return;                // 30 draws a second is plenty for a slow city
    lastDraw = now;
    if (cur.den < 0.004 && tgt.den < 0.004) {       // nothing to show: clear once, then rest
      if (!blank) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); blank = true; Watcher.follow(null); }
      drawsLast = 0;
      return;
    }
    blank = false;
    const t = (now / 1000) % 900;
    const [px, py] = Parallax.value();
    gl.uniform2f(U.uRes, canvas.width, canvas.height);
    gl.uniform1f(U.uTime, t);
    ce[0] = cam[0] + px * 0.5; ce[1] = cam[1] - px * 0.5;
    gl.uniform2f(U.uCam, ce[0], ce[1]);
    gl.uniform2f(U.uLean, px * 0.24 + Math.sin(t * 0.07) * 0.04, py * 0.07 + Math.cos(t * 0.053) * 0.02);
    gl.uniform1f(U.uDen, cur.den);
    gl.uniform1f(U.uHush, cur.hush);
    gl.uniform1f(U.uCol, cur.col);
    gl.uniform1f(U.uHeat, cur.heat);
    gl.uniform3f(U.uTint, cur.tint[0], cur.tint[1], cur.tint[2]);
    direct(now);
    gl.uniform4fv(U.uL, LU);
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
      for (const n of ['uRes', 'uTime', 'uCam', 'uLean', 'uDen', 'uHush', 'uCol', 'uHeat', 'uTint', 'uTgt', 'uScan']) U[n] = gl.getUniformLocation(prog, n);
      U.uL = gl.getUniformLocation(prog, 'uL[0]') || gl.getUniformLocation(prog, 'uL');
    } catch { fail(); return false; }
    c.addEventListener('webglcontextlost', (e) => { e.preventDefault(); fail(); }, false);
    ok = true;
    resize();
    addEventListener('resize', resize, { passive: true });
    document.addEventListener('visibilitychange', () => { paused = document.hidden; warm = 0; slowFor = 0; avg = 16.7; lastDraw = 0; });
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
      lastDraw = 0;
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
    const live = 0.08 + den * 0.42, churn = 0.04 + den * 0.3;   // sparse: the city is the picture now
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
// strip. The tiles only ever show GENERATED static over wireframe geometry — a corridor, a lobby,
// a car park — and now and then a wireframe figure with a box around it. No camera, no person,
// no scene. 12fps, tiny 2D canvases, one Ticker subscriber. Decorative DOM on <body>.
export const Ambient = (() => {
  let el = null, on = false, acc = 0, secAcc = 0, t0 = 0, resolveAt = 0, frameN = 0;
  const tiles = [], TW = 64, TH = 40;
  const ROOMS = ['CORR', 'LOBBY', 'P2', 'STAIR'];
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
      tiles.push({ g, f, cap, img: g ? g.createImageData(TW, TH) : null, id: i + 1, res: 0, kind: i % 3, walk: Math.random() });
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
    for (const t of tiles) { draw(t, false); label(t, 0); }
  }
  function noise(t, amp) {
    const d = new Uint32Array(t.img.data.buffer), roll = (frameN * 3) % TH;
    for (let y = 0, i = 0; y < TH; y++) {
      const band = Math.abs(y - roll) < 2 ? 1.8 : (y & 1 ? 0.8 : 1);
      for (let x = 0; x < TW; x++, i++) {
        const v = Math.min(255, Math.random() * amp * band * 255) | 0;
        d[i] = 0xff000000 | (((v * 0.92) | 0) << 16) | (((v * 0.88) | 0) << 8) | ((v * 0.6) | 0);  // ABGR: cold grey-cyan
      }
    }
    t.g.putImageData(t.img, 0, 0);
  }
  // Wireframe rooms. Generated geometry, never footage.
  function room(g, kind, a) {
    g.strokeStyle = `rgba(56,240,255,${a})`;
    g.lineWidth = 1;
    g.beginPath();
    if (kind === 0) {                             // corridor to a vanishing point
      for (const [x, y] of [[0, 0], [64, 0], [0, 40], [64, 40]]) { g.moveTo(x, y); g.lineTo(x < 32 ? 24 : 40, y < 20 ? 14 : 27); }
      g.rect(24.5, 14.5, 15, 12);
      for (let i = 1; i < 4; i++) { const k = i / 4; g.moveTo(24 * k, 40 - 13 * k); g.lineTo(64 - 24 * k, 40 - 13 * k); }
    } else if (kind === 1) {                      // lobby: doors and a desk
      g.moveTo(0, 30.5); g.lineTo(64, 30.5);
      g.rect(6.5, 10.5, 10, 20); g.rect(47.5, 10.5, 10, 20); g.rect(24.5, 24.5, 16, 6);
    } else {                                      // car park: pillars and bays
      g.moveTo(0, 33.5); g.lineTo(64, 28.5);
      for (let i = 0; i < 4; i++) { const x = 6 + i * 17; g.rect(x + 0.5, 6.5, 3, 25 - i); g.moveTo(x - 4, 36); g.lineTo(x + 6, 30); }
    }
    g.stroke();
  }
  function figure(t) {
    const g = t.g, x = 12 + ((t.walk * 40) | 0), y = 12;
    g.strokeStyle = 'rgba(201,226,226,.95)';
    g.beginPath();
    g.moveTo(x + 3.5, y); g.arc(x, y, 3.5, 0, Math.PI * 2);
    g.moveTo(x - 7, y + 20); g.quadraticCurveTo(x - 6, y + 6, x, y + 6); g.quadraticCurveTo(x + 6, y + 6, x + 7, y + 20);
    g.stroke();
    g.strokeStyle = 'rgba(56,240,255,1)';
    const L = 3, x0 = x - 9.5, y0 = y - 6.5, x1 = x + 9.5, y1 = y + 21.5;
    g.beginPath();
    for (const [cx, cy, sx, sy] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]]) { g.moveTo(cx + sx * L, cy); g.lineTo(cx, cy); g.lineTo(cx, cy + sy * L); }
    g.stroke();
  }
  function draw(t, resolving) {
    if (!t.img) return;
    noise(t, resolving ? 0.14 : 0.42);
    room(t.g, t.kind, resolving ? 0.85 : 0.32);
    if (resolving) { t.walk = (t.walk + 0.02) % 1; figure(t); }
  }
  function label(t, ms) {
    const sec = Math.floor(ms / 1000);
    t.cap.textContent = `C${t.id} ${ROOMS[t.kind]} ${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
  }
  function step(now, dt) {
    acc += dt; secAcc += dt;
    if (acc < 83) return;
    acc = 0; frameN++;
    if (now > resolveAt) {
      const t = tiles[Math.random() * tiles.length | 0];
      if (t) { t.res = now + rnd(1400, 2200); t.f.classList.add('res'); }
      resolveAt = now + rnd(5000, 9000);
    }
    for (const t of tiles) {
      const r = t.res > now;
      if (!r && t.f.classList.contains('res')) t.f.classList.remove('res');
      draw(t, r);
    }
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
// §21.1: the machine looking back. A reticle that follows the vehicle the city shader is
// tracking — acquire in three hard steps, lock with two full-frame hairlines, lose it and blink
// where it was. Scene3D drives it with the exact screen point it drew, at the draw rate.
// Transform only, no easing, no red. It names vehicles and nodes, never the viewer.
export const Watcher = (() => {
  let el = null, ret = null, tag = null, on = false, shown = false, lastLabel = '', lastState = '';
  function build() {
    el = document.createElement('div');
    el.id = 'watch';
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = '<i class="w-h"></i><i class="w-v"></i><div class="w-ret"><b></b><span></span></div>';
    document.body.append(el);
    ret = el.querySelector('.w-ret'); tag = el.querySelector('span');
  }
  function hide() {
    if (!el || !shown) return;
    shown = false; lastState = '';
    el.removeAttribute('data-state');
    el.style.willChange = '';
  }
  return {
    sync() {
      const want = DEN > 0.05 && !RM;
      on = want;
      if (want && !el) build();
      if (el) el.hidden = !want;
      if (!want) hide();
    },
    follow(t) {
      if (!el || !on || !t) { hide(); return; }
      if (!shown) { shown = true; el.style.willChange = 'transform'; }
      const x = Math.round(t.x), y = Math.round(t.y);
      el.style.setProperty('--wx', `${x}px`);
      el.style.setProperty('--wy', `${y}px`);
      el.style.setProperty('--ws', `${t.size}px`);
      if (t.state !== lastState) { lastState = t.state; el.dataset.state = t.state; }
      el.classList.toggle('w-l', x > innerWidth * 0.55);          // label always points inward
      if (t.label !== lastLabel) { lastLabel = t.label; tag.textContent = t.label; }
    },
  };
})();

/* ------------------------------------------------------------ Button tilt */
// ALLOW / REFUSE turn a degree or two toward the pointer, and stop dead. No spring, no easing.
// Custom properties only; the CSS owns the transform (and flattens it under reduced motion).
(() => {
  const set = (b, e) => {
    const r = b.getBoundingClientRect();
    const nx = clamp((e.clientX - r.left) / r.width * 2 - 1, -1, 1), ny = clamp((e.clientY - r.top) / r.height * 2 - 1, -1, 1);
    b.style.setProperty('--tx', `${(nx * 2.2).toFixed(2)}deg`);
    b.style.setProperty('--ty', `${(-ny * 3).toFixed(2)}deg`);
  };
  const clear = (b) => { b.style.removeProperty('--tx'); b.style.removeProperty('--ty'); };
  addEventListener('pointermove', (e) => { if (RM) return; const b = e.target.closest?.('#choices .btn'); if (b) set(b, e); }, { passive: true });
  addEventListener('pointerdown', (e) => { if (RM) return; const b = e.target.closest?.('#choices .btn'); if (b) set(b, e); }, { passive: true });
  addEventListener('pointerout', (e) => { const b = e.target.closest?.('#choices .btn'); if (b && !b.contains(e.relatedTarget)) clear(b); }, { passive: true });
  addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') { const b = e.target.closest?.('#choices .btn'); if (b) clear(b); } }, { passive: true });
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
  const Z = () => (RM ? 0 : 190);
  // The louder a bar, the nearer it comes and the brighter it is: depth you can read.
  function write(i, v) {
    if (Math.abs(shown[i] - v) < 0.004) return;
    shown[i] = v;
    bars[i].style.transform = `translate3d(0,0,${(v * Z()).toFixed(1)}px) scaleY(${(0.03 + v * 0.97).toFixed(3)})`;
    bars[i].style.opacity = (0.42 + v * 0.58).toFixed(2);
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
