# THE FOOTPRINT

A phone-first, self-playing web pitch about smartphone app permissions. It opens from a QR code, runs about two and a half minutes, and plays as a short film in which an anonymous app, its identity redacted, takes your location without asking, then requests your camera and microphone one at a time. Each choice you make is shown back to you as a visible footprint, and the film ends by showing you that nothing left the device and nothing was recorded. It is static HTML, CSS, and JavaScript with no build step and no dependencies. It makes no network calls, except one optional anonymous visit count (see [Visitor analytics](#visitor-analytics)).

The film is **silent**. It has no spoken narration. Its narration is on-screen kinetic type, and a synthesised score is an optional enhancement. Every line is fully readable with sound off.

## Run it locally

```
node serve.mjs
```

Then open `http://localhost:5173`. Node 18 or newer is required. There is nothing to install.

## Why it must be served over HTTPS on a real phone

Browsers only allow the camera and microphone on a **secure origin**: `https://` or `localhost`. If you open the page from a plain `http://` address on a phone (for example, a LAN IP such as `http://192.168.1.20:5173`), the permission prompts never appear. The film still runs, but the camera and microphone scenes show as denied or unsupported. This is the most common reason the project looks broken on a phone. Use the GitHub Pages URL below, which is HTTPS, or a tunnel that gives you HTTPS.

## Fullscreen takeover (and why iPhone needs one extra step)

The page asks the browser for fullscreen from the opening tap (the "TAP ANYWHERE TO SYNC" gate). Browsers forbid fullscreen without a user gesture, so that tap is required. It is not a bug, and the page cannot skip it.

- **Android Chrome and desktop browsers** get a genuine fullscreen takeover from that tap.
- **iPhone Safari cannot fullscreen a web page at all.** Apple does not expose the fullscreen API to ordinary web pages on iPhone, and no page can work around that. The only real fix is to install the page to the home screen: tap **Share → Add to Home Screen**, then launch THE FOOTPRINT from its icon. An installed web app opens with no browser chrome. The page shows this hint itself on the reveal screen when it detects iOS.
- **The hidden URL bar is the browser's decision.** Browsers hide the address bar when they choose to. No page can force it to hide or stay hidden, so do not expect it to behave the same on every device.

## Deploy to GitHub Pages

1. Create a **public** repository on GitHub (for example, `footprint`).
2. Push these files to its `main` branch: `index.html`, `manifest.webmanifest`, `icon.svg`, `css/`, `js/`, `audio/`, `README.md`, `serve.mjs`, `.gitignore`. Do not push `.codegraph/` or `node_modules/`; `.gitignore` excludes them.
3. In the repository, go to **Settings → Pages**.
4. Under **Build and deployment**, set **Source** to *Deploy from a branch*, choose branch **`main`**, folder **`/ (root)`**, and save.
5. Wait about a minute. The site is live at `https://<user>.github.io/<repo>/`.

Open that URL on your phone to test it. Remember to replace `<user>` and `<repo>` with your GitHub username and repository name.

## Visitor analytics

The page can count visits with [GoatCounter](https://www.goatcounter.com), a free, open-source, cookieless counter. It is **off by default**.

**What you see** in the GoatCounter dashboard: total visits, unique visitors per day, browsers, operating systems (so iPhone vs Android), countries, and referring sites.

**What is sent:** one request when the film's opening gate appears, carrying the page path, the page title, and the referring site if there is one. Nothing else: no cookie, no local storage, no screen size, no permission answers, no camera or microphone data, no score. GoatCounter reads browser, OS and country from the request itself and counts unique visitors with a hash that it rotates every day, so no device gets a lasting ID. The presenter screen (`?present`), `?test`, `?speed`, and `localhost` are not counted.

**The ending changes to stay true.** With counting on, the reveal reads "Nothing you gave left this device. None of it was recorded." and the end card says that one anonymous visit count was sent. With counting off, the original lines are shown.

**About "new devices":** GoatCounter's unique visitors are counted per day, so one phone that opens the page on two different days counts as a visitor on each day. Without a cookie or a stored ID, nothing can tell a returning phone from a new one over a longer period. That is the privacy trade-off the film is about.

### Turn it on

1. Sign up at goatcounter.com and pick a code, for example `footprint`. Your dashboard is then at `https://footprint.goatcounter.com`.
2. In `index.html`, add that address to `img-src` in the Content-Security-Policy line:
   ```
   img-src 'self' data: https://footprint.goatcounter.com;
   ```
   That is the only edit. `js/count.js` reads the address from the policy, and the policy is also what lets the browser send the request. Leave `connect-src 'none'` as it is.
3. Push, open the GitHub Pages URL on a phone, and check the dashboard. A visit can take a minute or two to show up.

To turn counting off, remove the address from `img-src`.

## Make and print the QR code

The QR code is generated in the page itself. No library and no online QR service is involved.

1. On a desktop browser, open `https://<user>.github.io/<repo>/?present`. The wide-screen layout shows the presenter screen with the QR code for the current page URL.
2. To print it, use the browser's print command (Ctrl+P or Cmd+P) and print the presenter screen, or take a screenshot of the QR code.
3. To make a QR code for a different URL, open `?present` on that URL. The code always matches the address in the browser bar, so nothing needs regenerating by hand.

Before you present, check that the QR code scans with a phone camera and opens the HTTPS URL.

## Query flags

| Flag | What it does |
|---|---|
| `?present` | Presenter screen for desktop: full-screen QR code, title, and preflight checklist. |
| `?safe=1` | Simulates every permission. It never calls the camera or microphone APIs. The same script and branches run with fake outcomes. Use it for rehearsal, or when you cannot grant permissions. |
| `?test=1` | Diagnostics card: shows support for `getUserMedia`, `navigator.permissions`, `navigator.wakeLock`, fullscreen, notifications, secure context, `dvh`, and reduced motion. |
| `?speed=1` | Development only. Removes the typewriter effect and waits, so you can reach the end quickly. |

Flags can be combined, for example `?safe=1&test=1`.

### On-screen text cue list

This is the script, one row per on-screen line, with its cue id. The text is what the viewer reads on screen. It is a spoiler for the film.

| Id | Line |
|---|---|
| `boot.1` | Link established. |
| `open.1` | You have not given me anything yet. |
| `open.2` | Look at how much I have. |
| `open.3` | Screen. Clock. Battery. How fast you scroll. |
| `open.4` | That was free. That was the polite part. |
| `open.x` | You already gave these away. Not to me. *(conditional: only if camera or mic permission is already granted)* |
| `tgt.1` | One hundred million downloads. |
| `tgt.2` | It wants your location. Your camera. Your microphone. Your contacts. |
| `tgt.3` | It will never tell you why. |
| `geo.ask` | First. It wants to know where you are standing. What do you do. |
| `geo.allow` | Noted. That is the last time you will know where you are and it will not. |
| `geo.deny` | Good. One. You are already cleaner than most. |
| `cam.ask` | Now it wants to see. |
| `cam.ask2` | Do you want me looking at you. |
| `cam.allow` | I am not the one holding this. Someone else is. Right now. From your pocket. |
| `cam.deny` | Denied. I like you. |
| `mic.ask` | Now it wants to hear. |
| `mic.ask2` | Everything in this room. |
| `mic.ask3` | Not the words you meant to say. The ones you did not. |
| `mic.allow` | That is you. Right now. Being kept. |
| `mic.deny` | Clean. Nothing kept. Stay like this. |
| `rec.1` | Here is what you spent. |
| `rec.2` | Contacts. No web page can ask. An installed app. One tap. |
| `rev.1` | Nothing left this device. Nothing was recorded. *(with visit counting on: Nothing you gave left this device. None of it was recorded.)* |
| `rev.2` | I am not the one watching you. I am the one who noticed. |
| `rev.3` | Now go take the rest back. |

Nothing left this device. Nothing was recorded.
