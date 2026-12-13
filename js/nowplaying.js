// nowplaying.js — if the viewer locks an iPhone mid-film, the real lock screen shows a Now Playing
// card as if the phone were listening. The card is fiction: a near-silent looped clip generated
// here, in memory, plus mediaSession metadata. Nothing is recorded, nothing leaves the device.
// iPhone only; everywhere else every export does nothing. No AudioContext: the film's own audio
// is left alone.

const UA = navigator.userAgent || '';
const IOS = /\b(?:iPhone|iPad|iPod)\b/i.test(UA) || (/Macintosh/i.test(UA) && navigator.maxTouchPoints > 1);
const ACTIONS = ['play', 'pause', 'stop', 'seekbackward', 'seekforward', 'previoustrack', 'nexttrack'];

let audio = null, url = '', active = false;

// 16-bit PCM mono WAV, about 2 s of noise near -60 dBFS (not digital silence: some iOS versions
// drop the card for that).
function wavBytes() {
  const rate = 8000, n = rate * 2, size = 44 + n * 2;
  const buf = new ArrayBuffer(size), v = new DataView(buf);
  const str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, size - 8, true); str(8, 'WAVE');
  str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  str(36, 'data'); v.setUint32(40, n * 2, true);
  const amp = 32767 * 0.001;             // -60 dBFS peak
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.round((Math.random() * 2 - 1) * amp), true);
  return buf;
}

function resume() {
  try {
    if (audio && audio.paused) {
      const p = audio.play();
      if (p && p.catch) p.catch(() => {});
    }
  } catch (e) { /* ignore */ }
}

// Call synchronously inside the viewer's first tap.
export function prime() {
  try {
    if (!IOS || active) return;
    audio = document.createElement('audio');
    audio.loop = true;
    audio.playsInline = true;
    audio.setAttribute('playsinline', '');
    audio.preload = 'auto';
    audio.volume = 1;
    audio.setAttribute('aria-hidden', 'true');
    audio.style.cssText = 'position:fixed;left:-99px;top:0;width:1px;height:1px;opacity:0;pointer-events:none';
    url = URL.createObjectURL(new Blob([wavBytes()], { type: 'audio/wav' }));
    audio.src = url;
    document.body.append(audio);
    active = true;
    resume();
  } catch (e) { /* ignore */ }
}

export function setCard({ title, artist = 'MOTH', album = 'THE FOOTPRINT' } = {}) {
  try {
    if (!IOS || !active) return;
    const ms = navigator.mediaSession;
    if (!ms) return;
    ms.metadata = new MediaMetadata({
      title, artist, album,
      artwork: [{ src: new URL('icon.svg', document.baseURI).href, sizes: '512x512', type: 'image/svg+xml' }],
    });
    ms.playbackState = 'playing';
    const keep = () => { try { ms.playbackState = 'playing'; } catch (e) { /* ignore */ } resume(); };
    for (const a of ACTIONS) {
      try { ms.setActionHandler(a, keep); } catch (e) { /* unsupported action */ }
    }
    resume();
  } catch (e) { /* ignore */ }
}

// The film is over: give the lock screen back.
export function clear() {
  try {
    if (audio) {
      try { audio.pause(); } catch (e) { /* ignore */ }
      try { audio.removeAttribute('src'); audio.load(); } catch (e) { /* ignore */ }
      try { audio.remove(); } catch (e) { /* ignore */ }
    }
    if (url) { try { URL.revokeObjectURL(url); } catch (e) { /* ignore */ } }
    audio = null; url = ''; active = false;
    const ms = navigator.mediaSession;
    if (!ms) return;
    try { ms.metadata = null; } catch (e) { /* ignore */ }
    try { ms.playbackState = 'none'; } catch (e) { /* ignore */ }
    for (const a of ACTIONS) {
      try { ms.setActionHandler(a, null); } catch (e) { /* ignore */ }
    }
  } catch (e) { /* ignore */ }
}

export const isActive = () => active;
