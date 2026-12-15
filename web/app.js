import { DEVICES, DEFAULT_DEVICE, getDevice } from './core/devices.js';
import { detectType, baseName, safeFileName } from './core/util.js';
import { convertText, modesFor, NOTES } from './core/convert.js';
import { zipFiles } from './core/zip.js';

const $ = (id) => document.getElementById(id);
const items = [];
let nextId = 1;
const SEND_LIMIT = 200 * 1024 * 1024;

// --- Ayarlar ---
const deviceSel = $('device');
for (const d of DEVICES) deviceSel.add(new Option(d.name, d.id));
deviceSel.value = localStorage.getItem('device') || DEFAULT_DEVICE;
$('lang').value = localStorage.getItem('lang') || 'tr';
deviceSel.onchange = () => localStorage.setItem('device', deviceSel.value);
$('lang').onchange = () => localStorage.setItem('lang', $('lang').value);
$('quality').oninput = () => { $('qualityVal').textContent = $('quality').value; };

const settings = () => ({
  device: getDevice(deviceSel.value),
  lang: $('lang').value,
  quality: Number($('quality').value) / 100,
  contrast: $('contrast').checked,
  uniform: $('uniform').checked,
});

// --- Dosya ekleme ---
const drop = $('drop');
const input = $('file');
drop.onclick = () => input.click();
drop.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') input.click(); };
input.onchange = () => { addFiles([...input.files]); input.value = ''; };
drop.ondragover = (e) => { e.preventDefault(); drop.classList.add('over'); };
drop.ondragleave = () => drop.classList.remove('over');
drop.ondrop = (e) => { e.preventDefault(); drop.classList.remove('over'); addFiles([...e.dataTransfer.files]); };

const fmtSize = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

async function addFiles(files) {
  const images = [];
  for (const file of files) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const type = detectType(file.name, bytes);
    if (type === 'image') { images.push({ name: file.name, bytes, mime: file.type || 'image/jpeg' }); continue; }
    addItem({ name: file.name, size: file.size, bytes, type });
  }
  if (images.length) {
    images.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    addItem({ name: images.length === 1 ? images[0].name : `${images.length} resim`, size: images.reduce((s, i) => s + i.bytes.length, 0), type: 'image', images });
  }
}

function addItem(data) {
  const item = { id: nextId++, ...data, modes: modesFor(data.type), status: '', result: null };
  item.mode = item.modes[0]?.id;
  items.push(item);
  render();
  if (item.type === 'pdf') analyze(item);
}

async function analyze(item) {
  item.status = 'PDF inceleniyor…';
  render();
  try {
    const { analyzePdf } = await import('./core/browser/pdf.js');
    const a = await analyzePdf(item.bytes);
    item.info = `${a.pages} sayfa · ${a.scanned ? 'taranmış (resim)' : 'metin içeriyor'}${a.landscape ? ' · yatay sayfalar' : ''}`;
    item.mode = a.scanned ? 'pdf-raster' : 'pdf-crop';
    item.status = '';
  } catch (e) {
    item.status = e.message;
    item.statusClass = 'err';
  }
  render();
}

// --- Dönüştürme ---
async function convert(item) {
  if (item.busy || !item.mode) return;
  item.busy = true;
  item.result = null;
  item.statusClass = '';
  item.progress = 0;
  item.status = 'Dönüştürülüyor…';
  render();
  const s = settings();
  const onProgress = (p, msg) => { item.progress = p; item.status = msg; renderItem(item); };
  const base = safeFileName(baseName(item.name));
  try {
    let result;
    if (item.mode === 'pass') {
      result = { name: item.name, bytes: item.bytes };
    } else if (item.mode.startsWith('pdf-')) {
      const pdf = await import('./core/browser/pdf.js');
      if (item.mode === 'pdf-crop') result = { name: `${base} (kırpılmış).pdf`, bytes: await pdf.cropPdf(item.bytes, { onProgress, uniform: s.uniform }) };
      if (item.mode === 'pdf-raster') result = { name: `${base} (Kindle).pdf`, bytes: await pdf.rasterPdf(item.bytes, s.device, { mode: 'fit', quality: s.quality, contrast: s.contrast, onProgress }) };
      if (item.mode === 'pdf-columns') result = { name: `${base} (sütunlar).pdf`, bytes: await pdf.rasterPdf(item.bytes, s.device, { mode: 'columns', quality: s.quality, contrast: s.contrast, onProgress }) };
      if (item.mode === 'pdf-text') result = { name: `${base}.epub`, bytes: await pdf.pdfToEpub(item.bytes, item.name, { lang: s.lang, onProgress }) };
    } else if (item.mode.startsWith('comic-')) {
      const { comicToPdf, imagesFromArchive } = await import('./core/browser/comic.js');
      const images = item.images || imagesFromArchive(item.bytes);
      const rtl = item.mode === 'comic-rtl';
      result = { name: `${item.images && item.images.length > 1 ? 'resimler' : base} (Kindle).pdf`, bytes: await comicToPdf(images, s.device, { rtl, quality: s.quality, contrast: s.contrast, onProgress }) };
    } else {
      result = await convertText(item.type, item.bytes, item.name, { lang: s.lang });
    }
    item.result = result;
    item.notes = result.notes;
    item.status = `Hazır · ${fmtSize(result.bytes.length)}`;
    item.statusClass = 'ok';
    if (result.bytes.length > SEND_LIMIT) {
      item.status += ' · 200 MB üstü: Send to Kindle kabul etmez, USB ile kopyala';
      item.statusClass = 'warn';
    }
  } catch (e) {
    console.error(e);
    item.status = e.message || String(e);
    item.statusClass = 'err';
  } finally {
    item.busy = false;
    item.progress = null;
    render();
  }
}

$('convertAll').onclick = async () => {
  for (const item of items) if (!item.result && item.mode) await convert(item);
};
$('zipAll').onclick = () => {
  const files = {};
  for (const it of items) if (it.result) files[uniqueName(files, it.result.name)] = it.result.bytes;
  download(new Blob([zipFiles(files)], { type: 'application/zip' }), 'kindle-dosyalari.zip');
};
$('clear').onclick = () => {
  for (const it of items) if (it.url) URL.revokeObjectURL(it.url);
  items.length = 0;
  render();
};

function uniqueName(map, name) {
  let n = name;
  let k = 2;
  while (map[n]) n = name.replace(/(\.[^.]+)$/, ` (${k++})$1`);
  return n;
}

function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}

// --- Görünüm ---
const MIME = { epub: 'application/epub+zip', pdf: 'application/pdf' };

function renderItem(item) {
  let el = document.querySelector(`[data-id="${item.id}"]`);
  if (!el) {
    el = document.createElement('div');
    el.className = 'item';
    el.dataset.id = item.id;
    $('list').append(el);
  }
  const note = NOTES[item.type];
  el.innerHTML = '';
  const top = document.createElement('div');
  top.className = 'top';
  top.innerHTML = `<span class="name"></span><span class="meta"></span>`;
  top.querySelector('.name').textContent = item.name;
  top.querySelector('.meta').textContent = `${item.type.toUpperCase()} · ${fmtSize(item.size)}`;
  el.append(top);
  if (item.info) { const i = document.createElement('div'); i.className = 'status'; i.textContent = item.info; el.append(i); }

  const row = document.createElement('div');
  row.className = 'row';
  if (item.modes.length) {
    const sel = document.createElement('select');
    for (const m of item.modes) sel.add(new Option(m.label, m.id));
    sel.value = item.mode;
    sel.disabled = item.busy;
    sel.onchange = () => { item.mode = sel.value; item.result = null; item.status = ''; render(); };
    row.append(sel);
    const btn = document.createElement('button');
    btn.textContent = item.busy ? 'Çalışıyor…' : 'Dönüştür';
    btn.disabled = item.busy;
    btn.onclick = () => convert(item);
    row.append(btn);
  }
  if (item.result) {
    if (!item.url || item.urlFor !== item.result) {
      if (item.url) URL.revokeObjectURL(item.url);
      const ext = item.result.name.split('.').pop();
      item.url = URL.createObjectURL(new Blob([item.result.bytes], { type: MIME[ext] || 'application/octet-stream' }));
      item.urlFor = item.result;
    }
    const a = document.createElement('a');
    a.className = 'download';
    a.href = item.url;
    a.download = item.result.name;
    a.textContent = 'İndir';
    row.append(a);
  }
  const rm = document.createElement('button');
  rm.textContent = 'Kaldır';
  rm.disabled = item.busy;
  rm.onclick = () => { items.splice(items.indexOf(item), 1); if (item.url) URL.revokeObjectURL(item.url); el.remove(); render(); };
  row.append(rm);
  el.append(row);

  if (item.progress != null) { const p = document.createElement('progress'); p.max = 1; p.value = item.progress; el.append(p); }
  const status = item.status || (!item.modes.length ? note || NOTES.unknown : '');
  if (status) { const s = document.createElement('div'); s.className = `status ${item.statusClass || (!item.modes.length ? 'warn' : '')}`; s.textContent = status; el.append(s); }
  if (item.type === 'mobi' && item.modes.length) { const s = document.createElement('div'); s.className = 'status warn'; s.textContent = NOTES.mobi; el.append(s); }
  if (item.notes?.length) {
    const ul = document.createElement('ul');
    for (const n of item.notes) { const li = document.createElement('li'); li.textContent = n; ul.append(li); }
    el.append(ul);
  }
}

function render() {
  const ids = new Set(items.map((i) => String(i.id)));
  for (const el of [...$('list').children]) if (!ids.has(el.dataset.id)) el.remove();
  items.forEach(renderItem);
  $('actions').hidden = items.length === 0;
  $('zipAll').disabled = !items.some((i) => i.result);
}

if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
