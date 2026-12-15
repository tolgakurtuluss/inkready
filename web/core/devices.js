// E-reader profiles. Screen sizes are portrait pixels of the black-and-white layer.
// `ebook`: best reflowable output, `comic`: best comic output,
// `reads`: input types the device opens natively (used for "keep as is" and notes),
// `send`: ways to get a file onto the device, shown in the UI (see i18n send.*).

export const BRANDS = {
  kindle: {
    // Kindles open AZW3/MOBI/PDF/TXT copied over USB; EPUB only arrives through Send to Kindle.
    name: 'Amazon Kindle', ebook: 'azw3', comic: 'pdf',
    reads: ['azw3', 'pdf', 'txt', 'mobi', 'kfx', 'image'],
    send: [
      ['web', 'send.kindle.web', 'https://www.amazon.com/sendtokindle'],
      ['email', 'send.kindle.email'],
      ['app', 'send.kindle.app'],
      ['usb', 'send.kindle.usb'],
      ['wifi', 'send.kindle.wifi'],
    ],
    limitMB: 200, limitMethod: 'Send to Kindle',
  },
  kobo: {
    name: 'Kobo', ebook: 'kepub', comic: 'cbz',
    reads: ['epub', 'kepub', 'pdf', 'mobi', 'txt', 'html', 'rtf', 'comic', 'cbr', 'image'],
    send: [
      ['cloud', 'send.kobo.cloud', 'https://www.dropbox.com/home/Apps/Rakuten%20Kobo'],
      ['wifi', 'send.kobo.wifi'],
      ['usb', 'send.kobo.usb'],
    ],
  },
  pocketbook: {
    name: 'PocketBook', ebook: 'epub', comic: 'cbz',
    reads: ['epub', 'pdf', 'fb2', 'mobi', 'txt', 'rtf', 'html', 'docx', 'djvu', 'comic', 'cbr', 'image'],
    send: [
      ['email', 'send.pocketbook.email'],
      ['cloud', 'send.pocketbook.cloud'],
      ['wifi', 'send.pocketbook.wifi'],
      ['usb', 'send.pocketbook.usb'],
    ],
  },
  tolino: {
    name: 'tolino', ebook: 'epub', comic: 'pdf',
    reads: ['epub', 'pdf', 'txt', 'mobi', 'comic', 'cbr'],
    send: [
      ['cloud', 'send.tolino.cloud', 'https://webreader.mytolino.com/'],
      ['usb', 'send.tolino.usb'],
    ],
  },
  boox: {
    name: 'Onyx Boox', ebook: 'epub', comic: 'cbz',
    reads: ['epub', 'pdf', 'mobi', 'fb2', 'djvu', 'docx', 'txt', 'rtf', 'html', 'comic', 'cbr', 'image'],
    send: [
      ['wifi', 'send.boox.wifi'],
      ['cloud', 'send.boox.cloud', 'https://push.boox.com/'],
      ['share', 'send.boox.share'],
      ['usb', 'send.boox.usb'],
    ],
  },
  remarkable: {
    name: 'reMarkable', ebook: 'epub', comic: 'pdf',
    reads: ['epub', 'pdf'],
    send: [
      ['web', 'send.remarkable.web', 'https://my.remarkable.com/'],
      ['app', 'send.remarkable.app'],
      ['usb', 'send.remarkable.usb'],
    ],
    limitMB: 100, limitMethod: 'reMarkable',
  },
  nook: {
    name: 'Barnes & Noble Nook', ebook: 'epub', comic: 'pdf',
    reads: ['epub', 'pdf'],
    send: [['usb', 'send.nook.usb']],
  },
  other: {
    name: 'Other', ebook: 'epub', comic: 'pdf',
    reads: ['epub', 'pdf'],
    send: [['wifi', 'send.other.wifi'], ['usb', 'send.other.usb']],
  },
};

const d = (id, brand, name, w, h, color = false) => ({ id, brand, name, w, h, color });

export const DEVICES = [
  d('kpw6', 'kindle', 'Kindle Paperwhite (2024, 7")', 1264, 1680),
  d('kcs', 'kindle', 'Kindle Colorsoft (2024, 7")', 1264, 1680, true),
  d('kpw5', 'kindle', 'Kindle Paperwhite 5 / Signature (2021, 6.8")', 1236, 1648),
  d('k11', 'kindle', 'Kindle (2022/2024, 6")', 1072, 1448),
  d('ko', 'kindle', 'Kindle Oasis 2/3 (7")', 1264, 1680),
  d('kpw4', 'kindle', 'Kindle Paperwhite 3/4 (6", 300 ppi)', 1072, 1448),
  d('k10', 'kindle', 'Kindle 10th gen and older (6", 167 ppi)', 600, 800),
  d('ks', 'kindle', 'Kindle Scribe (10.2")', 1860, 2480),

  d('kobo-clara', 'kobo', 'Kobo Clara 2E / BW (6")', 1072, 1448),
  d('kobo-clarac', 'kobo', 'Kobo Clara Colour (6")', 1072, 1448, true),
  d('kobo-libra', 'kobo', 'Kobo Libra 2 (7")', 1264, 1680),
  d('kobo-librac', 'kobo', 'Kobo Libra Colour (7")', 1264, 1680, true),
  d('kobo-sage', 'kobo', 'Kobo Sage (8")', 1440, 1920),
  d('kobo-elipsa', 'kobo', 'Kobo Elipsa 2E (10.3")', 1404, 1872),
  d('kobo-nia', 'kobo', 'Kobo Nia (6")', 758, 1024),
  d('kobo-forma', 'kobo', 'Kobo Forma (8")', 1440, 1920),

  d('pb-verse-pro', 'pocketbook', 'PocketBook Verse Pro (6")', 1072, 1448),
  d('pb-verse-pro-c', 'pocketbook', 'PocketBook Verse Pro Color (6")', 1072, 1448, true),
  d('pb-verse', 'pocketbook', 'PocketBook Verse (6")', 758, 1024),
  d('pb-era', 'pocketbook', 'PocketBook Era (7")', 1264, 1680),
  d('pb-era-c', 'pocketbook', 'PocketBook Era Color (7")', 1264, 1680, true),
  d('pb-inkpad4', 'pocketbook', 'PocketBook InkPad 4 / Color 2/3 (7.8")', 1404, 1872),
  d('pb-inkpad-x', 'pocketbook', 'PocketBook InkPad X Pro (10.3")', 1404, 1872),
  d('pb-inkpad-eo', 'pocketbook', 'PocketBook InkPad Eo (10.3")', 1860, 2480, true),

  d('tolino-shine', 'tolino', 'tolino shine 5 / shine color (6")', 1072, 1448),
  d('tolino-vision', 'tolino', 'tolino vision 6 (7")', 1264, 1680),
  d('tolino-epos', 'tolino', 'tolino epos 3 (8")', 1404, 1872),

  d('boox-page', 'boox', 'Boox Go 7 / Page / Leaf (7")', 1264, 1680),
  d('boox-go-c7', 'boox', 'Boox Go Color 7 (7")', 1264, 1680, true),
  d('boox-note-air', 'boox', 'Boox Note Air / Go 10.3 (10.3")', 1404, 1872),
  d('boox-tab-ultra', 'boox', 'Boox Tab Ultra / Note Max (10.3"/13.3")', 1860, 2480),

  d('rm2', 'remarkable', 'reMarkable 2 (10.3")', 1404, 1872),
  d('rm-pro', 'remarkable', 'reMarkable Paper Pro (11.8")', 1620, 2160, true),

  d('nook-gl4', 'nook', 'Nook GlowLight 4 (6")', 1072, 1448),
  d('nook-gl4plus', 'nook', 'Nook GlowLight 4 Plus (7.8")', 1404, 1872),

  d('generic-6', 'other', 'Generic 6" e-reader (300 ppi)', 1072, 1448),
  d('generic-7', 'other', 'Generic 7" e-reader (300 ppi)', 1264, 1680),
  d('generic-10', 'other', 'Generic 10" e-reader', 1404, 1872),
];

export const DEFAULT_DEVICE = 'kpw5';

export function getDevice(id, custom) {
  if (id === 'custom' && custom) {
    return { id: 'custom', brand: custom.brand || 'other', name: 'Custom', w: custom.w || 1264, h: custom.h || 1680, color: !!custom.color };
  }
  return DEVICES.find((x) => x.id === id) || DEVICES.find((x) => x.id === DEFAULT_DEVICE);
}

export function brandOf(device) {
  return BRANDS[device?.brand] || BRANDS.other;
}

// Accepts a device id, a brand name or a fuzzy model name (for the CLI).
export function findDevice(q) {
  if (!q) return getDevice(DEFAULT_DEVICE);
  const s = String(q).toLowerCase();
  const exact = DEVICES.find((x) => x.id === s);
  if (exact) return exact;
  if (BRANDS[s]) return DEVICES.find((x) => x.brand === s);
  const words = s.split(/[\s-]+/).filter(Boolean);
  return DEVICES.find((x) => words.every((w) => x.name.toLowerCase().includes(w))) || null;
}
