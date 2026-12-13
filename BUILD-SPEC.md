# BUILD SPEC — "THE FOOTPRINT"

A phone-first, self-playing web pitch about smartphone app permissions.
Opened by QR code. Dark, cyberpunk, ominous — but the narrator is on the user's side.

**Working dir:** `C:\Users\icg50\pitch`
**Runtime:** static files only. No build step. No npm installs. No external network requests (no CDNs, no fonts, no analytics, no telemetry).
**Target:** phones, portrait. Also must be usable on desktop (presenter mode).
**Length:** ~1:40 total. Short cut only.

---

## 0. NON-NEGOTIABLES (read before writing code)

1. **Nothing leaves the device.** No `fetch`, `XHR`, `WebSocket`, `sendBeacon`, no `localStorage`/`sessionStorage`/IndexedDB for user data (session-only in-memory state is fine), no third-party anything.
2. **Nothing is recorded.** Camera/mic streams must be `getTracks().forEach(t => t.stop())`-ed the moment the scene using them ends, and on every exit path (`visibilitychange`, pagehide, error, user skip). Never create a `MediaRecorder`. Never draw captured video to a persistent canvas that is saved. No `toDataURL`.
3. **No fabricated transcripts.** The mic scene shows live volume + abstract keyword flags. It must NEVER display invented words as if heard.
4. **Denial is the designed win.** Refusing must be the calmer, cleaner, better-feeling path visually and audibly.
5. **The reveal is mandatory.** The final scene always states it was a simulation and nothing was recorded. Even when skipped.
6. **No internals leak.** No jump-scare audio spikes above a reasonable level, no flashing faster than ~3Hz, respect `prefers-reduced-motion`.
7. **No trademarks.** Do not use CTOS, DedSec, Blume, or Watch Dogs. The character is original: **MOTH**.

---

## 1. FILES AND OWNERSHIP (strict — do not touch files you do not own)

| File | Owner | Notes |
|---|---|---|
| `index.html` | **OPUS** | Markup shell + module script tags |
| `css/style.css` | **OPUS** | Entire visual system |
| `js/fx.js` | **OPUS** | Canvas rain, glitch, fingerprint viz, face-bracket tracker |
| `js/engine.js` | **OPUS** | Scene machine, permission flow, branching, HUD, toasts |
| `js/scenes.js` | **OPUS** | The script data + scene definitions |
| `js/audio.js` | **SONNET** | Pure WebAudio module. No DOM. |

There is no `js/voice.js`. Speech was removed from this project entirely — the narration is on-screen text.
| `README.md`, `.gitignore`, `audio/moth/README.md`, `serve.mjs` | **HAIKU** | Docs + dev server |

`js/audio.js` may not exist yet when OPUS starts. **Code against the API contract in §6 and do not implement your own audio engine.** There is no speech anywhere in this project. The main session integrates.

---

## 2. THE FILM — scene timeline

Total ~1:40. Time is target, not a hard clock: each scene advances once its text cue has been on screen for its full read time (§4: `max(2200ms, chars × 55ms)`), with the listed minimum. Nothing is ever waiting on audio.

```
 0:00  BOOT            tap-to-sync gate (unlocks audio + gestures)
 0:10  COLD OPEN       device fingerprint builds itself
 0:26  THE TARGET      anonymous app permission manifest
 0:40  ASK 1 LOCATION  decision
 0:58  ASK 2 CAMERA    decision + live feed
 1:16  ASK 3 MIC       decision + live waveform (climax)
 1:32  RECEIPT         footprint meter, contacts line
 1:38  REVEAL          "nothing left this device" + fix checklist
```

### Scene detail

**BOOT** — Black. Faint CRT hum, slow scanline roll. Centred, monospace, wide-tracked:
`[ ESTABLISHING UPLINK ]` then `TAP ANYWHERE TO SYNC` with a slow blinking cursor.
The whole viewport is the tap target. One tap → the takeover calls below, then `Audio.init()`, then advance. Sound cannot start before this; that is expected browser behaviour and the copy should treat the tap as part of the fiction ("handshake").
Show tiny corner text: `NO PERMISSIONS REQUESTED` — true, and it sets up the cold open.

**COLD OPEN** — No permission has been requested. A HUD panel assembles field by field, each typing in with a `tick`:
`SCREEN 390 × 844`, `PIXEL RATIO 3.0`, `LOCALE en-GB`, `TIMEZONE Europe/London`, `BATTERY 74% — CHARGING`, `NETWORK 4G`, `MEMORY 4 GB`, `GPU Apple GPU`, `INPUT TOUCH`, `SCROLL VELOCITY 1.4`, `ENGINE Safari/605`, `SESSION 00:00:00:12`.
Then a hard cut to a single centred line: `YOU HAVE NOT GIVEN ME ANYTHING YET.`
Narration ids: `open.1`…`open.4`.
Additional real beat: if `navigator.permissions.query` reports `camera` or `microphone` already `granted` (this origin, or previously granted), insert line `open.x`: `You already gave these away. Not to me.` (only if detectable; wrap in try/catch, skip silently on failure).

**THE TARGET** — No brand. No product. That is the point.
A 3D tile slides in: a generic rounded-square icon filled with a redacted barcode glyph, name rendered as solid redaction blocks `██████ ████`, and under it `1 BILLION DOWNLOADS` and `4.8 ★`. It is instantly recognisable as *an app you already have*, with its identity removed.
Below, a manifest unrolls one row at a time, each a permission chip slamming in with a `pop`:
`LOCATION — always` `CAMERA` `MICROPHONE` `CONTACTS` `DEVICE ID` `NETWORK HISTORY`
Header on the list: `REQUESTED AT FIRST LAUNCH`. Last row in alarm red. A thin label under the whole list: `REASON GIVEN: NONE`.
Narration: `tgt.1`…`tgt.3`.
The anonymity is the argument — it is every app, and it is no app.

**ASK 1 — LOCATION** (`geo`)
Full-bleed scene. Top: MOTH's HUD line `REQUEST 01 / LOCATION`. Big question text. Two buttons bottom, thumb-reachable:
`ALLOW` (alarm-tinted outline) · `REFUSE` (cyan, slightly larger hit area)
10-second countdown ring around a number; on reaching 0 auto-select REFUSE with a caption: `silence is the safer answer.`
- ALLOW → call `navigator.geolocation.getCurrentPosition`. While the OS dialog is up show `AWAITING HANDSHAKE — YOUR MOVE`. On grant: reveal a map-ish grid with a dot, radius tightening, and a redaction bar over coordinates. Palette warms to alarm. `geo.allow`.
- Deny (button or OS denial or timeout/unsupported) → hard flip to cold cyan, big `ACCESS DENIED`, `TRUST +1`, clean bell. `geo.deny`.

**ASK 2 — CAMERA** (`cam`)
Same decision shell. Behind it, a slot where video appears.
- ALLOW → `getUserMedia({video:{facingMode:'user'}})`, attach to `<video playsinline muted autoplay>` mirrored (`scaleX(-1)`), CSS-filtered: desaturate, slight contrast, scanlines, `● REC` blinking, timestamp, and ONE tracking bracket that follows the brightest-region centroid of a downscaled 32×24 canvas grab at ~8fps (cheap, no libraries). Show `SUBJECT LOCKED`. `cam.allow`.
- Then immediately: freeze frame effect (CSS), `stop()` tracks, blackout, and a card: `STREAM RELEASED — 0 SECONDS HELD`. The point: it was real, and it was let go.
- REFUSE → cyan flip, `NO CAMERA. NO FACE.`, `TRUST +1`. `cam.deny`.

**ASK 3 — MIC** (`mic`) — the climax
- ALLOW → `getUserMedia({audio:true})`, AnalyserNode → 48-bar symmetric waveform, real room audio. No transcript. Instead, after ~1.5s of signal, abstract flags rise from the wave as if classified: `[ bank ]` `[ password ]` `[ home ]` `[ alone? ]` `[ 02:41 ]` — with a visible disclaimer `CLASSIFIER OUTPUT — ILLUSTRATIVE, NOTHING HEARD IS STORED`. `mic.allow`.
- Then `stop()` all tracks, show `MICROPHONE RELEASED`.
- REFUSE → the biggest reward beat: full palette shift to calm cyan-teal, the waveform flatlines into a clean horizontal line, `TRUST +1`, `NOTHING KEPT.` `mic.deny`.

**RECEIPT**
Meter fills to the footprint value. Grid of what was handed over, each granted item red with a struck-through eye glyph. Bodies of text:
`rec.1` then the contacts line `rec.2` with a small note: `no web page can request contacts — an installed app can, in one tap.` (present it as a fact card, not a permission request).

**REVEAL**
Hard cut to near-black, everything goes quiet, cyan returns regardless of score.
`rev.1` → on-screen: `NOTHING LEFT THIS DEVICE.` `NOTHING WAS RECORDED.`
`rev.2` → signature line: `MOTH // 0x4A1F`.
`rev.3` → then the fix card (three tappable rows, no links required, plain instructions):
- `iOS — Settings › Privacy & Security › check Location, Camera, Microphone, Contacts. Set to "While Using" or "Never".`
- `Android — Settings › Privacy › Permission manager. Revoke anything you don't remember granting.`
- `Both — if an app asks for a permission it doesn't need to work, that is the whole tell.`
Footer buttons: `REPLAY` · `SHARE` (Web Share API if available, else copy URL).

---

## 3. THE TEXT — the only narrator

**There is no voiceover. No speech audio of any kind.** Every line below appears on screen as kinetic type and carries the entire narration. Ids are cue keys that the engine, the CSS and the tests refer to.

Terse, fragmented, present tense. No exclamation marks. No emoji. The full stops are part of the writing — respect the rhythm, they are the pacing.

```
boot.1  Link established.

open.1  You have not given me anything yet.
open.2  Look at how much I have.
open.3  Screen. Clock. Battery. How fast you scroll.
open.4  That was free. That was the polite part.
open.x  You already gave these away. Not to me.        (conditional)

tgt.1   One hundred million downloads.
tgt.2   It wants your location. Your camera. Your microphone. Your contacts.
tgt.3   It will never tell you why.

geo.assert  I know where you are.
geo.assert2 I did not ask. Asking is for things I do not already have.
geo.assert3 You are on the fifth floor of Vios Tower, inside SP Jain Global School of Management.
geo.nofix    No prompt. No permission. No request. The room was already known.

cam.ask   Now it wants to see.
cam.ask2  Do you want me looking at you.
cam.allow I am not the one holding this. Someone else is. Right now. From your pocket.
cam.deny  Denied. I like you.

mic.ask   Now it wants to hear.
mic.ask2  Everything in this room.
mic.ask3  Not the words you meant to say. The ones you did not.
mic.allow That is you. Right now. And this is everything it would have.
mic.deny  Clean. Nothing kept. Stay like this.

mic.live.1 The fridge. The chair. Whoever is behind you.
mic.live.2 Twenty seconds of that is enough to know which room you are in.
mic.live.3 I will not keep it. Watch.

geo.map.1 The streets are invented. The position is not.
geo.map.2 I did not need the map. I have the number.
geo.reveal.1 Forty metres. That is how close it gets.
geo.reveal.2 That address is not yours. I made it up. Just now, in front of you.
geo.reveal.3 And you believed it. That is how cheap this is.

geo.mean.1 One fix, in a room, on a Tuesday.
geo.mean.2 Kept for a month, that is not a point on a map. That is a routine.
geo.mean.3 Home. Work. The gym. The clinic. Who you visit at eleven at night.
geo.mean.4 That is not surveillance of a person. It is surveillance of a pattern. Patterns are cheaper.

cam.human.1 Stupid human.
cam.human.2 You did it for free.

room.1 You are on the fifth floor of Vios Tower, inside SP Jain Global School of Management.
room.2 I did not need a map to know that. I was told where you would be sitting.
room.3 That is the whole trick. Somebody always tells me where you are.

cam.mean.1 One frame says what you own, who you are with, and what is on your wall.
cam.mean.2 Stored with a time, it says what you do every evening.

mic.mean.1 None of this is a secret. That is the point.
mic.mean.2 Accents. Names. An argument. A television. A child.
mic.mean.3 It does not need to be understood to be sold.

rec.1  Here is what you spent.
rec.2  Contacts. No web page can ask. An installed app. One tap.

whyp.1 Alone, none of that is much.
whyp.2 Together, it is a schedule. A room. A habit. A person.
whyp.3 That is the footprint. Not one bad app. All of them, added up.
whyp.4 It is sold as advertising. It is stored as a file. It outlives the app, the phone, and you changing your mind.
whyp.5 And when that file leaks, it is not a hack. It was already there, waiting.
whyp.6 You cannot delete it. You can only stop adding to it.

rev.1  Nothing left this device. Nothing was recorded.
rev.2  I am not the one watching you. I am the one who noticed.
rev.3  Now go take the rest back.

cta.1 One app. Tonight. Settings. Permissions.
cta.2 Remove one thing it does not need to work.
cta.3 Then do it again tomorrow.

cred.1 Thank you for watching.
cred.2 Made by Jaisnav Mohapatra.
cred.3 Tanishka Lagoo · Krishna Sharma · Daiwik Aggarwal
cred.4 TEAM 6B
```

Never-corrupt cue ids (see §4): all `*.deny`, `open.4`, `rev.1`, `rev.2`, `rev.3`, `mic.deny`.

---

## 4. THE TYPE — "clean, then wrong"

Nobody is speaking, so the typography does the acting. This replaces the old voice-corruption system entirely.

`corruption = grantedCount / 3`, 0 → 1. The whole page reads it.

**At 0 — warm.** Large, generous, wide-tracked, light-weight, calm. The reveal is a slow per-character typewriter. It should look like someone kind typed it carefully for you.

**As it rises — wrong.** Applied in this order, one layer added per granted permission:

1. 1px RGB chromate on the headline (`text-shadow`, static per frame — see §11.4).
2. Occasional glyph hold/flicker: a character re-renders 2–3 times before settling.
3. Per-character jitter, ±1px, only on the headline, never on the buttons.
4. Character substitution: single letters occasionally replaced by `▓ ░ █ ┼` for ~200ms, then restored.
5. Baseline drop and uneven tracking — the line stops sitting on its axis.
6. Masked slices: 2–3px horizontal bands of the text briefly displaced sideways.

**Hard rules:**
- **The text is never unreadable.** The sentence must always be reconstructable. If you can't read it at a glance on a phone, it's too far.
- All `*.deny` lines force corruption to 0 for their duration. Being told you did well must be perfectly clean.
- All `rev.*` lines force corruption to 0. Same reason.
- The `ALLOW` / `REFUSE` buttons never corrupt.
- Every cue holds on screen long enough to read **twice** — `max(2200ms, chars × 55ms)`. Readability is a function of time, not just size.

---

## 5. VISUAL SYSTEM

**Tokens** (define as CSS vars in `:root`, use everywhere, no stray hex):

```
--ink:#04070a; --panel:#0a1116; --panel2:#0e1a20; --line:#16303a;
--txt:#c9e2e2; --dim:#5c7a7a; --cyan:#38f0ff; --acid:#b6ff2e;
--alarm:#ff2d55; --warn:#ffb02e;
```

**Layers (z-index order, bottom → top):**
1. `#fx-rain` — canvas, drifting hex/data rain, very low contrast, ~20fps, pauses when tab hidden
2. scene content (`#stage`)
3. `#glitch` — RGB split / slice displacement, activated by `body.glitch-1|2|3`
4. `#crt` — repeating-linear-gradient scanlines + radial vignette + tiny noise, `pointer-events:none`
5. `#hud` — corner brackets, `MOTH // 0x4A1F`, clock, footprint chip
6. `#captions` — bottom, above the buttons
7. `#choices` — decision shell

**Type:** one stack, no webfonts:
`ui-monospace, "SF Mono", "Cascadia Mono", "Segoe UI Mono", Menlo, Consolas, monospace`
Display = uppercase, `letter-spacing:.18em`, weight 600–700, `clamp()` sizing. Body = 14–16px, `letter-spacing:.02em`.

**Motion rules:** hard cuts, not fades. Any fade ≤ 120ms. Typewriter for HUD/terminal text. Elements slam in with a 2–3px overshoot. No bouncy easing anywhere — use `cubic-bezier(.2,0,0,1)` and `linear`.

**Scene transitions:** 1–2 frame white/cyan flash + a 60ms `glitch-3` burst. On deny, no flash — a clean 90ms wipe.

**Mobile layout:** design for 390×844 first. `100dvh`, `env(safe-area-inset-*)` padding, no horizontal overflow, buttons ≥ 56px tall in the bottom third. Support 320px width minimum without clipping.

**Desktop (`?present` or width > 900px):** presenter screen — full-screen QR code rendered in-page (see §7), title, preflight checklist, and a live "phones connected" counter if trivially possible (otherwise omit — do not add a server).

**Reduced motion:** kill rain, glitch, scanline roll, typewriter (text appears instantly); keep the colour story.

---

## 6. MODULE API CONTRACT (SONNET builds it exactly; OPUS consumes it)

ES module (`<script type="module">`). Safe to import twice, never throws, works when the capability is missing.

**There is no voice module.** The narration is on-screen text (§3, §4). The only audio is the synthesised score. Do not add speech synthesis, not even as a fallback — silence is a legitimate and expected state of this page.

### `js/audio.js`

```js
export const Audio = {
  ready: boolean,
  init(): Promise<void>,      // must be called from a user gesture; resumes ctx
  mute(on: boolean): void,
  drone(on: boolean, level?: number): void,  // sustained sub-bass bed, ~40-55Hz + filtered noise
  duck(on: boolean): void,                   // -14dB on the bed while a text cue reveals
  tick(): void,               // typewriter click
  pop(): void,                // element slam-in
  noise(dur?: number, level?: number): void, // static burst
  sting(kind): void,          // 'boot' | 'allow' | 'deny' | 'alarm' | 'reveal'
  riser(dur): void,           // tension build, used in the last 2s of an ask countdown
  stopAll(): void,
};
```

Rules: WebAudio only, synthesised, **zero audio files**. Master gain with a gentle limiter (`DynamicsCompressorNode`) — nothing should clip or spike. `duck` must be smoothed, not a jump. Everything must no-op safely if `init` was never called or the context is suspended.

---

## 7. QR + PRESENTER MODE

`index.html?present` on a wide screen shows the QR for the current page URL. Render the QR **client-side with no library and no network** by writing a compact QR encoder in `js/fx.js` (byte mode, version auto, EC level M — enough for a short URL). If a correct encoder is out of scope, it is acceptable to instead render `https://api.qrserver.com/...` — **NO.** No network requests. Write the encoder.

Minimum viable: QR version 1–10, byte mode, EC M, proper masking (pick mask by penalty score), correct format/version info. It must actually scan. Verify by decoding it — if no decoder is available, verify against a known-good (text, matrix) pair you generate yourself from the spec, and say so in the report.

Presenter screen contents: `THE FOOTPRINT`, the QR, `SCAN TO BEGIN`, `~100 SECONDS`, a preflight checklist (sound on, do not lock screen, HTTPS required), and a `shortcut:` note that phone-count is not tracked (no server).

---

## 8. QUERY FLAGS

- `?present` → presenter screen (desktop)
- `?safe=1` → simulate every permission; never call `getUserMedia`/`geolocation`. Same script, same branches, fake outcomes. For rehearsal and for demoing where permissions can't be burned.
- `?test=1` → diagnostics card: support matrix for `getUserMedia`, `geolocation`, `navigator.permissions`, `Notification`, `navigator.wakeLock`, fullscreen, secure-context status, `dvh`, reduced-motion. Plain list, monospace, no styling effort.
- `?speed=1` → dev: no typewriter, no waits, fastest path through.

---

## 9. ACCEPTANCE CHECKS (each agent verifies its own work before reporting)

**All agents**
- `node --check <file>` on every JS file you write. No syntax errors.
- No `fetch`/`XMLHttpRequest`/`WebSocket`/`sendBeacon` anywhere.
- No `localStorage`/`sessionStorage`/`indexedDB` writes.
- No `MediaRecorder`, no `toDataURL`, no `canvas.toBlob` on captured media.
- No `npm install`, no new dependencies, no lockfiles.

**OPUS**
- Full path reaches REVEAL with all-deny, all-allow, and one mixed run.
- Every stream stopped on: scene end, REFUSE after partial grant, `visibilitychange`, `pagehide`, error, and skip.
- No permission API touched before the matching tap.
- No console errors or warnings at 390×844, 320×568, 768×1024, 1440×900.
- `?safe=1` and `?test=1` both render and neither requests a real permission.
- `prefers-reduced-motion` path renders and reads correctly.
- Report: files changed, scene count, branch paths exercised, anything skipped.

**SONNET**
- Import `audio.js` in a bare node harness with a stubbed `window` — it imports cleanly and every method is safe to call before `init()`.
- `Audio.section()` and `Audio.intensity()` are safe before `init()` and never throw.
- There is no `voice.js`. Confirm you have not created one.
- `stop()` mid-line leaves no pending utterances.
- `Audio.init()` no-ops safely without a real AudioContext.
- Report: exported surface, fallback behaviour verified, anything deferred.

**HAIKU**
- `serve.mjs` serves the folder on `http://localhost:5173` with correct MIME types for `.js`/`.mjs`/`.css`/`.mp3` and `Cache-Control: no-store`.
- README is accurate: GitHub Pages steps, `https` requirement explanation, how to drop in mp3s, how to regenerate the QR.
- Report: file list, exact command to run.

---

## 11. DEPTH AND SPECTACLE (supersedes the "flat" reading of §5)

The piece must feel like a three-dimensional machine, not a slide deck. But every frame is a mid-range phone: **spectacle that stutters reads as amateur.** Build depth with layers and perspective; spend the GPU in one place.

### 11.1 One WebGL layer, one draw call

`#fx-scene`: a single fullscreen fragment shader, one fullscreen triangle, no libraries, no textures loaded from disk.

- **Content:** a receding perspective grid tunnel with fog, plus drifting star points, cascading code columns at three depths, and debris. This is not a polite backdrop — at peak density it should be *visible and loud*, up to ~45% luminance, physically rushing at the viewer. It only drops back when a line of type must be read, and it must feel like it resents doing so.
- **Parallax uniforms:** `uPointer` (touch/pointer position, eased) and `uDrift` (autonomous slow orbit so it never looks frozen when nobody touches the screen).
- **Do NOT request device motion/orientation.** That is a second system dialog and it would pollute the pitch. Touch parallax only. `shortcut:` comment it.
- **Budget:** `dpr = min(devicePixelRatio, 1.5)`, single rAF loop, `pause()` on `visibilitychange`, and a frame-time guard — if the rolling average drops below ~40fps for 2s, halve the resolution once and continue. Never spiral.
- If WebGL is unavailable or context is lost: fall back to the static CSS gradient stack, silently.

### 11.2 Parallax depth stack

Five layers at five paraxial rates driven by the same eased pointer value, `translate3d` only, no layout work:

| Layer | Factor | Content |
|---|---|---|
| far | 0.04 | WebGL tunnel |
| mid | 0.18 | faint HUD grid, corner brackets |
| near | 0.45 | active panel / card |
| fore | 1.00 | foreground type and chips |
| overlay | 1.60 | vignette, scanlines, grain (slight counter-move) |

Far layers get a permanent static `filter: blur(1.5px)` and `opacity: .5`. Depth of field sells depth harder than any effect, and a static blur costs nothing.

### 11.3 Real CSS 3D, not fake shadows

`#stage { perspective: 1200px; }` and scene objects in `transform-style: preserve-3d`.

- **TARGET — the phone:** build a genuine CSS 3D handset from six faces (front screen, back, four edges) with `preserve-3d`, slow continuous `rotateY` with a `rotateX` tilt, a rim-light gradient on the edges, and a soft contact shadow that scales as it turns. The manifest chips should sit *beside* it in 3D, tilted toward the viewer, and slam in on separate `translateZ` depths.
- **CAMERA — the video plane:** the live feed is not a flat rectangle glued to the screen. It sits at `translateZ(-120px) rotateX(6deg) rotateY(-10deg)`, floating above a receding grid, with a drop shadow and a blurred bloom copy behind it. `● REC` and the tracker bracket are *in front* at a higher `translateZ`.
- **MIC — the 3D spectrum:** 48 bars in a row, each on its own `translateZ` driven by its own value, so the waveform extrudes toward the viewer. Slight `rotateY` on the whole row. This is the single most impressive cheap effect available; make it the climax.
- **RECEIPT/REVEAL:** the tunnel collapses to a flat line, then the fix cards stack in depth and settle.

### 11.4 Post-processing (cheap, static)

- **Bloom:** for key elements only, duplicate with `filter: blur(12px); opacity:.45; mix-blend-mode:screen`. Static duplicates, never animated filters.
- **Chromate:** 1px RGB offsets on headline text via `text-shadow`, not per-frame canvas work.
- **Grain:** one small tiled SVG/CSS noise at 4% opacity, `background-blend-mode: overlay`.
- **No animated `filter`/`backdrop-filter`.** Ever. They are the main cause of phone jank.

### 11.5 The pacing rule that makes overload work

The target is **overwhelm**, not tasteful. But overwhelm has a shape — a single flat maximum for 105 seconds is just mush, and the audience stops feeling it after twenty seconds. It has to be a wave with two hard drops and a much bigger final hit:

- BOOT: almost nothing. One line of type in the dark. This is the only quiet moment and it exists purely to make the next one hurt.
- COLD OPEN: everything switches on at once, mid-beat, no build-up — the HUD, the tickers, the notifications, the tunnel all slam in together and stay slammed.
- TARGET: the full 3D handset plus orbiting debris plus counter-rotating HUD rings. Peak density starts here and does not come down for the rest of the piece.
- ASKS: keep it at maximum. Every layer alive, HUD chatter constant, tunnel screaming. The ONLY thing allowed to be calm is the pair of decision buttons and the caption — everything else is allowed to be too much.
- RECEIPT: **drop one.** Silence the tunnel and the tickers for ~3 seconds while the tally lands. One held breath.
- REVEAL: hold that drop for the three reveal lines — still, empty, only type. Then on the signature, **come back harder than anywhere else in the piece**: full density, everything at once, one final overwhelming flourish, then cut to black.
- So: two drops (receipt, reveal) and one final blowout. Not emptiness for its own sake.

### 11.6 Hard rules

- **There is no cap on simultaneous motion.** Animate as many layers, objects and tickers as the piece wants — the fps guard in §11.1 is the valve, not a design constraint. `contain: paint` on scene containers so layout stays cheap.
- Text over motion always gets a scrim: a radial gradient at ~55% behind the caption and headline blocks, sized to the text, never a flat bar across the whole screen.
- `will-change` only on elements currently animating, removed when they stop.
- `prefers-reduced-motion`: WebGL off, parallax off, 3D rotations static, all type instant, colour story intact.
- 60fps on a 2020 mid-range Android is the bar, not 60fps on the dev machine.

### 11.7 DENSITY — one dial for the whole piece

Expose a single global `density` value `0 → 1`, driven by the scene timeline, that every visual system reads:

- WebGL: tunnel speed, star count, code-column count, luminance
- HUD: ticker update rate, number of active readouts, glyph churn
- 3D objects: number of floating slabs and rings, rotation speed
- Grain and scanline intensity

`density` lives in an object the engine drives per scene, e.g. `FX.setDensity(0.8)`, so the whole page gets louder together instead of each effect having its own idea.

**Feel check:** at peak, a person should not be able to take it all in — there should be motion at the edges they never get to look at directly, readouts they can't finish reading, something they missed. That is the goal. Overwhelming does not mean illegible: captions and the ALLOW/REFUSE buttons stay readable at every density.

**And the guard stays.** Overload that stutters is not overload, it is a broken page — a dropped frame is the one thing that breaks the spell instantly. Keep the fps guard, keep static-only filters, keep the dpr cap. Those are not restraint; they are how the spectacle is delivered at all.

### 13. THE SCORE

The soundtrack is **not an ambient bed.** It is a score: tempo-driven, mechanical, clinical and threatening. Cold industrial techno — a machine processing something, not music for a mood.

**Original composition only.** Take the *architecture* (pulse, ticks, sweep, glitch, dropouts) — never transcribe or imitate any specific existing track, melody or theme. No recognisable motifs. This must stand as its own piece.

**Extend the existing `Audio` surface, additively. Do not change or remove any existing method** — the engine already calls them:

```js
Audio.section(name): void   // 'boot' | 'coldopen' | 'target' | 'ask' | 'receipt' | 'reveal' | 'finale'
Audio.intensity(v): void    // 0..1, continuous, crossfaded
```

Everything else (`init`, `drone`, `duck`, `tick`, `pop`, `noise`, `sting`, `riser`, `mute`, `stopAll`) stays working exactly as specified in §6.

**Architecture:**
- **96 BPM, 4/4**, scheduled on a 16th grid with a lookahead scheduler (`setInterval` ~25ms, scheduling ~100ms ahead). Never schedule from `requestAnimationFrame` — it stalls in background tabs and drifts.
- **Pulse:** a kick on every beat — sine, pitch drop 55→38Hz over ~90ms, plus a short click transient. This is the heartbeat of the whole piece.
- **Sidechain:** the sustained bed ducks under the kick, every beat, smoothly. That pumping is the single most recognisable thing about this sound.
- **Processing ticks:** noise bursts on 16ths, alternating gain, tiny random pan. Sounds like a machine counting.
- **Metallic hits:** a short FM pair around 1.8kHz, dry, on a sparse off-beat pattern. Reads as relays in a server room.
- **Bass motif:** two notes a minor second apart, low, repeating, through a filter that creeps open as intensity rises. Unease without melody.
- **Pad:** three detuned saws through a lowpass whose cutoff climbs from ~200Hz to ~3kHz with intensity, slow LFO on the cutoff.
- **Glitch layer:** pitch-quantised noise/oscillator bursts on 32nds, random, gated by intensity. Rhythmic, never random-loud.
- **Reverb:** a generated impulse response (2.5s noise, exponential decay) on a `ConvolverNode`. Send from pad and glitch only — the kick and ticks stay bone dry. That contrast is what makes it feel like a room-sized machine.

**Section behaviour** (crossfade over ~400ms, never a hard cut):

| Section | What plays |
|---|---|
| `boot` | sub + ticks only. Almost nothing. |
| `coldopen` | + pad + glitch. No kick yet. |
| `target` | + kick + bass motif. The heartbeat starts here. |
| `ask` | full. Highest tick density, riser on the countdown. |
| `receipt` | **drop to sub + pad.** Kick out, ticks out. One held breath. |
| `reveal` | everything out except a single long pad. Near silence. |
| `finale` | everything at once, highest energy in the piece, then a hard cut to silence on the last frame. |

**Ducking is mandatory and should be aggressive** — the score drops ~12dB the instant a text cue reveals and returns when it clears. The pulse may keep ticking through quietly; that continuity under the type is a big part of why the idiom works. `duck()` must remain the single control for this.

**Levels:** master through the existing compressor/limiter. Score bed around -20 LUFS; nothing clips; no jump-scare spikes. Hard fade to silence on `pagehide`.

**The page must also be complete with sound off entirely.** This plays in rooms; assume nobody can hear it. Sound is an enhancement, never a carrier of meaning.

**Routes through `Audio.init()`** — the score can never start before the boot tap. Safe no-ops if `init()` was never called.

### 14. WHEN YOU SAY YES — the proof panels

Granting a permission must never just print "noted". It must **prove** the grant by displaying the real thing, live, in terminal style. This is the argument of the whole piece: not "apps collect data" but *"look at it. Right now. Yours."*

**Absolute rule:** every value shown is either (a) genuinely read from the device at that moment, or (b) explicitly labelled as derived/fabricated. **Never present invented data as real.** That would destroy the entire premise.

All of it stays on screen, in memory only. Nothing is written anywhere, nothing is sent anywhere.

#### 14.1 LOCATION — superseded

**This section no longer applies.** Location is never requested (see §20). There is no geolocation fix, no coordinates, no accuracy, no fabricated IP row in the location scene — the room is asserted from a preloaded constant instead. The `.panel--loc` container remains valid and may be reused for the venue block.

A terminal data block, rows typing in one at a time, monospace, tabular numerals:

```
SOURCE      GEOLOCATION / WGS84
LAT         <lat to 4dp>
LON         <lon to 4dp>
ACCURACY    <accuracy> m
ALTITUDE    <altitude | —>
HEADING     <heading | —>
SPEED       <speed | —>
FIX AGE     <seconds since fix>s
TIMEZONE    <Intl resolved zone>
LOCALE      <navigator.language>
IP v4       <fabricated address, in alarm red>
```

**The IP is fabricated, deliberately, and owned.** Generate it deterministically from a hash of the device fingerprint (user agent + screen + timezone + language) so it is stable for a given phone and looks properly real — `a.b.c.d`, plausible public ranges, not a documentation block that gives the game away. Store it once per session so it never changes mid-film.

It is displayed as though it were theirs — and then taken back:

- `geo.reveal.1` — "Forty metres. That is how close it gets."
- `geo.reveal.2` — "That address is not yours. I made it up. Just now, in front of you."
- `geo.reveal.3` — "And you believed it. That is how cheap this is."

That reversal is the actual scare: not that the number is wrong, but that a confident monospace row was enough to make them accept it as their own. **Do not** label the address as simulated anywhere on the panel — the admission is the punchline and it must land as one. The final reveal still states plainly that nothing was recorded and nothing left the device, which remains true because no address was ever real.

If `code`/`altitude`/`heading`/`speed` are null, print `—`, never `null`. If the fix is stale, show the age. Round coordinates to 4 decimal places (~11m) — still viscerally precise, not a full home address pinned to a poster in a room.

#### 14.2 CAMERA — after a successful grant

The live feed is already up. Add:

- A **lock-on**: the tracking bracket snaps to the brightest-region centroid, tightens in two steps, then holds. Corner ticks, a centre crosshair, and a label block beside it:
  `SUBJECT · CLASS: HUMAN · CONFIDENCE <n>% · TRACKED`
- Real values from `track.getSettings()` / `getCapabilities()` in a side block: `RES <w>×<h>`, `FPS <n>`, `FACING user`, `LABEL <truncated device label, hashed>`.
- Then the line, flat and unhurried, with the bracket holding on their face:
  - `cam.human.1` — "Stupid human."
  - `cam.human.2` — "You did it for free."
- Hold ~1.5s in silence with the bracket still on them, then the existing freeze → `STREAM RELEASED`.

The confidence percentage is honest about being a heuristic: label it `HEURISTIC` next to the number.

#### 14.3 MICROPHONE — after a successful grant

The scary one. Everything below is measured from the real stream:

- **Oscilloscope** trace plus the existing 48-bar spectrum.
- Live `PEAK <n> dBFS` and `RMS <n> dB` readouts, updating ~10fps.
- Three band meters: `LOW · MID · HIGH`, from the analyser's frequency data.
- `VOICE ACTIVITY` indicator that lights on a real threshold crossing, and an `EVENTS` counter that increments per detected burst of speech. It has to be genuinely them — coughing or the room will trip it, which is the point.
- Real track identity: `SAMPLE RATE <n>`, `CHANNELS <n>`, `DEVICE <8-char hash of deviceId>`. The device id is a real fingerprint and showing it is the most uncomfortable true thing on the page.
- Then: a `CAPTURED` timer that genuinely counts up — and at about 4 seconds, **resets to zero** with `DISCARDED` stamped across it.
  - `mic.live.1` — "The fridge. The chair. Whoever is behind you."
  - `mic.live.2` — "Twenty seconds of that is enough to know which room you are in."
  - `mic.live.3` — "I will not keep it. Watch."

**Do not show a fake REC dot.** The counter running and then zeroing is honest, and it is more frightening than a lie.

#### 14.4 DENIAL

Unaffected — denial stays calm, clean and rewarding exactly as written in §2. It must remain the better-looking path.

#### 14.6 Shared markup contract (Sol emits, Astra styles)

Both agents must use exactly these names, so the two halves join without a mismatch:

```
.panel                    data block container
.panel--loc .panel--cam .panel--mic   variants
.panel__head              label strip at the top of a panel
.panel__row               one key/value line
.panel__key               left cell
.panel__val               right cell
.panel__val--alarm        withheld / dangerous value
.mono-num                 tabular numerals, any live number
.lockon                   face lock-on group
.lockon__bracket          the four corner ticks
.lockon__label            SUBJECT / CLASS / CONFIDENCE block
.lockon--locked           locked state
.scope                    oscilloscope canvas
.meter                    a band meter
.meter__bar               the fill
.meter__label             LOW / MID / HIGH
.readout                  a labelled numeric readout
.readout__value           the number itself
.vad                      voice-activity indicator
.vad--active              lit
.discard                  the DISCARDED stamp
```

#### 14.7 Timeline

Three proof panels add roughly 14 seconds total; the film now runs ~115s. Keep each panel tight and fast — they should feel like data arriving, not like reading. The reveal scene still ends on "Nothing left this device. Nothing was recorded." which now has far more weight.

### 15. THE FINGERPRINT BOARD — the cold open

Before a single permission is requested, the page already knows a great deal. This board is the opening argument: **"You have not given me anything yet."**

All of it is genuinely readable with zero permissions. Nothing here is invented — anything inferred must be labelled as inferred.

**Layout:** not one list — a board of four hard-bordered groups that build fast, ~50ms apart, so the whole thing assembles in about two seconds and then holds. Header row: `SUBJECT PROFILE` on the left, `NO PERMISSION GRANTED` in alarm red on the right.

**Group 1 — `YOU`**

| row | source |
|---|---|
| `REGION` | timezone mapped to city/region, e.g. `Asia/Kolkata → IN / Kolkata`. Suffix the row `· DERIVED` |
| `LOCALE` | `navigator.language` |
| `LANGUAGES` | `navigator.languages`, joined, truncated |
| `CLOCK` | local time + `UTC±n`, live |
| `PLATFORM` | `userAgentData.platform` or `navigator.platform` |

**Group 2 — `DEVICE`**

| row | source |
|---|---|
| `MODEL` | `userAgentData.getHighEntropyValues(['model'])` — on Android this is the real handset name. Falls back to a parsed UA fragment |
| `SO` | platform + version from high-entropy values |
| `SCREEN` | `w × h @ dpr` |
| `COLOUR` | `colorDepth`-bit |
| `CORES` | `hardwareConcurrency` |
| `MEMORY` | `deviceMemory` GB |
| `GPU` | `WEBGL_debug_renderer_info` `UNMASKED_RENDERER`, cleaned of driver noise and truncated |

**Group 3 — `ROOM`**

| row | source |
|---|---|
| `BATTERY` | `n %` plus `· CHARGING` / `· ON BATTERY` when the Battery API exists |
| `NETWORK` | `effectiveType` + `downlink` Mbps + `rtt` ms when available |
| `SAVER` | `saveData` on/off |
| `SENSORS` | camera + microphone **counts** from `enumerateDevices()` — labels are hidden without permission, the counts are not. e.g. `3 CAM · 4 MIC` |
| `TOUCH` | `maxTouchPoints` |

**Group 4 — `BEHAVIOUR`** (live, keeps updating while on screen)

| row | source |
|---|---|
| `SCROLL` | peak scroll velocity, px/s |
| `DWELL` | seconds on page, live |
| `HESITATION` | time between page load and first touch — genuinely unsettling, because it is true |

**Footer of the board:**

```
FINGERPRINT   <12-char uppercase hex hash>
ENTROPY       <n> bits
UNIQUENESS    1 IN <n>
```

Hash a stable concatenation of the collected values (screen, dpr, colour depth, cores, memory, platform, GPU string, timezone, languages, touch points) with a small deterministic string hash — no crypto needed, no canvas fingerprinting. `ENTROPY` is a rough estimate from how many distinct fields were read; `UNIQUENESS` a plausible order-of-magnitude from it. **Label both as estimates**, because they are. Unavailable field → `—`, never `null`.

**Missing APIs are the normal case,** not an error: iOS Safari has no Battery API and no `deviceMemory`. The board must still fill most of itself and must never look broken or sparse. Degrade field by field.

**Markup contract (Sol emits, Astra styles):**

```
.fp  .fp--built            board container, built state
.fp__head                  top strip
.fp__group                 one bordered group
.fp__title                 group name (YOU / DEVICE / ROOM / BEHAVIOUR)
.fp__row  .fp__key  .fp__val
.fp__val--alarm            the NO PERMISSION GRANTED strip
.fp__foot
.fp__id                    the big fingerprint hash
.fp__entropy  .fp__unique
.mono-num                  tabular numerals for anything live
```

### 16. THE ARGUMENT — explaining why it is dangerous

Right now the piece proves *that* it can read you. It never says **what that costs you.** This section closes that gap, and it is the difference between a clever demo and a pitch that changes behaviour.

Placement: replaces the thin RECEIPT beat, between the microphone scene and the reveal. Four movements, ~28 seconds total.

#### 16.1 CORRELATION — the chain

Three permission nodes slide in separately, left to right, each small and unimpressive — `LOCATION`, `CAMERA`, `MICROPHONE`. Then thin lines run from all three and converge into a single node: `PROFILE`. The PROFILE node grows larger than the three combined and the others dim.

- `whyp.1` — "Alone, none of that is much."
- `whyp.2` — "Together, it is a schedule. A room. A habit. A person."

#### 16.2 THE INFERENCE CARD

A profile card assembles beside the chain, tags appearing one at a time with a confidence bar each:

```
HOME        ████████░░  0.91
ROUTINE     ███████░░░  0.84
HOUSEHOLD   ████░░░░░░  0.52
INCOME      ███░░░░░░░  0.37
```

Header on the card: `INFERENCE MODEL · ILLUSTRATIVE`. That label is mandatory — these are examples of what profiling produces, not claims about this viewer, and the page must not imply otherwise.

Then the definition, set large and alone:

```
DIGITAL FOOTPRINT
the sum of what every app has ever asked you for
```

- `whyp.3` — "That is the footprint. Not one bad app. All of them, added up."

#### 16.3 THE THREE COSTS

Three hard-bordered risk cards snap in, numbered, one at a time. Each gets a title, one line, nothing more:

| # | title | line |
|---|---|---|
| 01 | `SOLD` | It is collected as advertising and ends up in a file owned by someone you have never heard of. |
| 02 | `KEPT` | It outlives the app, the phone, and you changing your mind. |
| 03 | `LEAKED` | When that file goes, it is not a hack. It was already there, waiting. |

- `whyp.4` — "It is sold as advertising. It is stored as a file. It outlives the app, the phone, and you changing your mind."
- `whyp.5` — "And when that file leaks, it is not a hack. It was already there, waiting."

#### 16.4 THE CLOSE

- `whyp.6` — "You cannot delete it. You can only stop adding to it."

Deliver that line with the screen at its emptiest since the boot — this is the sentence the whole piece exists to land. Then straight into the reveal.

#### 16.5 Rules

- Every statistic-free claim must be true and defensible: correlation, persistence, resale, breach. No invented figures, no percentages, no scare numbers.
- Inference tags are clearly labelled illustrative and carry confidence bars, so they read as a model output, not as facts about the viewer.
- The tone here is not angry. It is flat and certain. MOTH is not campaigning, she is explaining.
- Runtime grows to ~2:10. That is acceptable — this is the part that makes the pitch worth watching.

**Markup contract (Sol emits, Astra styles):**

```
.why                    section container
.why__chain             correlation group
.why__node  .why__node--profile  .why__arrow
.profile  .profile__head  .profile__tag  .profile__bar .profile__bar--fill  .profile__conf
.defn  .defn__term  .defn__body
.risk  .risk__item  .risk__num  .risk__title  .risk__text
```

### 17. THE MAP — when location is granted

On a successful location grant, show a **map panel** with the viewer's real position pinned on it. This is the most visceral moment in the piece and it must not be faked where faking is avoidable.

**No tile server. No network request. Ever.** A real map means sending the coordinates to a third party, which is exactly the behaviour this pitch exists to condemn. So:

- The **basemap is drawn locally** — a procedural dark vector city on a canvas: seeded street grid, blocks, a river or park polygon, thin bright roads at two weights, generated with a small deterministic PRNG seeded from the rounded coordinates so the same phone always gets the same streets.
- The **pin is real.** Centred, pulsing, with a crosshair.
- The **accuracy circle is real.** Radius in pixels derived from the reported `accuracy` in metres, with a true metres-per-pixel scale computed from latitude (`111320 m/deg lat`, `111320 · cos(lat) m/deg lon`).
- The **scale bar is real** — labelled in metres, derived from that same scale.
- The **coordinates and ±metres are real**, shown as a row beneath the map.
- Chrome: a compass tick, corner brackets, a slow radar sweep, a bearing readout.
- A small label bottom-left: `BASEMAP SYNTHETIC · NO FIX`. There is no geolocation call anywhere in this build — the pin is a known place, not a reading, and the label must not claim otherwise.

That label is doing real work: it says honestly "I made the picture; the position is yours." And it becomes the point —

- `geo.map.1` — "The streets are invented. The position is not."
- `geo.map.2` — "I did not need the map. I have the number."

Then the existing proof panel and `geo.reveal.*` lines follow.

**Rules:** never draw a recognisable real street layout, and never render a real place name — the basemap must be obviously synthetic on inspection while still reading as a map at a glance. The pin may not be off-centre; centring it is the trick. If `accuracy` is missing, draw the circle at a default 50m radius and label the radius `—`.

**Markup contract (Sol emits, Astra styles):**

```
.map  .map__canvas  .map__frame
.map__pin  .map__radius  .map__crosshair
.map__compass  .map__sweep  .map__scale  .map__coords  .map__label
```

Runtime grows by ~5s; the film is now ~2:15. That is the ceiling — if anything needs cutting later, it is not this.

### 18. THE PITCH VOICE — interpretation, not just evidence

The piece currently proves *what it can read*. A pitch has to say **what that means**. Data is not the argument; interpretation is. Every grant now earns an interpretation beat immediately after its proof panel — three or four short lines, set large, that convert a number into a consequence.

This is the difference between a game and a campaign. Keep the hacker surface; change what it is *for*.

#### 18.1 Statement type

A new treatment, used for the strongest lines: full-bleed, one idea per line, type scaled to nearly the viewport width, hard cuts between lines, no animation beyond the cut. The word should feel stamped into the screen. Use sparingly — three or four times in the whole film, always on the sentence that does the work.

```
.statement             full-bleed container
.statement__line       one line of the statement
.statement--mono       variant, monospace, for lists of words
```

#### 18.2 LOCATION — the flagship beat

After the map and the §14.1 panel:

1. **The scale beat.** The map, then a hard cut to statement type: `ONE POINT.` → `ONE ROOM.` → `ONE TUESDAY.`
2. **The timeline.** Three steps snap in left to right, each with a time and a consequence:

| when | what |
|---|---|
| `1 HOUR` | a position |
| `1 DAY` | a route |
| `1 MONTH` | a routine |

3. **The interpretation** — the lines that make it a pitch:

- `geo.mean.1` — "One fix, in a room, on a Tuesday."
- `geo.mean.2` — "Kept for a month, that is not a point on a map. That is a routine."
- `geo.mean.3` — "Home. Work. The gym. The clinic. Who you visit at eleven at night."
- `geo.mean.4` — "That is not surveillance of a person. It is surveillance of a pattern. Patterns are cheaper."

`geo.mean.3` should use the statement treatment: the five places slamming in one per line in monospace, named like a list of places you would recognise as your own life.

```
.timeline  .timeline__step  .timeline__when  .timeline__what
```

#### 18.3 CAMERA and MICROPHONE

- After the camera lock-on and `cam.human.*`:
  - `cam.mean.1` — "One frame says what you own, who you are with, and what is on your wall."
  - `cam.mean.2` — "Stored with a time, it says what you do every evening."
- After the microphone analyser:
  - `mic.mean.1` — "None of this is a secret. That is the point."
  - `mic.mean.2` — "Accents. Names. An argument. A television. A child."
  - `mic.mean.3` — "It does not need to be understood to be sold."

#### 18.4 Drop the arcade

- Replace `TRUST +1` with **`DECLINED 1/3`**. A refusal is a measured outcome, not a video-game score.
- Keep `FOOTPRINT n%` — that one is a real pitch metric and it should stay, growing with every grant.
- Remove any remaining score-like flourish, "level up" language, or celebratory motion on a refusal. A refusal should feel like *relief*, not like winning a round. Calm palette, one clean line, one chime.

#### 18.5 The call to action

An awareness pitch that ends on "you cannot delete it" leaves the audience helpless. The reveal must end with something they can do **tonight**, on the phone in their hand:

- `cta.1` — "One app. Tonight. Settings. Permissions."
- `cta.2` — "Remove one thing it does not need to work."
- `cta.3` — "Then do it again tomorrow."

Set these large, after the §2 fix checklist, before `REPLAY` / `SHARE`. This is the last thing on screen and the only part most people will remember.

#### 18.6 Runtime

This adds ~30s. The film lands at roughly **2:35–2:45**. That is long for a QR scan in a busy room and it is now a deliberate choice: it is a talk-piece that someone stands and watches, not a 20-second gimmick. Keep every line doing work.

**Markup contract (Sol emits, Astra styles):**

```
.statement  .statement__line  .statement--mono
.meaning    .meaning__line
.timeline   .timeline__step  .timeline__when  .timeline__what
.cta        .cta__line
```

### 19. THE ROOM — the venue beat

The pitch is being delivered in a specific room. That is the single most powerful fact available, because **every single person watching is in it**, and the page can say so **directly, in the second person**:

> **YOU ARE ON THE 5TH FLOOR**
> **OF VIOS TOWER**
> **INSIDE SP JAIN GLOBAL SCHOOL OF MANAGEMENT**

Not an inference, not a hint, not a coded label. Stated flatly, as a fact about the person holding the phone. This appears **twice**, and the two appearances are the whole argument:

#### 19.1 First appearance — the cold open (no permission granted)

The venue is already on the fingerprint board, as one more row in `ROOM`:

```
VENUE     5F · VIOS TOWER
CAMPUS    SP JAIN GLOBAL SCHOOL OF MANAGEMENT
```

Nothing has been granted. No location call has happened. The board has already named the building. It lands before the viewer has been asked for anything, and it sits among true device facts, so it reads as one more thing the page simply knows.

#### 19.2 Second appearance — the location grant

After the map, the pin and the §14.1 panel, a venue block snaps in:

```
.venue
.venue__head        VENUE LOCK
.venue__name        5F · VIOS TOWER
.venue__sub         SP JAIN GLOBAL SCHOOL OF MANAGEMENT
.venue__row         FLOOR 05
.venue__row         MATCH WITHIN <n> M   (or DISTANCE <n> KM, or SOURCE PRELOADED)
```

Then statement type, hard cut, one line at a time — the full address, in the second person, filling the screen:

```
YOU ARE ON THE 5TH FLOOR
OF VIOS TOWER
INSIDE SP JAIN GLOBAL SCHOOL OF MANAGEMENT
```

Then, on the emptied screen:

- `room.1` — "You are on the fifth floor of Vios Tower, inside SP Jain Global School of Management."
- `room.2` — "I did not need a map to know that. I was told where you would be sitting."
- `room.3` — "That is the whole trick. Somebody always tells me where you are."

#### 19.3 The honesty rule — and why it is the scare

**The venue is preloaded. It is never derived from the fix, and never presented as though it were.** There is no geocoding service, no reverse lookup, no network request. The page knows the room because it was built for the room.

`room.2` states this plainly, and that admission is the entire point:

> The data did not arrive by magic. It arrived because someone already had it and handed it over.

That is the thesis of the whole piece, delivered with the audience sitting in the evidence.

So the `MATCH` row may only appear when a real venue coordinate is configured. Handling:

- **Coordinate known** (`VENUE.lat/lon` set in the engine, or overridden with `?venue=<lat>,<lon>`) — compute true great-circle distance from the fix to the venue, locally. Under 400 m → `MATCH WITHIN <n> M`. Under 5 km → `DISTANCE <n> KM`. Beyond → `DISTANCE <n> KM` in alarm colour, and the block still names the room.
- **Coordinate not configured** — omits the distance rows entirely and prints `SOURCE PRELOADED · NOT DERIVED`. **Never fabricate a distance.** A wrong number in a room full of engineers is the one failure that kills the pitch.

The venue name, floor and city are always exact. Only the distance depends on the coordinate.

#### 19.4 Chrome

`5F` becomes part of the environment, not just a row: the HUD carries a small `5F · VIOS` tag, and the CCTV treatment on the camera scene burns in `5F · VIOS TOWER` above the timecode. By the time the room is named out loud, the viewer has seen it in the corner of the screen a dozen times without registering it.

### 20. LOCATION IS NOT REQUESTED — it is asserted

The user's instruction, verbatim: **"don't ask for permission of location, just make it say I know where you are and drop the location."**

This supersedes the location permission ask entirely. **`navigator.geolocation` is never called anywhere in the build.**

- The scene opens on statement type: `I KNOW WHERE YOU ARE`.
- Then the address, one line at a time: `YOU ARE ON THE 5TH FLOOR` / `OF VIOS TOWER` / `INSIDE SP JAIN GLOBAL SCHOOL OF MANAGEMENT`.
- Then `room.1`–`room.3`, and the line `I did not ask. Asking is for things I do not already have.`
- The `.venue` block reads `SOURCE PRELOADED · NOT DERIVED` and `FLOOR 05`. **There is no distance row** — with no fix, a distance would be fabricated.

**Ripple effects, all of which must be corrected:** there are now **two** real permission asks (camera, microphone), so every counter, the `DECLINED n/N` denominator, the corruption maths and the FOOTPRINT percentage division must reflect two. The §16 correlation chain still shows three nodes, with the location node marked `NO PERMISSION ASKED` — the fact that one of the three needed nothing from you is now the strongest line in that section. Any copy claiming "three permissions" is wrong and must change.

### 21. AMBIENT DREAD — the background, and being scarier

The user's instruction, verbatim: **"i want the background to be cooler and make it more watchdogs inspired, more scary, show them the maximum amount of info you can get."**

Two halves: the *environment* gets richer and colder, and the *opening* collects far more.

#### 21.1 The background — a living city, not a texture

The backdrop must read as **a machine looking at a city and at you simultaneously**, in the genre language of street-tech surveillance: corporate-clean data over grime.

Layers, far to near, all cheap enough for 60fps:

1. **City topology** — a very dark isometric street/block grid that drifts and breathes slowly, with occasional **network links** snapping between nodes as hairlines that flash and vanish.
2. **Traffic** — small dots moving along the grid lines at constant speed, no easing, dim cyan, low contrast. Never in the centre third where text lands.
3. **Feed tiles** — 3–4 tiny CCTV rectangles in the far layer, mostly noise, one of them occasionally resolving for a moment before collapsing back. They must never show a real person or a real scene: pure generated static and wireframe silhouettes.
4. **Packet stream** — a thin vertical strip of hex that scrolls at a constant rate at one edge.
5. **Scan sweep** — a single hard-edged band crossing the full frame every ~9s, low opacity, `steps()` timing so it stutters like hardware.
6. **Grain + vignette** — static, low, always on. The vignette must be strong: the edges of the screen should feel like they are falling away.

**Colour:** near-black ground, cyan as the system colour, **alarm red reserved exclusively for danger and withheld data.** If red is everywhere it means nothing; by the reveal, red should have appeared fewer than a dozen times in the whole film.

**Dread comes from restraint, not volume.** The scariest version of this is *quiet*: long holds, hard cuts, a background that keeps moving while nothing else does, and sudden complete silence where the score drops out. No easing anywhere. Nothing bounces. Nothing is friendly.

#### 21.2 Maximum collection — the opening

Collect **everything a browser will give up without a single permission**, and show it. This is the opening argument: no prompt was answered, and the page still has a file on you.

Add to the fingerprint board (§15), all genuinely read, all `—` when unavailable:

- **UA / browser:** full `userAgent` string (truncated), `userAgentData` brands + platform + version, `navigator.vendor`, `appVersion`, `oscpu` if present
- **Hardware:** `hardwareConcurrency`, `deviceMemory`, `maxTouchPoints`, `WebGL` vendor + renderer (unmasked), WebGL `MAX_TEXTURE_SIZE`, WebGL extension count, `screen.width/height/availWidth/availHeight`, `devicePixelRatio`, `colorDepth`, `pixelDepth`, `orientation`
- **Graphics fingerprint:** a **canvas render hash** — draw fixed text and shapes to an offscreen canvas, hash the pixel data, print the first 8 hex chars. This is a real, well-known tracking technique and it is the most unnerving true item on the board
- **Locale/time:** timezone, UTC offset, `navigator.languages` joined, locale, 12/24-hour
- **Network:** `connection.effectiveType`, `downlink`, `rtt`, `saveData`
- **Power:** battery level, charging state, **charging time remaining** and **discharge time** when exposed
- **Media:** counts of audio/video input and output devices, plus **supported codec list** from `MediaRecorder.isTypeSupported` (report how many of ~10 are supported) — never the device labels
- **Environment:** `screen` vs window size, scrollbar width proxy, `prefers-color-scheme`, `prefers-reduced-motion`, `prefers-contrast`, `doNotTrack`, `cookieEnabled`, storage estimate (`navigator.storage.estimate()` — quota only, no usage detail), `Intl` resolved locale
- **Permissions API:** `navigator.permissions.query` for `geolocation`, `camera`, `microphone`, `notifications` — reading a **state** is not a request and shows no prompt. Print `PROMPT` / `GRANTED` / `DENIED` per row. This is true and it is the single best line on the board: *the page knows what you are about to say yes to.*

**Layout — it will not fit as a static grid, so do not try.** Build a **collection stream**: rows cascade in fast (3 staggered columns on a phone, 2 on 320px), scroll-free, filling the screen for ~4s, then the stream *condenses* into the ordered four-group board. Above the board a single counter, live:

```
<n> FIELDS READ · 0 PERMISSIONS GRANTED
```

If a field cannot be read, it does not appear in the stream — the counter counts only what was actually read. Never inflate it.

**Hard rules:** every value is read from the device. Nothing is requested, nothing is stored, nothing is sent. No canvas value is ever uploaded — it is hashed locally and shown. The `· DERIVED` and "estimate" labels stay on anything inferred.

---

## 10. TONE GUARDRAILS FOR ALL COPY





- Present tense. Short sentences. No exclamation marks.
- Address the reader as "you". Never "the user".
- Never claim to actually be spying. Never fabricate data.
- The single sentence that must always survive any edit: **"Nothing left this device. Nothing was recorded."**
