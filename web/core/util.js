// Ortak yardımcılar. Tarayıcıda ve Node'da aynı şekilde çalışır.

export const EXT_TYPES = {
  epub: 'epub', pdf: 'pdf', txt: 'txt', text: 'txt', md: 'md', markdown: 'md',
  html: 'html', htm: 'html', xhtml: 'html', docx: 'docx', fb2: 'fb2', rtf: 'rtf', odt: 'odt',
  cbz: 'comic', zip: 'zip', jpg: 'image', jpeg: 'image', png: 'image', webp: 'image', gif: 'image',
  mobi: 'mobi', azw: 'mobi', azw3: 'mobi', prc: 'mobi', kfx: 'kfx', cbr: 'cbr', doc: 'doc', djvu: 'djvu',
};

export function extOf(name) {
  const lower = name.toLowerCase();
  if (lower.endsWith('.fb2.zip')) return 'fb2.zip';
  const i = lower.lastIndexOf('.');
  return i < 0 ? '' : lower.slice(i + 1);
}

export function baseName(name) {
  const lower = name.toLowerCase();
  if (lower.endsWith('.fb2.zip')) return name.slice(0, -8);
  if (lower.endsWith('.kepub.epub')) return name.slice(0, -11);
  const i = name.lastIndexOf('.');
  return i <= 0 ? name : name.slice(0, i);
}

// Dosyanın gerçek türünü uzantı ve ilk baytlara bakarak bulur.
export function detectType(name, bytes) {
  const ext = extOf(name);
  if (ext === 'fb2.zip') return 'fb2';
  const head = bytes.subarray(0, 64);
  const ascii = String.fromCharCode(...head);
  if (ascii.startsWith('%PDF')) return 'pdf';
  if (ascii.startsWith('PK')) {
    if (ascii.includes('mimetypeapplication/epub+zip')) return 'epub';
    if (ascii.includes('mimetypeapplication/vnd.oasis.opendocument.text')) return 'odt';
    const t = EXT_TYPES[ext];
    if (t === 'docx' || t === 'odt' || t === 'epub' || t === 'comic' || t === 'zip') return t;
    return 'zip';
  }
  if (ascii.startsWith('Rar!')) return 'cbr';
  if (ascii.slice(60, 68) === 'BOOKMOBI' || String.fromCharCode(...bytes.subarray(60, 68)) === 'BOOKMOBI') return 'mobi';
  if (ascii.startsWith('{\\rtf')) return 'rtf';
  return EXT_TYPES[ext] || 'unknown';
}

// Metin kodlamasını tahmin eder: BOM, geçerli UTF-8, yoksa Türkçe Windows-1254.
export function decodeText(bytes) {
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) return new TextDecoder('utf-8').decode(bytes.subarray(3));
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes.subarray(2));
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes.subarray(2));
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1254').decode(bytes);
  }
}

export function escapeXml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const NAMED = {
  nbsp: 160, copy: 169, reg: 174, laquo: 171, raquo: 187, middot: 183, hellip: 8230, mdash: 8212,
  ndash: 8211, lsquo: 8216, rsquo: 8217, ldquo: 8220, rdquo: 8221, bull: 8226, deg: 176, shy: 173,
  times: 215, divide: 247, euro: 8364, trade: 8482, iexcl: 161, iquest: 191, sect: 167, para: 182,
  ccedil: 231, Ccedil: 199, ouml: 246, Ouml: 214, uuml: 252, Uuml: 220, eacute: 233, egrave: 232,
  agrave: 224, aacute: 225, acirc: 226, icirc: 238, ocirc: 244, ucirc: 251, auml: 228, Auml: 196,
  szlig: 223, emsp: 8195, ensp: 8194, thinsp: 8201, zwnj: 8204, zwj: 8205, prime: 8242, Prime: 8243,
};

// Replaces HTML named entities (unknown to plain XML parsers) with numeric ones.
export function namedToNumeric(s, unknown) {
  return String(s).replace(/&([a-zA-Z][a-zA-Z0-9]*);/g, (m, name) => {
    if (['amp', 'lt', 'gt', 'quot', 'apos'].includes(name)) return m;
    return NAMED[name] ? `&#${NAMED[name]};` : unknown ?? m;
  });
}

// HTML parçasını XHTML'e uygun hale getirir (boş etiketleri kapatır, varlıkları sayıya çevirir).
export function toXhtml(html) {
  let s = String(html);
  s = s.replace(/<(script|style|iframe|object|embed|form)\b[\s\S]*?<\/\1>/gi, '');
  s = s.replace(/<(script|iframe|object|embed|link|meta|input|button)\b[^>]*>/gi, '');
  s = s.replace(/<!--[\s\S]*?-->/g, '');
  s = s.replace(/<(br|hr|img|col|wbr|source|area|base|param|track)\b([^>]*?)\s*\/?>/gi, (m, tag, attrs) => `<${tag.toLowerCase()}${attrs} />`);
  s = namedToNumeric(s, '');
  s = s.replace(/&(?!(?:#\d+|#x[0-9a-fA-F]+|amp|lt|gt|quot|apos);)/g, '&amp;');
  // Değeri tırnaksız öznitelikleri tırnakla.
  s = s.replace(/(<[a-zA-Z][^>]*?\s)([a-zA-Z-:]+)=([^\s"'>]+)/g, '$1$2="$3"');
  return s;
}

export async function getDOMParser() {
  if (typeof globalThis.DOMParser !== 'undefined') {
    return { DOMParser: globalThis.DOMParser, XMLSerializer: globalThis.XMLSerializer };
  }
  const xmldom = await import('@xmldom/xmldom');
  return { DOMParser: xmldom.DOMParser, XMLSerializer: xmldom.XMLSerializer };
}

export function naturalCompare(a, b) {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
}

export function mimeFromName(name) {
  const e = extOf(name);
  return { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml' }[e] || 'application/octet-stream';
}

export function safeFileName(s) {
  return String(s).replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_').trim().slice(0, 150) || 'kitap';
}
