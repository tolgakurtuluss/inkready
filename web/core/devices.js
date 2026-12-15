// Kindle cihaz profilleri: ekran çözünürlüğü (dikey, piksel) ve renk desteği.
export const DEVICES = [
  { id: 'kpw5', name: 'Kindle Paperwhite 5 / Signature (2021, 6.8")', w: 1236, h: 1648, color: false },
  { id: 'kpw6', name: 'Kindle Paperwhite 12. nesil (2024, 7")', w: 1264, h: 1680, color: false },
  { id: 'kcs', name: 'Kindle Colorsoft (2024, 7", renkli)', w: 1264, h: 1680, color: true },
  { id: 'k11', name: 'Kindle (2022/2024, 6", 300 ppi)', w: 1072, h: 1448, color: false },
  { id: 'ko', name: 'Kindle Oasis 2/3 (7")', w: 1264, h: 1680, color: false },
  { id: 'kpw4', name: 'Kindle Paperwhite 3/4 (6", 300 ppi)', w: 1072, h: 1448, color: false },
  { id: 'k10', name: 'Kindle 10. nesil ve öncesi (6", 167 ppi)', w: 600, h: 800, color: false },
  { id: 'ks', name: 'Kindle Scribe (10.2")', w: 1860, h: 2480, color: false },
];

export const DEFAULT_DEVICE = 'kpw5';

export function getDevice(id) {
  return DEVICES.find((d) => d.id === id) || DEVICES.find((d) => d.id === DEFAULT_DEVICE);
}
