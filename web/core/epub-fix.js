// EPUB'ları Amazon "Send to Kindle"ın reddetmeyeceği hale getirir.
// Amazon'un sık reddettiği sorunlar: eksik XML kodlama bildirimi, geçersiz/eksik dil
// bilgisi, <body> kimliğine bağlanan iç linkler, src'siz <img> etiketleri, yanlış paketlenmiş mimetype.
import { unzip, zipEpub, strToU8, strFromU8 } from './zip.js';

const FONT_OBFUSCATION = ['http://www.idpf.org/2008/embedding', 'http://ns.adobe.com/pdf/enc#RC'];

// Kindle'ın kabul ettiği dillerin ana kodları.
const KINDLE_LANGS = new Set(('af ar eu bn bg ca zh hr cs da nl en et fi fr gl de el gu he hi hu is ga it ja kn ko lv lt ml mr ' +
  'ne no nb nn pl pt pa ro ru sa sr sk sl es sv ta te tr uk ur cy yi id ms fa sw th vi la sq hy az be bs br co eo fo fy gd kk ky ' +
  'lb mk mn mt oc rm se sm tl tt ug uz zu').split(' '));

export class DrmError extends Error {}

function dirOf(path) { const i = path.lastIndexOf('/'); return i < 0 ? '' : path.slice(0, i + 1); }
function baseOf(path) { return path.slice(path.lastIndexOf('/') + 1); }
function escRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

export function inspectEpub(bytes) {
  const files = unzip(bytes);
  const enc = files['META-INF/encryption.xml'] ? strFromU8(files['META-INF/encryption.xml']) : '';
  const algos = [...enc.matchAll(/EncryptionMethod[^>]*Algorithm="([^"]+)"/g)].map((m) => m[1]);
  const drm = !!files['META-INF/rights.xml'] || algos.some((a) => !FONT_OBFUSCATION.includes(a));
  return { files, drm };
}

/**
 * @returns {{bytes: Uint8Array, fixes: string[], title?: string}}
 */
export function fixEpub(bytes, opts = {}) {
  const { files, drm } = inspectEpub(bytes);
  if (drm) throw new DrmError('Bu EPUB DRM korumalı. Uygulama korumalı dosyaları açmaz; satın aldığın yerin Kindle seçeneğini kullan.');
  const fixes = new Set();
  const defaultLang = opts.lang || 'tr';

  const container = files['META-INF/container.xml'] ? strFromU8(files['META-INF/container.xml']) : '';
  let opfPath = (container.match(/full-path="([^"]+)"/) || [])[1];
  if (!opfPath || !files[opfPath]) {
    opfPath = Object.keys(files).find((k) => k.endsWith('.opf'));
    if (!opfPath) throw new Error('EPUB içinde kitap tanım dosyası (OPF) yok; dosya bozuk görünüyor.');
    files['META-INF/container.xml'] = strToU8(`<?xml version="1.0" encoding="utf-8"?>\n<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="${opfPath}" media-type="application/oebps-package+xml"/></rootfiles></container>`);
    fixes.add('Eksik/bozuk container.xml yeniden yazıldı');
  }

  const textPaths = Object.keys(files).filter((k) => /\.(x?html?|opf|ncx|xml|svg)$/i.test(k) && k !== 'mimetype');
  const text = {};
  for (const p of textPaths) text[p] = strFromU8(files[p]);

  // 1) XML kodlama bildirimi
  for (const p of textPaths) {
    let s = text[p].replace(/^﻿/, '');
    if (!/^\s*<\?xml/.test(s)) {
      s = `<?xml version="1.0" encoding="utf-8"?>\n${s.replace(/^\s+/, '')}`;
      fixes.add('XML kodlama bildirimi eklendi');
    } else if (!/^\s*<\?xml[^>]*encoding=/.test(s)) {
      s = s.replace(/^\s*<\?xml([^?]*)\?>/, '<?xml$1 encoding="utf-8"?>');
      fixes.add('XML kodlama bildirimi eklendi');
    }
    text[p] = s;
  }

  // 2) Dil bilgisi
  let opf = text[opfPath];
  const langMatch = opf.match(/<dc:language[^>]*>([^<]*)<\/dc:language>/i);
  const cur = langMatch ? langMatch[1].trim() : '';
  const primary = cur.toLowerCase().split(/[-_]/)[0];
  if (!cur || !KINDLE_LANGS.has(primary)) {
    if (langMatch) opf = opf.replace(langMatch[0], `<dc:language>${defaultLang}</dc:language>`);
    else opf = opf.replace(/<\/metadata>/i, `<dc:language>${defaultLang}</dc:language></metadata>`);
    fixes.add(`Dil bilgisi "${cur || 'yok'}" → "${defaultLang}" yapıldı`);
  } else if (cur.includes('_')) {
    opf = opf.replace(langMatch[0], langMatch[0].replace(cur, cur.replace('_', '-')));
    fixes.add('Dil kodu düzeltildi');
  }
  text[opfPath] = opf;
  const title = ((opf.match(/<dc:title[^>]*>([^<]*)<\/dc:title>/i) || [])[1] || '').trim();

  // 3) <body id="x"> hedefine giden linkler: "dosya.xhtml#x" → "dosya.xhtml"
  for (const p of textPaths) {
    const m = text[p].match(/<body\b[^>]*\sid=["']([^"']+)["']/i);
    if (!m) continue;
    const re = new RegExp(`((?:href|src)=["'][^"'#]*${escRe(baseOf(p))})#${escRe(m[1])}(["'])`, 'g');
    for (const q of textPaths) {
      const before = text[q];
      text[q] = text[q].replace(re, '$1$2');
      if (before !== text[q]) fixes.add('Bölüm başına giden iç linkler düzeltildi');
    }
  }

  // 4) src'siz resim etiketleri ve dosyası olmayan resimler
  for (const p of textPaths) {
    if (!/\.x?html?$/i.test(p)) continue;
    const before = text[p];
    text[p] = text[p].replace(/<img\b(?![^>]*\bsrc=)[^>]*>/gi, '');
    text[p] = text[p].replace(/<img\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi, (tag, src) => {
      if (/^(data:|https?:)/.test(src)) return /^https?:/.test(src) ? '' : tag;
      const target = resolvePath(dirOf(p), decodeURIComponent(src.split('#')[0]));
      return files[target] ? tag : '';
    });
    if (before !== text[p]) fixes.add('Bozuk resim etiketleri kaldırıldı');
  }

  for (const p of textPaths) files[p] = strToU8(text[p]);
  delete files.mimetype;
  return { bytes: zipEpub(files), fixes: [...fixes], title };
}

function resolvePath(dir, rel) {
  const parts = (dir + rel).split('/');
  const out = [];
  for (const part of parts) {
    if (part === '..') out.pop();
    else if (part !== '.' && part !== '') out.push(part);
  }
  return out.join('/');
}
