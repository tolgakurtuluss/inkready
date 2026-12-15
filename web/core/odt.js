// OpenDocument Text (.odt, LibreOffice/Google Docs export) → EPUB.
import { buildEpub, splitHtmlChapters, liftTitle } from './epub-build.js';
import { escapeXml, baseName, getDOMParser, mimeFromName } from './util.js';
import { unzip, strFromU8 } from './zip.js';
import { t, AppError } from './i18n.js';

const ln = (n) => String(n.localName || n.nodeName || '').replace(/^.*:/, '');
const attr = (n, name) => {
  for (const a of Array.from(n.attributes || [])) if (ln(a) === name) return a.value;
  return '';
};

export async function odtToEpub(bytes, name, opts = {}) {
  const files = unzip(bytes);
  if (!files['content.xml']) throw new AppError('err.noOdt');
  const { DOMParser } = await getDOMParser();
  const parse = (s) => new DOMParser().parseFromString(s, 'text/xml');
  const doc = parse(strFromU8(files['content.xml']));

  // Bold/italic come from automatic styles.
  const styles = {};
  for (const st of Array.from(doc.getElementsByTagName('*')).filter((n) => ln(n) === 'style')) {
    const props = Array.from(st.childNodes).find((c) => c.nodeType === 1 && ln(c) === 'text-properties');
    if (!props) continue;
    styles[attr(st, 'name')] = { b: attr(props, 'font-weight') === 'bold', i: attr(props, 'font-style') === 'italic' };
  }

  const images = [];
  const notes = [];
  const imgFor = (href) => {
    if (!files[href]) return '';
    let img = images.find((x) => x.src === href);
    if (!img) {
      const ext = (href.split('.').pop() || 'png').toLowerCase();
      img = { src: href, id: `odt${images.length + 1}`, name: `odt${images.length + 1}.${ext}`, bytes: files[href], mime: mimeFromName(href) };
      images.push(img);
    }
    return `<img src="images/${img.name}" alt="" />`;
  };

  const inline = (n) => {
    let out = '';
    for (const c of Array.from(n.childNodes)) {
      if (c.nodeType === 3) { out += escapeXml(c.nodeValue); continue; }
      if (c.nodeType !== 1) continue;
      const k = ln(c);
      if (k === 's') out += ' '.repeat(Number(attr(c, 'c')) || 1);
      else if (k === 'tab') out += ' ';
      else if (k === 'line-break') out += '<br />';
      else if (k === 'span') {
        const st = styles[attr(c, 'style-name')] || {};
        let inner = inline(c);
        if (st.i) inner = `<em>${inner}</em>`;
        if (st.b) inner = `<strong>${inner}</strong>`;
        out += inner;
      } else if (k === 'a') out += inline(c);
      else if (k === 'note') {
        const body = Array.from(c.childNodes).find((x) => x.nodeType === 1 && ln(x) === 'note-body');
        notes.push(body ? block(body) : '');
        out += `<sup>[${notes.length}]</sup>`;
      } else if (k === 'frame') {
        const im = Array.from(c.childNodes).find((x) => x.nodeType === 1 && ln(x) === 'image');
        if (im) out += imgFor(attr(im, 'href'));
      } else if (!['bookmark', 'bookmark-start', 'bookmark-end', 'soft-page-break', 'annotation'].includes(k)) out += inline(c);
    }
    return out;
  };

  const block = (n) => {
    let out = '';
    for (const c of Array.from(n.childNodes)) {
      if (c.nodeType !== 1) continue;
      const k = ln(c);
      if (k === 'h') {
        const lvl = Math.min(6, Math.max(1, Number(attr(c, 'outline-level')) || 1));
        out += `<h${lvl}>${inline(c)}</h${lvl}>`;
      } else if (k === 'p') {
        const s = inline(c);
        const isTitle = /title/i.test(attr(c, 'style-name'));
        out += isTitle ? `<h1>${s}</h1>` : s.trim() ? `<p>${s}</p>` : '';
      } else if (k === 'list') {
        out += `<ul>${Array.from(c.childNodes).filter((x) => x.nodeType === 1 && ln(x) === 'list-item').map((li) => `<li>${block(li)}</li>`).join('')}</ul>`;
      } else if (k === 'table') {
        const rows = Array.from(c.getElementsByTagName('*')).filter((x) => ln(x) === 'table-row');
        out += `<table>${rows.map((r) => `<tr>${Array.from(r.childNodes).filter((x) => x.nodeType === 1 && ln(x) === 'table-cell').map((td) => `<td>${block(td)}</td>`).join('')}</tr>`).join('')}</table>`;
      } else if (['section', 'note-body', 'list-item', 'index-body', 'table-of-content'].includes(k)) {
        if (k !== 'table-of-content') out += block(c);
      }
    }
    return out;
  };

  const officeText = Array.from(doc.getElementsByTagName('*')).find((n) => ln(n) === 'text' && ln(n.parentNode || {}) === 'body');
  let html = officeText ? block(officeText) : '';
  if (notes.length) html += `<h2>${escapeXml(t('book.notes'))}</h2><ol>${notes.map((x) => `<li>${x}</li>`).join('')}</ol>`;

  let metaTitle = '';
  let metaAuthor = '';
  if (files['meta.xml']) {
    const meta = parse(strFromU8(files['meta.xml']));
    for (const n of Array.from(meta.getElementsByTagName('*'))) {
      if (ln(n) === 'title') metaTitle = n.textContent.trim();
      if (ln(n) === 'initial-creator' || (ln(n) === 'creator' && !metaAuthor)) metaAuthor = n.textContent.trim();
    }
  }
  const fallback = metaTitle || baseName(name);
  const lifted = liftTitle(splitHtmlChapters(html, fallback), fallback);
  return buildEpub({
    title: opts.title || lifted.title, author: opts.author || metaAuthor, lang: opts.lang,
    chapters: lifted.chapters, images: images.map(({ id, name: n, bytes: b, mime }) => ({ id, name: n, bytes: b, mime })),
  });
}
