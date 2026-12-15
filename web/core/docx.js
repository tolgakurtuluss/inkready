// Word (.docx) dosyalarını başlıklarından bölümlenmiş EPUB'a çevirir.
import { buildEpub, splitHtmlChapters, liftTitle } from './epub-build.js';
import { extractDataImages } from './images.js';
import { baseName } from './util.js';

async function loadMammoth() {
  if (globalThis.mammoth) return globalThis.mammoth;
  const mod = await import('mammoth');
  return mod.default || mod;
}

export async function docxToEpub(bytes, name, opts = {}) {
  const mammoth = await loadMammoth();
  const input = globalThis.mammoth ? { arrayBuffer: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) } : { buffer: Buffer.from(bytes) };
  const result = await mammoth.convertToHtml(input, {
    styleMap: ["p[style-name='Title'] => h1:fresh", "p[style-name='Başlık'] => h1:fresh", "p[style-name='Konu Başlığı'] => h1:fresh"],
  });
  const { html, images } = extractDataImages(result.value);
  const fallback = baseName(name);
  const lifted = liftTitle(splitHtmlChapters(html, fallback), fallback);
  return buildEpub({ title: opts.title || lifted.title, author: opts.author, lang: opts.lang, chapters: lifted.chapters, images });
}
