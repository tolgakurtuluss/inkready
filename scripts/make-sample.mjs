// Builds web/samples/inkready-sample.epub: a short original book for the "Try a sample" button.
// Run with: node scripts/make-sample.mjs (needs the dev dependencies).
import { createCanvas } from '@napi-rs/canvas';
import { mkdirSync, writeFileSync } from 'node:fs';
import { buildEpub } from '../web/core/epub-build.js';
import { setLang } from '../web/core/i18n.js';

setLang('en');

// Cover: 600 × 900, plain shapes so it reads well on black-and-white and colour screens.
const c = createCanvas(600, 900);
const g = c.getContext('2d');
g.fillStyle = '#f5f3ee';
g.fillRect(0, 0, 600, 900);
g.fillStyle = '#16202c';
g.fillRect(0, 0, 600, 300);
g.fillStyle = '#f5f3ee';
g.font = 'bold 64px sans-serif';
g.textAlign = 'center';
g.fillText('A Book for', 300, 150);
g.fillText('Every Reader', 300, 230);
// A small stack of pages.
g.strokeStyle = '#16202c';
g.lineWidth = 6;
for (let i = 0; i < 3; i++) {
  g.fillStyle = ['#ffffff', '#e9e5db', '#d7d1c3'][i];
  g.fillRect(170 + i * 20, 380 + i * 20, 220, 300);
  g.strokeRect(170 + i * 20, 380 + i * 20, 220, 300);
}
g.fillStyle = '#16202c';
for (let y = 0; y < 8; y++) g.fillRect(230, 450 + y * 28, 140 - (y % 3) * 25, 8);
g.font = '36px sans-serif';
g.fillText('An InkReady sample', 300, 800);
const cover = new Uint8Array(c.toBuffer('image/jpeg', 85));

const p = (s) => `<p>${s}</p>`;
const chapters = [
  {
    title: 'Welcome',
    html: [
      '<h1>Welcome</h1>',
      p('This little book exists so you can try InkReady without hunting for a file. Convert it for your own e-reader, copy it over, and see how it looks on your screen.'),
      p('Everything you do in InkReady happens on your own device. The book is never uploaded, so it works the same on a plane, in a tunnel or with the Wi-Fi switched off.'),
      p('Turn the page to read how e-readers differ, and why the same book needs a slightly different file for each of them.'),
    ].join('\n'),
  },
  {
    title: 'One book, many readers',
    html: [
      '<h1>One book, many readers</h1>',
      p('Most shops sell books as EPUB, a zip file full of web pages. Kobo, PocketBook, tolino, Boox and reMarkable open EPUB directly, but each one has its own quirks.'),
      '<h2>Kobo</h2>',
      p('Kobo reads plain EPUB, but its own flavour, called KEPUB, turns pages faster and shows reading statistics. InkReady makes KEPUB for every Kobo.'),
      '<h2>Kindle</h2>',
      p('A Kindle never shows an EPUB that you copy over a cable. Send to Kindle accepts EPUB by email or app, while a cable needs AZW3. InkReady writes AZW3 right in your browser.'),
      '<h2>PDF</h2>',
      p('A PDF keeps the page size of the printed book, so on a six inch screen the text becomes tiny. InkReady crops the white margins, splits two columns and can reflow the text to fit.'),
    ].join('\n'),
  },
  {
    title: 'Getting it onto your reader',
    html: [
      '<h1>Getting it onto your reader</h1>',
      p('The simplest way is a USB cable: plug the reader in, open its drive and drop the file into the books folder. Newer Kindles appear as a phone does, so on a Mac you need a small helper such as OpenMTP.'),
      p('Without a cable, start the Wi-Fi inbox on a computer or phone with <code>npx github:tolgakurtuluss/inkready ui --lan</code>, then open the address it shows in your e-reader’s browser.'),
      p('Comics, scanned pages and long technical PDFs each get their own treatment. Try them, compare the results on your own screen, and keep the one you like best.'),
      p('Happy reading.'),
    ].join('\n'),
  },
];

const bytes = buildEpub({
  title: 'A Book for Every Reader',
  author: 'InkReady',
  lang: 'en',
  chapters,
  images: [{ id: 'coverimg', name: 'cover.jpg', bytes: cover, mime: 'image/jpeg' }],
  coverImage: 'cover.jpg',
});
mkdirSync(new URL('../web/samples/', import.meta.url), { recursive: true });
writeFileSync(new URL('../web/samples/inkready-sample.epub', import.meta.url), bytes);
console.log('web/samples/inkready-sample.epub', bytes.length, 'bytes');
