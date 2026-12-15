// PDF dönüşümleri (tarayıcıda): kenar kırpma, ekrana göre yeniden sayfalama, sütun ayırma, metne çevirme.
import * as pdfjs from 'pdfjs-dist';
import { PDFDocument } from 'pdf-lib';
import { makeCanvas, contentBox, cropCanvas, findGutter, sliceVertical, fitCanvas, toEink, canvasToJpeg } from './canvas.js';
import { buildEpub } from '../epub-build.js';
import { escapeXml, baseName } from '../util.js';

pdfjs.GlobalWorkerOptions.workerSrc = new URL('../../vendor/pdf.worker.min.mjs', import.meta.url).href;

const MAX_PIXELS = 12_000_000;

export class ProtectedPdfError extends Error {}

async function openPdf(bytes) {
  try {
    return await pdfjs.getDocument({ data: bytes.slice(), isEvalSupported: false }).promise;
  } catch (e) {
    if (e?.name === 'PasswordException') throw new ProtectedPdfError('Bu PDF parola korumalı; açılamıyor.');
    throw e;
  }
}

async function assertNotEncrypted(bytes) {
  try {
    await PDFDocument.load(bytes, { updateMetadata: false });
  } catch (e) {
    if (/encrypt/i.test(e?.message || '')) throw new ProtectedPdfError('Bu PDF şifreli/korumalı. Uygulama korumalı PDF\'leri değiştirmez; olduğu gibi göndermeyi deneyebilirsin.');
    throw e;
  }
}

async function render(page, scale, rotation = 0) {
  const viewport = page.getViewport({ scale, rotation });
  const canvas = makeCanvas(viewport.width, viewport.height);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport, background: 'rgb(255,255,255)' }).promise;
  return canvas;
}

function pct(arr, p) {
  if (!arr.length) return 0;
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.max(0, Math.round((s.length - 1) * p)))];
}

export async function analyzePdf(bytes) {
  const doc = await openPdf(bytes);
  const n = doc.numPages;
  const sample = [...new Set([1, Math.ceil(n / 3), Math.ceil(n / 2), Math.ceil((2 * n) / 3), n])].filter((i) => i >= 1 && i <= n);
  let chars = 0;
  let landscape = 0;
  for (const i of sample) {
    const page = await doc.getPage(i);
    const tc = await page.getTextContent();
    chars += tc.items.reduce((s, it) => s + (it.str || '').trim().length, 0);
    const v = page.getViewport({ scale: 1 });
    if (v.width > v.height * 1.1) landscape++;
  }
  const meta = await doc.getMetadata().catch(() => null);
  const avg = chars / sample.length;
  await doc.loadingTask.destroy();
  return {
    pages: n,
    scanned: avg < 80,
    landscape: landscape > sample.length / 2,
    title: meta?.info?.Title?.trim() || '',
    author: meta?.info?.Author?.trim() || '',
    avgChars: Math.round(avg),
  };
}

// Her sayfanın içerik kutusunu bulur (sayfanın döndürülmemiş hâline göre, 0..1 oranlarıyla).
async function pageBoxes(doc, onProgress, label) {
  const boxes = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const v = page.getViewport({ scale: 1, rotation: 0 });
    const scale = 700 / Math.max(v.width, v.height);
    const canvas = await render(page, scale, 0);
    boxes.push(contentBox(canvas));
    page.cleanup();
    onProgress?.(i / doc.numPages, `${label} ${i}/${doc.numPages}`);
  }
  return boxes;
}

// Tek/çift sayfalar için ortak bir kutu hesaplar, sayfanın kendi içeriğini taşırmaz.
function uniformBoxes(boxes) {
  const groups = [0, 1].map((parity) => boxes.filter((b, i) => b && i % 2 === parity));
  const shared = groups.map((g) => (g.length < 3 ? null : {
    x0: pct(g.map((b) => b.x0), 0.1), y0: pct(g.map((b) => b.y0), 0.1),
    x1: pct(g.map((b) => b.x1), 0.9), y1: pct(g.map((b) => b.y1), 0.9),
  }));
  return boxes.map((b, i) => {
    const s = shared[i % 2];
    if (!b) return null;
    if (!s) return b;
    return { x0: Math.min(s.x0, b.x0), y0: Math.min(s.y0, b.y0), x1: Math.max(s.x1, b.x1), y1: Math.max(s.y1, b.y1) };
  });
}

/** Kenar boşluklarını kırpar; metin vektör kaldığı için keskin ve dosya küçük kalır. */
export async function cropPdf(bytes, { onProgress, uniform = true } = {}) {
  await assertNotEncrypted(bytes);
  const doc = await openPdf(bytes);
  let boxes = await pageBoxes(doc, onProgress, 'Sayfalar inceleniyor');
  const views = [];
  for (let i = 1; i <= doc.numPages; i++) views.push((await doc.getPage(i)).view);
  await doc.loadingTask.destroy();
  if (uniform) boxes = uniformBoxes(boxes);

  const out = await PDFDocument.load(bytes, { updateMetadata: false });
  out.getPages().forEach((page, i) => {
    const b = boxes[i];
    if (!b) return;
    const [vx0, vy0, vx1, vy1] = views[i];
    const W = vx1 - vx0;
    const H = vy1 - vy0;
    const x = vx0 + b.x0 * W;
    const y = vy0 + (1 - b.y1) * H;
    const w = (b.x1 - b.x0) * W;
    const h = (b.y1 - b.y0) * H;
    page.setMediaBox(x, y, w, h);
    page.setCropBox(x, y, w, h);
    page.setTrimBox(x, y, w, h);
    page.setBleedBox(x, y, w, h);
  });
  return out.save();
}

/**
 * Sayfaları cihaz ekranına göre resim olarak yeniden oluşturur.
 * mode 'fit': her sayfa (yatay taramalar ikiye bölünür) bir ekran.
 * mode 'columns': iki sütunlu sayfalarda sütunlar ayrılıp ekran genişliğinde akıtılır.
 */
export async function rasterPdf(bytes, device, { mode = 'fit', quality = 0.8, contrast = true, onProgress } = {}) {
  await assertNotEncrypted(bytes);
  const doc = await openPdf(bytes);
  const pdfOut = await PDFDocument.create();
  const ratio = device.h / device.w;
  const grayscale = !device.color;
  let made = 0;

  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const v = page.getViewport({ scale: 1 });
    // Önce düşük çözünürlükte içerik kutusunu bul.
    const preview = await render(page, 700 / Math.max(v.width, v.height));
    const box = contentBox(preview, { threshold: 200 }) || { x0: 0, y0: 0, x1: 1, y1: 1 };
    const contentW = (box.x1 - box.x0) * v.width;
    const contentH = (box.y1 - box.y0) * v.height;
    const isSpread = mode === 'fit' && contentW > contentH * 1.15;
    const targetW = device.w * (mode === 'columns' || isSpread ? 2 : 1) * 1.1;
    let scale = targetW / contentW;
    if (v.width * v.height * scale * scale > MAX_PIXELS) scale = Math.sqrt(MAX_PIXELS / (v.width * v.height));
    const full = await render(page, scale);
    page.cleanup();
    const content = cropCanvas(full, box);

    let pieces = [content];
    if (mode === 'columns') {
      const g = findGutter(content);
      if (g) {
        const left = cropCanvas(content, { x0: 0, y0: 0, x1: g, y1: 1 });
        const right = cropCanvas(content, { x0: g, y0: 0, x1: 1, y1: 1 });
        pieces = [left, right].map((c) => cropCanvas(c, contentBox(c, { threshold: 200, pad: 0.01 }) || { x0: 0, y0: 0, x1: 1, y1: 1 }));
      }
      pieces = pieces.flatMap((c) => sliceVertical(c, ratio));
    } else if (isSpread) {
      const g = findGutter(content) || 0.5;
      pieces = [cropCanvas(content, { x0: 0, y0: 0, x1: g, y1: 1 }), cropCanvas(content, { x0: g, y0: 0, x1: 1, y1: 1 })]
        .map((c) => cropCanvas(c, contentBox(c, { threshold: 200, pad: 0.02 }) || { x0: 0, y0: 0, x1: 1, y1: 1 }));
    }

    for (const piece of pieces) {
      const fitted = toEink(fitCanvas(piece, device.w, device.h), { grayscale, contrast });
      const jpg = await pdfOut.embedJpg(await canvasToJpeg(fitted, quality));
      // Sayfa boyutu ekran oranında; resim üstte ortalı.
      const pw = device.w * 0.24;
      const ph = device.h * 0.24;
      const s = Math.min(pw / jpg.width, ph / jpg.height);
      const pg = pdfOut.addPage([pw, mode === 'columns' ? jpg.height * s : ph]);
      const pageH = pg.getHeight();
      pg.drawImage(jpg, { x: (pw - jpg.width * s) / 2, y: mode === 'columns' ? 0 : pageH - jpg.height * s - (ph - jpg.height * s) / 2, width: jpg.width * s, height: jpg.height * s });
      made++;
    }
    onProgress?.(i / doc.numPages, `Sayfa ${i}/${doc.numPages} → ${made} ekran`);
  }
  await doc.loadingTask.destroy();
  return pdfOut.save();
}

/** Metni çıkarıp yeniden akan bir EPUB yapar (Kindle'da yazı boyutu ayarlanabilir). */
export async function pdfToEpub(bytes, fileName, { lang = 'tr', title, author, onProgress } = {}) {
  await assertNotEncrypted(bytes);
  const doc = await openPdf(bytes);
  const meta = await doc.getMetadata().catch(() => null);
  const pages = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const v = page.getViewport({ scale: 1 });
    const tc = await page.getTextContent();
    pages.push({ lines: toLines(tc.items, page.view[3]), height: v.height, width: v.width });
    page.cleanup();
    onProgress?.(i / doc.numPages, `Metin okunuyor ${i}/${doc.numPages}`);
  }
  await doc.loadingTask.destroy();

  // Sayfa üst/alt bilgilerini (tekrar eden satırlar, sayfa numaraları) at.
  const norm = (t) => t.replace(/\d+/g, '#').replace(/\s+/g, ' ').trim().toLowerCase();
  const edgeCount = new Map();
  for (const p of pages) {
    for (const l of p.lines) {
      if (l.y < p.height * 0.08 || l.y > p.height * 0.92) edgeCount.set(norm(l.text), (edgeCount.get(norm(l.text)) || 0) + 1);
    }
  }
  const repeated = (t) => (edgeCount.get(norm(t)) || 0) >= Math.max(3, pages.length * 0.3);
  for (const p of pages) {
    p.lines = p.lines.filter((l) => {
      const edge = l.y < p.height * 0.08 || l.y > p.height * 0.92;
      if (!edge) return true;
      if (/^[\divxlcIVXLC\s\-–—.|/]+$/.test(l.text)) return false;
      return !repeated(l.text);
    });
  }

  const all = pages.flatMap((p) => p.lines);
  if (all.length === 0) throw new Error('Bu PDF\'te seçilebilir metin yok (taranmış olabilir). "Ekrana göre yeniden sayfala" seçeneğini kullan.');
  const sizes = all.map((l) => l.size).sort((a, b) => a - b);
  const body = sizes[Math.floor(sizes.length / 2)];

  const chapters = [];
  let cur = { title: title || meta?.info?.Title?.trim() || baseName(fileName), html: [], start: 1 };
  let para = '';
  const flushPara = () => {
    const t = para.replace(/\s+/g, ' ').trim();
    if (t) cur.html.push(`<p>${escapeXml(t)}</p>`);
    para = '';
  };
  pages.forEach((p, pi) => {
    const gaps = [];
    for (let k = 1; k < p.lines.length; k++) gaps.push(p.lines[k].y - p.lines[k - 1].y);
    const lineGap = pct(gaps.filter((g) => g > 0), 0.5) || body * 1.2;
    const left = pct(p.lines.map((l) => l.x), 0.2);
    const right = pct(p.lines.map((l) => l.x + l.w), 0.8);
    p.lines.forEach((l, k) => {
      const prev = p.lines[k - 1];
      if (l.size > body * 1.3 && l.text.length < 120) {
        flushPara();
        if (l.size > body * 1.55 && (cur.html.length > 3 || chapters.length === 0)) {
          if (cur.html.length) chapters.push(cur);
          cur = { title: l.text, html: [], start: pi + 1 };
        } else if (cur.html.length === 0 && cur.title === l.text) {
          // aynı başlık
        } else {
          cur.html.push(`<h3>${escapeXml(l.text)}</h3>`);
        }
        return;
      }
      const newPara = !prev
        ? !/[a-zçğıöşü,;-]$/i.test(para.trim()) // sayfa başı: önceki cümle bittiyse yeni paragraf
        : (l.y - prev.y > lineGap * 1.45) || (l.x > left + body * 1.2 && l.x < left + body * 6) || (prev.x + prev.w < right - body * 4 && /[.!?:"”»)]$/.test(prev.text));
      if (newPara) flushPara();
      if (para && /[a-zçğıöşü]-$/i.test(para) && /^[a-zçğıöşü]/.test(l.text)) para = para.slice(0, -1) + l.text;
      else para += (para ? ' ' : '') + l.text;
    });
  });
  flushPara();
  if (cur.html.length) chapters.push(cur);

  // Başlık bulunamadıysa 25 sayfalık parçalara böl.
  let finalChapters = chapters;
  if (chapters.length === 1 && pages.length > 40) {
    const html = chapters[0].html;
    const per = Math.ceil(html.length / Math.ceil(pages.length / 25));
    finalChapters = [];
    for (let k = 0; k < html.length; k += per) finalChapters.push({ title: `Kısım ${finalChapters.length + 1}`, html: html.slice(k, k + per) });
  }
  return buildEpub({
    title: title || meta?.info?.Title?.trim() || baseName(fileName),
    author: author || meta?.info?.Author?.trim(),
    lang,
    chapters: finalChapters.map((c) => ({ title: c.title, html: c.html.join('\n'), raw: true })),
  });
}

// pdf.js metin parçalarını satırlara (yukarıdan aşağı) toplar.
function toLines(items, top) {
  const parts = items
    .filter((it) => it.str && it.str.trim())
    .map((it) => {
      const [a, b, , d, e, f] = it.transform;
      const size = Math.hypot(a, b) || Math.abs(d) || it.height || 10;
      return { x: e, yb: f, w: it.width, size, str: it.str };
    });
  if (!parts.length) return [];
  parts.forEach((p) => { p.y = top - p.yb; });
  parts.sort((a, b) => a.y - b.y || a.x - b.x);
  const lines = [];
  for (const p of parts) {
    const line = lines[lines.length - 1];
    if (line && Math.abs(line.y - p.y) < Math.min(line.size, p.size) * 0.5) line.parts.push(p);
    else lines.push({ y: p.y, size: p.size, parts: [p] });
  }
  return lines.map((l) => {
    l.parts.sort((a, b) => a.x - b.x);
    let text = '';
    let end = null;
    for (const p of l.parts) {
      if (end !== null && p.x - end > p.size * 0.15 && !text.endsWith(' ') && !p.str.startsWith(' ')) text += ' ';
      text += p.str;
      end = p.x + p.w;
    }
    const x = l.parts[0].x;
    return { y: l.y, x, w: end - x, size: Math.max(...l.parts.map((p) => p.size)), text: text.replace(/\s+/g, ' ').trim() };
  }).filter((l) => l.text);
}
