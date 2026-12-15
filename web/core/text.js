// TXT, Markdown ve HTML dosyalarını EPUB'a çevirir.
import { marked } from 'marked';
import { buildEpub, splitHtmlChapters, liftTitle } from './epub-build.js';
import { decodeText, escapeXml, baseName } from './util.js';
import { extractDataImages } from './images.js';
import { t } from './i18n.js';

const HEADING_RE = /^\s*((BÖLÜM|Bölüm|BOLUM|Bolum|KISIM|Kısım|CHAPTER|Chapter|PART|Part|KİTAP|Kitap)\s+[\wÇĞİÖŞÜçğıöşü.-]+.*|[IVXLC]{1,7}\.?|\d{1,3}\.?|\*\s*\*\s*\*)\s*$/;

function isHeading(line, prevBlank, nextBlank) {
  const t = line.trim();
  if (!t || t.length > 80) return false;
  if (/^\*\s*\*\s*\*$/.test(t)) return false; // sahne ayracı, başlık değil
  return HEADING_RE.test(t) && (prevBlank || nextBlank);
}

export function txtToChapters(text, title) {
  text = text.replace(/\r\n?/g, '\n').replace(/ /g, ' ');
  const lines = text.split('\n');
  const hasBlankParagraphs = (text.match(/\n\s*\n/g) || []).length > lines.length / 20;
  const chapters = [];
  let current = { title, paras: [] };
  let buf = [];
  const flush = () => {
    if (buf.length) current.paras.push(buf.join(' ').replace(/\s+/g, ' ').trim());
    buf = [];
  };
  lines.forEach((line, i) => {
    const prevBlank = i === 0 || !lines[i - 1].trim();
    const nextBlank = i === lines.length - 1 || !lines[i + 1].trim();
    const t = line.trim();
    if (isHeading(line, prevBlank, nextBlank)) {
      flush();
      if (current.paras.length || chapters.length) chapters.push(current);
      current = { title: t, paras: [] };
      return;
    }
    if (/^\*\s*\*\s*\*$/.test(t) || /^[-=_~]{3,}$/.test(t)) {
      flush();
      current.paras.push('\u0000scene');
      return;
    }
    if (!t) { flush(); return; }
    if (hasBlankParagraphs) {
      // Satır sonundaki tireyle bölünmüş kelimeyi birleştir.
      if (buf.length && /[a-zçğıöşü]-$/i.test(buf[buf.length - 1])) buf[buf.length - 1] = buf[buf.length - 1].slice(0, -1) + t;
      else buf.push(t);
    } else {
      buf.push(t);
      flush();
    }
  });
  flush();
  if (current.paras.length) chapters.push(current);
  return chapters.map((c, i) => ({
    title: c.title || t('book.chapter', { n: i + 1 }),
    html: c.paras.map((p, j) => (p === '\u0000scene' ? '<p class="scene">* * *</p>' : `<p${j === 0 ? ' class="first"' : ''}>${escapeXml(p)}</p>`)).join('\n'),
    raw: true,
  }));
}

export function txtToEpub(bytes, name, opts = {}) {
  let text = decodeText(bytes).replace(/^\uFEFF/, '');
  let title = opts.title;
  // İlk satır kısa ve ardından boş satır geliyorsa kitap adı kabul et.
  const m = text.match(/^\s*([^\n]{1,80})\n\s*\n/);
  if (m && !/[.,;:!?]$/.test(m[1].trim()) && !HEADING_RE.test(m[1])) {
    title = title || m[1].trim();
    text = text.slice(m[0].length);
  }
  title = title || baseName(name);
  const chapters = txtToChapters(text, title);
  return buildEpub({ title, author: opts.author, lang: opts.lang, chapters: splitLong(chapters) });
}

// Başlıksız çok uzun bölümleri parçala.
function splitLong(chapters, max = 150000) {
  const out = [];
  for (const ch of chapters) {
    if (ch.html.length <= max) { out.push(ch); continue; }
    const paras = ch.html.split('\n');
    let part = [];
    let size = 0;
    let n = 1;
    for (const p of paras) {
      part.push(p); size += p.length;
      if (size > max) { out.push({ ...ch, title: `${ch.title} (${n++})`, html: part.join('\n') }); part = []; size = 0; }
    }
    if (part.length) out.push({ ...ch, title: n > 1 ? `${ch.title} (${n})` : ch.title, html: part.join('\n') });
  }
  return out;
}

export function mdToEpub(bytes, name, opts = {}) {
  const md = decodeText(bytes);
  const titleMatch = md.match(/^#\s+(.+)$/m);
  const title = opts.title || (titleMatch ? titleMatch[1].trim() : baseName(name));
  const html = marked.parse(md, { async: false, gfm: true });
  const lifted = liftTitle(splitHtmlChapters(html, title), title);
  return buildEpub({ title: opts.title || lifted.title, author: opts.author, lang: opts.lang, chapters: lifted.chapters });
}

export function htmlToEpub(bytes, name, opts = {}) {
  const src = decodeText(bytes);
  const t = src.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = opts.title || (t ? t[1].replace(/\s+/g, ' ').trim() : '') || baseName(name);
  const b = src.match(/<body[^>]*>([\s\S]*)<\/body>/i);
  let body = b ? b[1] : src;
  // Dışarıya bağlı resimler EPUB içinde çalışmaz; kaldır.
  body = body.replace(/<img\b[^>]*\bsrc="(?!data:)[^"]*"[^>]*>/gi, '');
  body = body.replace(/\s(class|style|id|on\w+)="[^"]*"/gi, '');
  const { html, images } = extractDataImages(body);
  const lifted = liftTitle(splitHtmlChapters(html, title), title);
  return buildEpub({ title, author: opts.author, lang: opts.lang, chapters: lifted.chapters, images });
}
