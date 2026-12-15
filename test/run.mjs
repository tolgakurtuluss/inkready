// Örnek dosyaları dönüştürür ve çıkan EPUB'ların yapısını doğrular.
import { readFileSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { unzipSync, strFromU8 } from 'fflate';
import { DOMParser } from '@xmldom/xmldom';
import { convertText, detectType } from '../web/core/convert.js';
import { DrmError } from '../web/core/epub-fix.js';
import { getDevice, DEVICES } from '../web/core/devices.js';
import { modesFor } from '../web/core/convert.js';
import { setLang } from '../web/core/i18n.js';

setLang('tr');
const kobo = getDevice('kobo-libra');
const kindle = getDevice('kcs');
const hasCalibre = (() => { try { execFileSync('ebook-convert', ['--version'], { stdio: 'ignore' }); return true; } catch { return false; } })();

// Reads back an AZW3 (KF8) file: checks the PalmDB/MOBI/EXTH headers and rebuilds the book text.
function checkAzw3(bytes) {
  const problems = [];
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const ascii = (o, n) => String.fromCharCode(...bytes.subarray(o, o + n));
  if (ascii(60, 8) !== 'BOOKMOBI') return { problems: ['BOOKMOBI imzası yok'], text: '' };
  const n = dv.getUint16(76);
  const offs = Array.from({ length: n }, (_, i) => dv.getUint32(78 + 8 * i)).concat(bytes.length);
  const rec = (i) => bytes.subarray(offs[i], offs[i + 1]);
  const r0 = rec(0);
  const r0v = new DataView(r0.buffer, r0.byteOffset, r0.byteLength);
  if (String.fromCharCode(...r0.subarray(16, 20)) !== 'MOBI') problems.push('MOBI başlığı yok');
  if (r0v.getUint32(36) !== 8) problems.push('KF8 sürümü 8 değil');
  if (String.fromCharCode(...r0.subarray(280, 284)) !== 'EXTH') problems.push('EXTH yok');
  const textLen = r0v.getUint32(4);
  const count = r0v.getUint16(8);
  const parts = [];
  for (let i = 1; i <= count; i++) {
    const r = rec(i);
    const extra = r[r.length - 1] & 3;
    parts.push(r.subarray(0, r.length - 1 - extra));
  }
  const text = Buffer.concat(parts);
  if (text.length !== textLen) problems.push(`metin uzunluğu ${text.length} ≠ ${textLen}`);
  const fdst = rec(r0v.getUint32(192));
  if (String.fromCharCode(...fdst.subarray(0, 4)) !== 'FDST') problems.push('FDST yok');
  if (ascii(offs[n - 1], 4) !== '\xe9\x8e\r\n') problems.push('EOF kaydı yok');
  return { problems, text: text.toString('utf8') };
}

const dir = new URL('./fixtures/', import.meta.url).pathname;
const outDir = new URL('./out/', import.meta.url).pathname;
mkdirSync(outDir, { recursive: true });
let failed = 0;

function validateEpub(bytes, label) {
  const problems = [];
  // mimetype ilk ve sıkıştırmasız olmalı
  const name = strFromU8(bytes.subarray(30, 38));
  const method = bytes[8] | (bytes[9] << 8);
  if (name !== 'mimetype' || method !== 0) problems.push('mimetype ilk/sıkıştırmasız değil');
  const files = unzipSync(bytes);
  for (const [p, data] of Object.entries(files)) {
    if (!/\.(x?html|opf|ncx|xml)$/.test(p)) continue;
    const s = strFromU8(data);
    if (!/^<\?xml[^>]*encoding=/.test(s)) problems.push(`${p}: kodlama bildirimi yok`);
    const errs = [];
    new DOMParser({ onError: (lvl, msg) => { if (lvl !== 'warning') errs.push(msg); } }).parseFromString(s, 'application/xml');
    if (errs.length) problems.push(`${p}: XML hatası: ${errs[0]}`);
  }
  const opfPath = strFromU8(files['META-INF/container.xml']).match(/full-path="([^"]+)"/)[1];
  const opf = strFromU8(files[opfPath]);
  const base = opfPath.includes('/') ? opfPath.slice(0, opfPath.lastIndexOf('/') + 1) : '';
  for (const m of opf.matchAll(/href="([^"]+)"/g)) if (!files[base + decodeURIComponent(m[1])]) problems.push(`manifestte olup olmayan dosya: ${m[1]}`);
  const lang = (opf.match(/<dc:language>([^<]+)/) || [])[1];
  console.log(`  ${label}: ${Object.keys(files).length} dosya, dil=${lang}, başlık=${(opf.match(/<dc:title>([^<]+)/) || [])[1]}`);
  return { problems, files };
}

for (const f of readdirSync(dir).sort()) {
  const bytes = new Uint8Array(readFileSync(join(dir, f)));
  const type = detectType(f, bytes);
  try {
    const r = await convertText(type, bytes, f, { lang: 'tr' });
    if (!r) { console.log(`- ${f} (${type}): metin dönüştürücü yok, atlandı`); continue; }
    writeFileSync(join(outDir, r.name), r.bytes);
    console.log(`✓ ${f} (${type}) → ${r.name} ${r.notes ? '[' + r.notes.join('; ') + ']' : ''}`);
    const { problems, files } = validateEpub(r.bytes, r.name);
    if (f === 'turkce-1254.txt') {
      const c = Object.entries(files).filter(([p]) => p.includes('chap')).map(([, d]) => strFromU8(d)).join('');
      if (!c.includes('değirmenci') || !c.includes('Çağlar')) problems.push('Türkçe karakterler bozuk');
      if (!c.includes('<h2>BÖLÜM 2</h2>')) problems.push('bölüm başlığı bulunamadı');
      if (!c.includes('&amp; güzel &lt;şeyler&gt;')) problems.push('kaçış hatalı');
    }
    if (f === 'bozuk.epub') {
      const a = strFromU8(files['OPS/text/a.xhtml']);
      if (a.includes('#bbody') || a.includes('<img alt') || a.includes('yok.jpg')) problems.push('onarım eksik');
      if (strFromU8(files['OPS/toc.ncx']).includes('#start')) problems.push('ncx link düzeltilmedi');
    }
    if (f === 'belge.odt') {
      const c = Object.entries(files).filter(([p]) => p.includes('chap')).map(([, d]) => strFromU8(d)).join('');
      if (!c.includes('<strong>kalın</strong>') || !c.includes('<em>eğik</em>')) problems.push('ODT biçimlendirme kayıp');
      if (!c.includes('Dipnot metni &amp; ayrıntı') || !c.includes('<li>')) problems.push('ODT dipnot/liste kayıp');
      if (!c.includes('İkinci Bölüm') || !c.includes('ğüş')) problems.push('ODT bölüm/Türkçe karakter');
    }
    // Same file for a Kobo: must become a valid KEPUB with sentence spans.
    const k = await convertText(type, bytes, f, { lang: 'tr', device: kobo });
    if (!k.name.endsWith('.kepub.epub')) problems.push(`KEPUB adı yanlış: ${k.name}`);
    const kv = validateEpub(k.bytes, k.name);
    problems.push(...kv.problems.map((p) => 'KEPUB: ' + p));
    const kc = Object.entries(kv.files).filter(([p]) => /\.x?html$/.test(p) && !/nav\./.test(p)).map(([, d]) => strFromU8(d)).join('');
    if (!kc.includes('class="koboSpan" id="kobo.1.1"') || !kc.includes('id="book-inner"')) problems.push('KEPUB: kobo işaretleri yok');
    if (/<span xmlns=/.test(kc)) problems.push('KEPUB: gereksiz xmlns');
    writeFileSync(join(outDir, k.name), k.bytes);
    // Same file for a Kindle: AZW3, which Kindles open over USB (they ignore EPUB copied that way).
    const a = await convertText(type, bytes, f, { lang: 'tr', device: kindle });
    if (!a.name.endsWith('.azw3')) problems.push(`AZW3 adı yanlış: ${a.name}`);
    const av = checkAzw3(a.bytes);
    problems.push(...av.problems.map((p) => 'AZW3: ' + p));
    const words = { 'turkce-1254.txt': 'değirmenci', 'belge.odt': 'İkinci Bölüm', 'kitap.fb2': 'Bölüm 1' }[f];
    if (words && !av.text.includes(words)) problems.push(`AZW3: metinde "${words}" yok`);
    writeFileSync(join(outDir, a.name), a.bytes);
    if (hasCalibre) {
      const back = join(outDir, `${a.name}.calibre.epub`);
      try { execFileSync('ebook-convert', [join(outDir, a.name), back], { stdio: 'ignore' }); } catch { problems.push('AZW3: calibre açamadı'); }
    }
    console.log(`  ${a.name}: ${a.bytes.length} bayt${hasCalibre ? ', calibre ile açıldı' : ''}`);
    if (problems.length) { failed++; problems.forEach((p) => console.log('    ✗ ' + p)); }
  } catch (e) {
    if (f === 'drm.epub' && e instanceof DrmError) { console.log(`✓ ${f}: DRM doğru reddedildi`); continue; }
    failed++;
    console.log(`✗ ${f} (${type}): ${e.stack}`);
  }
}
// A long book: fragments over 8 KB, characters split across 4 KB records, images, SVG, links, nested contents.
{
  const { zipEpub, strToU8 } = await import('../web/core/zip.js');
  const { epubToAzw3 } = await import('../web/core/azw3.js');
  const para = (i) => `<p id="p${i}">Paragraf ${i}: Çağrı ığdır şöğüş 日本語 😀 ${'Uzun metin satırı. '.repeat(20)}</p>`;
  const chap = (n) => `<?xml version="1.0" encoding="utf-8"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title>B${n}</title><link rel="stylesheet" href="../s.css"/><style>h1{color:red}</style></head>
<body><section><h1 id="h${n}">Bölüm ${n}</h1>${n === 1 ? '<p><img src="../cover.png" alt=""/></p><svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"><circle cx="4" cy="4" r="3"/></svg><table><tr><td id="cell">hücre</td></tr></table><p><a href="ch3.xhtml#p40">git</a> <a href="#cell">hücre</a></p>' : ''}
${Array.from({ length: 60 }, (_, i) => para(i)).join('\n')}</section></body></html>`;
  const files = {
    mimetype: strToU8('application/epub+zip'),
    'META-INF/container.xml': strToU8('<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="O/c.opf" media-type="application/oebps-package+xml"/></rootfiles></container>'),
    'O/c.opf': strToU8(`<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">urn:uuid:12345678-1234-4234-8234-123456789abc</dc:identifier><dc:title>Uzun Kitap</dc:title><dc:creator>Yazar</dc:creator><dc:language>tr</dc:language></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="css" href="s.css" media-type="text/css"/><item id="cov" href="cover.png" media-type="image/png" properties="cover-image"/>${[1, 2, 3].map((n) => `<item id="c${n}" href="t/ch${n}.xhtml" media-type="application/xhtml+xml"/>`).join('')}</manifest><spine>${[1, 2, 3].map((n) => `<itemref idref="c${n}"/>`).join('')}</spine></package>`),
    'O/nav.xhtml': strToU8(`<?xml version="1.0"?><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><body><nav epub:type="toc"><ol>${[1, 2, 3].map((n) => `<li><a href="t/ch${n}.xhtml#h${n}">Bölüm ${n}</a><ol><li><a href="t/ch${n}.xhtml#p30">Paragraf 30</a></li></ol></li>`).join('')}</ol></nav></body></html>`),
    'O/s.css': strToU8('body{margin:0} .x{background:url(cover.png)}'),
    'O/cover.png': new Uint8Array(readFileSync(new URL('./fixtures-gen/cover.png', import.meta.url))),
  };
  for (const n of [1, 2, 3]) files[`O/t/ch${n}.xhtml`] = strToU8(chap(n));
  const problems = [];
  try {
    const r = await epubToAzw3(zipEpub(files));
    const av = checkAzw3(r.bytes);
    problems.push(...av.problems);
    if ((av.text.match(/Paragraf \d+:/g) || []).length !== 180 || (av.text.match(/😀/g) || []).length !== 180) problems.push('metin eksik ya da bozuk');
    if (!/kindle:embed:0001\?mime=image\/png/.test(av.text) || !/kindle:flow:\d{4}\?mime=image\/svg\+xml/.test(av.text)) problems.push('resim/SVG bağlantısı yok');
    writeFileSync(join(outDir, 'uzun.azw3'), r.bytes);
    if (hasCalibre) {
      const back = join(outDir, 'uzun.azw3.calibre.epub');
      execFileSync('ebook-convert', [join(outDir, 'uzun.azw3'), back], { stdio: 'ignore' });
      const z = unzipSync(new Uint8Array(readFileSync(back)));
      const html = Object.entries(z).filter(([p]) => /\.x?html$/.test(p)).map(([, d]) => strFromU8(d)).join('');
      const ncx = strFromU8(z[Object.keys(z).find((p) => p.endsWith('.ncx'))]);
      if (!/href="[^"]+#p40"/.test(html) || !/href="[^"]*#cell"/.test(html)) problems.push('calibre: iç linkler kayıp');
      if ((ncx.match(/<navPoint/g) || []).length !== 6) problems.push('calibre: içindekiler eksik');
    }
  } catch (e) { problems.push(e.stack); }
  if (problems.length) { failed++; problems.forEach((p) => console.log('✗ uzun AZW3: ' + p)); } else console.log(`✓ uzun AZW3: bölmeler, çok baytlı karakterler, resim, SVG, linkler, içindekiler${hasCalibre ? ' (calibre ile doğrulandı)' : ''}`);
}
// Every device gets a sensible first choice for every input type.
for (const d of DEVICES) {
  for (const ty of ['epub', 'txt', 'pdf', 'comic', 'image', 'odt']) {
    const first = modesFor(ty, d)[0]?.id;
    if (!first) { failed++; console.log(`✗ ${d.id}: ${ty} için seçenek yok`); }
    if (d.brand === 'kobo' && ['epub', 'txt'].includes(ty) && !/kepub/.test(first)) { failed++; console.log(`✗ ${d.id}: KEPUB önerilmedi`); }
    if (d.brand === 'kindle' && ['epub', 'txt', 'odt'].includes(ty) && !/azw3/.test(first)) { failed++; console.log(`✗ ${d.id}: AZW3 önerilmedi`); }
    if (d.brand === 'kindle' && ty === 'epub' && !modesFor(ty, d).some((x) => x.id === 'epub-fix')) { failed++; console.log(`✗ ${d.id}: Send to Kindle için EPUB seçeneği yok`); }
    if (d.brand !== 'kindle' && modesFor(ty, d).some((x) => /Send to Kindle/.test(x.label))) { failed++; console.log(`✗ ${d.id}: Kindle dışı cihazda Send to Kindle yazıyor`); }
  }
}
// The sample book behind "Try a sample" is a valid EPUB that converts for Kindle and Kobo.
{
  const sample = new Uint8Array(readFileSync(new URL('../web/samples/inkready-sample.epub', import.meta.url)));
  try {
    const kindle = await convertText('epub', sample, 'inkready-sample.epub', {}, 'epub-azw3');
    const kobo = await convertText('epub', sample, 'inkready-sample.epub', {}, 'epub-kepub');
    if (!kindle.name.endsWith('.azw3') || !kobo.name.endsWith('.kepub.epub')) throw new Error(kindle.name + ' ' + kobo.name);
    console.log('✓ örnek kitap: AZW3 ve KEPUB');
  } catch (e) { failed++; console.log('✗ örnek kitap', e.message); }
}
// The service worker precaches every file of the web app, and versions agree.
{
  const { readdirSync, statSync, readFileSync: rf } = await import('node:fs');
  const webDir = new URL('../web/', import.meta.url).pathname;
  const walk = (d, pre = '') => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n), `${pre}${n}/`) : [`${pre}${n}`]));
  const sw = rf(join(webDir, 'sw.js'), 'utf8');
  const listed = new Set([...sw.matchAll(/^  '([^']+)',$/gm)].map((m) => m[1]));
  for (const f of walk(webDir)) {
    if (f === 'sw.js' || f.startsWith('vendor/capacitor')) continue;
    if (!listed.has(f)) { failed++; console.log(`✗ sw.js önbellek listesinde yok: ${f}`); }
  }
  for (const f of listed) if (f !== './' && !walk(webDir).includes(f)) { failed++; console.log(`✗ sw.js olmayan dosyayı listeliyor: ${f}`); }
  const pkgVersion = JSON.parse(rf(new URL('../package.json', import.meta.url), 'utf8')).version;
  const { VERSION } = await import('../web/core/version.js');
  const swVersion = sw.match(/const VERSION = '([^']+)'/)?.[1];
  if (VERSION !== pkgVersion || swVersion !== pkgVersion) { failed++; console.log(`✗ sürümler uyuşmuyor: package ${pkgVersion}, version.js ${VERSION}, sw ${swVersion}`); }
  const manifest = JSON.parse(rf(join(webDir, 'manifest.webmanifest'), 'utf8'));
  if (!manifest.icons.some((i) => i.purpose === 'maskable')) { failed++; console.log('✗ manifest: maskable simge yok'); }
  const reader = rf(join(webDir, 'reader.html'), 'utf8');
  if (/=>|`|\blet\b|\bconst\b|type="module"/.test(reader)) { failed++; console.log('✗ reader.html ES5 olmayan kod içeriyor'); }
  if (!failed) console.log('✓ PWA: önbellek listesi, sürümler, manifest ve e-okuyucu sayfası');
}
console.log(failed ? `\n${failed} sorun` : '\nHepsi geçti');
process.exit(failed ? 1 : 0);
