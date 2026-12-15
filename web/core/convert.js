// Dosya türüne göre önerilen Kindle dönüşümünü seçer ve çalıştırır (metin tabanlı biçimler).
// PDF ve çizgi roman işlemleri tarayıcıda çizim gerektirdiği için browser/ klasöründedir.
import { detectType, baseName, safeFileName } from './util.js';
import { fixEpub } from './epub-fix.js';
import { txtToEpub, mdToEpub, htmlToEpub } from './text.js';
import { docxToEpub } from './docx.js';
import { fb2ToEpub } from './fb2.js';

// Her tür için seçenekler. İlk seçenek önerilendir.
export const MODES = {
  epub: [{ id: 'epub-fix', label: 'EPUB onar (Send to Kindle uyumlu)' }],
  txt: [{ id: 'to-epub', label: "EPUB'a çevir (bölümlere ayrılır)" }],
  md: [{ id: 'to-epub', label: "EPUB'a çevir" }],
  html: [{ id: 'to-epub', label: "EPUB'a çevir" }],
  docx: [{ id: 'to-epub', label: "EPUB'a çevir" }],
  fb2: [{ id: 'to-epub', label: "EPUB'a çevir" }],
  pdf: [
    { id: 'pdf-crop', label: 'Kenar boşluklarını kırp (PDF, metin keskin kalır)' },
    { id: 'pdf-raster', label: 'Ekrana göre yeniden sayfala (taranmış PDF için)' },
    { id: 'pdf-columns', label: 'İki sütunu ayır (akademik makale)' },
    { id: 'pdf-text', label: "Metni çıkar, EPUB yap (deneysel, yazı boyutu ayarlanır)" },
    { id: 'pass', label: 'Olduğu gibi bırak' },
  ],
  comic: [
    { id: 'comic-ltr', label: 'Çizgi roman PDF (soldan sağa)' },
    { id: 'comic-rtl', label: 'Manga PDF (sağdan sola)' },
  ],
  zip: [
    { id: 'comic-ltr', label: 'Resim arşivi → çizgi roman PDF' },
    { id: 'comic-rtl', label: 'Resim arşivi → manga PDF (sağdan sola)' },
  ],
  image: [{ id: 'comic-ltr', label: 'Resimleri cihaz ekranına göre PDF yap' }],
  rtf: [{ id: 'pass', label: 'Olduğu gibi gönder (Send to Kindle RTF kabul ediyor)' }],
  mobi: [{ id: 'pass', label: 'USB ile documents klasörüne kopyala (Send to Kindle MOBI kabul etmiyor)' }],
};

export const NOTES = {
  mobi: "MOBI/AZW3 dosyalarını Kindle'ı USB ile bağlayıp documents klasörüne kopyalarsan doğrudan açılır.",
  kfx: 'KFX dosyaları yalnızca USB ile Kindle\'a kopyalanabilir; dönüştürülmez.',
  cbr: 'CBR (RAR) desteklenmiyor. Arşivi telefonda/bilgisayarda açıp resimleri ZIP yapıp .cbz olarak yükle.',
  doc: 'Eski .doc biçimi desteklenmiyor. Word ya da LibreOffice ile .docx olarak kaydedip yükle.',
  djvu: 'DjVu desteklenmiyor. Önce PDF\'e çevirip yükle.',
  unknown: 'Bu dosya türünü tanıyamadım.',
};

export function modesFor(type) {
  return MODES[type] || [];
}

const out = (name, ext, bytes, extra = {}) => ({ name: `${safeFileName(name)}.${ext}`, bytes, ...extra });

// Metin tabanlı dönüşümler (tarayıcıda ve Node'da çalışır).
export async function convertText(type, bytes, fileName, opts = {}) {
  const base = baseName(fileName);
  if (type === 'epub') {
    const r = fixEpub(bytes, opts);
    return out(base, 'epub', r.bytes, { notes: r.fixes.length ? r.fixes : ['Sorun bulunmadı, yeniden paketlendi'] });
  }
  if (type === 'txt') return out(base, 'epub', txtToEpub(bytes, fileName, opts));
  if (type === 'md') return out(base, 'epub', mdToEpub(bytes, fileName, opts));
  if (type === 'html') return out(base, 'epub', htmlToEpub(bytes, fileName, opts));
  if (type === 'docx') return out(base, 'epub', await docxToEpub(bytes, fileName, opts));
  if (type === 'fb2') return out(base, 'epub', await fb2ToEpub(bytes, fileName, opts));
  return null;
}

export { detectType };
