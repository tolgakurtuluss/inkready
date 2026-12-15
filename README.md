# Kindle Dönüştür

PDF, EPUB, TXT, Markdown, HTML, Word (DOCX), FB2 ve çizgi roman/manga dosyalarını Kindle'da en rahat okunacak biçime çevirir.

- **Sunucu gerekmez:** Bütün dönüşüm tarayıcıda yapılır, dosyalar cihazdan çıkmaz. GitHub Pages'te statik site olarak çalışır.
- **Termux'tan da çalışır:** `kindle-donustur` komutu metin tabanlı dosyaları doğrudan çevirir, PDF ve çizgi roman için arayüzü telefonda açar.
- **Çevrimdışı:** Kütüphaneler `web/vendor` içinde; CDN'e bağlı değil. Site bir kez açıldıktan sonra uygulama gibi yüklenebilir.

## Ne yapar?

| Girdi | Önerilen çıktı | Neden |
|---|---|---|
| EPUB | Onarılmış EPUB | Send to Kindle'ın reddettiği yaygın sorunları düzeltir (kodlama bildirimi, dil, iç linkler, bozuk resimler, paketleme). Yazı boyutu ve sözlük çalışır. |
| TXT | EPUB | Türkçe kodlamayı (UTF-8 / Windows-1254) bulur, "BÖLÜM 1" gibi başlıklardan bölümler ve içindekiler oluşturur, satır sonu tirelerini birleştirir. |
| DOCX, MD, HTML, FB2 | EPUB | Başlıklardan bölümlere ayırır, resimleri korur. |
| Metin PDF | Kırpılmış PDF | Beyaz kenarları atar; metin vektör kalır, dosya küçük kalır. (`k2pdfopt`'un en sık kullanılan işi.) |
| Taranmış PDF | Ekrana göre PDF | Her sayfayı ekran oranında yeniden çizer, çift sayfalık taramaları böler, kâğıdı beyazlatır. |
| İki sütunlu makale | Sütunlara bölünmüş PDF | Sütunları alt alta, ekran genişliğinde gösterir. |
| PDF (deneysel) | EPUB | Metni çıkarır, üst/alt bilgileri ve sayfa numaralarını atar, paragrafları birleştirir. Tablo ve resimler kaybolur. |
| CBZ/ZIP, resimler | Ekrana göre PDF | Kenarları kırpar, çift sayfaları böler (manga için sağdan sola), griye çevirir, küçültür. |
| MOBI/AZW3 | — | Send to Kindle artık kabul etmiyor; USB ile `documents` klasörüne kopyala. |

DRM korumalı EPUB'lar ve şifreli PDF'ler açılmaz. Araç yalnızca okuma hakkın olan korumasız dosyalar içindir.

## Kullanım

### Tarayıcıda (GitHub Pages)

Sayfayı aç, Kindle modelini seç, dosyaları sürükle ya da seç, **Hepsini dönüştür**'e bas, indir. Sonra Send to Kindle, e-posta, Kindle uygulaması ya da USB ile gönder.

### Termux

```sh
pkg install nodejs
npm install -g github:tolgakurtuluss/kindle-donustur
kindle-donustur ~/storage/downloads/kitap.txt ~/storage/downloads/*.epub -o ~/storage/downloads/kindle
kindle-donustur arayuz      # PDF ve çizgi roman için arayüzü telefonun tarayıcısında açar
```

`--dil en` ile kitap dilini, `--yazar` ve `--baslik` ile künyeyi değiştirebilirsin. `kindle-donustur --yardim` tüm seçenekleri gösterir.
`kindle-donustur arayuz --ag` arayüzü aynı Wi-Fi'deki bilgisayardan da açılabilir yapar.

### Geliştirme

```sh
npm install
npm test            # metin biçimleri
npm run test:pdf    # PDF ve çizgi roman (Node'da tarayıcı taklidiyle)
npm run vendor      # kütüphaneleri güncelledikten sonra web/vendor'ı yeniler
npm run arayuz      # yerel sunucu
```

## Yapı

```
web/                 GitHub Pages'e giden statik site
  core/              Tarayıcı ve Node'da ortak dönüştürücüler
  core/browser/      Çizim gerektiren PDF ve çizgi roman işlemleri
  vendor/            pdf.js (legacy), pdf-lib, fflate, marked, mammoth
bin/cli.js           Komut satırı ve yerel sunucu
test/                Örnek dosyalar ve doğrulama
```

## GitHub Pages'i açmak

Depo ayarlarında **Pages → Source: GitHub Actions** seç. `main` dalına her gönderimde testler çalışır ve `web/` klasörü yayınlanır. Ücretsiz GitHub planında Pages için deponun herkese açık olması gerekir.

## Lisans

MIT
