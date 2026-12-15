// Çizgi roman / manga / resim arşivlerini cihaz ekranına göre PDF'e çevirir.
import { PDFDocument } from 'pdf-lib';
import { unzip } from '../zip.js';
import { naturalCompare, mimeFromName } from '../util.js';
import { bytesToCanvas, contentBox, cropCanvas, fitCanvas, toEink, canvasToJpeg } from './canvas.js';

const IMG_RE = /\.(jpe?g|png|gif|webp|bmp)$/i;

export function imagesFromArchive(bytes) {
  const files = unzip(bytes);
  return Object.keys(files)
    .filter((p) => IMG_RE.test(p) && !/(^|\/)(__MACOSX|\.)/.test(p))
    .sort(naturalCompare)
    .map((p) => ({ name: p, bytes: files[p], mime: mimeFromName(p) }));
}

/**
 * @param {{name:string, bytes:Uint8Array, mime:string}[]} images
 * @param {{w:number,h:number,color:boolean}} device
 */
export async function comicToPdf(images, device, { rtl = false, splitSpreads = true, quality = 0.82, contrast = true, onProgress } = {}) {
  if (!images.length) throw new Error('Arşivde resim bulunamadı.');
  const pdf = await PDFDocument.create();
  for (let i = 0; i < images.length; i++) {
    let canvas;
    try {
      canvas = await bytesToCanvas(images[i].bytes, images[i].mime);
    } catch {
      continue; // açılamayan resmi atla
    }
    // Beyaz ya da siyah kenarları kırp.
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
      const jpg = await pdf.embedJpg(await canvasToJpeg(fitted, quality));
      const pg = pdf.addPage([jpg.width * 0.24, jpg.height * 0.24]);
      pg.drawImage(jpg, { x: 0, y: 0, width: pg.getWidth(), height: pg.getHeight() });
    }
    onProgress?.((i + 1) / images.length, `Sayfa ${i + 1}/${images.length}`);
  }
  if (pdf.getPageCount() === 0) throw new Error('Hiçbir resim açılamadı.');
  return pdf.save();
}
