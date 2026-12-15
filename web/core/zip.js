import { unzipSync, zipSync, strToU8, strFromU8 } from 'fflate';

export { strToU8, strFromU8 };

export function unzip(bytes) {
  return unzipSync(bytes);
}

// EPUB kuralı: "mimetype" ilk dosya olmalı ve sıkıştırılmadan saklanmalı.
export function zipEpub(files) {
  const out = { mimetype: [strToU8('application/epub+zip'), { level: 0 }] };
  for (const [path, data] of Object.entries(files)) {
    if (path === 'mimetype') continue;
    const isImage = /\.(jpe?g|png|gif|webp)$/i.test(path);
    out[path] = [data, { level: isImage ? 0 : 9 }];
  }
  return zipSync(out);
}

export function zipFiles(files) {
  const out = {};
  for (const [path, data] of Object.entries(files)) out[path] = [data, { level: 0 }];
  return zipSync(out);
}
