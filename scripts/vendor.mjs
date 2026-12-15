// Tarayıcı kütüphanelerini web/vendor klasörüne kopyalar (GitHub Pages ve çevrimdışı kullanım için).
import { copyFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const root = (pkg) => dirname(require.resolve(`${pkg}/package.json`));
const out = new URL('../web/vendor/', import.meta.url).pathname;
mkdirSync(out, { recursive: true });

const files = [
  ['fflate', 'esm/browser.js', 'fflate.mjs'],
  ['marked', 'lib/marked.esm.js', 'marked.mjs'],
  ['pdf-lib', 'dist/pdf-lib.esm.min.js', 'pdf-lib.mjs'],
  ['pdfjs-dist', 'legacy/build/pdf.min.mjs', 'pdf.min.mjs'],
  ['pdfjs-dist', 'legacy/build/pdf.worker.min.mjs', 'pdf.worker.min.mjs'],
  ['mammoth', 'mammoth.browser.min.js', 'mammoth.browser.min.js'],
];
for (const [pkg, from, to] of files) {
  copyFileSync(join(root(pkg), from), join(out, to));
  console.log(`${pkg}/${from} → web/vendor/${to}`);
}
