// Picks the best conversion for a file type on a given e-reader and runs the
// text-based ones. PDF and comic work needs a canvas, so it lives in browser/.
import { detectType, baseName, safeFileName } from './util.js';
import { fixEpub } from './epub-fix.js';
import { epubToKepub } from './kepub.js';
import { epubToAzw3 } from './azw3.js';
import { txtToEpub, mdToEpub, htmlToEpub } from './text.js';
import { docxToEpub } from './docx.js';
import { fb2ToEpub } from './fb2.js';
import { odtToEpub } from './odt.js';
import { brandOf } from './devices.js';
import { t } from './i18n.js';

const TEXT_TYPES = ['txt', 'md', 'html', 'docx', 'fb2', 'odt'];
const m = (id, labelKey = `mode.${id}`) => ({ id, get label() { return t(labelKey); } });

/** Ordered list of modes for a type on a device; the first one is the recommendation. */
export function modesFor(type, device) {
  const b = brandOf(device);
  const kobo = b.ebook === 'kepub';
  const azw3 = b.ebook === 'azw3';
  const reads = new Set(b.reads);
  const native = m('pass', 'mode.pass-native');

  if (type === 'epub') return kobo ? [m('epub-kepub'), m('epub-fix')] : azw3 ? [m('epub-azw3'), m('epub-fix', 'mode.epub-fix-stk')] : [m('epub-fix')];
  if (TEXT_TYPES.includes(type)) {
    const list = kobo ? [m('to-kepub'), m('to-epub')] : azw3 ? [m('to-azw3'), m('to-epub', 'mode.to-epub-stk')] : [m('to-epub')];
    if (['fb2', 'docx'].includes(type) && reads.has(type)) list.push(native);
    return list;
  }
  if (type === 'pdf') {
    return [m('pdf-crop'), m('pdf-raster'), m('pdf-columns'), ...(kobo ? [m('pdf-text-kepub')] : azw3 ? [m('pdf-text-azw3'), m('pdf-text')] : [m('pdf-text')]), m('pass')];
  }
  if (type === 'comic' || type === 'zip' || type === 'image') {
    const cbz = reads.has('comic') ? [m('comic-cbz-ltr'), m('comic-cbz-rtl')] : [];
    const pdf = [m('comic-pdf-ltr'), m('comic-pdf-rtl')];
    return b.comic === 'cbz' ? [...cbz, ...pdf] : [...pdf, ...cbz];
  }
  if (type === 'mobi') return reads.has('mobi') ? [device?.brand === 'kindle' ? m('pass') : native] : [];
  if (type === 'kfx') return device?.brand === 'kindle' ? [m('pass')] : [];
  if (type === 'cbr' || type === 'djvu' || type === 'rtf') return reads.has(type) ? [native] : [];
  return [];
}

/** A note to show next to a file type on a device, or null. */
export function noteFor(type, device) {
  const reads = new Set(brandOf(device).reads);
  const kindle = device?.brand === 'kindle';
  if (kindle && (type === 'epub' || TEXT_TYPES.includes(type))) return t('note.epub.kindle');
  if (type === 'mobi') return t(kindle ? 'note.mobi.kindle' : reads.has('mobi') ? 'note.mobi.ok' : 'note.mobi.no');
  if (type === 'kfx') return t('note.kfx');
  if (type === 'cbr') return t(reads.has('cbr') ? 'note.cbr.ok' : 'note.cbr.no');
  if (type === 'djvu') return t(reads.has('djvu') ? 'note.djvu.ok' : 'note.djvu.no');
  if (type === 'rtf' && kindle) return t('note.rtf.kindle');
  if (type === 'doc') return t('note.doc');
  if (type === 'unknown') return t('note.unknown');
  if (type === 'rtf' && !reads.has('rtf')) return t('note.unknown');
  return null;
}

export const out = (name, ext, bytes, notes) => ({ name: `${safeFileName(name)}.${ext}`, bytes, ...(notes?.length ? { notes } : {}) });

async function textToEpub(type, bytes, fileName, opts) {
  if (type === 'txt') return txtToEpub(bytes, fileName, opts);
  if (type === 'md') return mdToEpub(bytes, fileName, opts);
  if (type === 'html') return htmlToEpub(bytes, fileName, opts);
  if (type === 'docx') return docxToEpub(bytes, fileName, opts);
  if (type === 'fb2') return fb2ToEpub(bytes, fileName, opts);
  if (type === 'odt') return odtToEpub(bytes, fileName, opts);
  return null;
}

/** Turns any EPUB into a KEPUB result. */
export async function toKepubResult(base, epubBytes, notes = []) {
  const k = await epubToKepub(epubBytes);
  return out(base, 'kepub.epub', k.bytes, [...notes, ...k.notes]);
}

/**
 * Turns any EPUB into an AZW3 result, the format a Kindle opens over USB.
 * @param {{makeThumbnail?: Function, imageToJpeg?: Function}} [hooks]  browser-only image helpers
 */
export async function toAzw3Result(base, epubBytes, notes = [], hooks = {}) {
  const a = await epubToAzw3(epubBytes, hooks);
  return out(base, 'azw3', a.bytes, [...notes, ...a.notes]);
}

/**
 * Text-based conversions (browser and Node). Returns null for PDF/comic modes.
 * @param {string} mode  one of the ids from modesFor()
 */
export async function convertText(type, bytes, fileName, opts = {}, mode) {
  const base = opts.title || baseName(fileName);
  mode = mode || modesFor(type, opts.device)[0]?.id || 'pass';
  if (mode === 'pass') return { name: fileName, bytes };
  if (type === 'epub') {
    const r = fixEpub(bytes, opts);
    if (mode === 'epub-kepub') return toKepubResult(base, r.bytes, r.fixes);
    if (mode === 'epub-azw3') return toAzw3Result(base, r.bytes, [], opts.azw3);
    return out(base, 'epub', r.bytes, r.fixes.length ? r.fixes : [t('note.epub.clean')]);
  }
  if (TEXT_TYPES.includes(type)) {
    const epub = await textToEpub(type, bytes, fileName, opts);
    if (mode === 'to-kepub') return toKepubResult(base, epub);
    if (mode === 'to-azw3') return toAzw3Result(base, epub, [], opts.azw3);
    return out(base, 'epub', epub);
  }
  return null;
}

export { detectType };
