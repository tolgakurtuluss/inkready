# InkReady: product notes and roadmap

## What InkReady is

One place to make any book or document readable on any e-reader, from any device,
without uploading anything. The pieces exist elsewhere but are scattered: Calibre is
powerful but a heavy desktop app; kepubify, KCC and k2pdfopt each do one job on a
computer; Send to Kindle and send2ereader move files but don't fix them. InkReady
puts the fixing and the sending in one installable app that also runs on a phone.

**Positioning:** private by design (conversion never leaves the device), works with
every major e-reader, free and open source at its core.

## Where it runs today

| Surface | Status |
|---|---|
| Web app / PWA (GitHub Pages) | Offline after the first visit, installable on Android, desktop and iOS, share target on Android |
| Android APK (Capacitor) | Built by the Release workflow; Save to Documents/InkReady and native Share |
| E-reader browsers | Simple ES5 page, automatic redirect, Wi-Fi inbox address entry |
| Command line (npm) | Convert, Wi-Fi inbox with QR, email to Send to Kindle / Send-to-PocketBook |

## Roadmap

### Next (small, high value)

1. **Share into the Android app.** Intent filters for SEND and VIEW plus a small plugin,
   so "Share → InkReady" and "Open with InkReady" work in the APK like they do in the PWA.
2. **Library history.** Keep converted books in IndexedDB so they can be re-sent later.
3. **Cover and metadata editor.** Pick a cover image, series and number (Kobo and
   Kindle both show series).
4. **Font and layout presets for e-ink.** Embed a reading font, set margins and line
   height in the generated EPUB/KEPUB.
5. **Permanent APK signing key** (docs/ANDROID.md) so releases update in place.

### Then (needs a tiny server)

The static site cannot push a file to a device by itself: e-reader browsers can only
*download*. A small relay solves "send from phone, pick up on the reader" anywhere,
not only on the same Wi-Fi:

- **Send by code.** The phone uploads the converted book to a relay and gets a short
  code; the e-reader page (reader.html) asks for the code and downloads the book.
  Files are deleted after the first download or 24 hours. To keep the privacy promise,
  the book can be encrypted in the browser with a key that stays in the link fragment
  (never sent to the server). A Cloudflare Worker with KV or R2 is enough; their free
  tier covers personal use.
- **Send to Kindle without leaving the app.** The relay emails the book from a fixed
  InkReady address that the user approves once in their Amazon account (the same
  approach "push to Kindle" services use). The same works for Send-to-PocketBook.
- **Web articles and newsletters to e-book.** Paste a link (or forward a newsletter)
  and get a clean EPUB/KEPUB; a daily digest delivered to the reader is a natural
  paid feature. Needs the relay because browsers block cross-site fetches (CORS).

### Later

- **OCR for scanned PDFs** with tesseract.js (WebAssembly), turning scans into
  reflowable EPUB. Heavy, so optional and on demand.
- **Desktop installers** (Tauri: .msi, .dmg, AppImage) for people who don't use PWAs.
- **Google Play and F-Droid** listings (see below).
- **KOReader / Calibre plugins** that call the same converters.

## Making it a product

Keep the converter free and open; charge for things that cost money to run or save
real time.

| Model | What is paid | Notes |
|---|---|---|
| Free + Pro subscription | Send by code beyond a free quota, Send to Kindle relay, article/newsletter delivery, OCR batches | Recurring revenue matches recurring server costs |
| One-time "supporter" unlock | Same Pro features, or just a thank-you badge | Popular with e-reader users who dislike subscriptions |
| Donations | GitHub Sponsors, Ko-fi, Buy Me a Coffee | Good from day one; costs nothing to set up |
| B2B / white label | Schools, libraries, publishers converting documents for e-ink devices; e-ink tablet makers bundling the app | Organizations pay for a solved workflow, support and their own branding |

Prices and store fees change, so check them when you decide. Google Play needs a
one-time developer registration and a privacy policy; F-Droid is free but builds from
source (InkReady qualifies: no trackers, no proprietary libraries).

## Getting it in front of people

- **Communities where the problem lives:** r/kobo, r/kindle, r/ereader, r/eink,
  r/Onyx_Boox, r/pocketbook, MobileRead forums. Lead with a concrete win
  ("turn any PDF into KEPUB on your phone, no upload").
- **Launches:** Show HN, Product Hunt, AlternativeTo (as a Calibre alternative for phones).
- **Search:** one landing page per device + task ("convert PDF for Kobo Clara",
  "fix EPUB rejected by Send to Kindle"). The device list already holds the data.
- **Turkish audience:** DonanımHaber and Ekşi e-okuyucu threads; Turkish UI and
  encoding fixes are a real differentiator there.

## Trust and legal

- Keep refusing DRM-protected files and say so clearly; it protects the project.
- Use device names descriptively ("works with Kindle"), never in the app name or logo.
- Publish a short privacy policy: no uploads, no tracking. If you add analytics, use a
  cookie-free, opt-in tool, or just count release downloads on GitHub.

## Suggested next 30 days

1. Add the permanent signing key, publish v0.3.x, collect feedback from 10 real users
   on different readers (especially PocketBook InkPad and Kobo browsers).
2. Ship share-into-app on Android and the library history.
3. Prototype "send by code" on a free Cloudflare Worker; if people use it, that is the
   first Pro feature.
4. Post on two e-reader communities and one launch site; add the landing pages.
