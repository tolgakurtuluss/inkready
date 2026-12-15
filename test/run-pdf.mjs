// PDF/çizgi roman yollarını Node'da tarayıcı taklidiyle çalıştırır ve ilk sayfaları PNG olarak kaydeder.
import './browser-shim.mjs';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import * as pdfjs from 'pdfjs-dist';
import { createCanvas } from '@napi-rs/canvas';
import { unzipSync, strFromU8 } from 'fflate';
import { analyzePdf, cropPdf, rasterPdf, pdfToEpub } from '../web/core/browser/pdf.js';
import { comicToPdf, imagesFromArchive } from '../web/core/browser/comic.js';
import { getDevice } from '../web/core/devices.js';

const fx = (n) => new Uint8Array(readFileSync(new URL(`./pdf-fixtures/${n}`, import.meta.url)));
const out = new URL('./out/', import.meta.url).pathname;
mkdirSync(out, { recursive: true });
const dev = getDevice('kpw5');

async function snapshot(bytes, name, pages = [1]) {
  const doc = await pdfjs.getDocument({ data: bytes.slice() }).promise;
  const info = [];
  for (const i of pages) {
    if (i > doc.numPages) continue;
    const page = await doc.getPage(i);
    const v = page.getViewport({ scale: 600 / page.getViewport({ scale: 1 }).height });
    const c = createCanvas(Math.round(v.width), Math.round(v.height));
    await page.render({ canvasContext: c.getContext('2d'), viewport: v }).promise;
    writeFileSync(`${out}${name}-p${i}.png`, c.toBuffer('image/png'));
    const v1 = page.getViewport({ scale: 1 });
    info.push(`${Math.round(v1.width)}x${Math.round(v1.height)}`);
  }
  console.log(`  ${name}: ${doc.numPages} sayfa, boyutlar ${info.join(', ')}, ${Math.round(bytes.length / 1024)} KB`);
}

const log = (p, m) => {};
for (const f of ['metin.pdf', 'iki-sutun.pdf', 'taranmis.pdf']) console.log(f, JSON.stringify(await analyzePdf(fx(f))));

await snapshot(await cropPdf(fx('metin.pdf'), { onProgress: log }), 'kirpilmis', [1, 2]);
await snapshot(await rasterPdf(fx('taranmis.pdf'), dev, { mode: 'fit', onProgress: log }), 'taranmis-kindle', [1, 2]);
await snapshot(await rasterPdf(fx('iki-sutun.pdf'), dev, { mode: 'columns', onProgress: log }), 'sutunlar', [1, 2, 3]);
const epub = await pdfToEpub(fx('metin.pdf'), 'metin.pdf', { onProgress: log });
writeFileSync(out + 'metin-pdf.epub', epub);
const z = unzipSync(epub);
const chaps = Object.keys(z).filter((k) => k.includes('chap'));
console.log(`  pdf→epub: ${chaps.length} bölüm`);
for (const k of chaps) console.log('   ', k, strFromU8(z[k]).replace(/[\s\S]*<body>/, '').replace(/<\/body>[\s\S]*/, '').slice(0, 700).replace(/\n/g, ' '));
const imgs = imagesFromArchive(fx('cizgi.cbz'));
console.log('  cbz resimleri:', imgs.map((i) => i.name).join(', '));
await snapshot(await comicToPdf(imgs, dev, { rtl: true, onProgress: log }), 'manga', [1, 3, 4]);

// CBZ for a Kobo: numbered JPEGs plus ComicInfo.xml with right-to-left reading.
const { comicToCbz } = await import('../web/core/browser/comic.js');
const { toKepubResult } = await import('../web/core/convert.js');
const kobo = getDevice('kobo-libra');
const cbz = unzipSync(await comicToCbz(imgs, kobo, { rtl: true, title: 'Deneme & Manga', onProgress: log }));
const pages = Object.keys(cbz).filter((k) => k.endsWith('.jpg'));
const info = strFromU8(cbz['ComicInfo.xml']);
console.log(`  cbz: ${pages.length} sayfa, ${info.includes('YesAndRightToLeft') && info.includes('&amp;') ? 'ComicInfo doğru' : 'ComicInfo HATALI'}`);
if (pages.length < 4 || !info.includes('YesAndRightToLeft')) process.exit(1);
const kep = await toKepubResult('metin', epub);
console.log(`  pdf→kepub: ${kep.name}, ${kep.notes.join('; ')}`);
if (!kep.name.endsWith('.kepub.epub')) process.exit(1);
