# Launch checklist

Steps to help people find InkReady. The repository side is done; the rest needs the maintainer's own accounts.

## Done in the repository

- Landing page in English and Turkish, with screenshots, a demo GIF and a "Try a sample book" button.
- Four guides in each language that answer common searches: Kindle not showing EPUB, EPUB to AZW3 without uploading, KEPUB for Kobo, PDFs on small screens.
- Share image (`assets/og.png`) and tags, so links show a preview card in chats and social networks.
- `sitemap.xml` and `robots.txt` for search engines.
- Contribution guide, code of conduct, security note, issue forms and a pull request template.

## Maintainer's steps

1. **Social preview on GitHub**: Settings → General → Social preview → upload `assets/social-preview.png`. GitHub only takes it from the web page.
2. **Google Search Console**: add `https://tolgakurtuluss.github.io/inkready/` as a URL-prefix property, verify with the HTML tag method, and submit `sitemap.xml`. Bing Webmaster Tools can import it from Google.
3. **AlternativeTo**: add InkReady as an alternative to calibre, Kindle Comic Converter and online converters, with the screenshots from `assets/`.
4. **Permanent APK signing key** (see `docs/ANDROID.md`) before submitting to F-Droid or Google Play.
5. **npm**: `npm publish` makes `npx inkready` work. The name was free in December 2026.
6. **Posts**: read each community's rules on self-promotion first, post once, and answer comments. Drafts below.

## Draft posts

### Reddit (r/ereader, r/kobo, r/kindle) and MobileRead

> **I made a free, open-source converter that prepares books for any e-reader, right in the browser**
>
> Getting my own files onto an e-reader in the right format kept taking several tools, so I built InkReady. You pick your device, drop files, and it makes the right format: AZW3 for Kindle (so books copied over USB actually show up), KEPUB for Kobo, PDFs cropped or split for small screens, comics as screen-sized CBZ or PDF.
>
> Everything runs on your device; nothing is uploaded. It works offline, installs as an app, and there's an Android APK and a command line version.
>
> https://tolgakurtuluss.github.io/inkready/
>
> It refuses DRM-protected files. Feedback and device requests are very welcome, especially screen sizes for models I don't own.

### Show HN

> **Show HN: InkReady – convert e-books for Kindle/Kobo in the browser, no upload**
>
> InkReady turns EPUB, PDF, Word, TXT and comics into the best format for a specific e-reader. It writes Kindle AZW3 (KF8) in plain JavaScript, so the whole conversion happens client-side. It's a static PWA on GitHub Pages, also packaged as an Android app and an npm CLI. MIT licensed.

### Türkçe forumlar (DonanımHaber, Technopat)

> **Kitapları Kindle, Kobo ve diğer e-okuyuculara hazırlayan ücretsiz, açık kaynak bir araç yaptım**
>
> Kendi dosyalarımı e-okuyucuya doğru biçimde atmak için hep birkaç araç gerekiyordu, InkReady'yi bu yüzden yazdım. Cihazını seçiyorsun, dosyayı bırakıyorsun, doğru biçimi kendisi yapıyor: Kindle için AZW3 (USB ile atınca kitap gerçekten görünüyor), Kobo için KEPUB, küçük ekrana göre kırpılmış PDF, çizgi romanlar için CBZ.
>
> Her şey cihazında çalışıyor, hiçbir dosya yüklenmiyor. Çevrimdışı da çalışıyor; Android APK'sı ve komut satırı sürümü de var.
>
> https://tolgakurtuluss.github.io/inkready/tr/
>
> DRM'li dosyaları açmıyor. Görüş ve cihaz istekleri için GitHub'a yazabilirsiniz.
