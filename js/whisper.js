// whisper.js — the phone whispers one short line. Only on-device voices (localService) are used,
// because some cloud voices send the text to a server. Nothing leaves the device.

const synth = () => (typeof speechSynthesis !== 'undefined' ? speechSynthesis : null);

// Call synchronously inside a tap: iOS Safari allows speech only after one use inside a gesture.
export function prime() {
  try {
    const s = synth();
    if (!s || typeof SpeechSynthesisUtterance === 'undefined') return;
    const u = new SpeechSynthesisUtterance(' ');
    u.volume = 0;
    s.speak(u);
  } catch (e) { /* silent */ }
}

export function stopWhisper() {
  try { synth()?.cancel(); } catch (e) { /* silent */ }
}

// getVoices() can be empty at first; wait for voiceschanged, at most ~1200 ms.
function voices(s) {
  const now = s.getVoices();
  if (now.length) return Promise.resolve(now);
  return new Promise((resolve) => {
    const done = () => { s.removeEventListener?.('voiceschanged', done); clearTimeout(t); resolve(s.getVoices()); };
    const t = setTimeout(done, 1200);
    s.addEventListener?.('voiceschanged', done);
  });
}

function pick(list) {
  const local = list.filter((v) => v.localService === true);
  const en = local.filter((v) => /^en/i.test(v.lang || ''));
  return en.find((v) => /whisper/i.test(v.name)) || en[0] || local[0] || null;
}

export async function whisper(text, { rate = 0.72, pitch = 0.15, volume = 0.9, timeoutMs = 6000 } = {}) {
  try {
    const s = synth();
    if (!s || typeof SpeechSynthesisUtterance === 'undefined') return false;
    const voice = pick(await voices(s));
    if (!voice) return false;
    s.cancel();
    return await new Promise((resolve) => {
      const u = new SpeechSynthesisUtterance(String(text));
      u.voice = voice;
      u.lang = voice.lang;
      Object.assign(u, { rate, pitch, volume });
      let t = 0;
      const end = (ok) => { clearTimeout(t); resolve(ok); };
      u.onend = () => end(true);
      u.onerror = () => end(false);
      t = setTimeout(() => { stopWhisper(); end(false); }, timeoutMs);
      s.speak(u);
    });
  } catch (e) {
    return false;
  }
}
