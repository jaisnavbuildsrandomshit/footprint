# THE FOOTPRINT

A phone-first, self-playing web pitch about smartphone app permissions. It opens from a QR code, runs about two and a half minutes, and plays as a short film in which an anonymous app, its identity redacted, takes your location without asking, then requests your camera and microphone one at a time. Each choice you make is shown back to you as a visible footprint, and the film ends by showing you that nothing left the device and nothing was recorded. It is static HTML, CSS, and JavaScript with no build step and no dependencies. It makes no network calls except an anonymous visit counter (see [Visitor analytics](#visitor-analytics)).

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

The page counts two numbers with [Abacus](https://abacus.jasoncameron.dev), a free public counter that needs **no account**:

- **Visits:** +1 every time someone starts the film.
- **New phones:** +1 only the first time a phone opens the film.

**See the numbers:** open `https://<user>.github.io/<repo>/?stats`. Opening that page does not count.

**What is sent:** a bare request to the counter when the film's opening gate appears. It has no cookie, no referrer, no device details, no permission answers, and no camera or microphone data. Like any server, the counter sees an IP address. The presenter screen (`?present`), `?test`, `?stats`, `?speed` and `localhost` are not counted.

**What is stored:** to count a phone as new only once, the page keeps one flag (`fp-seen`) in that browser's local storage. It says only "this phone has been here". Clearing website data removes it, and that phone then counts as new again. Private browsing tabs also count as new each time.

**The ending stays true:** the reveal says "Nothing you gave left this device", and the end card names the visit count and the flag.

**Turn it off:** in `index.html`, change `connect-src https://abacus.jasoncameron.dev;` to `connect-src 'none';`.

**Limits:** a free public counter has no uptime guarantee. If `?stats` shows `?`, the service is down or has changed. Anyone who knows the counter name in `js/count.js` (`NS`) could add fake hits to it, so treat the numbers as a rough guide.

## Reviews

`?review` is the public review wall ("Leave a review of The Footprint pitch"). It is linked from a **LEAVE A REVIEW** button at the top of the start screen and from the film's end screen, so the film's one QR code reaches it. A review is a name, a 1 to 5 rating, an optional "what got you" pick and an optional comment (280 characters). Every review is shown to everyone on that page, newest first, and the page refreshes it every 5 seconds.

Reviews are kept in one public JSON document on jsonblob.com (no account). Its id is `BLOB` at the top of `js/review.js`. To create it, open `?review&setup` once in a normal browser and tap CREATE. Limits of a no-signup store: anyone who reads the code could rewrite or wipe the list, and jsonblob may delete documents nobody opens for a long time. Each rating is also added to the anonymous counter, so `?stats` keeps the count and the average even if the list is lost. A phone that has posted keeps one flag (`fp-reviewed`) so it posts only once.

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
