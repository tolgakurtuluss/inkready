// FictionBook (.fb2 / .fb2.zip) dosyalarını EPUB'a çevirir.
import { buildEpub } from './epub-build.js';
import { base64ToBytes } from './images.js';
import { decodeText, escapeXml, baseName, getDOMParser } from './util.js';
import { unzip } from './zip.js';
import { t, AppError } from './i18n.js';

function localName(n) { return (n.localName || n.nodeName || '').replace(/^.*:/, ''); }
function children(n, name) {
  const out = [];
  for (let c = n.firstChild; c; c = c.nextSibling) if (c.nodeType === 1 && (!name || localName(c) === name)) out.push(c);
  return out;
}
function first(n, name) { return n ? children(n, name)[0] : undefined; }
function text(n) { return n ? (n.textContent || '').replace(/\s+/g, ' ').trim() : ''; }

function decodeFb2(bytes) {
  const head = String.fromCharCode(...bytes.subarray(0, 200));
  const enc = head.match(/encoding=["']([\w-]+)["']/i);
  if (enc && !/utf-?8/i.test(enc[1])) {
    try { return new TextDecoder(enc[1].toLowerCase()).decode(bytes); } catch { /* aşağıya düş */ }
  }
  return decodeText(bytes);
}

export async function fb2ToEpub(bytes, name, opts = {}) {
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
    const files = unzip(bytes);
    const key = Object.keys(files).find((k) => k.toLowerCase().endsWith('.fb2'));
    if (!key) throw new AppError('err.noFb2');
    bytes = files[key];
  }
  const { DOMParser } = await getDOMParser();
  const xml = decodeFb2(bytes).replace(/^<\?xml[^>]*\?>/, '');
  const doc = new DOMParser().parseFromString(xml, 'text/xml');
  const root = doc.documentElement;
  const titleInfo = first(first(root, 'description'), 'title-info');
  const title = opts.title || text(first(titleInfo, 'book-title')) || baseName(name);
  const authors = titleInfo ? children(titleInfo, 'author').map((a) => [text(first(a, 'first-name')), text(first(a, 'middle-name')), text(first(a, 'last-name'))].filter(Boolean).join(' ') || text(first(a, 'nickname'))) : [];
  const lang = opts.lang || text(first(titleInfo, 'lang')) || 'tr';

  const images = [];
  const imageNames = {};
  for (const bin of children(root, 'binary')) {
    const id = bin.getAttribute('id');
    const mime = bin.getAttribute('content-type') || 'image/jpeg';
    const ext = { 'image/png': 'png', 'image/gif': 'gif' }[mime] || 'jpg';
    const n = images.length + 1;
    const fname = `fb${n}.${ext}`;
    try {
      images.push({ id: `fbimg${n}`, name: fname, bytes: base64ToBytes(bin.textContent || ''), mime: ext === 'jpg' ? 'image/jpeg' : mime });
      imageNames[id] = fname;
    } catch { /* bozuk resim, atla */ }
  }
  const imgHref = (el) => {
    for (let i = 0; i < el.attributes.length; i++) {
      const a = el.attributes[i];
      if (/(^|:)href$/.test(a.name)) return a.value.replace(/^#/, '');
    }
    return '';
  };

  const inline = (n) => {
    let s = '';
    for (let c = n.firstChild; c; c = c.nextSibling) {
      if (c.nodeType === 3) s += escapeXml(c.nodeValue);
      else if (c.nodeType === 1) {
        const t = localName(c);
        if (t === 'emphasis') s += `<em>${inline(c)}</em>`;
        else if (t === 'strong') s += `<strong>${inline(c)}</strong>`;
        else if (t === 'strikethrough') s += `<del>${inline(c)}</del>`;
        else if (t === 'sup' || t === 'sub' || t === 'code') s += `<${t}>${inline(c)}</${t}>`;
        else if (t === 'image') { const f = imageNames[imgHref(c)]; if (f) s += `<img src="images/${f}" alt="" />`; }
        else s += inline(c);
      }
    }
    return s;
  };

  const block = (n) => blockNodes(children(n));
  const blockNodes = (list) => {
    let s = '';
    for (const c of list) {
      const t = localName(c);
      if (t === 'p') s += `<p>${inline(c)}</p>\n`;
      else if (t === 'subtitle') s += `<p class="scene"><strong>${inline(c)}</strong></p>\n`;
      else if (t === 'empty-line') s += '<p class="scene">&#160;</p>\n';
      else if (t === 'title') s += children(c, 'p').map((p) => `<h3>${inline(p)}</h3>`).join('\n');
      else if (t === 'epigraph' || t === 'cite') s += `<blockquote>${block(c)}</blockquote>\n`;
      else if (t === 'text-author') s += `<p class="scene"><em>${inline(c)}</em></p>\n`;
      else if (t === 'poem') s += `<div class="poem">${block(c)}</div>\n`;
      else if (t === 'stanza') s += `<div>${children(c, 'v').map((v) => `<p>${inline(v)}</p>`).join('')}</div>\n`;
      else if (t === 'image') { const f = imageNames[imgHref(c)]; if (f) s += `<div class="img"><img src="images/${f}" alt="" /></div>\n`; }
      else if (t === 'table') s += `<table>${children(c, 'tr').map((tr) => `<tr>${children(tr).map((td) => `<td>${inline(td)}</td>`).join('')}</tr>`).join('')}</table>\n`;
      else if (t === 'section') s += block(c);
    }
    return s;
  };

  const chapters = [];
  const walk = (section, depth) => {
    const sub = children(section, 'section');
    const ttl = text(first(section, 'title')) || t('book.chapter', { n: chapters.length + 1 });
    if (sub.length && depth < 2) {
      const own = children(section).filter((c) => !['section', 'title'].includes(localName(c)));
      if (own.length) chapters.push({ title: ttl, html: blockNodes(own), raw: true });
      else chapters.push({ title: ttl, html: '', raw: true });
      sub.forEach((x) => walk(x, depth + 1));
    } else {
      const html = blockNodes(children(section).filter((c) => localName(c) !== 'title'));
      chapters.push({ title: ttl, html, raw: true });
    }
  };

  const bodies = children(root, 'body');
  for (const body of bodies) {
    const isNotes = body.getAttribute('name') === 'notes';
    if (isNotes) {
      chapters.push({ title: t('book.notes'), html: children(body, 'section').map((s) => `<div>${block(s)}</div>`).join(''), raw: true });
      continue;
    }
    const secs = children(body, 'section');
    if (!secs.length) chapters.push({ title, html: block(body), raw: true });
    secs.forEach((s) => walk(s, 0));
  }

  let coverImage;
  const cp = first(titleInfo, 'coverpage');
  if (cp) { const im = first(cp, 'image'); if (im) coverImage = imageNames[imgHref(im)]; }
  return buildEpub({ title, author: authors.join(', '), lang, chapters, images, coverImage });
}
