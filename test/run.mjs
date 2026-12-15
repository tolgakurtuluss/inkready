// Örnek dosyaları dönüştürür ve çıkan EPUB'ların yapısını doğrular.
import { readFileSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { unzipSync, strFromU8 } from 'fflate';
import { DOMParser } from '@xmldom/xmldom';
import { convertText, detectType } from '../web/core/convert.js';
import { DrmError } from '../web/core/epub-fix.js';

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
    if (problems.length) { failed++; problems.forEach((p) => console.log('    ✗ ' + p)); }
  } catch (e) {
    if (f === 'drm.epub' && e instanceof DrmError) { console.log(`✓ ${f}: DRM doğru reddedildi`); continue; }
    failed++;
    console.log(`✗ ${f} (${type}): ${e.stack}`);
  }
}
console.log(failed ? `\n${failed} sorun` : '\nHepsi geçti');
process.exit(failed ? 1 : 0);
