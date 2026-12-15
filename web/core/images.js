// HTML içindeki data: URI resimlerini EPUB içine ayrı dosya olarak taşır.
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/webp': 'webp', 'image/svg+xml': 'svg' };

export function base64ToBytes(b64) {
  const bin = atob(b64.replace(/\s+/g, ''));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function extractDataImages(html, images = []) {
  const out = html.replace(/<img\b([^>]*?)\bsrc="data:([^;"]+);base64,([^"]+)"([^>]*)>/gi, (m, a, mime, data, b) => {
    const ext = EXT[mime];
    if (!ext || ext === 'svg') return '';
    const n = images.length + 1;
    const name = `img${String(n).padStart(4, '0')}.${ext}`;
    images.push({ id: `img${n}`, name, bytes: base64ToBytes(data), mime });
    const alt = (a + b).match(/\balt="([^"]*)"/i);
    return `<img src="images/${name}" alt="${alt ? alt[1] : ''}" />`;
  });
  return { html: out, images };
}
