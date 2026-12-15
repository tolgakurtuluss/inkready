# Research notes and roadmap

Notes behind InkReady's device profiles and sending options, collected in December 2026. Screen sizes are best-known values for each model's black-and-white layer; the app has a custom size for anything missing or wrong.

## Formats each family opens

| Family | Best reflowable | Comics | Also opens natively | Notes |
|---|---|---|---|---|
| Kindle | AZW3 over USB; EPUB only via Send to Kindle (converted by Amazon) | PDF | Over USB: AZW3, AZW, MOBI, PRC, PDF, TXT, KFX. EPUB copied over USB is never shown. Send to Kindle: EPUB, PDF, TXT, RTF, HTML, images, not AZW3/MOBI | Send to Kindle no longer takes MOBI. Common EPUB rejections: missing language, missing XML encoding declaration, links to `<body>` ids, `<img>` without `src` |
| Kobo | KEPUB (`.kepub.epub`) | CBZ | EPUB 2/3, PDF, MOBI, TXT, HTML, RTF, CBZ, CBR, JPEG/PNG/GIF/BMP/TIFF | KEPUB brings faster page turns, time left per chapter, reading stats and footnote pop-ups. Plain EPUB uses a different engine with better hyphenation |
| PocketBook | EPUB | CBZ | FB2, MOBI, DjVu, DOCX, RTF, TXT, HTML, CBR, PDF | |
| tolino | EPUB | PDF | PDF, TXT, MOBI, CBZ, CBR over USB; cloud takes EPUB and PDF | |
| Onyx Boox | EPUB | CBZ | Almost everything (Android) | |
| reMarkable | EPUB | PDF | PDF, EPUB | Web upload limit 100 MB |
| Nook | EPUB | PDF | PDF | USB only for own files |

## Sending without a cable

| Method | Devices | Limits and catches |
|---|---|---|
| Send to Kindle web | Kindle | 200 MB per file |
| Send to Kindle email | Kindle | 25 files and 50 MB per email; the sender must be on the approved list |
| Send-to-PocketBook email | PocketBook | `name@pbsync.com`; unknown senders need confirmation; files land in "Send-to-PocketBook" |
| Dropbox | Kobo Forma, Sage, Elipsa, Elipsa 2E, Libra Colour (Clara needs Kobo Plus) | Folder Apps/Rakuten Kobo, then Sync on the device |
| tolino webreader | tolino | Upload EPUB/PDF to the cloud, sync the reader |
| BOOXDrop / send2boox | Boox | BOOXDrop needs the same Wi-Fi; send2boox at push.boox.com (US) or eur.boox.com (EU) |
| my.remarkable.com, apps | reMarkable | PDF/EPUB, 100 MB |
| Web Share API (Share button) | Any device with an app on the phone | Chrome 128+, Edge 93+, Safari 14+; Firefox only behind a flag. Chrome only shares some file types (PDF, text, images); EPUB and CBZ may not be shareable, so the button only shows when the browser says it can share that file |
| e-reader browser download (InkReady Wi-Fi inbox) | Kobo, PocketBook, Boox, Kindle, others with a browser | Kindle's browser only downloads .azw/.mobi/.prc/.txt (since firmware 5.16.4); the inbox offers AZW3 to it as .azw |

### Why there is no "one tap straight to the device" from the website

Every vendor's own push service needs the user's account: Amazon, Kobo/Dropbox, PocketBook, tolino and Boox all require signing in, and none offers a public API a static web page could call. A static site on GitHub Pages also cannot send email. So InkReady offers the closest things that need no server and no account sharing:

1. **Share button** on phones: one tap hands the file to the vendor's app (Kindle, Kobo, reMarkable, Boox), mail or Dropbox.
2. **Android share target**: install the web app and share any book to it from a chat app or Downloads.
3. **Wi-Fi inbox** from the CLI: the e-reader's own browser downloads the book from your phone or computer over the local network (the same idea as send2ereader, without a public server).
4. **Email from the CLI** with the user's own SMTP account, for Send to Kindle and Send-to-PocketBook.

## Roadmap ideas

- **Hosted inbox like send2ereader**: a tiny server (e.g. on a free tier) that gives a 4-letter code; the e-reader browser opens the site, the phone uploads, the e-reader downloads. Needs hosting, abuse limits and auto-deletion.
- **Dropbox upload** for Kobo: OAuth in the browser (PKCE) and an upload straight into Apps/Rakuten Kobo. Needs a registered Dropbox app.
- **Calibre-style covers**: generate a cover image for books that have none.
- **Smart punctuation and hyphenation hints** for KEPUB (kepubify has both).
- **Fixed-layout EPUB for comics** on Kindle, as KCC does, for page-turn speed.
- **AZW3 (KF8) output** is built in (`web/core/azw3.js`), written from the public format descriptions and checked with calibre. **KFX** output is not possible without Amazon's tools; leave it to Send to Kindle.
- **More input formats**: CBR (needs a RAR decoder in WebAssembly), DjVu to PDF, old .doc.

## Sources

- Amazon, "Learn How to Use Your Send to Kindle Email Address" (25 files, 50 MB per email) and "Learn About Sending Documents to Your Kindle Library" (supported types).
- Kobo Help, "File formats your Kobo eReader and Kobo Books app support": https://help.kobo.com/hc/en-us/articles/360017763713
- tolino FAQ, side loading and cloud upload: https://mytolino.com/faq/how-can-i-import-books-ive-already-purchased-or-upload-my-own-content-onto-the-tolino-ereader-side-loading/
- kepubify (KEPUB conversion): https://github.com/pgaskin/kepubify
- send2ereader (browser-based sending to Kobo/Kindle): https://github.com/daniel-j/send2ereader
- Kindle Comic Converter (device profiles, CBZ/PDF output): https://github.com/ciromattia/kcc
- Kindle formats over USB (EPUB not read when sideloaded): https://flaviocopes.com/apps/tutorials/kindle-usb-file-formats/
- Kindle Colorsoft shows no colour on sideloaded PDFs: https://blog.the-ebook-reader.com/2024/11/11/
- 2024 Kindles still sideload over USB, as MTP devices: https://www.androidauthority.com/2024-kindle-sideloading-3494778/
- Kindle browser download limits (.azw/.prc/.mobi/.txt only): https://www.mobileread.com/forums/showthread.php?p=4374008
- KF8 container (PalmDB, MOBI/EXTH headers, FDST, skeleton/fragment indexes): https://wiki.mobileread.com/wiki/MOBI and https://wiki.mobileread.com/wiki/KF8
- Web Share API: https://web.dev/articles/web-share
- PocketBook model list and resolutions: https://www.wikiwand.com/en/articles/PocketBook
