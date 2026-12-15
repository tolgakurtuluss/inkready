// Comics, manga and image archives → device-sized PDF or CBZ.
import { PDFDocument } from 'pdf-lib';
import { unzip, zipFiles, strToU8 } from '../zip.js';
import { naturalCompare, mimeFromName, escapeXml } from '../util.js';
import { bytesToCanvas, contentBox, cropCanvas, fitCanvas, toEink, canvasToJpeg } from './canvas.js';
import { t, AppError } from '../i18n.js';

const IMG_RE = /\.(jpe?g|png|gif|webp|bmp)$/i;

export function imagesFromArchive(bytes) {
  const files = unzip(bytes);
  return Object.keys(files)
    .filter((p) => IMG_RE.test(p) && !/(^|\/)(__MACOSX|\.)/.test(p))
    .sort(naturalCompare)
    .map((p) => ({ name: p, bytes: files[p], mime: mimeFromName(p) }));
}

// Renders every image to device-sized e-ink pages (JPEG).
async function* comicPages(images, device, { rtl = false, splitSpreads = true, quality = 0.82, contrast = true, onProgress } = {}) {
  if (!images.length) throw new AppError('err.noImages');
  let count = 0;
  for (let i = 0; i < images.length; i++) {
    let canvas;
    try {
      canvas = await bytesToCanvas(images[i].bytes, images[i].mime);
    } catch {
      continue; // skip images that cannot be decoded
    }
    // Crop white or black borders.
    const box = contentBox(canvas, { threshold: 235, pad: 0.005 }) || contentBox(canvas, { threshold: 235, pad: 0.005, invert: true });
    if (box && (box.x1 - box.x0) * (box.y1 - box.y0) > 0.5) canvas = cropCanvas(canvas, box);
    let pieces = [canvas];
    if (splitSpreads && canvas.width > canvas.height * 1.1) {
      const left = cropCanvas(canvas, { x0: 0, y0: 0, x1: 0.5, y1: 1 });
      const right = cropCanvas(canvas, { x0: 0.5, y0: 0, x1: 1, y1: 1 });
      pieces = rtl ? [right, left] : [left, right];
    }
    for (const piece of pieces) {
      const fitted = toEink(fitCanvas(piece, device.w, device.h, 1.5), { grayscale: !device.color, contrast });
      count++;
      yield { jpeg: await canvasToJpeg(fitted, quality), w: fitted.width, h: fitted.height };
    }
    onProgress?.((i + 1) / images.length, t('st.page', { i: i + 1, n: images.length }));
  }
  if (count === 0) throw new AppError('err.imagesFailed');
}

/**
 * @param {{name:string, bytes:Uint8Array, mime:string}[]} images
 * @param {{w:number,h:number,color:boolean}} device
 */
export async function comicToPdf(images, device, opts = {}) {
  const pdf = await PDFDocument.create();
  for await (const page of comicPages(images, device, opts)) {
    const jpg = await pdf.embedJpg(page.jpeg);
    const pg = pdf.addPage([jpg.width * 0.24, jpg.height * 0.24]);
    pg.drawImage(jpg, { x: 0, y: 0, width: pg.getWidth(), height: pg.getHeight() });
  }
  return pdf.save();
}

// CBZ with ComicInfo.xml (Manga=YesAndRightToLeft for right-to-left reading).
export async function comicToCbz(images, device, opts = {}) {
  const files = {};
  let n = 0;
  for await (const page of comicPages(images, device, opts)) {
    files[`${String(++n).padStart(4, '0')}.jpg`] = page.jpeg;
  }
  const title = escapeXml(opts.title || '');
  files['ComicInfo.xml'] = strToU8(`<?xml version="1.0" encoding="utf-8"?>
<ComicInfo xmlns:xsd="http://www.w3.org/2001/XMLSchema" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
${title ? `  <Title>${title}</Title>\n` : ''}  <PageCount>${n}</PageCount>
  <Manga>${opts.rtl ? 'YesAndRightToLeft' : 'No'}</Manga>
  <BlackAndWhite>${device.color ? 'No' : 'Yes'}</BlackAndWhite>
</ComicInfo>
`);
  return zipFiles(files);
}
