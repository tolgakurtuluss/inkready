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
6. **Posts**: read each community's rules on self-promotion first, post once, and answer comments.
