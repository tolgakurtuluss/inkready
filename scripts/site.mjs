// Builds the public website around the app: the landing pages (English and Turkish),
// the how-to guides, sitemap.xml and robots.txt. The app itself lives in web/.
// Run with: node scripts/site.mjs   (test/run.mjs checks the committed pages are up to date)
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SITE = 'https://tolgakurtuluss.github.io/inkready/';
const REPO = 'https://github.com/tolgakurtuluss/inkready';
const VERSION = JSON.parse(readFileSync(ROOT + 'package.json', 'utf8')).version;
const LASTMOD = '2026-12-15';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const T = {
  en: {
    lang: 'en', home: '', other: 'tr/', otherName: 'Türkçe', guidesDir: 'guides/',
    nav: { guides: 'Guides', github: 'GitHub', open: 'Open the app' },
    footer: `Free and open source (MIT). Version ${VERSION}.`,
    issues: 'Report a problem',
    readerPage: 'E-reader page',
    guidesTitle: 'Guides',
    readMore: 'Read the guide',
    ctaTitle: 'Try it with your own book',
    ctaText: 'Pick your e-reader, drop a file, copy the result. Nothing is uploaded.',
    tryApp: 'Open InkReady',
    trySample: 'Try a sample book',
  },
  tr: {
    lang: 'tr', home: 'tr/', other: '', otherName: 'English', guidesDir: 'tr/rehber/',
    nav: { guides: 'Rehberler', github: 'GitHub', open: 'Uygulamayı aç' },
    footer: `Ücretsiz ve açık kaynak (MIT). Sürüm ${VERSION}.`,
    issues: 'Sorun bildir',
    readerPage: 'E-okuyucu sayfası',
    guidesTitle: 'Rehberler',
    readMore: 'Rehberi oku',
    ctaTitle: 'Kendi kitabınla dene',
    ctaText: 'E-okuyucunu seç, dosyayı bırak, sonucu kopyala. Hiçbir şey yüklenmez.',
    tryApp: "InkReady'yi aç",
    trySample: 'Örnek kitapla dene',
  },
};

// ---------- guides ----------
// Each guide exists in both languages; `pair` links the two for hreflang.
const GUIDES = [
  {
    pair: 'kindle-epub',
    en: {
      slug: 'kindle-not-showing-epub',
      title: "Kindle doesn't show your EPUB? Here's why, and the fix",
      short: "Kindle doesn't show EPUB files",
      desc: 'A Kindle never lists an EPUB copied over USB. Convert it to AZW3 in your browser, or send the EPUB with Send to Kindle.',
      body: `
<p class="lede">You copy an EPUB onto your Kindle with a cable, eject it, and the book is nowhere to be found. Nothing is broken: Kindles simply do not read EPUB files from their own storage.</p>
<h2>Why it happens</h2>
<p>Over USB a Kindle opens AZW3, AZW, MOBI, PRC, KFX, PDF and TXT. EPUB is accepted only through <strong>Send to Kindle</strong>, where Amazon converts the book on its servers before it reaches your device. An EPUB dropped into the <code>documents</code> folder is ignored by every current Kindle, including the Colorsoft, Paperwhite, Scribe and the basic Kindle.</p>
<h2>Fix 1: convert to AZW3 and copy it over USB</h2>
<ol>
<li>Open <a href="../web/">InkReady</a> and pick your Kindle model.</li>
<li>Drop your EPUB. The first option is <strong>Kindle AZW3</strong>.</li>
<li>Press Convert and download the <code>.azw3</code> file.</li>
<li>Connect the Kindle, copy the file into <code>documents</code>, then eject.</li>
</ol>
<p>The conversion runs in your browser, so the book never leaves your device. 2024 and newer Kindles connect as MTP devices, like a phone. Windows and Linux open them normally; on a Mac use OpenMTP or Android File Transfer.</p>
<h2>Fix 2: send the EPUB with Send to Kindle</h2>
<p>Send to Kindle takes EPUB through the web page (up to 200 MB) or by email (up to 25 files and 50 MB per email, from an address on your approved list). Books sent this way appear under <strong>Library → Documents</strong>, so check the filter if you cannot see them. If Amazon rejects the file, run it through InkReady's <strong>Repair EPUB</strong> first: it fixes the usual problems, such as a missing language or broken links.</p>
<h2>Still not showing?</h2>
<ul>
<li>Make sure the file ends in <code>.azw3</code> and sits in <code>documents</code>, not in a subfolder of another app.</li>
<li>Eject the Kindle before unplugging it, so it rescans its library.</li>
<li>Books with DRM from other shops cannot be converted. InkReady refuses them.</li>
<li>The Kindle Colorsoft shows PDFs copied over USB in black and white, a known limit of the device.</li>
</ul>`,
    },
    tr: {
      slug: 'kindle-epub-gorunmuyor',
      title: 'Kindle EPUB dosyasını göstermiyor mu? Nedeni ve çözümü',
      short: 'Kindle EPUB göstermiyor',
      desc: "Kindle, USB ile kopyalanan EPUB'ı hiç listelemez. Kitabı tarayıcıda AZW3'e çevir ya da EPUB'ı Send to Kindle ile gönder.",
      body: `
<p class="lede">EPUB dosyasını kabloyla Kindle'a kopyalıyorsun, cihazı çıkarıyorsun ve kitap ortada yok. Bir şey bozuk değil: Kindle'lar kendi belleğindeki EPUB dosyalarını okumuyor.</p>
<h2>Neden oluyor?</h2>
<p>USB ile kopyalandığında Kindle AZW3, AZW, MOBI, PRC, KFX, PDF ve TXT açar. EPUB'ı yalnızca <strong>Send to Kindle</strong> ile kabul eder; Amazon kitabı cihaza göndermeden önce kendi sunucularında çevirir. <code>documents</code> klasörüne bırakılan EPUB'ı Colorsoft, Paperwhite, Scribe ve temel Kindle dahil hiçbir güncel Kindle göstermez.</p>
<h2>Çözüm 1: AZW3'e çevir ve USB ile kopyala</h2>
<ol>
<li><a href="../../web/">InkReady</a>'yi aç ve Kindle modelini seç.</li>
<li>EPUB dosyanı bırak. İlk seçenek <strong>Kindle AZW3</strong> olur.</li>
<li>Dönüştür'e bas ve <code>.azw3</code> dosyasını indir.</li>
<li>Kindle'ı bağla, dosyayı <code>documents</code> klasörüne kopyala ve cihazı çıkar.</li>
</ol>
<p>Dönüştürme tarayıcında yapılır, kitap cihazından çıkmaz. 2024 ve sonrası Kindle'lar telefon gibi MTP cihazı olarak bağlanır. Windows ve Linux onları normal açar; Mac'te OpenMTP ya da Android File Transfer gerekir.</p>
<h2>Çözüm 2: EPUB'ı Send to Kindle ile gönder</h2>
<p>Send to Kindle EPUB'ı web sayfasından (200 MB'a kadar) ya da e-postayla (onaylı listendeki bir adresten, e-posta başına 25 dosya ve 50 MB'a kadar) alır. Böyle gönderilen kitaplar <strong>Kitaplık → Belgeler</strong> altında görünür; göremiyorsan filtreye bak. Amazon dosyayı reddederse önce InkReady'nin <strong>EPUB onar</strong> seçeneğinden geçir: eksik dil bilgisi, bozuk bağlantı gibi yaygın sorunları düzeltir.</p>
<h2>Hâlâ görünmüyor mu?</h2>
<ul>
<li>Dosyanın <code>.azw3</code> ile bittiğinden ve başka bir uygulamanın alt klasöründe değil, <code>documents</code> içinde olduğundan emin ol.</li>
<li>Kabloyu çekmeden önce Kindle'ı çıkar, böylece kitaplığını yeniden tarar.</li>
<li>Başka mağazalardan alınmış DRM'li kitaplar çevrilemez. InkReady bunları reddeder.</li>
<li>Kindle Colorsoft, USB ile kopyalanan PDF'leri siyah beyaz gösterir; bu cihazın bilinen bir sınırı.</li>
</ul>`,
    },
  },
  {
    pair: 'azw3',
    en: {
      slug: 'epub-to-azw3',
      title: 'Convert EPUB to AZW3 for Kindle, without uploading the book',
      short: 'EPUB to AZW3 without uploading',
      desc: "Online converters upload your book to a server. InkReady writes the AZW3 file right in your browser, on your phone or computer.",
      body: `
<p class="lede">AZW3 (also called KF8) is the Kindle format that keeps chapters, a table of contents, images and your own fonts, and it is the one a Kindle opens when you copy a book over USB.</p>
<h2>Why convert in the browser</h2>
<p>Most online EPUB to AZW3 converters upload your file to their server, convert it there and let you download the result. That works, but your book, notes or private documents pass through someone else's computer. InkReady does the whole conversion on your own device: the page loads once, then works even without an internet connection.</p>
<h2>How to do it</h2>
<ol>
<li>Open <a href="../web/">InkReady</a> and choose your Kindle.</li>
<li>Add one or more EPUB files. TXT, Markdown, HTML, Word, LibreOffice and FB2 files work too.</li>
<li>Keep <strong>Kindle AZW3</strong> selected and press Convert all.</li>
<li>Download the files one by one or as a ZIP and copy them into the Kindle's <code>documents</code> folder.</li>
</ol>
<h2>What is kept</h2>
<ul>
<li>Chapters and the table of contents, including nested sections.</li>
<li>Links inside the book, such as footnotes and cross references.</li>
<li>Images (large ones are scaled down) and the cover, which the Kindle shows in your library.</li>
<li>Embedded fonts and non-Latin text, such as Turkish, Japanese or emoji.</li>
</ul>
<h2>When to use Send to Kindle instead</h2>
<p>If you want the book synced to every Kindle and app on your account, send the EPUB with Send to Kindle. Amazon converts it to its own format and keeps your reading position in the cloud. For books you only read on one device, AZW3 over USB is faster and stays private.</p>
<p>InkReady is also a small command line tool: <code>npx github:tolgakurtuluss/inkready book.epub --device kpw6</code> writes an AZW3 next to the original.</p>`,
    },
    tr: {
      slug: 'epub-azw3-donustur',
      title: "EPUB'ı Kindle için AZW3'e çevir, kitabı hiçbir yere yüklemeden",
      short: "EPUB'ı yüklemeden AZW3'e çevir",
      desc: 'Çevrimiçi dönüştürücüler kitabını sunucuya yükler. InkReady AZW3 dosyasını doğrudan tarayıcında, telefonunda ya da bilgisayarında yazar.',
      body: `
<p class="lede">AZW3 (KF8 olarak da bilinir), bölümleri, içindekileri, resimleri ve gömülü yazı tiplerini koruyan Kindle biçimidir. Kitabı USB ile kopyaladığında Kindle'ın açtığı biçim budur.</p>
<h2>Neden tarayıcıda çevirmeli?</h2>
<p>Çevrimiçi EPUB'tan AZW3'e dönüştürücülerin çoğu dosyanı kendi sunucusuna yükler, orada çevirir ve sonucu indirmene izin verir. İş görür ama kitabın, notların ya da özel belgelerin başkasının bilgisayarından geçer. InkReady bütün dönüştürmeyi kendi cihazında yapar: sayfa bir kez yüklenir, sonra internet olmadan da çalışır.</p>
<h2>Nasıl yapılır?</h2>
<ol>
<li><a href="../../web/">InkReady</a>'yi aç ve Kindle'ını seç.</li>
<li>Bir ya da birkaç EPUB ekle. TXT, Markdown, HTML, Word, LibreOffice ve FB2 dosyaları da olur.</li>
<li><strong>Kindle AZW3</strong> seçili kalsın, Tümünü dönüştür'e bas.</li>
<li>Dosyaları tek tek ya da ZIP olarak indir ve Kindle'ın <code>documents</code> klasörüne kopyala.</li>
</ol>
<h2>Neler korunur?</h2>
<ul>
<li>Bölümler ve iç içe başlıklarıyla içindekiler.</li>
<li>Dipnotlar ve çapraz göndermeler gibi kitap içi bağlantılar.</li>
<li>Resimler (büyük olanlar küçültülür) ve Kindle'ın kitaplıkta gösterdiği kapak.</li>
<li>Gömülü yazı tipleri ve Türkçe, Japonca, emoji gibi Latin dışı karakterler.</li>
</ul>
<h2>Ne zaman Send to Kindle daha iyi?</h2>
<p>Kitabın hesabındaki bütün Kindle'lara ve uygulamalara eşitlenmesini istiyorsan EPUB'ı Send to Kindle ile gönder. Amazon onu kendi biçimine çevirir ve okuma konumunu bulutta tutar. Yalnızca tek cihazda okuyacağın kitaplar için USB ile AZW3 daha hızlıdır ve gizli kalır.</p>
<p>InkReady küçük bir komut satırı aracı olarak da çalışır: <code>npx github:tolgakurtuluss/inkready kitap.epub --device kpw6</code> AZW3 dosyasını özgün dosyanın yanına yazar.</p>`,
    },
  },
  {
    pair: 'kepub',
    en: {
      slug: 'kobo-kepub',
      title: 'Make KEPUB files for Kobo: faster page turns and reading stats',
      short: 'KEPUB files for Kobo',
      desc: 'Kobo reads plain EPUB, but its own KEPUB format turns pages faster and shows time left in a chapter. Make KEPUB in your browser.',
      body: `
<p class="lede">Every Kobo opens EPUB, but books bought in the Kobo store use a different engine called KEPUB. Your own books can use it too, and the difference is easy to feel.</p>
<h2>What KEPUB gives you</h2>
<ul>
<li>Faster page turns on long chapters.</li>
<li>Time left in the chapter and in the book, and reading statistics.</li>
<li>Footnotes that open in a pop-up.</li>
</ul>
<p>Plain EPUB on a Kobo uses an older engine that has better hyphenation, so a few readers prefer it for some books. InkReady lets you choose.</p>
<h2>How to make KEPUB</h2>
<ol>
<li>Open <a href="../web/">InkReady</a> and pick your Kobo model (Clara, Libra, Sage, Elipsa and the colour models are all listed).</li>
<li>Drop EPUB, Word, TXT or other files. <strong>Kobo KEPUB</strong> is the first option.</li>
<li>Convert, then copy the <code>.kepub.epub</code> files to the Kobo over USB.</li>
</ol>
<p>Keep the double extension <code>.kepub.epub</code>: that is how the Kobo knows to use the KEPUB engine.</p>
<h2>Without a cable</h2>
<ul>
<li><strong>Dropbox</strong>: Forma, Sage, Elipsa, Elipsa 2E and Libra Colour sync the Apps/Rakuten Kobo folder (the Clara needs Kobo Plus).</li>
<li><strong>Wi-Fi inbox</strong>: run <code>npx github:tolgakurtuluss/inkready ui --lan</code> on your phone or computer, open the address in the Kobo's browser and tap the book to download it.</li>
</ul>
<p>Comics work differently: InkReady turns them into CBZ files sized to your Kobo's screen, with right-to-left page order for manga.</p>`,
    },
    tr: {
      slug: 'kobo-kepub',
      title: 'Kobo için KEPUB dosyası yap: daha hızlı sayfa çevirme ve okuma istatistikleri',
      short: 'Kobo için KEPUB',
      desc: "Kobo düz EPUB okur ama kendi KEPUB biçimi sayfaları daha hızlı çevirir ve bölümde kalan süreyi gösterir. KEPUB'ı tarayıcında yap.",
      body: `
<p class="lede">Her Kobo EPUB açar ama Kobo mağazasından alınan kitaplar KEPUB adlı başka bir motor kullanır. Kendi kitapların da bu motoru kullanabilir ve fark hemen hissedilir.</p>
<h2>KEPUB ne kazandırır?</h2>
<ul>
<li>Uzun bölümlerde daha hızlı sayfa çevirme.</li>
<li>Bölümde ve kitapta kalan süre, okuma istatistikleri.</li>
<li>Açılır pencerede gösterilen dipnotlar.</li>
</ul>
<p>Kobo'da düz EPUB, heceleme konusunda daha iyi olan eski bir motoru kullanır, bu yüzden bazı okurlar bazı kitaplarda onu tercih eder. InkReady seçimi sana bırakır.</p>
<h2>KEPUB nasıl yapılır?</h2>
<ol>
<li><a href="../../web/">InkReady</a>'yi aç ve Kobo modelini seç (Clara, Libra, Sage, Elipsa ve renkli modeller listede).</li>
<li>EPUB, Word, TXT ya da başka dosyaları bırak. İlk seçenek <strong>Kobo KEPUB</strong> olur.</li>
<li>Dönüştür, sonra <code>.kepub.epub</code> dosyalarını USB ile Kobo'ya kopyala.</li>
</ol>
<p>Çift uzantıyı, yani <code>.kepub.epub</code>'u koru: Kobo KEPUB motorunu kullanacağını buradan anlar.</p>
<h2>Kablosuz yollar</h2>
<ul>
<li><strong>Dropbox</strong>: Forma, Sage, Elipsa, Elipsa 2E ve Libra Colour, Apps/Rakuten Kobo klasörünü eşitler (Clara için Kobo Plus gerekir).</li>
<li><strong>Wi-Fi gelen kutusu</strong>: telefonunda ya da bilgisayarında <code>npx github:tolgakurtuluss/inkready ui --lan</code> çalıştır, adresi Kobo'nun tarayıcısında aç ve kitaba dokunup indir.</li>
</ul>
<p>Çizgi romanlar farklı işler: InkReady onları Kobo'nun ekranına göre boyutlanmış CBZ dosyalarına çevirir, manga için sayfa sırası sağdan sola olur.</p>`,
    },
  },
  {
    pair: 'pdf',
    en: {
      slug: 'pdf-on-e-reader',
      title: 'Read PDFs on a small e-reader screen: crop, split columns or reflow',
      short: 'PDFs that fit your e-reader',
      desc: 'A PDF keeps the printed page size, so text becomes tiny on a 6 or 7 inch screen. Crop margins, split columns or reflow the text in your browser.',
      body: `
<p class="lede">A PDF is a picture of a printed page. On a 6 or 7 inch e-reader that page shrinks until the text is hard to read. You cannot make the font bigger the way you can in an EPUB, but you can make much better use of the screen.</p>
<h2>Four ways InkReady can help</h2>
<ul>
<li><strong>Crop margins</strong>: removes the white border around every page, so the text fills the screen. The text stays sharp and searchable.</li>
<li><strong>Re-paginate scans</strong>: for scanned books, cuts pages to your screen's shape, splits two-page scans and tunes contrast for e-ink.</li>
<li><strong>Split two columns</strong>: academic papers become one column per screen.</li>
<li><strong>Reflow to EPUB</strong> (experimental): pulls the text out of the PDF so the font size is adjustable. Works best for plain novels; tables and formulas may come out messy.</li>
</ul>
<h2>How to do it</h2>
<ol>
<li>Open <a href="../web/">InkReady</a> and pick your e-reader, so the output matches its exact screen size.</li>
<li>Drop the PDF and pick one of the options above.</li>
<li>Convert, check the first pages, and try another option if a page looks wrong.</li>
</ol>
<h2>Notes by device</h2>
<ul>
<li><strong>Kindle Colorsoft</strong> shows PDFs copied over USB in black and white, whatever you do to the file.</li>
<li><strong>Boox, reMarkable and large Kobos</strong> handle full pages well; cropping alone is often enough.</li>
<li>Password-protected or DRM PDFs are refused.</li>
</ul>`,
    },
    tr: {
      slug: 'e-okuyucuda-pdf',
      title: 'Küçük e-okuyucu ekranında PDF oku: kenarları kırp, sütunları ayır ya da metni akıt',
      short: "PDF'yi e-okuyucuya uydur",
      desc: "PDF basılı sayfa boyutunu korur, 6 ya da 7 inç ekranda yazı küçücük kalır. Kenarları kırp, sütunları ayır ya da metni tarayıcında akıt.",
      body: `
<p class="lede">PDF, basılı bir sayfanın resmi gibidir. 6 ya da 7 inçlik bir e-okuyucuda o sayfa küçülür ve yazı zor okunur. EPUB'taki gibi yazıyı büyütemezsin ama ekranı çok daha iyi kullanabilirsin.</p>
<h2>InkReady'nin dört yolu</h2>
<ul>
<li><strong>Kenarları kırp</strong>: her sayfanın çevresindeki beyaz boşluğu atar, yazı ekranı doldurur. Metin keskin ve aranabilir kalır.</li>
<li><strong>Taranmış sayfaları yeniden böl</strong>: taranmış kitapları ekranın biçimine göre keser, çift sayfa taramaları ayırır ve kontrastı e-mürekkebe göre ayarlar.</li>
<li><strong>İki sütunu ayır</strong>: akademik makaleler ekran başına tek sütun olur.</li>
<li><strong>EPUB'a akıt</strong> (deneysel): metni PDF'ten çıkarır, yazı boyutu ayarlanabilir olur. Düz romanlarda en iyi sonucu verir; tablo ve formüller dağınık çıkabilir.</li>
</ul>
<h2>Nasıl yapılır?</h2>
<ol>
<li><a href="../../web/">InkReady</a>'yi aç ve e-okuyucunu seç, çıktı ekranının tam boyutuna uysun.</li>
<li>PDF'yi bırak ve yukarıdaki seçeneklerden birini seç.</li>
<li>Dönüştür, ilk sayfalara bak; bir sayfa kötü görünüyorsa başka bir seçeneği dene.</li>
</ol>
<h2>Cihaza göre notlar</h2>
<ul>
<li><strong>Kindle Colorsoft</strong>, USB ile kopyalanan PDF'leri dosyaya ne yapılırsa yapılsın siyah beyaz gösterir.</li>
<li><strong>Boox, reMarkable ve büyük Kobo'lar</strong> tam sayfayı iyi gösterir; çoğu zaman kırpmak yeter.</li>
<li>Parolalı ya da DRM'li PDF'ler reddedilir.</li>
</ul>`,
    },
  },
];

// ---------- landing page content ----------
const LANDING = {
  en: {
    title: 'InkReady: convert books for Kindle, Kobo and every e-reader, right in your browser',
    desc: 'Free, open-source e-book converter. EPUB to AZW3 for Kindle, KEPUB for Kobo, PDFs cropped to your screen, comics to CBZ. Nothing is uploaded.',
    h1: 'Make any book ready for your e\u2011reader',
    sub: 'Convert EPUB, PDF, Word, TXT and comics for Kindle, Kobo, PocketBook, tolino, Boox and reMarkable. Free, open source, and your files never leave your device.',
    badges: ['Works offline', 'Android app', 'Installs on any computer', 'Command line via npm'],
    shotAlt: 'InkReady converting a book for a Kindle Colorsoft',
    phoneAlt: 'InkReady on a phone, converting a book to KEPUB for a Kobo',
    featuresTitle: 'Why InkReady',
    features: [
      ['Nothing is uploaded', 'Conversion runs in your browser or on your phone. Private documents stay private, and it works on a plane.'],
      ['Made for your exact device', '38 device profiles with real screen sizes, plus a custom size for anything else.'],
      ['Kindle books over USB', 'Writes AZW3, the format a Kindle opens when you copy a book with a cable. EPUB stays available for Send to Kindle.'],
      ['KEPUB for Kobo', 'Faster page turns, time left in the chapter and reading stats, for your own books too.'],
      ['PDFs that fit', 'Crops margins, splits two-column papers, re-paginates scans, or reflows the text so the font size is adjustable.'],
      ['Comics and manga', 'Screen-sized CBZ or PDF, borders cropped, spreads split, right-to-left order for manga.'],
      ['Wi-Fi inbox', "Start it on your phone or computer, open the address in the e-reader's browser and tap a book to download it."],
      ['Refuses DRM', 'InkReady is for books you have the right to read. DRM-protected and encrypted files are left alone.'],
    ],
    compareTitle: 'How it compares',
    compareHead: ['', 'InkReady', 'Online converters', 'calibre'],
    compareRows: [
      ['Your file is uploaded', 'No', 'Yes', 'No'],
      ['Works on a phone', 'Yes', 'Yes', 'No'],
      ['Needs an install', 'No (optional)', 'No', 'Yes'],
      ['Device-specific output', 'Yes, 38 profiles', 'Sometimes', 'Yes'],
      ['Price', 'Free', 'Free tier, paid plans', 'Free'],
    ],
    compareNote: 'calibre is a great desktop library manager with many more features. InkReady is the quick way to get one book ready, on any device.',
    stepsTitle: 'Three steps',
    steps: [['Pick your e-reader', 'Kindle, Kobo, PocketBook, tolino, Boox, reMarkable, Nook or a custom screen.'], ['Drop your files', 'InkReady picks the best format and options for that device.'], ['Copy or send', 'USB, the Share button, Send to Kindle, Dropbox or the Wi-Fi inbox. The app shows the way for your device.']],
    getTitle: 'Get InkReady',
    get: [
      ['Web', 'Open it in any modern browser. It works offline after the first visit.', 'web/', 'Open the app'],
      ['Android', 'Download the APK from the latest release and open it.', `${REPO}/releases/latest`, 'Latest release'],
      ['Windows, macOS, Linux, iPhone', 'Open the web app and choose Install app, or Share → Add to Home Screen on iPhone.', 'web/', 'Install from the app'],
      ['Command line', '<code>npx github:tolgakurtuluss/inkready book.epub</code> with Node.js 20 or newer.', `${REPO}#command-line-npm`, 'Read the docs'],
    ],
    faqTitle: 'Questions',
    faq: [
      ['Is it really free?', 'Yes. InkReady is open source under the MIT license, with no account, no ads and no limits.'],
      ['Are my books uploaded anywhere?', 'No. The page and app load once, then every conversion happens on your device. You can check by turning off Wi-Fi after the page loads.'],
      ['Can it remove DRM?', 'No. InkReady refuses DRM-protected and encrypted files. Use it for your own documents, DRM-free purchases and public domain books.'],
      ['My e-reader is not listed.', 'Pick Custom screen size at the end of the device list and enter its resolution, or open an issue on GitHub so it can be added.'],
    ],
  },
  tr: {
    title: "InkReady: kitapları Kindle, Kobo ve tüm e-okuyucular için doğrudan tarayıcında çevir",
    desc: "Ücretsiz, açık kaynak e-kitap dönüştürücü. Kindle için EPUB'tan AZW3, Kobo için KEPUB, ekrana göre kırpılmış PDF, CBZ çizgi roman. Hiçbir şey yüklenmez.",
    h1: 'Her kitabı e-okuyucuna hazırla',
    sub: 'EPUB, PDF, Word, TXT ve çizgi romanları Kindle, Kobo, PocketBook, tolino, Boox ve reMarkable için çevir. Ücretsiz, açık kaynak ve dosyaların cihazından hiç çıkmaz.',
    badges: ['Çevrimdışı çalışır', 'Android uygulaması', 'Her bilgisayara kurulur', 'npm ile komut satırı'],
    shotAlt: 'InkReady bir kitabı Kindle Colorsoft için çeviriyor',
    phoneAlt: "Telefonda InkReady, bir kitabı Kobo için KEPUB'a çeviriyor",
    featuresTitle: 'Neden InkReady?',
    features: [
      ['Hiçbir şey yüklenmez', 'Dönüştürme tarayıcında ya da telefonunda yapılır. Özel belgelerin özel kalır, uçakta bile çalışır.'],
      ['Tam senin cihazına göre', 'Gerçek ekran boyutlarıyla 38 cihaz profili, listede olmayanlar için de özel boyut.'],
      ["USB ile Kindle kitapları", "Kindle'ın kabloyla kopyalanan kitaplarda açtığı AZW3 biçimini yazar. Send to Kindle için EPUB da hazır kalır."],
      ['Kobo için KEPUB', 'Daha hızlı sayfa çevirme, bölümde kalan süre ve okuma istatistikleri, kendi kitapların için de.'],
      ['Ekrana uyan PDF', 'Kenarları kırpar, iki sütunlu makaleleri ayırır, taramaları yeniden böler ya da metni akıtıp yazı boyutunu ayarlanabilir yapar.'],
      ['Çizgi roman ve manga', 'Ekran boyutunda CBZ ya da PDF, kenarlar kırpılmış, çift sayfalar ayrılmış, manga için sağdan sola.'],
      ['Wi-Fi gelen kutusu', "Telefonunda ya da bilgisayarında başlat, adresi e-okuyucunun tarayıcısında aç ve kitaba dokunup indir."],
      ["DRM'ye dokunmaz", "InkReady okuma hakkın olan kitaplar için. DRM'li ve şifreli dosyaları reddeder."],
    ],
    compareTitle: 'Karşılaştırma',
    compareHead: ['', 'InkReady', 'Çevrimiçi dönüştürücüler', 'calibre'],
    compareRows: [
      ['Dosyan yüklenir mi?', 'Hayır', 'Evet', 'Hayır'],
      ['Telefonda çalışır mı?', 'Evet', 'Evet', 'Hayır'],
      ['Kurulum gerekir mi?', 'Hayır (isteğe bağlı)', 'Hayır', 'Evet'],
      ['Cihaza özel çıktı', 'Evet, 38 profil', 'Bazen', 'Evet'],
      ['Fiyat', 'Ücretsiz', 'Ücretsiz sürüm, ücretli planlar', 'Ücretsiz'],
    ],
    compareNote: "calibre çok daha fazla özelliği olan harika bir masaüstü kütüphane yöneticisi. InkReady ise tek bir kitabı her cihazda hızlıca hazırlamanın yolu.",
    stepsTitle: 'Üç adım',
    steps: [['E-okuyucunu seç', 'Kindle, Kobo, PocketBook, tolino, Boox, reMarkable, Nook ya da özel ekran.'], ['Dosyalarını bırak', 'InkReady o cihaz için en iyi biçimi ve ayarları seçer.'], ['Kopyala ya da gönder', 'USB, Paylaş düğmesi, Send to Kindle, Dropbox ya da Wi-Fi gelen kutusu. Uygulama cihazına uygun yolu gösterir.']],
    getTitle: "InkReady'yi edin",
    get: [
      ['Web', 'Herhangi bir güncel tarayıcıda aç. İlk ziyaretten sonra çevrimdışı çalışır.', '../web/', 'Uygulamayı aç'],
      ['Android', 'Son sürümdeki APK dosyasını indirip aç.', `${REPO}/releases/latest`, 'Son sürüm'],
      ['Windows, macOS, Linux, iPhone', "Web uygulamasını aç ve Uygulamayı yükle'yi seç; iPhone'da Paylaş → Ana Ekrana Ekle.", '../web/', 'Uygulamadan yükle'],
      ['Komut satırı', 'Node.js 20 ya da üstüyle <code>npx github:tolgakurtuluss/inkready kitap.epub</code>.', `${REPO}#t%C3%BCrk%C3%A7e`, 'Belgeleri oku'],
    ],
    faqTitle: 'Sorular',
    faq: [
      ['Gerçekten ücretsiz mi?', 'Evet. InkReady MIT lisanslı açık kaynak; hesap, reklam ya da sınır yok.'],
      ['Kitaplarım bir yere yükleniyor mu?', "Hayır. Sayfa ve uygulama bir kez yüklenir, sonra her dönüştürme cihazında yapılır. Sayfa açıldıktan sonra Wi-Fi'ı kapatarak deneyebilirsin."],
      ["DRM'yi kaldırabilir mi?", "Hayır. InkReady DRM'li ve şifreli dosyaları reddeder. Kendi belgelerin, DRM'siz satın aldıkların ve telif süresi dolmuş kitaplar için kullan."],
      ['E-okuyucum listede yok.', "Cihaz listesinin sonundaki Özel ekran boyutu'nu seçip çözünürlüğü gir ya da eklenmesi için GitHub'da bir kayıt aç."],
    ],
  },
};

// ---------- layout ----------
// prefix: path from the page back to the site root ("", "../" or "../../").
function layout({ L, prefix, path, alt, title, desc, body, jsonld, ogType = 'website' }) {
  const t = T[L];
  const url = SITE + path;
  const other = alt ? `<link rel="alternate" hreflang="${L === 'en' ? 'tr' : 'en'}" href="${SITE + alt}" />\n  <link rel="alternate" hreflang="${L}" href="${url}" />\n  <link rel="alternate" hreflang="x-default" href="${SITE + (L === 'en' ? path : alt)}" />` : '';
  return `<!doctype html>
<html lang="${L}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(desc)}" />
  <link rel="canonical" href="${url}" />
  ${other}
  <meta property="og:type" content="${ogType}" />
  <meta property="og:site_name" content="InkReady" />
  <meta property="og:title" content="${esc(title)}" />
  <meta property="og:description" content="${esc(desc)}" />
  <meta property="og:url" content="${url}" />
  <meta property="og:image" content="${SITE}assets/og.png" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:locale" content="${L === 'en' ? 'en_US' : 'tr_TR'}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="theme-color" content="#16202c" />
  <meta name="color-scheme" content="light dark" />
  <link rel="icon" href="${prefix}web/icon.svg" type="image/svg+xml" />
  <link rel="apple-touch-icon" href="${prefix}web/icon-192.png" />
  <link rel="stylesheet" href="${prefix}assets/site.css" />
  <script>
    // E-reader browsers get the simple page; old links with a query string go straight to the app.
    (function () {
      var ua = navigator.userAgent || '';
      if (/Kobo|PocketBook|Ink ?Pad|Kindle|tolino|Nook|Cybook|Bookeen/i.test(ua)) { location.replace('${prefix}web/reader.html'); return; }
      if (${path === '' ? "location.search || (window.matchMedia && matchMedia('(display-mode: standalone)').matches)" : 'false'}) location.replace('${prefix}web/' + location.search + location.hash);
    })();
  </script>${jsonld ? `\n  <script type="application/ld+json">${JSON.stringify(jsonld)}</script>` : ''}
</head>
<body>
  <header class="top">
    <div class="wrap top-in">
      <a class="brand" href="${prefix}${t.home}"><img src="${prefix}web/icon.svg" alt="" width="30" height="30" /> InkReady</a>
      <nav>
        <a href="${prefix}${t.home}#guides">${t.nav.guides}</a>
        <a href="${REPO}">${t.nav.github}</a>
        <a href="${prefix}${alt ?? t.other}" hreflang="${L === 'en' ? 'tr' : 'en'}" lang="${L === 'en' ? 'tr' : 'en'}">${t.otherName}</a>
        <a class="btn small" href="${prefix}web/">${t.nav.open}</a>
      </nav>
    </div>
  </header>
${body}
  <footer class="foot">
    <div class="wrap">
      <p>${t.footer} <a href="${REPO}">GitHub</a> · <a href="${REPO}/issues/new/choose">${t.issues}</a> · <a href="${prefix}web/reader.html">${t.readerPage}</a></p>
    </div>
  </footer>
</body>
</html>
`;
}

function cta(L, prefix) {
  const t = T[L];
  return `
  <section class="cta">
    <div class="wrap">
      <h2>${t.ctaTitle}</h2>
      <p>${t.ctaText}</p>
      <p class="buttons"><a class="btn" href="${prefix}web/">${t.tryApp}</a> <a class="btn ghost" href="${prefix}web/?sample=1">${t.trySample}</a></p>
    </div>
  </section>`;
}

function guideList(L, prefix) {
  return GUIDES.map((g) => {
    const x = g[L];
    return `<li><a href="${prefix}${T[L].guidesDir}${x.slug}.html"><strong>${esc(x.short)}</strong><span>${esc(x.desc)}</span></a></li>`;
  }).join('\n        ');
}

function landing(L) {
  const c = LANDING[L];
  const prefix = L === 'en' ? '' : '../';
  const t = T[L];
  const jsonld = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'InkReady',
    applicationCategory: 'UtilitiesApplication',
    operatingSystem: 'Web, Android, Windows, macOS, Linux, iOS',
    description: c.desc,
    url: SITE,
    softwareVersion: VERSION,
    license: 'https://opensource.org/licenses/MIT',
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    inLanguage: ['en', 'tr'],
    image: SITE + 'assets/og.png',
  };
  const body = `
  <main>
    <section class="hero">
      <div class="wrap hero-in">
        <div class="hero-text">
          <h1>${c.h1}</h1>
          <p class="sub">${c.sub}</p>
          <p class="buttons"><a class="btn" href="${prefix}web/">${t.tryApp}</a> <a class="btn ghost" href="${prefix}web/?sample=1">${t.trySample}</a></p>
          <ul class="badges">${c.badges.map((b) => `<li>${b}</li>`).join('')}</ul>
        </div>
        <div class="hero-shots">
          <img class="shot desk" src="${prefix}assets/screenshot-desktop.png" width="928" height="1060" alt="${esc(c.shotAlt)}" />
          <img class="shot phone" src="${prefix}assets/screenshot-phone.png" width="780" height="1688" alt="${esc(c.phoneAlt)}" loading="lazy" />
        </div>
      </div>
    </section>

    <section class="wrap">
      <h2>${c.featuresTitle}</h2>
      <div class="grid">
        ${c.features.map(([h, p]) => `<div class="feat"><h3>${h}</h3><p>${p}</p></div>`).join('\n        ')}
      </div>
    </section>

    <section class="wrap">
      <h2>${c.stepsTitle}</h2>
      <ol class="steps">
        ${c.steps.map(([h, p]) => `<li><h3>${h}</h3><p>${p}</p></li>`).join('\n        ')}
      </ol>
    </section>

    <section class="wrap">
      <h2>${c.compareTitle}</h2>
      <div class="table-wrap"><table>
        <thead><tr>${c.compareHead.map((h, i) => `<th${i === 1 ? ' class="us"' : ''}>${h}</th>`).join('')}</tr></thead>
        <tbody>${c.compareRows.map((r) => `<tr>${r.map((v, i) => (i === 0 ? `<th scope="row">${v}</th>` : `<td${i === 1 ? ' class="us"' : ''}>${v}</td>`)).join('')}</tr>`).join('')}</tbody>
      </table></div>
      <p class="note">${c.compareNote}</p>
    </section>

    <section class="wrap">
      <h2>${c.getTitle}</h2>
      <div class="grid get">
        ${c.get.map(([h, p, href, label]) => `<div class="feat"><h3>${h}</h3><p>${p}</p><p><a href="${href}">${label} →</a></p></div>`).join('\n        ')}
      </div>
    </section>

    <section class="wrap" id="guides">
      <h2>${t.guidesTitle}</h2>
      <ul class="guides">
        ${guideList(L, prefix)}
      </ul>
    </section>

    <section class="wrap">
      <h2>${c.faqTitle}</h2>
      ${c.faq.map(([q, a]) => `<details class="faq"><summary>${q}</summary><p>${a}</p></details>`).join('\n      ')}
    </section>
${cta(L, prefix)}
  </main>`;
  const path = L === 'en' ? '' : 'tr/';
  return layout({ L, prefix, path, alt: L === 'en' ? 'tr/' : '', title: c.title, desc: c.desc, body, jsonld });
}

function guidePage(g, L) {
  const x = g[L];
  const otherL = L === 'en' ? 'tr' : 'en';
  const prefix = L === 'en' ? '../' : '../../';
  const path = `${T[L].guidesDir}${x.slug}.html`;
  const alt = `${T[otherL].guidesDir}${g[otherL].slug}.html`;
  const others = GUIDES.filter((o) => o !== g).map((o) => `<li><a href="${prefix}${T[L].guidesDir}${o[L].slug}.html">${esc(o[L].short)}</a></li>`).join('\n          ');
  const jsonld = {
    '@context': 'https://schema.org',
    '@type': 'HowTo',
    name: x.title,
    description: x.desc,
    inLanguage: L,
    url: SITE + path,
    tool: { '@type': 'HowToTool', name: 'InkReady' },
  };
  const body = `
  <main class="wrap article">
    <p class="crumbs"><a href="${prefix}${T[L].home}">InkReady</a> › <a href="${prefix}${T[L].home}#guides">${T[L].guidesTitle}</a></p>
    <article>
      <h1>${esc(x.title)}</h1>
      ${x.body.trim()}
    </article>
    <aside class="more">
      <h2>${T[L].guidesTitle}</h2>
      <ul>
          ${others}
      </ul>
    </aside>
  </main>
${cta(L, prefix)}`;
  return layout({ L, prefix, path, alt, title: `${x.title} · InkReady`, desc: x.desc, body, jsonld, ogType: 'article' });
}

// ---------- write everything ----------
const pages = {};
pages['index.html'] = landing('en');
pages['tr/index.html'] = landing('tr');
for (const g of GUIDES) for (const L of ['en', 'tr']) pages[`${T[L].guidesDir}${g[L].slug}.html`] = guidePage(g, L);

const urls = ['', 'tr/', ...Object.keys(pages).filter((p) => !p.endsWith('index.html')), 'web/'];
pages['sitemap.xml'] = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${SITE}${u}</loc><lastmod>${LASTMOD}</lastmod></url>`).join('\n')}
</urlset>
`;
pages['robots.txt'] = `User-agent: *\nAllow: /\nSitemap: ${SITE}sitemap.xml\n`;

export const SITE_PAGES = pages;

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const check = process.argv.includes('--check');
  let stale = 0;
  for (const [p, html] of Object.entries(pages)) {
    const file = ROOT + p;
    if (check) {
      let cur = '';
      try { cur = readFileSync(file, 'utf8'); } catch {}
      if (cur !== html) { stale++; console.log('stale:', p); }
      continue;
    }
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, html);
  }
  if (check) { if (stale) { console.log('Run: node scripts/site.mjs'); process.exit(1); } else console.log('site pages up to date'); }
  else console.log(`wrote ${Object.keys(pages).length} files`);
}
