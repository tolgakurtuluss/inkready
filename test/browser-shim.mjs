// PDF ve çizgi roman modüllerini Node'da denemek için tarayıcı API'lerini @napi-rs/canvas ile taklit eder.
if (!Promise.try) Promise.try = (fn, ...a) => new Promise((r) => r(fn(...a)));
import { createCanvas, loadImage } from '@napi-rs/canvas';

globalThis.document = {
  createElement(tag) {
    if (tag !== 'canvas') throw new Error('yalnızca canvas');
    const c = createCanvas(1, 1);
    c.toBlob = (cb, type, q) => {
      const buf = c.toBuffer(type === 'image/jpeg' ? 'image/jpeg' : 'image/png', Math.round((q ?? 0.92) * 100));
      cb(new Blob([buf], { type }));
    };
    return c;
  },
};
globalThis.createImageBitmap = async (blob) => {
  const img = await loadImage(Buffer.from(await blob.arrayBuffer()));
  return img;
};
