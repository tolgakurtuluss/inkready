// Tarayıcıda resim işleme yardımcıları: içerik kutusu bulma, kırpma, ölçekleme, gri tonlama.

export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

function inkProfile(canvas, threshold) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const { width: w, height: h } = canvas;
  const data = ctx.getImageData(0, 0, w, h).data;
  const rows = new Uint32Array(h);
  const cols = new Uint32Array(w);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const lum = (data[i] * 299 + data[i + 1] * 587 + data[i + 2] * 114) / 1000;
      if (lum < threshold) { rows[y]++; cols[x]++; }
    }
  }
  return { rows, cols, w, h };
}

// Kenar boşluğunu ayırt etmek için mürekkep (koyu piksel) olan alanın kutusunu bulur.
// Sonuç sayfa oranları cinsindendir: {x0, y0, x1, y1} (0..1), boş sayfada null.
export function contentBox(canvas, { threshold = 215, pad = 0.015, invert = false } = {}) {
  let src = canvas;
  if (invert) src = invertCanvas(canvas);
  const { rows, cols, w, h } = inkProfile(src, threshold);
  const minRow = Math.max(1, Math.round(w * 0.003));
  const minCol = Math.max(1, Math.round(h * 0.003));
  let y0 = rows.findIndex((v) => v >= minRow);
  if (y0 < 0) return null;
  let y1 = h - 1 - [...rows].reverse().findIndex((v) => v >= minRow);
  let x0 = cols.findIndex((v) => v >= minCol);
  let x1 = w - 1 - [...cols].reverse().findIndex((v) => v >= minCol);
  return {
    x0: Math.max(0, x0 / w - pad), y0: Math.max(0, y0 / h - pad),
    x1: Math.min(1, (x1 + 1) / w + pad), y1: Math.min(1, (y1 + 1) / h + pad),
  };
}

function invertCanvas(canvas) {
  const c = makeCanvas(canvas.width, canvas.height);
  const ctx = c.getContext('2d');
  ctx.filter = 'invert(1)';
  ctx.drawImage(canvas, 0, 0);
  return c;
}

export function cropCanvas(canvas, box) {
  const sx = Math.round(box.x0 * canvas.width);
  const sy = Math.round(box.y0 * canvas.height);
  const sw = Math.max(1, Math.round((box.x1 - box.x0) * canvas.width));
  const sh = Math.max(1, Math.round((box.y1 - box.y0) * canvas.height));
  const c = makeCanvas(sw, sh);
  c.getContext('2d').drawImage(canvas, sx, sy, sw, sh, 0, 0, sw, sh);
  return c;
}

// İki sütun arasındaki boşluğu (ortadaki en az mürekkepli dikey şerit) bulur. Bulamazsa null.
export function findGutter(canvas, threshold = 215) {
  const { cols, w, h } = inkProfile(canvas, threshold);
  const from = Math.round(w * 0.3);
  const to = Math.round(w * 0.7);
  let best = -1;
  let bestRun = 0;
  let run = 0;
  for (let x = from; x < to; x++) {
    if (cols[x] <= h * 0.004) { run++; if (run > bestRun) { bestRun = run; best = x - Math.floor(run / 2); } } else run = 0;
  }
  return bestRun >= w * 0.01 ? best / w : null;
}

// Uzun bir şeridi ekran oranında, mümkünse boş satırlardan bölerek parçalara ayırır.
export function sliceVertical(canvas, ratio, threshold = 215) {
  const sliceH = Math.round(canvas.width * ratio);
  if (canvas.height <= sliceH * 1.15) return [canvas];
  const { rows } = inkProfile(canvas, threshold);
  const pieces = [];
  let start = 0;
  while (start < canvas.height) {
    let end = Math.min(canvas.height, start + sliceH);
    if (end < canvas.height) {
      // Satırın ortasından kesmemek için yukarı doğru boş satır ara.
      for (let y = end; y > start + sliceH * 0.7; y--) if (rows[y] === 0) { end = y; break; }
    }
    const c = makeCanvas(canvas.width, end - start);
    c.getContext('2d').drawImage(canvas, 0, start, canvas.width, end - start, 0, 0, canvas.width, end - start);
    pieces.push(c);
    start = end;
  }
  return pieces;
}

// En-boy oranını koruyarak hedef kutuya sığdırır (büyütmeyi sınırlar).
export function fitCanvas(canvas, maxW, maxH, maxUpscale = 2) {
  const s = Math.min(maxW / canvas.width, maxH / canvas.height, maxUpscale);
  const c = makeCanvas(canvas.width * s, canvas.height * s);
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(canvas, 0, 0, c.width, c.height);
  return c;
}

// E-mürekkep ekran için gri tonlama ve hafif kontrast/gama ayarı.
export function toEink(canvas, { grayscale = true, contrast = true } = {}) {
  if (!grayscale && !contrast) return canvas;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = img.data;
  const lut = new Uint8ClampedArray(256);
  for (let v = 0; v < 256; v++) {
    let x = v / 255;
    // Kağıt rengini beyaza, mürekkebi koyuya çek; e-mürekkepte soluk taramalar okunur olur.
    if (contrast) { x = Math.min(1, Math.max(0, (x - 0.06) / (0.86 - 0.06))); x = Math.pow(x, 1.5); }
    lut[v] = Math.round(x * 255);
  }
  for (let i = 0; i < d.length; i += 4) {
    if (grayscale) {
      const g = lut[(d[i] * 299 + d[i + 1] * 587 + d[i + 2] * 114) / 1000 | 0];
      d[i] = d[i + 1] = d[i + 2] = g;
    } else {
      d[i] = lut[d[i]]; d[i + 1] = lut[d[i + 1]]; d[i + 2] = lut[d[i + 2]];
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

export async function canvasToJpeg(canvas, quality = 0.8) {
  const blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', quality));
  return new Uint8Array(await blob.arrayBuffer());
}

export async function bytesToCanvas(bytes, mime) {
  const blob = new Blob([bytes], { type: mime });
  const bmp = await createImageBitmap(blob);
  const c = makeCanvas(bmp.width, bmp.height);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(bmp, 0, 0);
  bmp.close?.();
  return c;
}
