// Örnek dosyaları dönüştürür ve çıkan EPUB'ların yapısını doğrular.
import { readFileSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { unzipSync, strFromU8 } from 'fflate';
import { DOMParser } from '@xmldom/xmldom';
import { convertText, detectType } from '../web/core/convert.js';
import { DrmError } from '../web/core/epub-fix.js';
import { getDevice, DEVICES } from '../web/core/devices.js';
import { modesFor } from '../web/core/convert.js';
import { setLang } from '../web/core/i18n.js';

setLang('tr');
const kobo = getDevice('kobo-libra');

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
    if (problems.length) { failed++; problems.forEach((p) => console.log('    ✗ ' + p)); }
  } catch (e) {
    if (f === 'drm.epub' && e instanceof DrmError) { console.log(`✓ ${f}: DRM doğru reddedildi`); continue; }
    failed++;
    console.log(`✗ ${f} (${type}): ${e.stack}`);
  }
}
// Every device gets a sensible first choice for every input type.
for (const d of DEVICES) {
  for (const ty of ['epub', 'txt', 'pdf', 'comic', 'image', 'odt']) {
    const first = modesFor(ty, d)[0]?.id;
    if (!first) { failed++; console.log(`✗ ${d.id}: ${ty} için seçenek yok`); }
    if (d.brand === 'kobo' && ['epub', 'txt'].includes(ty) && !/kepub/.test(first)) { failed++; console.log(`✗ ${d.id}: KEPUB önerilmedi`); }
  }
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
