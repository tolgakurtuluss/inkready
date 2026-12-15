// EPUB → AZW3 (Amazon KF8), the format a Kindle opens when a book is copied
// over USB or downloaded in its browser. Kindles ignore EPUB files copied that
// way; only Amazon's Send to Kindle service converts EPUB.
//
// Written for InkReady from the public descriptions of the MOBI/KF8 container
// (PalmDB records, MOBI/EXTH headers, skeleton/fragment tables, INDX indexes).
// Text is stored uncompressed, which every Kindle reader accepts.

import { zlibSync } from 'fflate';
import { strFromU8 } from './zip.js';
import { getDOMParser, namedToNumeric } from './util.js';
import { inspectEpub, DrmError } from './epub-fix.js';
import { t, AppError } from './i18n.js';

const RECORD_SIZE = 4096;
const CHUNK_SIZE = 8192;
const NULL = 0xffffffff;
const XHTML_NS = 'http://www.w3.org/1999/xhtml';
const SVG_NS = 'http://www.w3.org/2000/svg';
const B32 = '0123456789ABCDEFGHIJKLMNOPQRSTUV';

// Tags the Kindle renderer expects to carry an `aid` attribute (as kindlegen adds them).
const AID_TAGS = new Set(('a abbr address article aside audio b bdo blockquote body button cite code dd del details ' +
  'dfn div dl dt em fieldset figcaption figure footer h1 h2 h3 h4 h5 h6 header hgroup i ins kbd label legend li map ' +
  'mark meter nav ol output p pre progress q rp rt samp section select small span strong sub summary sup textarea ' +
  'time ul var video').split(' '));
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);
const DROP = new Set(['script', 'noscript', 'iframe', 'object', 'embed', 'form', 'input', 'button', 'select', 'textarea']);

// Windows language ids used in the MOBI header (EXTH 524 carries the real tag).
const LANG_IDS = {
  ar: 1, bg: 2, ca: 3, zh: 4, cs: 5, da: 6, de: 7, el: 8, en: 9, es: 10, fi: 11, fr: 12, he: 13, hu: 14, is: 15,
  it: 16, ja: 17, ko: 18, nl: 19, no: 20, nb: 20, nn: 20, pl: 21, pt: 22, ro: 24, ru: 25, hr: 26, sk: 27, sq: 28,
  sv: 29, th: 30, tr: 31, ur: 32, id: 33, uk: 34, be: 35, sl: 36, et: 37, lv: 38, lt: 39, fa: 41, vi: 42, hy: 43,
  az: 44, eu: 45, mk: 47, af: 54, ka: 55, fo: 56, hi: 57, mt: 58, ms: 62, kk: 63, sw: 65, uz: 67, tt: 68, bn: 69,
  pa: 70, gu: 71, ta: 73, te: 74, kn: 75, ml: 76, mr: 78, sa: 79, ga: 60, gl: 86, cy: 82,
};

// ---------- small helpers ----------

export function toBase32(n, min = 0) {
  let s = '';
  do { s = B32[n % 32] + s; n = Math.floor(n / 32); } while (n > 0);
  return s.padStart(min, '0');
}

/** Variable-width integer, 7 bits per byte, high bit set on the last byte. */
export function encint(v) {
  const b = [];
  do { b.push(v & 0x7f); v = Math.floor(v / 128); } while (v > 0);
  b[0] |= 0x80;
  return b.reverse();
}

const enc = new TextEncoder();
const utf8 = (s) => enc.encode(s);

function u8len(s) {
  let n = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c < 0x80) n += 1;
    else if (c < 0x800) n += 2;
    else if (c >= 0xd800 && c <= 0xdbff) { n += 4; i++; } else n += 3;
  }
  return n;
}

class Bytes {
  constructor() { this.parts = []; this.length = 0; }
  push(u8) { if (!(u8 instanceof Uint8Array)) u8 = Uint8Array.from(u8); this.parts.push(u8); this.length += u8.length; return this; }
  u8(v) { return this.push([v & 0xff]); }
  u16(v) { return this.push([(v >>> 8) & 0xff, v & 0xff]); }
  u32(v) { return this.push([(v >>> 24) & 0xff, (v >>> 16) & 0xff, (v >>> 8) & 0xff, v & 0xff]); }
  ascii(s) { return this.push(Uint8Array.from(s, (c) => c.charCodeAt(0))); }
  zeros(n, fill = 0) { return this.push(new Uint8Array(n).fill(fill)); }
  align(m = 4) { const x = this.length % m; return x ? this.zeros(m - x) : this; }
  out() { return concat(this.parts, this.length); }
}

function concat(parts, total) {
  total ??= parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

function align(u8, m = 4) {
  const x = u8.length % m;
  if (!x) return u8;
  const out = new Uint8Array(u8.length + m - x);
  out.set(u8);
  return out;
}

const dirOf = (p) => { const i = p.lastIndexOf('/'); return i < 0 ? '' : p.slice(0, i + 1); };
function resolvePath(dir, rel) {
  let r = rel;
  try { r = decodeURIComponent(rel); } catch { /* keep as is */ }
  const out = [];
  for (const part of (r.startsWith('/') ? r.slice(1) : dir + r).split('/')) {
    if (part === '..') out.pop();
    else if (part !== '.' && part !== '') out.push(part);
  }
  return out.join('/');
}
const hasScheme = (href) => /^[a-z][a-z0-9+.-]*:/i.test(href);
const localNameOf = (n) => (n.localName || n.nodeName || '').replace(/^.*:/, '').toLowerCase();
const childElements = (n) => Array.from(n.childNodes || []).filter((c) => c.nodeType === 1);
const byLocal = (root, name) => Array.from(root.getElementsByTagNameNS ? root.getElementsByTagNameNS('*', name) : root.getElementsByTagName(name));
const textOf = (n) => (n?.textContent || '').replace(/\s+/g, ' ').trim();

function sniffImage(b) {
  if (b[0] === 0xff && b[1] === 0xd8) return 'image/jpeg';
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return 'image/gif';
  return null;
}
const isFont = (path, type) => /\.(ttf|otf)$/i.test(path) || /(truetype|opentype|font\/(ttf|otf|sfnt)|font-sfnt)/i.test(type || '');

// ---------- reading the EPUB ----------

function parseXml(DOMParser, text, type = 'application/xhtml+xml') {
  let failed = false;
  const parser = new DOMParser({ onError: (level) => { if (level !== 'warning') failed = true; } });
  let doc;
  try { doc = parser.parseFromString(text, type); } catch { failed = true; }
  if (failed || !doc || !doc.documentElement || doc.getElementsByTagName('parsererror').length) return null;
  return doc;
}

function cleanMarkup(s) {
  return namedToNumeric(String(s).replace(/^﻿/, ''), '');
}

function readOpf(files, DOMParser) {
  const container = files['META-INF/container.xml'] ? strFromU8(files['META-INF/container.xml']) : '';
  let opfPath = (container.match(/full-path="([^"]+)"/) || [])[1];
  if (!opfPath || !files[opfPath]) opfPath = Object.keys(files).find((k) => k.toLowerCase().endsWith('.opf'));
  if (!opfPath) throw new AppError('err.noopf');
  const opf = parseXml(DOMParser, cleanMarkup(strFromU8(files[opfPath])), 'application/xml');
  if (!opf) throw new AppError('err.noopf');
  const base = dirOf(opfPath);

  const manifest = new Map();
  for (const item of byLocal(opf, 'item')) {
    const href = item.getAttribute('href');
    if (!href) continue;
    manifest.set(item.getAttribute('id'), {
      id: item.getAttribute('id'), path: resolvePath(base, href.split('#')[0]),
      type: (item.getAttribute('media-type') || '').toLowerCase(), props: item.getAttribute('properties') || '',
    });
  }
  const spineEl = byLocal(opf, 'spine')[0];
  const spine = [];
  for (const ref of byLocal(opf, 'itemref')) {
    const it = manifest.get(ref.getAttribute('idref'));
    if (it && files[it.path] && /x?html|xml/.test(it.type) && !spine.includes(it.path)) spine.push(it.path);
  }

  const dc = (name) => byLocal(opf, name).map(textOf).filter(Boolean);
  const meta = {
    title: dc('title')[0] || 'Untitled',
    creators: dc('creator'),
    language: (dc('language')[0] || 'en').replace('_', '-'),
    publisher: dc('publisher')[0],
    description: dc('description')[0],
    date: dc('date')[0],
    identifiers: byLocal(opf, 'identifier').map((el) => ({ value: textOf(el), scheme: (el.getAttribute('opf:scheme') || el.getAttribute('scheme') || '').toLowerCase() })),
    rtl: spineEl?.getAttribute('page-progression-direction') === 'rtl',
  };

  let coverId = null;
  for (const m of byLocal(opf, 'meta')) if (m.getAttribute('name') === 'cover') coverId = m.getAttribute('content');
  let cover = coverId && manifest.get(coverId);
  if (!cover) cover = [...manifest.values()].find((it) => /\bcover-image\b/.test(it.props));
  const ncx = manifest.get(spineEl?.getAttribute('toc') || '') || [...manifest.values()].find((it) => it.type === 'application/x-dtbncx+xml');
  const nav = [...manifest.values()].find((it) => /\bnav\b/.test(it.props));
  return { manifest, spine, meta, coverPath: cover?.path, ncxPath: ncx?.path, navPath: nav?.path };
}

function readToc(files, DOMParser, info) {
  const fromNcx = () => {
    if (!info.ncxPath || !files[info.ncxPath]) return null;
    const doc = parseXml(DOMParser, cleanMarkup(strFromU8(files[info.ncxPath])), 'application/xml');
    const map = doc && byLocal(doc, 'navMap')[0];
    if (!map) return null;
    const dir = dirOf(info.ncxPath);
    const walk = (el) => childElements(el).filter((c) => localNameOf(c) === 'navpoint').map((p) => {
      const label = textOf(childElements(p).find((c) => localNameOf(c) === 'navlabel'));
      const src = childElements(p).find((c) => localNameOf(c) === 'content')?.getAttribute('src') || '';
      return { label, href: src ? resolveHref(dir, src) : null, children: walk(p) };
    });
    return walk(map);
  };
  const fromNav = () => {
    if (!info.navPath || !files[info.navPath]) return null;
    const doc = parseXml(DOMParser, cleanMarkup(strFromU8(files[info.navPath])));
    if (!doc) return null;
    const navs = byLocal(doc, 'nav');
    const toc = navs.find((n) => /\btoc\b/.test(n.getAttribute('epub:type') || n.getAttributeNS?.('http://www.idpf.org/2007/ops', 'type') || '')) || navs[0];
    const ol = toc && childElements(toc).find((c) => localNameOf(c) === 'ol');
    if (!ol) return null;
    const dir = dirOf(info.navPath);
    const walk = (list) => childElements(list).filter((c) => localNameOf(c) === 'li').map((li) => {
      const a = childElements(li).find((c) => ['a', 'span'].includes(localNameOf(c)));
      const sub = childElements(li).find((c) => localNameOf(c) === 'ol');
      const href = a?.getAttribute('href');
      return { label: textOf(a), href: href ? resolveHref(dir, href) : null, children: sub ? walk(sub) : [] };
    });
    return walk(ol);
  };
  const clean = (list) => list.filter((e) => e.label || e.children.length).map((e) => ({ ...e, label: e.label || '…', children: clean(e.children) }));
  const toc = clean(fromNcx() || fromNav() || []);
  return toc.length ? toc : null;
}

function resolveHref(dir, href) {
  const [p, frag = ''] = href.split('#');
  return { path: p ? resolvePath(dir, p.split('?')[0]) : null, frag: decodeFrag(frag) };
}
function decodeFrag(f) { try { return decodeURIComponent(f); } catch { return f; } }

// ---------- CSS ----------

function rewriteCss(css, dir, ctx) {
  let s = String(css).replace(/^﻿/, '').replace(/@charset[^;]*;/gi, '');
  s = s.replace(/@import\s+(?:url\()?\s*["']?([^"')\s;]+)["']?\s*\)?([^;]*);/gi, (m, href, media) => {
    const idx = ctx.cssFlows.get(resolvePath(dir, href));
    return idx ? `@import url(kindle:flow:${toBase32(idx, 4)}?mime=text/css)${media};` : '';
  });
  s = s.replace(/url\(\s*(["']?)([^"')]+)\1\s*\)/gi, (m, q, href) => {
    if (hasScheme(href)) return m;
    const ref = ctx.embedRef(resolvePath(dir, href.split('#')[0].split('?')[0]));
    return ref ? `url(${ref})` : m;
  });
  return s;
}

// ---------- serializing XHTML with byte positions ----------

const escText = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escAttr = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

function serialize(root, marks) {
  const out = [];
  let pos = 0;
  const ranges = new Map();
  const put = (s) => { out.push(s); pos += u8len(s); };

  const attrsOf = (el, isRoot) => {
    const seen = new Set();
    let s = isRoot ? ` xmlns="${XHTML_NS}"` : '';
    for (const a of Array.from(el.attributes || [])) {
      const raw = a.name || a.nodeName;
      if (raw === 'xmlns' || raw.startsWith('xmlns:')) continue;
      let name = (a.localName || raw).replace(/^.*:/, '');
      if (raw === 'xml:lang') name = 'lang';
      if (name === 'aid' || name === 'cid' || seen.has(name)) continue;
      if (isRoot && !['lang', 'dir', 'class', 'style'].includes(name)) continue;
      seen.add(name);
      s += ` ${name}="${escAttr(a.value ?? a.nodeValue ?? '')}"`;
    }
    const m = marks.get(el);
    if (m) s += ` ${m.kind}="${m.value}"`;
    return s;
  };

  const walk = (node, isRoot) => {
    const start = pos;
    if (node.nodeType === 3 || node.nodeType === 4) {
      put(escText(node.nodeValue || ''));
    } else if (node.nodeType === 1) {
      const name = isRoot ? 'html' : localNameOf(node);
      put(`<${name}${attrsOf(node, isRoot)}`);
      const kids = Array.from(node.childNodes).filter((c) => c.nodeType === 1 || c.nodeType === 3 || c.nodeType === 4);
      if (!kids.length && VOID.has(name)) {
        put('/>');
      } else {
        put('>');
        for (const k of kids) walk(k, false);
        put(`</${name}>`);
      }
    }
    ranges.set(node, [start, pos]);
  };
  put('<?xml version="1.0" encoding="UTF-8"?>\n');
  walk(root, true);
  put('\n');
  return { text: out.join(''), ranges };
}

// ---------- splitting a document into a skeleton and fragments ----------

const isBlank = (n) => (n.nodeType === 3 || n.nodeType === 4) && !/\S/.test(n.nodeValue || '');

function chunkUp(body, ranges, marks) {
  const chunks = [];
  const aidOf = (el) => (marks.get(el)?.kind === 'aid' ? marks.get(el).value : null);

  const stepInto = (el) => {
    const aid = aidOf(el);
    let selector = `P-//*[@aid='${aid}']`;
    const first = chunks.length;
    const kids = Array.from(el.childNodes).filter((c) => ranges.has(c));
    let i = 0;
    // Leading whitespace stays in the skeleton.
    while (i < kids.length && isBlank(kids[i])) i++;
    let prevStepped = false;
    for (; i < kids.length; i++) {
      const k = kids[i];
      const [s, e] = ranges.get(k);
      if (k.nodeType !== 1) {
        // A text run: merge consecutive text nodes.
        let end = e;
        let blank = isBlank(k);
        while (i + 1 < kids.length && kids[i + 1].nodeType !== 1) { i++; end = ranges.get(kids[i])[1]; blank = blank && isBlank(kids[i]); }
        if (!(prevStepped && blank)) chunks.push({ start: s, end, selector, startsTag: [], endsTag: [] });
        prevStepped = false;
        continue;
      }
      if (e - s > CHUNK_SIZE && aidOf(k)) {
        stepInto(k);
        selector = `S-//*[@aid='${aidOf(k)}']`;
        prevStepped = true;
      } else {
        chunks.push({ start: s, end: e, selector, startsTag: [], endsTag: [] });
        prevStepped = false;
      }
    }
    if (chunks.length > first) {
      chunks[first].startsTag.push(aid);
      chunks[chunks.length - 1].endsTag.push(aid);
    }
  };
  stepInto(body);

  const merged = chunks.slice(0, 1);
  for (const c of chunks.slice(1)) {
    const prev = merged[merged.length - 1];
    if (c.startsTag.length || prev.endsTag.length || prev.end !== c.start || c.end - prev.start > CHUNK_SIZE) merged.push(c);
    else { prev.end = c.end; prev.endsTag = c.endsTag; }
  }
  return merged;
}

// ---------- INDX records ----------

const SHIFTS = { 1: 0, 2: 1, 3: 0, 4: 2, 8: 3, 12: 2, 16: 4, 32: 5, 48: 4, 64: 6, 128: 7, 192: 6 };
const INDX_HEADER = 192;

function cncxRecords(strings) {
  const offsets = new Map();
  const records = [];
  let buf = new Bytes();
  for (const s of strings) {
    if (offsets.has(s)) continue;
    const raw = utf8(s.slice(0, 500));
    const piece = [...encint(raw.length), ...raw];
    if (buf.length + piece.length > 0x10000 - 1024) { records.push(align(buf.out())); buf = new Bytes(); }
    offsets.set(s, records.length * 0x10000 + buf.length);
    buf.push(piece);
  }
  if (buf.length) records.push(align(buf.out()));
  return { offsets, records };
}

/**
 * @param {Array<[string, number, number, number, number]>} tags  [name, number, valuesPerEntry, mask, endFlag]
 * @param {Array<[string, Object]>} entries  [key, {tagName: number | number[]}]
 */
function buildIndex(tags, entries, cncx = []) {
  const limit = 0x10000 - INDX_HEADER - 1048;
  const blocks = [{ entries: new Bytes(), idxt: [], count: 0, last: '' }];
  for (const [key, vals] of entries) {
    const e = new Bytes();
    const k = utf8(key);
    e.u8(k.length).push(k);
    let control = 0;
    for (const [name, , vpe, mask, end] of tags) {
      if (end) continue;
      const v = vals[name];
      if (v === undefined || v === null) continue;
      const n = Array.isArray(v) ? v.length : 1;
      control |= mask & ((n / vpe) << SHIFTS[mask]);
    }
    e.u8(control);
    for (const [name, , , , end] of tags) {
      if (end) continue;
      const v = vals[name];
      if (v === undefined || v === null) continue;
      for (const x of Array.isArray(v) ? v : [v]) e.push(encint(x));
    }
    const raw = e.out();
    let b = blocks[blocks.length - 1];
    if (b.entries.length + b.idxt.length * 2 + raw.length + 2 > limit) {
      b = { entries: new Bytes(), idxt: [], count: 0, last: '' };
      blocks.push(b);
    }
    b.idxt.push(INDX_HEADER + b.entries.length);
    b.entries.push(raw);
    b.count++;
    b.last = key;
  }

  const records = blocks.map((b) => {
    const body = align(b.entries.out());
    const idxt = new Bytes().ascii('IDXT');
    for (const o of b.idxt) idxt.u16(o);
    const r = new Bytes().ascii('INDX').u32(INDX_HEADER).u32(0).u32(1).u32(0)
      .u32(INDX_HEADER + body.length).u32(b.count).zeros(8, 0xff).zeros(156);
    return r.push(body).push(align(idxt.out())).out();
  });

  const tagx = new Bytes();
  for (const [, num, vpe, mask, end] of tags) tagx.push([num, vpe, mask, end]);
  const tagxRaw = new Bytes().ascii('TAGX').u32(12 + tagx.length).u32(1).push(tagx.out()).out();
  const geometry = new Bytes();
  const idxt = new Bytes().ascii('IDXT');
  let pos = INDX_HEADER + tagxRaw.length;
  for (const b of blocks) {
    const before = geometry.length;
    idxt.u16(pos);
    const k = utf8(b.last);
    geometry.u8(k.length).push(k).u16(b.count);
    pos += geometry.length - before;
  }
  const tagxA = align(tagxRaw);
  const geoA = align(geometry.out());
  const idxtA = align(idxt.out());
  const header = new Bytes().ascii('INDX').u32(INDX_HEADER).zeros(8).u32(2)
    .u32(INDX_HEADER + tagxA.length + geoA.length) // IDXT offset
    .u32(records.length).u32(65001).u32(NULL)
    .u32(blocks.reduce((n, b) => n + b.count, 0))
    .u32(0).u32(0).u32(0) // ORDT, LIGT, ORDT count
    .u32(cncx.length)
    .zeros(124)
    .u32(INDX_HEADER) // TAGX offset
    .zeros(8);
  header.push(tagxA).push(geoA).push(idxtA);
  return [align(header.out()), ...records, ...cncx];
}

// ---------- the converter ----------

/**
 * @param {Uint8Array} epubBytes
 * @param {{ title?: string, author?: string, lang?: string,
 *   imageToJpeg?: (bytes: Uint8Array, path: string) => Promise<Uint8Array|null>,
 *   makeThumbnail?: (bytes: Uint8Array, mime: string) => Promise<Uint8Array|null> }} opts
 * @returns {Promise<{bytes: Uint8Array, notes: string[], title: string}>}
 */
export async function epubToAzw3(epubBytes, opts = {}) {
  const { files, drm } = inspectEpub(epubBytes);
  if (drm) throw new DrmError();
  const { DOMParser, XMLSerializer } = await getDOMParser();
  const info = readOpf(files, DOMParser);
  if (!info.spine.length) throw new AppError('err.noopf');
  const notes = [];
  const meta = { ...info.meta };
  if (opts.title) meta.title = opts.title;
  if (opts.author) meta.creators = [opts.author];

  // Resources: images and fonts become numbered records (kindle:embed:0001 is the first).
  const resources = [];
  const embed = new Map(); // path -> { index, mime }
  let dropped = 0;
  for (const it of info.manifest.values()) {
    const data = files[it.path];
    if (!data) continue;
    if (it.type.startsWith('image/') && it.type !== 'image/svg+xml') {
      let bytes = data;
      let mime = sniffImage(bytes);
      if (!mime && opts.imageToJpeg) {
        bytes = await opts.imageToJpeg(data, it.path).catch(() => null);
        mime = bytes ? sniffImage(bytes) : null;
      }
      if (!mime) { dropped++; continue; }
      resources.push(bytes);
      embed.set(it.path, { index: resources.length, mime });
    }
  }
  let coverIndex = null;
  let thumbIndex = null;
  if (info.coverPath && embed.has(info.coverPath)) {
    const c = embed.get(info.coverPath);
    coverIndex = c.index - 1;
    const th = opts.makeThumbnail ? await opts.makeThumbnail(resources[c.index - 1], c.mime).catch(() => null) : null;
    if (th && sniffImage(th)) { resources.push(th); thumbIndex = resources.length - 1; }
  }
  let fonts = 0;
  const encrypted = files['META-INF/encryption.xml'] ? strFromU8(files['META-INF/encryption.xml']) : '';
  for (const it of info.manifest.values()) {
    if (!isFont(it.path, it.type) || !files[it.path]) continue;
    if (encrypted.includes(it.path.split('/').pop())) continue; // obfuscated font: skip it
    const data = files[it.path];
    const z = zlibSync(data, { level: 9 });
    resources.push(new Bytes().ascii('FONT').u32(data.length).u32(1).u32(24).u32(0).u32(24).push(z).out());
    embed.set(it.path, { index: resources.length, mime: null });
    fonts++;
  }
  if (dropped) notes.push(t('note.azw3.images', { n: dropped }));

  const flows = [null]; // flow 0 is the book text
  const cssFlows = new Map();
  const styleFlows = new Map();
  const ctx = {
    cssFlows,
    embedRef: (path) => {
      const r = embed.get(path);
      if (!r) return null;
      return r.mime ? `kindle:embed:${toBase32(r.index, 4)}?mime=${r.mime}` : `kindle:embed:${toBase32(r.index, 4)}`;
    },
  };
  const cssItems = [...info.manifest.values()].filter((it) => it.type === 'text/css' && files[it.path]);
  for (const it of cssItems) { cssFlows.set(it.path, flows.length); flows.push(''); }
  for (const it of cssItems) flows[cssFlows.get(it.path)] = rewriteCss(strFromU8(files[it.path]), dirOf(it.path), ctx);
  const svgFiles = new Map();
  for (const it of info.manifest.values()) {
    if (it.type !== 'image/svg+xml' || !files[it.path]) continue;
    svgFiles.set(it.path, flows.length);
    flows.push(strFromU8(files[it.path]));
  }
  const flowRef = (idx, mime) => `kindle:flow:${toBase32(idx, 4)}?mime=${mime}`;

  const spineSet = new Set(info.spine);
  const idMap = new Map(); // "path#id" -> aid or cid
  const links = new Map(); // placeholder -> "path#frag"
  let linkCount = 0;
  let cidCount = 0;
  const docs = [];

  for (const [fileNo, path] of info.spine.entries()) {
    const dir = dirOf(path);
    const src = cleanMarkup(strFromU8(files[path]));
    let doc = parseXml(DOMParser, src) || parseXml(DOMParser, src, 'text/html');
    if (!doc) continue;
    const root = doc.documentElement;
    const ns = root.namespaceURI || XHTML_NS;
    const make = (name) => doc.createElementNS(ns, name);
    let head = childElements(root).find((c) => localNameOf(c) === 'head');
    let body = childElements(root).find((c) => localNameOf(c) === 'body');
    if (!body) continue;
    if (!head) { head = make('head'); root.insertBefore(head, body); }

    // Drop scripts, comments and processing instructions.
    const all = [];
    const collect = (n) => {
      for (const c of Array.from(n.childNodes)) {
        if (c.nodeType === 8 || c.nodeType === 7) { n.removeChild(c); continue; }
        if (c.nodeType === 1) {
          if (DROP.has(localNameOf(c)) && localNameOf(n) !== 'svg') { n.removeChild(c); continue; }
          all.push(c);
          if (localNameOf(c) !== 'svg') collect(c);
        }
      }
    };
    collect(root);

    for (const el of all) {
      const name = localNameOf(el);
      if (name === 'link') {
        const rel = (el.getAttribute('rel') || '').toLowerCase();
        const href = el.getAttribute('href');
        const idx = rel.includes('stylesheet') && href && !hasScheme(href) ? cssFlows.get(resolvePath(dir, href.split('#')[0])) : null;
        if (idx) { el.setAttribute('href', flowRef(idx, 'text/css')); el.setAttribute('type', 'text/css'); } else el.parentNode?.removeChild(el);
      } else if (name === 'style') {
        const css = rewriteCss(el.textContent || '', dir, ctx);
        if (css.trim()) {
          if (!styleFlows.has(css)) { styleFlows.set(css, flows.length); flows.push(css); }
          const link = make('link');
          link.setAttribute('rel', 'stylesheet');
          link.setAttribute('type', 'text/css');
          link.setAttribute('href', flowRef(styleFlows.get(css), 'text/css'));
          el.parentNode.insertBefore(link, el);
        }
        el.parentNode.removeChild(el);
      } else if (name === 'svg' && el.namespaceURI === SVG_NS) {
        for (const im of byLocal(el, 'image')) {
          for (const attr of ['xlink:href', 'href']) {
            const h = im.getAttribute(attr);
            if (h && !hasScheme(h)) { const r = ctx.embedRef(resolvePath(dir, h.split('#')[0])); if (r) im.setAttribute(attr, r); }
          }
        }
        let xml = new XMLSerializer().serializeToString(el);
        if (!/^<svg[^>]*\sxmlns=/.test(xml)) xml = xml.replace(/^<svg/, `<svg xmlns="${SVG_NS}"`);
        if (/xlink:/.test(xml) && !/xmlns:xlink=/.test(xml)) xml = xml.replace(/^<svg/, '<svg xmlns:xlink="http://www.w3.org/1999/xlink"');
        const idx = flows.length;
        flows.push(xml);
        const img = make('img');
        img.setAttribute('src', flowRef(idx, 'image/svg+xml'));
        img.setAttribute('alt', '');
        el.parentNode.replaceChild(img, el);
      } else if (name === 'img') {
        const s = el.getAttribute('src') || '';
        const p = s && !hasScheme(s) ? resolvePath(dir, s.split('#')[0].split('?')[0]) : null;
        const ref = p && (ctx.embedRef(p) || (svgFiles.has(p) ? flowRef(svgFiles.get(p), 'image/svg+xml') : null));
        if (ref) el.setAttribute('src', ref);
        else el.parentNode?.removeChild(el);
      } else if (name === 'a') {
        if (!el.getAttribute('id') && el.getAttribute('name')) el.setAttribute('id', el.getAttribute('name'));
        const href = el.getAttribute('href');
        if (href && !hasScheme(href)) {
          const target = href.startsWith('#') ? { path, frag: decodeFrag(href.slice(1)) } : resolveHref(dir, href);
          if (target.path && spineSet.has(target.path)) {
            const ph = `kindle:pos:fid:0000:off:${toBase32(++linkCount, 10)}`;
            links.set(ph, `${target.path}#${target.frag}`);
            el.setAttribute('href', ph);
          } else el.removeAttribute('href');
        }
      }
    }

    // Make sure the body has something to cut into a fragment.
    if (!Array.from(body.childNodes).some((c) => c.nodeType === 1 || (c.nodeType === 3 && /\S/.test(c.nodeValue)))) {
      body.appendChild(make('div'));
    }

    // aid on block and inline tags, cid on ids inside tables (the renderer chokes on aids in tables).
    const marks = new Map();
    let j = 0;
    const aidBase = fileNo * 1e6;
    const tag = (el, inTable) => {
      const name = localNameOf(el);
      const id = el.getAttribute('id');
      const table = inTable || name === 'table';
      if (id !== null || AID_TAGS.has(name)) {
        if (table) {
          if (id) { const v = `c${++cidCount}`; marks.set(el, { kind: 'cid', value: v }); idMap.set(`${path}#${id}`, v); }
        } else {
          const v = toBase32(aidBase + j++);
          marks.set(el, { kind: 'aid', value: v });
          if (name === 'body') idMap.set(`${path}#`, v);
          if (id) idMap.set(`${path}#${id}`, v);
        }
      }
      if (name !== 'svg' && name !== 'math') for (const c of childElements(el)) tag(c, table);
    };
    for (const c of childElements(root)) tag(c, false);

    const { text, ranges } = serialize(root, marks);
    const chunks = chunkUp(body, ranges, marks);
    const positions = [];
    for (const [el, m] of marks) positions.push([m.value, ranges.get(el)[0]]);
    docs.push({ path, fileNo: docs.length, text, chunks, positions, length: u8len(text) });
  }
  if (!docs.length) throw new AppError('err.noopf');

  // Global tables.
  let start = 0;
  let seq = 0;
  const skelTable = [];
  const chunkTable = [];
  const aidMap = new Map(); // aid -> [seq, offsetInChunk, globalOffset]
  for (const d of docs) {
    d.start = start;
    const skelLen = d.length - d.chunks.reduce((n, c) => n + c.end - c.start, 0);
    skelTable.push({ name: `SKEL${String(d.fileNo).padStart(10, '0')}`, count: d.chunks.length, start, length: skelLen });
    let cp = 0;
    d.firstSeq = seq;
    for (const c of d.chunks) {
      c.seq = seq++;
      chunkTable.push({ insert: start + c.start, selector: c.selector, file: d.fileNo, seq: c.seq, start: cp, length: c.end - c.start });
      cp += c.end - c.start;
    }
    for (const [aid, p] of d.positions) {
      let hit = null;
      for (const [k, c] of d.chunks.entries()) {
        if (c.start <= p && p < c.end) { hit = [c.seq, p - c.start]; break; }
        if (c.start > p) { hit = [c.seq, 0]; break; }
        if (k === d.chunks.length - 1) hit = [c.seq, Math.max(0, p - c.start)];
      }
      aidMap.set(aid, [...(hit || [d.firstSeq, 0]), start + p]);
    }
    start += d.length;
  }
  const lookup = (pathFrag) => {
    const [p] = pathFrag.split('#');
    return aidMap.get(idMap.get(pathFrag)) || aidMap.get(idMap.get(`${p}#`)) || null;
  };

  // Book text: each skeleton followed by its fragments, with links resolved.
  const textParts = [];
  for (const d of docs) {
    const resolved = d.text.replace(/kindle:pos:fid:0000:off:[0-9A-V]{10}/g, (ph) => {
      const hit = links.has(ph) ? lookup(links.get(ph)) : null;
      const [s, o] = hit || [0, 0];
      return `kindle:pos:fid:${toBase32(s, 4)}:off:${toBase32(o, 10)}`;
    });
    const bytes = utf8(resolved);
    let last = 0;
    const skel = [];
    for (const c of d.chunks) { skel.push(bytes.subarray(last, c.start)); last = c.end; }
    skel.push(bytes.subarray(last));
    textParts.push(...skel, ...d.chunks.map((c) => bytes.subarray(c.start, c.end)));
  }
  const flow0 = concat(textParts);
  const flowBytes = [flow0, ...flows.slice(1).map((f) => utf8(f))];
  const text = concat(flowBytes);

  // Text records of 4096 bytes; a character cut at the end is completed after the record.
  const records = [null];
  let textSize = 0;
  for (let p = 0; p < text.length; p += RECORD_SIZE) {
    const data = text.subarray(p, Math.min(p + RECORD_SIZE, text.length));
    let extra = 0;
    if (p + RECORD_SIZE < text.length) {
      for (let k = data.length - 1; k >= Math.max(0, data.length - 4); k--) {
        const b = data[k];
        if ((b & 0xc0) === 0x80) continue;
        const need = b >= 0xf0 ? 4 : b >= 0xe0 ? 3 : b >= 0xc0 ? 2 : 1;
        extra = Math.max(0, k + need - data.length);
        break;
      }
    }
    const rec = new Bytes().push(data).push(text.subarray(p + RECORD_SIZE, p + RECORD_SIZE + extra)).u8(extra).out();
    records.push(rec);
    textSize += rec.length;
  }
  const lastText = records.length - 1;
  if (textSize % 4) records.push(new Uint8Array(textSize % 4));
  const firstNonText = records.length;

  // Indexes.
  const fragCncx = cncxRecords(chunkTable.map((c) => c.selector));
  const chunkIndex = records.length;
  records.push(...buildIndex(
    [['cncx_offset', 2, 1, 1, 0], ['file_number', 3, 1, 2, 0], ['sequence_number', 4, 1, 4, 0], ['geometry', 6, 2, 8, 0], ['eof', 0, 0, 0, 1]],
    chunkTable.map((c) => [String(c.insert).padStart(10, '0'), {
      cncx_offset: fragCncx.offsets.get(c.selector), file_number: c.file, sequence_number: c.seq, geometry: [c.start, c.length],
    }]),
    fragCncx.records,
  ));
  const skelIndex = records.length;
  records.push(...buildIndex(
    [['chunk_count', 1, 1, 3, 0], ['geometry', 6, 2, 12, 0], ['eof', 0, 0, 0, 1]],
    skelTable.map((s) => [s.name, { chunk_count: [s.count, s.count], geometry: [s.start, s.length, s.start, s.length] }]),
  ));

  let toc = readToc(files, DOMParser, info);
  if (!toc) {
    toc = docs.map((d, i) => {
      const m = d.text.match(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/i) || d.text.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
      const label = m ? m[1].replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim() : '';
      return { label: label || `${i + 1}`, href: { path: d.path, frag: '' }, children: [] };
    });
  }
  let ncxIndex = NULL;
  const entries = [];
  const flat = (list, depth, parent) => {
    for (const item of list) {
      const e = { id: entries.length, label: item.label, depth, parent, children: [] };
      entries.push(e);
      parent?.children.push(e);
      const hit = item.href?.path ? lookup(`${item.href.path}#${item.href.frag}`) : null;
      e.posFid = hit ? [hit[0], hit[1]] : [0, 0];
      e.offset = hit ? hit[2] : chunkTable[0].insert;
      flat(item.children, depth + 1, e);
    }
  };
  flat(toc, 0, null);
  if (entries.length) {
    // The Kindle wants the entries ordered by depth, then by position.
    entries.sort((a, b) => a.depth - b.depth || a.offset - b.offset || a.id - b.id);
    entries.forEach((e, i) => { e.index = i; });
    for (const e of entries) {
      const later = entries.filter((x) => x.depth <= e.depth && x.offset > e.offset).map((x) => x.offset);
      e.length = (later.length ? Math.min(...later) : flow0.length) - e.offset;
    }
    const ncxCncx = cncxRecords(entries.map((e) => e.label));
    const width = Math.max(2, entries.length.toString(16).length);
    ncxIndex = records.length;
    records.push(...buildIndex(
      [['offset', 1, 1, 1, 0], ['length', 2, 1, 2, 0], ['label', 3, 1, 4, 0], ['depth', 4, 1, 8, 0],
        ['parent', 21, 1, 16, 0], ['first_child', 22, 1, 32, 0], ['last_child', 23, 1, 64, 0], ['pos_fid', 6, 2, 128, 0], ['eof', 0, 0, 0, 1]],
      entries.map((e) => {
        const kids = e.children.slice().sort((a, b) => a.index - b.index);
        return [e.index.toString(16).toUpperCase().padStart(width, '0'), {
          offset: e.offset, length: e.length, label: ncxCncx.offsets.get(e.label), depth: e.depth,
          parent: e.parent ? e.parent.index : undefined,
          first_child: kids.length ? kids[0].index : undefined,
          last_child: kids.length ? kids[kids.length - 1].index : undefined,
          pos_fid: e.posFid,
        }];
      }),
      ncxCncx.records,
    ));
  }

  const firstResource = resources.length ? records.length : NULL;
  records.push(...resources);

  const fdst = new Bytes().ascii('FDST').u32(12).u32(flowBytes.length);
  let fs = 0;
  for (const f of flowBytes) { fdst.u32(fs).u32(fs + f.length); fs += f.length; }
  const fdstRecord = records.length;
  records.push(fdst.out());
  const flisRecord = records.length;
  records.push(Uint8Array.from([0x46, 0x4c, 0x49, 0x53, 0, 0, 0, 8, 0, 0x41, 0, 0, 0, 0, 0, 0, 0xff, 0xff, 0xff, 0xff, 0, 1, 0, 3, 0, 0, 0, 3, 0, 0, 0, 1, 0xff, 0xff, 0xff, 0xff]));
  const fcisRecord = records.length;
  records.push(new Bytes().ascii('FCIS').push([0, 0, 0, 0x14, 0, 0, 0, 0x10, 0, 0, 0, 2, 0, 0, 0, 0]).u32(text.length)
    .push([0, 0, 0, 0, 0, 0, 0, 0x28, 0, 0, 0, 0, 0, 0, 0, 0x28, 0, 0, 0, 8, 0, 1, 0, 1, 0, 0, 0, 0]).out());
  records.push(Uint8Array.from([0xe9, 0x8e, 0x0d, 0x0a]));

  // EXTH metadata.
  const uuid = (meta.identifiers.find((i) => /^urn:uuid:/i.test(i.value) || i.scheme === 'uuid')?.value || '').replace(/^urn:uuid:/i, '') || randomUuid();
  const exth = [];
  const str = (code, s) => { if (s) exth.push([code, utf8(String(s))]); };
  const num = (code, n) => exth.push([code, new Bytes().u32(n).out()]);
  for (const c of meta.creators) str(100, c);
  str(101, meta.publisher);
  str(103, meta.description);
  const isbn = meta.identifiers.find((i) => /^urn:isbn:/i.test(i.value) || i.scheme === 'isbn');
  if (isbn) str(104, isbn.value.replace(/^urn:isbn:/i, ''));
  str(106, meta.date || new Date().toISOString().slice(0, 10));
  str(112, `inkready:${uuid}`);
  str(113, uuid);
  str(501, 'EBOK');
  str(503, meta.title);
  str(524, meta.language);
  num(204, 201); num(205, 2); num(206, 9); num(207, 0);
  str(535, '0730-890adc2');
  if (coverIndex !== null) { num(201, coverIndex); num(203, 0); }
  if (thumbIndex !== null) { num(202, thumbIndex); str(129, `kindle:embed:${toBase32(thumbIndex, 4)}`); }
  num(125, resources.length);
  num(131, 0);
  if (meta.rtl) { str(525, 'horizontal-rl'); str(527, 'rtl'); }
  str(528, 'true');
  const exthBody = new Bytes();
  for (const [code, data] of exth) exthBody.u32(code).u32(data.length + 8).push(data);
  const pad = 4 - (exthBody.length % 4);
  const exthRaw = new Bytes().ascii('EXTH').u32(exthBody.length + 12).u32(exth.length).push(exthBody.out()).zeros(pad).out();

  const fullTitle = utf8(meta.title);
  const langId = LANG_IDS[meta.language.toLowerCase().split('-')[0]] || 0;
  const r0 = new Bytes()
    .u16(1).u16(0).u32(text.length).u16(lastText).u16(RECORD_SIZE).u16(0).u16(0) // PalmDOC header, uncompressed
    .ascii('MOBI').u32(264).u32(2).u32(65001).u32(Math.floor(Math.random() * 0xffffffff)).u32(8)
    .u32(NULL).u32(NULL).zeros(32, 0xff) // orth, infl, extra indices
    .u32(firstNonText)
    .u32(16 + 264 + exthRaw.length) // title offset
    .u32(fullTitle.length)
    .u32(langId).u32(0).u32(0)
    .u32(8) // min version
    .u32(firstResource)
    .u32(0).u32(0).u32(0).u32(0) // HUFF/CDIC
    .u32(0b1010000 | (fonts ? 0b1000000000000 : 0)) // EXTH flags
    .zeros(32)
    .u32(NULL) // unknown index
    .u32(NULL).u32(0).u32(0).u32(0) // DRM
    .zeros(8)
    .u32(fdstRecord).u32(flowBytes.length)
    .u32(fcisRecord).u32(1)
    .u32(flisRecord).u32(1)
    .zeros(8)
    .u32(NULL).u32(0) // SRCS
    .zeros(8, 0xff)
    .u32(1) // extra data flags: trailing multibyte bytes
    .u32(ncxIndex).u32(chunkIndex).u32(skelIndex).u32(NULL).u32(NULL) // NCX, chunk, skeleton, DATP, guide
    .zeros(4, 0xff).zeros(4).zeros(4, 0xff).zeros(4);
  if (r0.length !== 16 + 264) throw new Error(`AZW3 header size ${r0.length}`);
  r0.push(exthRaw).push(fullTitle).zeros(8192);
  records[0] = r0.out();

  return { bytes: palmDb(meta.title, records), notes, title: meta.title };
}

function randomUuid() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    return (c === 'x' ? r : (r & 3) | 8).toString(16);
  });
}

function palmDb(title, records) {
  const name = (title.normalize('NFKD').replace(/[^\x20-\x7e]/g, '').replace(/[^A-Za-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || 'book').slice(0, 31);
  const now = Math.floor(Date.now() / 1000);
  const head = new Bytes();
  head.ascii(name).zeros(32 - name.length);
  head.u16(0).u16(0).u32(now).u32(now).u32(0).u32(0).u32(0).u32(0);
  head.ascii('BOOKMOBI').u32(2 * records.length - 1).u32(0).u16(records.length);
  let offset = 78 + 8 * records.length + 2;
  for (const [i, r] of records.entries()) {
    head.u32(offset).u8(0).push([((2 * i) >>> 16) & 0xff, ((2 * i) >>> 8) & 0xff, (2 * i) & 0xff]);
    offset += r.length;
  }
  head.zeros(2);
  return concat([head.out(), ...records]);
}
