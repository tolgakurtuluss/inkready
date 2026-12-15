// Bölümlerden Kindle dostu bir EPUB 3 kitabı üretir (EPUB 2 içindekiler dosyasıyla birlikte).
import { zipEpub, strToU8 } from './zip.js';
import { escapeXml, toXhtml } from './util.js';
import { t } from './i18n.js';

export const KINDLE_CSS = `
body { margin: 0; padding: 0; text-align: justify; }
p { margin: 0; text-indent: 1.2em; line-height: 1.4; }
p.first, h1 + p, h2 + p, h3 + p, hr + p, .scene + p { text-indent: 0; }
h1, h2, h3 { text-align: center; text-indent: 0; margin: 1.5em 0 1em; line-height: 1.2; page-break-after: avoid; }
h1 { font-size: 1.5em; } h2 { font-size: 1.3em; } h3 { font-size: 1.1em; }
.chapter { page-break-before: always; }
blockquote, .epigraph { margin: 1em 1.5em; font-style: italic; }
.poem { margin: 1em 2em; } .poem p { text-indent: 0; text-align: left; }
.scene { text-align: center; text-indent: 0; margin: 1em 0; }
img { max-width: 100%; height: auto; }
.img { text-align: center; text-indent: 0; margin: 1em 0; }
pre, code { font-family: monospace; white-space: pre-wrap; font-size: 0.85em; text-align: left; }
table { border-collapse: collapse; } td, th { border: 1px solid #888; padding: 0.2em 0.4em; }
`;

function uuid() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

function xhtmlPage(title, body, lang) {
  return `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${lang}" lang="${lang}">
<head><meta charset="utf-8" /><title>${escapeXml(title)}</title><link rel="stylesheet" type="text/css" href="style.css" /></head>
<body>
${body}
</body>
</html>`;
}

/**
 * @param {object} book
 * @param {string} book.title
 * @param {string} [book.author]
 * @param {string} [book.lang]
 * @param {{title:string, html:string, raw?:boolean}[]} book.chapters  html: gövde içeriği
 * @param {{id:string, name:string, bytes:Uint8Array, mime:string}[]} [book.images]  bölümlerde "images/<name>" olarak kullanılır
 * @param {string} [book.coverImage]  images içindeki bir resmin adı
 */
export function buildEpub(book) {
  const lang = book.lang || 'tr';
  const title = book.title || t('book.untitled');
  const author = book.author || t('book.unknownAuthor');
  const id = `urn:uuid:${uuid()}`;
  const files = {};
  const chapters = book.chapters.length ? book.chapters : [{ title, html: `<p>${t('book.empty')}</p>` }];

  files['META-INF/container.xml'] = strToU8(`<?xml version="1.0" encoding="utf-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles>
</container>`);
  files['OEBPS/style.css'] = strToU8(KINDLE_CSS);

  const manifest = [
    '<item id="css" href="style.css" media-type="text/css"/>',
    '<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>',
    '<item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>',
  ];
  const spine = [];
  const navItems = [];
  const ncxPoints = [];

  for (const img of book.images || []) {
    files[`OEBPS/images/${img.name}`] = img.bytes;
    const props = book.coverImage === img.name ? ' properties="cover-image"' : '';
    manifest.push(`<item id="${img.id}" href="images/${escapeXml(img.name)}" media-type="${img.mime}"${props}/>`);
  }

  let coverMeta = '';
  if (book.coverImage) {
    const coverImg = book.images.find((i) => i.name === book.coverImage);
    if (coverImg) {
      coverMeta = `<meta name="cover" content="${coverImg.id}"/>`;
      files['OEBPS/cover.xhtml'] = strToU8(xhtmlPage(t('book.cover'), `<div class="img"><img src="images/${escapeXml(coverImg.name)}" alt="${escapeXml(t('book.cover'))}" /></div>`, lang));
      manifest.push('<item id="cover" href="cover.xhtml" media-type="application/xhtml+xml"/>');
      spine.push('<itemref idref="cover" linear="no"/>');
    }
  }

  chapters.forEach((ch, i) => {
    const n = String(i + 1).padStart(4, '0');
    const file = `chap${n}.xhtml`;
    const body = ch.raw ? ch.html : toXhtml(ch.html);
    const heading = ch.noHeading ? '' : `<h2>${escapeXml(ch.title)}</h2>\n`;
    files[`OEBPS/${file}`] = strToU8(xhtmlPage(ch.title, `<div class="chapter">\n${heading}${body}\n</div>`, lang));
    manifest.push(`<item id="c${n}" href="${file}" media-type="application/xhtml+xml"/>`);
    spine.push(`<itemref idref="c${n}"/>`);
    navItems.push(`<li><a href="${file}">${escapeXml(ch.title)}</a></li>`);
    ncxPoints.push(`<navPoint id="np${n}" playOrder="${i + 1}"><navLabel><text>${escapeXml(ch.title)}</text></navLabel><content src="${file}"/></navPoint>`);
  });

  files['OEBPS/nav.xhtml'] = strToU8(`<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${lang}" lang="${lang}">
<head><meta charset="utf-8" /><title>İçindekiler</title></head>
<body><nav epub:type="toc" id="toc"><h1>İçindekiler</h1><ol>${navItems.join('')}</ol></nav></body>
</html>`);

  files['OEBPS/toc.ncx'] = strToU8(`<?xml version="1.0" encoding="utf-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">
<head><meta name="dtb:uid" content="${id}"/><meta name="dtb:depth" content="1"/></head>
<docTitle><text>${escapeXml(title)}</text></docTitle>
<navMap>${ncxPoints.join('')}</navMap>
</ncx>`);

  const modified = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  files['OEBPS/content.opf'] = strToU8(`<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid" xml:lang="${lang}">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:identifier id="bookid">${id}</dc:identifier>
<dc:title>${escapeXml(title)}</dc:title>
<dc:creator>${escapeXml(author)}</dc:creator>
<dc:language>${lang}</dc:language>
<meta property="dcterms:modified">${modified}</meta>
${coverMeta}
</metadata>
<manifest>
${manifest.join('\n')}
</manifest>
<spine toc="ncx">
${spine.join('\n')}
</spine>
</package>`);

  return zipEpub(files);
}

// Uzun HTML'i h1/h2 başlıklarından bölümlere ayırır.
export function splitHtmlChapters(html, fallbackTitle) {
  const re = /<h([12])\b[^>]*>([\s\S]*?)<\/h\1>/gi;
  const marks = [];
  let m;
  while ((m = re.exec(html))) marks.push({ index: m.index, end: re.lastIndex, title: stripTags(m[2]).trim() });
  if (marks.length === 0) return chunkByLength(html, fallbackTitle);
  const chapters = [];
  const pre = html.slice(0, marks[0].index);
  if (stripTags(pre).trim()) chapters.push({ title: fallbackTitle, html: pre });
  marks.forEach((mk, i) => {
    const end = i + 1 < marks.length ? marks[i + 1].index : html.length;
    chapters.push({ title: mk.title || t('book.chapter', { n: i + 1 }), html: html.slice(mk.end, end) });
  });
  return chapters;
}

// Başlık yoksa çok uzun tek dosya Kindle'ı yavaşlatmasın diye paragraf sınırından böler.
function chunkByLength(html, title, max = 120000) {
  if (html.length <= max) return [{ title, html }];
  const parts = [];
  let rest = html;
  while (rest.length > max) {
    let cut = rest.indexOf('</p>', max);
    if (cut < 0) break;
    cut += 4;
    parts.push(rest.slice(0, cut));
    rest = rest.slice(cut);
  }
  parts.push(rest);
  return parts.map((p, i) => ({ title: `${title} (${i + 1}/${parts.length})`, html: p }));
}

export function stripTags(s) {
  return String(s)
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;|&#160;/g, ' ')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ');
}

// İlk bölüm yalnızca bir başlıktan ibaretse onu kitap adı yapıp bölüm listesinden çıkarır.
export function liftTitle(chapters, fallback) {
  if (chapters.length > 1 && !stripTags(chapters[0].html).trim()) {
    return { title: chapters[0].title || fallback, chapters: chapters.slice(1) };
  }
  return { title: fallback, chapters };
}
