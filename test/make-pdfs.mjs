// Deneme PDF'leri ve çizgi roman arşivi üretir.
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { createCanvas } from '@napi-rs/canvas';
import { zipSync } from 'fflate';
import { writeFileSync, mkdirSync } from 'node:fs';

const dir = new URL('./pdf-fixtures/', import.meta.url).pathname;
mkdirSync(dir, { recursive: true });
const lorem = 'The quick brown fox jumps over the lazy dog while the reader turns another page of this long and winding story about rivers, mountains and old libraries full of forgotten books.';

function wrap(text, font, size, width) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    const t = line ? `${line} ${w}` : w;
    if (font.widthOfTextAtSize(t, size) > width) { lines.push(line); line = w; } else line = t;
  }
  if (line) lines.push(line);
  return lines;
}

// 1) Geniş kenarlı, tek sütunlu metin PDF
{
  const doc = await PDFDocument.create();
  doc.setTitle('Test Book');
  const font = await doc.embedFont(StandardFonts.TimesRoman);
  const bold = await doc.embedFont(StandardFonts.TimesRomanBold);
  for (let p = 1; p <= 6; p++) {
    const page = doc.addPage([595, 842]);
    page.drawText('Test Book - Running Header', { x: 200, y: 800, size: 9, font });
    let y = 720;
    if (p === 1 || p === 4) { page.drawText(`Chapter ${p === 1 ? 'One' : 'Two'}`, { x: 150, y, size: 22, font: bold }); y -= 50; }
    for (let k = 0; k < 6; k++) {
      const lines = wrap(`${k === 0 ? '' : '   '}Paragraph ${p}.${k}. ${lorem}`, font, 11, 300);
      for (const l of lines) { page.drawText(l, { x: 150, y, size: 11, font }); y -= 14; }
      y -= 8;
    }
    page.drawText(String(p), { x: 295, y: 40, size: 9, font });
  }
  writeFileSync(dir + 'metin.pdf', await doc.save());
}

// 2) İki sütunlu makale
{
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let p = 1; p <= 2; p++) {
    const page = doc.addPage([612, 792]);
    for (const x0 of [50, 320]) {
      let y = 740;
      for (let k = 0; k < 7; k++) {
        for (const l of wrap(`Column text ${x0 === 50 ? 'L' : 'R'}${k}. ${lorem}`, font, 9, 240)) { page.drawText(l, { x: x0, y, size: 9, font }); y -= 11; }
        y -= 6;
      }
    }
  }
  writeFileSync(dir + 'iki-sutun.pdf', await doc.save());
}

// 3) Taranmış gibi: yatay çift sayfa resimleri
function scanImage(w, h, pages) {
  const c = createCanvas(w, h);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f2efe6'; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#222'; ctx.font = '22px serif';
  const pw = w / pages;
  for (let p = 0; p < pages; p++) for (let i = 0; i < 28; i++) ctx.fillText(`Scanned page ${p + 1} line ${i + 1} lorem ipsum dolor`, p * pw + 120, 160 + i * 34);
  return c.toBuffer('image/jpeg', 80);
}
{
  const doc = await PDFDocument.create();
  for (let p = 0; p < 3; p++) {
    const img = await doc.embedJpg(scanImage(1600, 1100, 2));
    const page = doc.addPage([842, 595]);
    page.drawImage(img, { x: 0, y: 0, width: 842, height: 595 });
  }
  writeFileSync(dir + 'taranmis.pdf', await doc.save());
}

// 4) Çizgi roman arşivi (biri çift sayfa)
{
  const files = {};
  for (let i = 1; i <= 3; i++) {
    const wide = i === 3;
    const c = createCanvas(wide ? 1600 : 800, 1200);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = '#c33'; ctx.fillRect(60, 60, c.width - 120, c.height - 120);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 120px sans-serif'; ctx.fillText(String(i), 120, 300);
    files[`chapter1/page${i}.jpg`] = c.toBuffer('image/jpeg', 85);
  }
  files['__MACOSX/._page1.jpg'] = new Uint8Array(3);
  writeFileSync(dir + 'cizgi.cbz', zipSync(files));
}
console.log('ok');
