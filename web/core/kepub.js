// EPUB → Kobo KEPUB, a small take on what kepubify does:
// wraps every sentence in <span class="koboSpan" id="kobo.P.S">, wraps the body
// in book-columns/book-inner divs and adds Kobo's style hacks.
// Kobo uses those spans for page turns, reading stats, highlights and footnotes.
import { unzip, zipEpub, strFromU8, strToU8 } from './zip.js';
import { getDOMParser, namedToNumeric } from './util.js';
import { inspectEpub, DrmError } from './epub-fix.js';
import { t } from './i18n.js';

const XHTML = 'http://www.w3.org/1999/xhtml';
const BLOCKS = new Set(['p', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'li', 'blockquote', 'td', 'th', 'dt', 'dd',
  'pre', 'figcaption', 'caption', 'section', 'article', 'aside', 'header', 'footer', 'body', 'ol', 'ul', 'table']);
const SKIP = new Set(['script', 'style', 'svg', 'math', 'head', 'title', 'textarea']);
// Split after sentence-ending punctuation (and closing quotes/brackets) followed by whitespace.
const SENTENCE = /(?<=[.!?…:;]["'”’»)\]]*\s+)/u;

const STYLE = 'div#book-inner { margin-top: 0; margin-bottom: 0; }';

/** Converts a single XHTML document string. Returns null if it cannot be parsed. */
export function kepubifyXhtml(src, { DOMParser, XMLSerializer }) {
  const text = namedToNumeric(src.replace(/^﻿/, ''), '');
  let failed = false;
  const parser = new DOMParser({ onError: (level) => { if (level !== 'warning') failed = true; } });
  const doc = parser.parseFromString(text, 'application/xhtml+xml');
  if (failed || !doc || doc.getElementsByTagName('parsererror').length) return null;
  const body = doc.getElementsByTagName('body')[0];
  if (!body) return null;
  const ns = body.namespaceURI || XHTML;
  const el = (name) => doc.createElementNS(ns, name);

  let para = 0;
  let seg = 0;
  let lastBlock = null;
  const span = () => {
    const s = el('span');
    s.setAttribute('class', 'koboSpan');
    s.setAttribute('id', `kobo.${para}.${++seg}`);
    return s;
  };
  const blockOf = (node) => {
    for (let n = node.parentNode; n; n = n.parentNode) if (BLOCKS.has(localName(n))) return n;
    return body;
  };
  const enterBlock = (node) => {
    const b = blockOf(node);
    if (b !== lastBlock) { lastBlock = b; para++; seg = 0; }
  };

  const walk = (node) => {
    // Copy the child list first: we replace nodes while walking.
    for (const child of Array.from(node.childNodes)) {
      if (child.nodeType === 1) {
        const name = localName(child);
        if (SKIP.has(name)) continue;
        if (name === 'img') {
          enterBlock(child);
          const s = span();
          child.parentNode.replaceChild(s, child);
          s.appendChild(child);
          continue;
        }
        walk(child);
      } else if (child.nodeType === 3 && /\S/.test(child.nodeValue)) {
        enterBlock(child);
        const frag = doc.createDocumentFragment();
        for (const part of child.nodeValue.split(SENTENCE)) {
          if (!part) continue;
          if (!/\S/.test(part)) { frag.appendChild(doc.createTextNode(part)); continue; }
          const s = span();
          s.appendChild(doc.createTextNode(part));
          frag.appendChild(s);
        }
        child.parentNode.replaceChild(frag, child);
      }
    }
  };
  walk(body);

  // <body> → <div id="book-columns"><div id="book-inner">…</div></div>
  const columns = el('div');
  columns.setAttribute('id', 'book-columns');
  const inner = el('div');
  inner.setAttribute('id', 'book-inner');
  while (body.firstChild) inner.appendChild(body.firstChild);
  columns.appendChild(inner);
  body.appendChild(columns);

  const head = doc.getElementsByTagName('head')[0];
  if (head) {
    const style = el('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('class', 'kobostylehacks');
    style.appendChild(doc.createTextNode(STYLE));
    head.appendChild(style);
  }

  let out = new XMLSerializer().serializeToString(doc);
  out = out.replace(/^<\?xml[^>]*\?>\s*/, '');
  return `<?xml version="1.0" encoding="utf-8"?>\n${out}`;
}

function localName(n) {
  return String(n.localName || n.nodeName || '').toLowerCase().replace(/^.*:/, '');
}

/**
 * @param {Uint8Array} bytes  a valid (ideally already repaired) EPUB
 * @returns {Promise<{bytes: Uint8Array, notes: string[]}>}
 */
export async function epubToKepub(bytes) {
  const { files, drm } = inspectEpub(bytes);
  if (drm) throw new DrmError();
  const dom = await getDOMParser();
  const container = strFromU8(files['META-INF/container.xml'] || new Uint8Array());
  const opfPath = (container.match(/full-path="([^"]+)"/) || [])[1] || Object.keys(files).find((k) => k.endsWith('.opf'));
  const opf = opfPath && files[opfPath] ? strFromU8(files[opfPath]) : '';
  const dir = opfPath && opfPath.includes('/') ? opfPath.slice(0, opfPath.lastIndexOf('/') + 1) : '';

  // Content documents from the manifest, falling back to every .xhtml/.html file.
  const pages = new Set();
  for (const m of opf.matchAll(/<item\b[^>]*>/gi)) {
    const tag = m[0];
    if (!/media-type=["']application\/xhtml\+xml["']/i.test(tag)) continue;
    const href = (tag.match(/href=["']([^"']+)["']/i) || [])[1];
    if (!href) continue;
    let p = dir + decodeURIComponent(href);
    p = p.split('/').reduce((a, part) => (part === '..' ? a.slice(0, -1) : part === '.' ? a : [...a, part]), []).join('/');
    if (files[p] && !/nav\.x?html$/i.test(p)) pages.add(p);
  }
  if (!pages.size) for (const k of Object.keys(files)) if (/\.x?html?$/i.test(k)) pages.add(k);

  const notes = [];
  let done = 0;
  let skipped = 0;
  for (const p of pages) {
    const src = strFromU8(files[p]);
    if (src.includes('koboSpan')) { notes.push(t('note.kepub.already')); return { bytes, notes }; }
    const out = kepubifyXhtml(src, dom);
    if (out == null) { skipped++; continue; }
    files[p] = strToU8(out);
    done++;
  }
  delete files.mimetype;
  notes.push(t('note.kepub.done', { n: done }));
  if (skipped) notes.push(t('note.kepub.skip', { n: skipped }));
  notes.push(t('note.kepub.name'));
  return { bytes: zipEpub(files), notes };
}
