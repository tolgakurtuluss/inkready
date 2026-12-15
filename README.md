# InkReady

**Make any book ready for your e-reader.** Kindle, Kobo, PocketBook, tolino, Onyx Boox, reMarkable, Nook or any other EPUB reader.

**[Open the app](https://tolgakurtuluss.github.io/inkready/web/)** · [Website](https://tolgakurtuluss.github.io/inkready/) · [Try a sample book](https://tolgakurtuluss.github.io/inkready/web/?sample=1) · [Android APK](https://github.com/tolgakurtuluss/inkready/releases/latest) · [Türkçe](#türkçe)

![InkReady converting a sample book for a Kindle Colorsoft, then for a Kobo](assets/demo.gif)

- Everything runs on your device. Files are never uploaded, and it works offline once opened.
- EPUB to **AZW3** for Kindle (the format a Kindle opens over USB), **KEPUB** for Kobo, PDFs cropped or reflowed for small screens, comics to CBZ or PDF.
- 38 device profiles, installable on Android, Windows, macOS, Linux and iPhone, plus a command line tool.

### Guides

- [Kindle doesn't show your EPUB? Here's why, and the fix](https://tolgakurtuluss.github.io/inkready/guides/kindle-not-showing-epub.html)
- [Convert EPUB to AZW3 without uploading the book](https://tolgakurtuluss.github.io/inkready/guides/epub-to-azw3.html)
- [Make KEPUB files for Kobo](https://tolgakurtuluss.github.io/inkready/guides/kobo-kepub.html)
- [Read PDFs on a small e-reader screen](https://tolgakurtuluss.github.io/inkready/guides/pdf-on-e-reader.html)

## Install

| Where | How |
|---|---|
| **Android** | Download the `.apk` from [Releases](https://github.com/tolgakurtuluss/inkready/releases) and open it. |
| **Windows, macOS, Linux, ChromeOS** | Open the web app in Chrome or Edge and choose **Install app**. It works offline afterwards. |
| **iPhone, iPad** | Open the web app in Safari, tap **Share → Add to Home Screen**. |
| **E-reader browsers** (Kobo, PocketBook InkPad, Kindle, tolino) | The site opens a simple e-reader page automatically: type the Wi-Fi inbox address and tap a book. |
| **Command line** | `npm install -g github:tolgakurtuluss/inkready` (Node.js 20+). |

The interface is in English, with Turkish available from the language menu. An **e-ink mode** (the half-circle button) switches to pure black and white with bigger buttons, for Boox and other e-ink tablets; it turns on by itself on screens that report slow refresh.

## What it does

Pick your device and drop files. InkReady chooses the best output for that device and tells you how to get it there.

| You add | You get |
|---|---|
| EPUB | Repaired EPUB (fixes the usual Send to Kindle / reader rejections). On Kobo: **KEPUB** (`.kepub.epub`). On Kindle: **AZW3**, the format a Kindle opens when copied over USB (repaired EPUB stays available for Send to Kindle) |
| TXT, Markdown, HTML, Word (DOCX), LibreOffice (ODT), FB2 | EPUB with chapters and a table of contents (KEPUB on Kobo). Turkish/Windows encodings are fixed |
| PDF with text | Margins cropped (text stays sharp), two-column papers split, or reflowable EPUB/KEPUB (experimental) |
| Scanned PDF | Re-paginated to your screen size, two-page scans split, contrast tuned for e-ink |
| CBZ/ZIP, JPG/PNG (comics, manga) | **CBZ** with ComicInfo.xml for Kobo, PocketBook and Boox; screen-sized **PDF** for Kindle, tolino, reMarkable, Nook. Borders cropped, spreads split (right-to-left for manga), grayscale on B/W screens |
| MOBI, AZW3, KFX, CBR, DjVu, RTF | Kept as is when your device opens it natively, otherwise a clear note on what to do |

38 device profiles with screen sizes, plus a custom screen size. DRM-protected and encrypted files are refused.

## Getting books onto the device

The web app shows the methods for the device you picked. In short:

| Device | Fastest way |
|---|---|
| Kindle | **AZW3 over USB** into `documents` (2024 and newer Kindles connect as MTP: on a Mac use OpenMTP or Android File Transfer), or the Wi-Fi inbox. EPUB only through Send to Kindle on the web (200 MB) or email (25 files, 50 MB per email); sent books show under Library → Documents |
| Kobo | Dropbox sync (Forma, Sage, Elipsa, Libra Colour; Clara needs Kobo Plus), **InkReady Wi-Fi inbox** in the Kobo browser, USB |
| PocketBook | Send-to-PocketBook email (`name@pbsync.com`), PocketBook Cloud, Wi-Fi inbox, USB |
| tolino | tolino webreader upload → cloud sync (EPUB, PDF), USB |
| Boox | BOOXDrop on the same Wi-Fi, send2boox (push.boox.com), Android share, Wi-Fi inbox |
| reMarkable | my.remarkable.com upload (PDF/EPUB, 100 MB), app share, USB web interface |

On phones the **Share** button hands the converted file straight to the Kindle, Kobo, reMarkable or Boox app, mail or Dropbox (where the browser can share that file type). Installed on Android, InkReady also shows up in the share sheet, so you can send a book to it from your downloads or a chat app.

### Kindle doesn't show my book?

- **EPUB copied over USB never appears on a Kindle** (Colorsoft, Paperwhite and the rest). Pick **Kindle AZW3** in InkReady and copy the `.azw3` into the `documents` folder, then eject the Kindle.
- **2024 and newer Kindles connect as MTP devices.** Windows and Linux see them as usual; on a Mac use OpenMTP or Android File Transfer.
- **Send to Kindle takes EPUB, not AZW3.** Books sent that way show under Library → Documents (check the filter), and the sending address must be on your approved list.
- **Kindle Colorsoft** shows PDFs copied over USB in black and white, a known limit of the device.

## Command line (npm)

The same converters run anywhere Node.js 20 or newer runs: Windows, macOS, Linux, or an Android terminal app.

```sh
npm install -g github:tolgakurtuluss/inkready
```

Or run it once without installing:

```sh
npx github:tolgakurtuluss/inkready book.epub --device kobo
```

```sh
inkready book.txt notes.docx --device kobo        # convert (KEPUB for Kobo)
inkready ui                                       # open the full web app locally
inkready ui --lan                                 # …plus a Wi-Fi inbox for your e-reader
inkready inbox *.epub                             # just serve books to the e-reader browser
inkready send --to kindle *.epub                  # email to Send to Kindle / Send-to-PocketBook
inkready devices                                  # list device ids
inkready config                                   # where the email settings live
```

**Wi-Fi inbox:** `inkready ui --lan` prints an address and a QR code such as `http://192.168.1.20:8788/a1b2c3/`. Convert in the web app, tap **Send to Wi-Fi inbox**, then open that address in your e-reader's browser and tap the book. It works with Kobo, PocketBook, Boox and other readers with a browser. Kindle's browser only downloads .azw/.mobi/.txt, so the inbox shows a Kindle only its AZW3 books and offers them as `.azw`. The inbox is only reachable from your own network, behind a random path, and only while the command runs.

**Email:** `inkready config` prints a settings template for `~/.config/inkready/config.json` (SMTP server, from address, saved targets like `kindle` and `pocketbook`). The password comes from the `INKREADY_SMTP_PASS` environment variable. Large batches are split to stay under each service's limits. `--dry-run` shows what would be sent. Add `--send kindle` to a convert command to convert and send in one go. For Send to Kindle, your sending address must be on the approved list in your Amazon account.

The old `kindle-donustur` command still works as an alias.

## Development

```sh
npm ci
npm test          # text formats, KEPUB, device recommendations
npm run test:pdf  # PDF and comic paths (in Node, with a canvas shim)
npm run test:ui   # loads the web app in jsdom and converts files
npm run vendor    # refresh web/vendor from node_modules
npm run ui        # local web app at http://127.0.0.1:8787
```

Structure: `web/core` holds the converters (shared by the web app and the CLI), `web/core/browser` the canvas-based PDF and comic code, `bin/cli.js` the command line, `docs/RESEARCH.md` the research notes and roadmap.

Android app: see [docs/ANDROID.md](docs/ANDROID.md). Releases: bump the version in `package.json`, `web/core/version.js` and `web/sw.js` (the tests check they match), then push a tag such as `v0.3.0`; `.github/workflows/release.yml` builds the APK, the offline web ZIP and the npm package and publishes them as a GitHub Release. Product ideas and the roadmap: [docs/PRODUCT.md](docs/PRODUCT.md).

Pushing to `main` runs the tests and deploys `web/` to GitHub Pages when Settings → Pages → Source is **GitHub Actions** (the app is then at `/inkready/`). If Pages is set to deploy from the `main` branch instead, the root `index.html` forwards to the app at `/inkready/web/`.

## Contributing

Bug reports, device profiles, translations and guides are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md). The website (landing page and guides) is generated by `scripts/site.mjs`: edit it and run `npm run site`.

## License

MIT

---

## Türkçe

**InkReady**, kitap ve belgelerini e-okuyucuna hazırlar: Kindle, Kobo, PocketBook, tolino, Boox, reMarkable, Nook ve diğerleri. Arayüz varsayılan olarak İngilizce; Türkçe sağ üstteki dil menüsünden seçilir.

- Web: **[uygulamayı aç](https://tolgakurtuluss.github.io/inkready/web/)** ya da [Türkçe tanıtım sayfası](https://tolgakurtuluss.github.io/inkready/tr/). Elinde kitap yoksa [örnek kitapla dene](https://tolgakurtuluss.github.io/inkready/web/?sample=1). Dosyalar cihazından çıkmaz. Chrome/Edge'de "Uygulamayı kur" ile bilgisayara, Safari'de Paylaş → Ana Ekrana Ekle ile iPhone'a kurulur ve çevrimdışı çalışır.
- Android: [Releases](https://github.com/tolgakurtuluss/inkready/releases) sayfasından `.apk` dosyasını indirip aç.
- E-okuyucu tarayıcısı (Kobo, PocketBook InkPad, Kindle, tolino) siteyi açınca otomatik olarak sade e-okuyucu sayfasına gider.
- Cihazını seç, dosyaları bırak: Kobo için KEPUB, Kindle için AZW3 (Kindle USB ile kopyalanan EPUB'ı göstermez; EPUB yalnızca Send to Kindle ile gider), çizgi roman için Kobo/PocketBook/Boox'ta CBZ, diğerlerinde ekran boyutunda PDF yapar.
- Telefonda **Paylaş** düğmesi dosyayı doğrudan Kindle, Kobo, reMarkable ya da Boox uygulamasına verir. Android'de uygulama olarak kurunca paylaş menüsünde de çıkar.
- Komut satırı: Node.js 20+ olan her yerde (Windows, macOS, Linux, Android terminali) `npm install -g github:tolgakurtuluss/inkready`. `inkready kitap.epub --device kobo` ile dönüştür, `inkready ui --lan` ile Wi-Fi kutusunu aç; yazılan adresi (ya da QR'ı) Kobo/PocketBook/Boox tarayıcısında açıp kitaba dokunman yeterli.
- E-posta ile gönderme: `inkready config` ile ayar dosyasını oluştur, parolayı `INKREADY_SMTP_PASS` değişkenine koy, `inkready send --to kindle kitap.epub`.
- Rehberler: [Kindle EPUB göstermiyor](https://tolgakurtuluss.github.io/inkready/tr/rehber/kindle-epub-gorunmuyor.html), [EPUB'ı yüklemeden AZW3'e çevir](https://tolgakurtuluss.github.io/inkready/tr/rehber/epub-azw3-donustur.html), [Kobo için KEPUB](https://tolgakurtuluss.github.io/inkready/tr/rehber/kobo-kepub.html), [PDF'yi e-okuyucuya uydur](https://tolgakurtuluss.github.io/inkready/tr/rehber/e-okuyucuda-pdf.html).
- Katkı: [CONTRIBUTING.md](CONTRIBUTING.md).
