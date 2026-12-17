import { DEVICES, BRANDS, DEFAULT_DEVICE, getDevice, brandOf } from './core/devices.js';
import { detectType, baseName, safeFileName } from './core/util.js';
import { convertText, modesFor, noteFor, toKepubResult, toAzw3Result } from './core/convert.js';
import { zipFiles } from './core/zip.js';
import { t, setLang, getLang, UI_LANGS } from './core/i18n.js';
import { VERSION } from './core/version.js';

const $ = (id) => document.getElementById(id);
const items = [];
let nextId = 1;
let inbox = null; // set when served by `inkready ui --lan`

// Inside the Android app (Capacitor) files are saved and shared through native plugins.
const native = globalThis.Capacitor?.isNativePlatform?.() ? globalThis.Capacitor : null;
let nativePlugins = null;
async function plugins() {
  if (!nativePlugins) {
    const { registerPlugin } = await import('./vendor/capacitor-core.mjs');
    nativePlugins = { Filesystem: registerPlugin('Filesystem'), Share: registerPlugin('Share') };
  }
  return nativePlugins;
}

// ---------- language ----------
setLang(localStorage.getItem('uiLang') || 'en');
for (const [code, name] of UI_LANGS) $('uiLang').add(new Option(name, code));
$('uiLang').value = getLang();
$('uiLang').onchange = () => {
  setLang($('uiLang').value);
  localStorage.setItem('uiLang', getLang());
  applyI18n();
};

function applyI18n() {
  document.documentElement.lang = getLang();
  for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
  for (const el of document.querySelectorAll('[data-i18n-title]')) { el.title = t(el.dataset.i18nTitle); el.setAttribute('aria-label', el.title); }
  for (const el of document.querySelectorAll('[data-i18n-placeholder]')) el.placeholder = t(el.dataset.i18nPlaceholder);
  $('version').textContent = t('footer.version', { v: VERSION });
  fillDevices();
  renderDeviceInfo();
  if (sheetOpen()) renderSheet();
  renderSendHelp();
  renderInbox();
  for (const it of items) it.modes = modesFor(it.type, device());
  render();
}

// ---------- settings ----------
const deviceSel = $('device');
function fillDevices() {
  const keep = deviceSel.value || localStorage.getItem('device') || DEFAULT_DEVICE;
  deviceSel.innerHTML = '';
  for (const [brand, b] of Object.entries(BRANDS)) {
    const list = DEVICES.filter((d) => d.brand === brand);
    if (!list.length) continue;
    const g = document.createElement('optgroup');
    g.label = brand === 'other' ? t('dev.other') : b.name;
    for (const d of list) g.append(new Option(d.color ? `${d.name} · ${t('dev.color')}` : d.name, d.id));
    deviceSel.append(g);
  }
  deviceSel.append(new Option(t('dev.custom'), 'custom'));
  deviceSel.value = keep;
  if (!deviceSel.value) deviceSel.value = DEFAULT_DEVICE;
  $('customBox').hidden = deviceSel.value !== 'custom';
}

const custom = () => ({ w: Number($('cw').value) || 1264, h: Number($('ch').value) || 1680, color: $('ccolor').checked });
const device = () => getDevice(deviceSel.value, custom());

function restore() {
  const c = JSON.parse(localStorage.getItem('custom') || 'null');
  if (c) { $('cw').value = c.w; $('ch').value = c.h; $('ccolor').checked = c.color; }
  $('lang').value = localStorage.getItem('lang') || (getLang() === 'tr' ? 'tr' : 'en');
}

function onDeviceChange() {
  localStorage.setItem('device', deviceSel.value);
  localStorage.setItem('custom', JSON.stringify(custom()));
  $('customBox').hidden = deviceSel.value !== 'custom';
  renderDeviceInfo();
  for (const it of items) {
    it.modes = modesFor(it.type, device());
    if (!it.modes.some((m) => m.id === it.mode)) it.mode = it.modes[0]?.id;
    it.result = null;
    it.status = '';
  }
  renderSendHelp();
  render();
}
deviceSel.onchange = onDeviceChange;
for (const id of ['cw', 'ch', 'ccolor']) $(id).onchange = onDeviceChange;
$('lang').onchange = () => localStorage.setItem('lang', $('lang').value);
$('quality').oninput = () => { $('qualityVal').textContent = $('quality').value; };

const settings = () => ({
  device: device(),
  lang: $('lang').value,
  quality: Number($('quality').value) / 100,
  contrast: $('contrast').checked,
  uniform: $('uniform').checked,
});

// ---------- device summary ----------
const FMT = { epub: 'EPUB', kepub: 'KEPUB', azw3: 'AZW3', pdf: 'PDF', cbz: 'CBZ' };
function renderDeviceInfo() {
  const d = device();
  const b = brandOf(d);
  $('deviceName').textContent = deviceSel.value === 'custom' ? t('dev.custom') : d.name;
  const box = $('deviceInfo');
  box.innerHTML = '';
  const chip = (text, strong) => { const c = document.createElement('span'); c.className = `chip${strong ? ' strong' : ''}`; c.textContent = text; box.append(c); };
  chip(t('dev.best', { fmt: FMT[b.ebook] || 'EPUB' }), true);
  chip(t('dev.comics', { fmt: FMT[b.comic] || 'PDF' }));
  chip(t('dev.screen', { w: d.w, h: d.h }));
  chip(d.color ? t('dev.colorScreen') : t('dev.bw'));
}

// ---------- device picker (bottom sheet) ----------
const sheet = $('deviceSheet');
let sheetBrand = 'all';
const sheetOpen = () => sheet.hasAttribute('open');
function openSheet() {
  sheetBrand = 'all';
  $('deviceSearch').value = '';
  renderSheet();
  if (typeof sheet.showModal === 'function') sheet.showModal(); else sheet.setAttribute('open', '');
  const sel = sheet.querySelector('.dev-row[aria-selected="true"]');
  sel?.scrollIntoView?.({ block: 'center' });
}
function closeSheet() {
  if (typeof sheet.close === 'function') sheet.close(); else sheet.removeAttribute('open');
  $('deviceBtn').focus?.();
}
function pickDevice(id) {
  deviceSel.value = id;
  onDeviceChange();
  closeSheet();
  if (id === 'custom') $('cw').focus?.();
}
function renderSheet() {
  const q = $('deviceSearch').value.trim().toLowerCase();
  const seg = $('brandChips');
  seg.innerHTML = '';
  const brands = ['all', ...Object.keys(BRANDS).filter((k) => DEVICES.some((d) => d.brand === k))];
  for (const k of brands) {
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', String(k === sheetBrand));
    b.textContent = k === 'all' ? t('dev.all') : k === 'other' ? t('dev.other') : BRANDS[k].name.replace(/^Amazon /, '');
    b.onclick = () => { sheetBrand = k; renderSheet(); };
    seg.append(b);
  }
  const list = $('deviceList');
  list.innerHTML = '';
  let shown = 0;
  for (const [brand, info] of Object.entries(BRANDS)) {
    if (sheetBrand !== 'all' && brand !== sheetBrand) continue;
    const devs = DEVICES.filter((d) => d.brand === brand && (!q || `${info.name} ${d.name}`.toLowerCase().includes(q)));
    if (!devs.length) continue;
    const h = document.createElement('h4');
    h.textContent = brand === 'other' ? t('dev.other') : info.name;
    list.append(h);
    for (const d of devs) list.append(deviceRow(d.id, d.name, `${d.w}×${d.h}`, d.color));
    shown += devs.length;
  }
  if (sheetBrand === 'all' && (!q || t('dev.custom').toLowerCase().includes(q))) {
    const h = document.createElement('h4');
    h.textContent = t('set.custom');
    list.append(h, deviceRow('custom', t('dev.custom'), '', false));
    shown++;
  }
  if (!shown) { const p = document.createElement('p'); p.className = 'empty'; p.textContent = t('dev.none'); list.append(p); }
}
function deviceRow(id, name, meta, color) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'dev-row';
  b.setAttribute('role', 'option');
  b.setAttribute('aria-selected', String(deviceSel.value === id));
  const n = document.createElement('span');
  n.className = 'dv-name';
  n.textContent = name;
  if (color) { const c = document.createElement('i'); c.className = 'dv-color'; c.title = t('dev.colorScreen'); n.append(c); }
  const m = document.createElement('span');
  m.className = 'dv-meta';
  m.textContent = meta;
  b.append(n, m);
  b.onclick = () => pickDevice(id);
  return b;
}
$('deviceBtn').onclick = openSheet;
$('sheetClose').onclick = closeSheet;
$('deviceSearch').oninput = () => renderSheet();
$('deviceSearch').onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); sheet.querySelector('.dev-row')?.click(); } };
sheet.addEventListener('click', (e) => { if (e.target === sheet) closeSheet(); });

// ---------- tabs ----------
const VIEWS = ['convert', 'send', 'settings'];
function showView() {
  const name = VIEWS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'convert';
  for (const v of document.querySelectorAll('.view')) v.hidden = v.dataset.view !== name;
  for (const a of document.querySelectorAll('.tab')) {
    if (a.dataset.tab === name) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
  document.body.dataset.view = name;
  updateBars();
}
window.addEventListener('hashchange', () => { showView(); window.scrollTo?.(0, 0); });
window.addEventListener('scroll', () => document.querySelector('.appbar').classList.toggle('scrolled', window.scrollY > 4), { passive: true });

// ---------- send help ----------
function renderSendHelp() {
  const b = brandOf(device());
  const box = $('sendHelp');
  box.innerHTML = '';
  const h = document.createElement('h3');
  h.textContent = t('send.title', { brand: deviceSel.value === 'custom' ? t('dev.custom') : b.name });
  const ul = document.createElement('ul');
  for (const [kind, key, url] of b.send) {
    const li = document.createElement('li');
    const strong = document.createElement('strong');
    strong.textContent = t(`send.${kind}`);
    li.append(strong, t(key));
    if (url) {
      const a = document.createElement('a');
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener';
      a.textContent = ` ${new URL(url).hostname} ↗`;
      li.append(a);
    }
    ul.append(li);
  }
  const p = document.createElement('p');
  p.className = 'hint';
  const cmd = document.createElement('code');
  cmd.textContent = 'inkready ui --lan';
  const [before, after] = t('send.cliHint').split('{cmd}');
  p.append(before, cmd, after || '');
  box.append(h, ul, p);
}

// ---------- Wi-Fi inbox (local CLI only) ----------
async function detectInbox() {
  if (native || !/^(127\.0\.0\.1|localhost)$/.test(location.hostname)) return;
  try {
    const r = await fetch('/api/info', { cache: 'no-store' });
    const info = await r.json();
    if (info.app === 'inkready' && info.inbox) { inbox = info.inbox; renderInbox(); render(); }
  } catch { /* not served by the CLI */ }
}
function renderInbox() {
  const b = $('inboxBanner');
  b.hidden = !inbox;
  $('inboxAll').hidden = !inbox;
  if (!inbox) return;
  b.innerHTML = '';
  const code = document.createElement('code');
  code.textContent = inbox;
  b.append(`${t('send.wifi')}: `, code);
}
async function sendToInbox(item) {
  const r = await fetch(`/api/inbox?name=${encodeURIComponent(item.result.name)}`, {
    method: 'POST', headers: { 'X-InkReady': '1', 'Content-Type': 'application/octet-stream' }, body: item.result.bytes,
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  item.inboxed = true;
  renderItem(item);
}

// ---------- adding files ----------
const drop = $('drop');
const input = $('file');
drop.onclick = () => input.click();
drop.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } };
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
    addItem({ name: images.length === 1 ? images[0].name : t('st.images', { n: images.length }), size: images.reduce((s, i) => s + i.bytes.length, 0), type: 'image', images });
  }
}

function addItem(data) {
  const item = { id: nextId++, ...data, modes: modesFor(data.type, device()), status: '', result: null, title: '', author: '' };
  item.mode = item.modes[0]?.id;
  items.push(item);
  render();
  if (item.type === 'pdf') analyze(item);
}

async function analyze(item) {
  item.status = t('st.analyzing');
  render();
  try {
    const { analyzePdf } = await import('./core/browser/pdf.js');
    const a = await analyzePdf(item.bytes);
    const kind = [a.scanned ? t('st.scanned') : t('st.hasText'), a.landscape ? t('st.landscape') : ''].filter(Boolean).join(' · ');
    item.info = t('st.pdfInfo', { pages: a.pages, kind });
    if (a.scanned) item.mode = 'pdf-raster';
    item.status = '';
  } catch (e) {
    item.status = e.message;
    item.statusClass = 'err';
  }
  render();
}

// ---------- converting ----------
// Canvas helpers for AZW3: WebP/AVIF images become JPEG, and the cover gets a small thumbnail.
function azw3Hooks() {
  const load = (bytes, mime) => new Promise((ok, fail) => {
    const url = URL.createObjectURL(new Blob([bytes], { type: mime || 'image/*' }));
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); ok(img); };
    img.onerror = () => { URL.revokeObjectURL(url); fail(new Error('image')); };
    img.src = url;
  });
  const jpeg = async (img, maxW, maxH) => {
    const k = Math.min(1, maxW / img.naturalWidth, maxH / img.naturalHeight);
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * k));
    c.height = Math.max(1, Math.round(img.naturalHeight * k));
    const g = c.getContext('2d');
    g.fillStyle = '#fff';
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.85));
    return new Uint8Array(await blob.arrayBuffer());
  };
  return {
    imageToJpeg: async (bytes) => jpeg(await load(bytes), 2000, 2000),
    makeThumbnail: async (bytes, mime) => jpeg(await load(bytes, mime), 330, 470),
  };
}
async function convert(item) {
  if (item.busy || !item.mode) return;
  Object.assign(item, { busy: true, result: null, inboxed: false, statusClass: '', progress: 0, status: t('st.converting') });
  render();
  const s = settings();
  const onProgress = (p, msg) => { item.progress = p; item.status = msg; renderItem(item); };
  const base = safeFileName(item.title || baseName(item.name));
  const tag = s.device.brand === 'other' ? 'e-reader' : brandOf(s.device).name.split(' ').pop();
  const mode = item.mode;
  try {
    let result;
    if (mode === 'pass') {
      result = { name: item.name, bytes: item.bytes };
    } else if (mode.startsWith('pdf-')) {
      const pdf = await import('./core/browser/pdf.js');
      const r = { quality: s.quality, contrast: s.contrast, onProgress };
      if (mode === 'pdf-crop') result = { name: `${base} (cropped).pdf`, bytes: await pdf.cropPdf(item.bytes, { onProgress, uniform: s.uniform }) };
      if (mode === 'pdf-raster') result = { name: `${base} (${tag}).pdf`, bytes: await pdf.rasterPdf(item.bytes, s.device, { mode: 'fit', ...r }) };
      if (mode === 'pdf-columns') result = { name: `${base} (columns).pdf`, bytes: await pdf.rasterPdf(item.bytes, s.device, { mode: 'columns', ...r }) };
      if (mode.startsWith('pdf-text')) {
        const epub = await pdf.pdfToEpub(item.bytes, item.name, { lang: s.lang, title: item.title, author: item.author, onProgress });
        if (mode === 'pdf-text') result = { name: `${base}.epub`, bytes: epub };
        if (mode === 'pdf-text-kepub') result = await toKepubResult(base, epub);
        if (mode === 'pdf-text-azw3') result = await toAzw3Result(base, epub, [], azw3Hooks());
      }
    } else if (mode.startsWith('comic-')) {
      const comic = await import('./core/browser/comic.js');
      const images = item.images || comic.imagesFromArchive(item.bytes);
      const rtl = mode.endsWith('-rtl');
      const opts = { rtl, quality: s.quality, contrast: s.contrast, onProgress, title: item.title || baseName(item.name) };
      const name = item.images && item.images.length > 1 ? 'images' : base;
      result = mode.startsWith('comic-cbz')
        ? { name: `${name}.cbz`, bytes: await comic.comicToCbz(images, s.device, opts) }
        : { name: `${name} (${tag}).pdf`, bytes: await comic.comicToPdf(images, s.device, opts) };
    } else {
      result = await convertText(item.type, item.bytes, item.name, { lang: s.lang, device: s.device, title: item.title, author: item.author, azw3: azw3Hooks() }, mode);
    }
    item.result = result;
    item.notes = result.notes;
    item.status = t('st.ready', { size: fmtSize(result.bytes.length) });
    item.statusClass = 'ok';
    const b = brandOf(s.device);
    if (b.limitMB && result.bytes.length > b.limitMB * 1048576) {
      item.status += ` · ${t('st.overLimit', { limit: b.limitMB, method: b.limitMethod })}`;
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

// ---------- sharing ----------
const MIME = { epub: 'application/epub+zip', azw3: 'application/x-mobi8-ebook', pdf: 'application/pdf', cbz: 'application/vnd.comicbook+zip', txt: 'text/plain' };
const mimeOf = (name) => MIME[name.split('.').pop().toLowerCase()] || 'application/octet-stream';
const asFile = (r) => new File([r.bytes], r.name, { type: mimeOf(r.name) });
const canShare = (files) => { if (native) return true; try { return !!navigator.canShare?.({ files }); } catch { return false; } };

function toBase64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

// Native: write to the app cache and open the Android share sheet.
async function nativeShare(results) {
  const { Filesystem, Share } = await plugins();
  const uris = [];
  for (const r of results) {
    const w = await Filesystem.writeFile({ path: `share/${r.name}`, data: toBase64(r.bytes), directory: 'CACHE', recursive: true });
    uris.push(w.uri);
  }
  await Share.share({ title: results.length === 1 ? results[0].name : 'InkReady', files: uris, dialogTitle: t('act.share') });
}

// Native: save into Documents/InkReady; fall back to the share sheet.
async function nativeSave(r) {
  try {
    const { Filesystem } = await plugins();
    await Filesystem.writeFile({ path: `InkReady/${r.name}`, data: toBase64(r.bytes), directory: 'DOCUMENTS', recursive: true });
    toast(t('native.saved', { path: `Documents/InkReady/${r.name}` }));
  } catch (e) {
    console.error(e);
    toast(t('native.saveFailed'));
    await nativeShare([r]).catch(() => {});
  }
}

async function share(files, results) {
  try {
    if (native) await nativeShare(results);
    else await navigator.share({ files });
  } catch (e) {
    if (e.name !== 'AbortError' && !/cancel/i.test(e.message || '')) toast(t('st.shareNo'));
  }
}

let toastTimer;
function toast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 4000);
}

$('convertAll').onclick = async () => {
  for (const item of items) if (!item.result && item.mode) await convert(item);
};
$('shareAll').onclick = () => { const done = items.filter((i) => i.result); share(done.map((i) => asFile(i.result)), done.map((i) => i.result)); };
$('inboxAll').onclick = async () => {
  for (const it of items) if (it.result && !it.inboxed) await sendToInbox(it).catch((e) => { it.status = e.message; it.statusClass = 'err'; renderItem(it); });
};
$('zipAll').onclick = () => {
  const files = {};
  for (const it of items) if (it.result) files[uniqueName(files, it.result.name)] = it.result.bytes;
  const bytes = zipFiles(files);
  if (native) nativeSave({ name: 'inkready.zip', bytes });
  else download(new Blob([bytes], { type: 'application/zip' }), 'inkready.zip');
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

// ---------- rendering ----------
function button(label, onclick, disabled = false) {
  const b = document.createElement('button');
  b.textContent = label;
  b.disabled = disabled;
  b.onclick = onclick;
  return b;
}

function renderItem(item) {
  let el = document.querySelector(`[data-id="${item.id}"]`);
  if (!el) {
    el = document.createElement('div');
    el.className = 'item';
    el.dataset.id = item.id;
    $('list').append(el);
  }
  // Keep the metadata panel open across re-renders.
  const wasOpen = el.querySelector('details')?.open;
  el.innerHTML = '';
  const top = document.createElement('div');
  top.className = 'top';
  el.classList.toggle('done', !!item.result);
  const badge = document.createElement('span');
  badge.className = `badge t-${item.type}`;
  badge.textContent = item.type === 'image' ? 'IMG' : item.type.toUpperCase().slice(0, 5);
  const col = document.createElement('div');
  col.className = 'title-col';
  const nm = document.createElement('span');
  nm.className = 'name';
  nm.textContent = item.name;
  const meta = document.createElement('span');
  meta.className = 'meta';
  meta.textContent = [fmtSize(item.size), item.info].filter(Boolean).join(' · ');
  col.append(nm, meta);
  top.append(badge, col);
  const state = item.busy ? ['busy', t('state.working')] : item.result ? [item.statusClass === 'warn' ? 'warn' : 'ok', t('state.ready')]
    : item.statusClass === 'err' ? ['err', t('state.failed')] : null;
  if (state) { const c = document.createElement('span'); c.className = `state ${state[0]}`; c.textContent = state[1]; top.append(c); }
  el.append(top);

  const row = document.createElement('div');
  row.className = 'row';
  if (item.modes.length) {
    const sel = document.createElement('select');
    for (const m of item.modes) sel.add(new Option(m.label, m.id));
    sel.value = item.mode;
    sel.disabled = item.busy;
    sel.onchange = () => { item.mode = sel.value; item.result = null; item.status = ''; render(); };
    const go = button(item.busy ? t('act.working') : t('act.convert'), () => convert(item), item.busy);
    if (!item.result) go.className = 'primary';
    row.append(sel, go);
  }
  if (item.result && native) {
    const res = item.result;
    const save = button(t('act.saveFile'), () => nativeSave(res));
    save.className = 'primary';
    row.append(save, button(t('act.share'), () => share(null, [res])));
  } else if (item.result) {
    if (!item.url || item.urlFor !== item.result) {
      if (item.url) URL.revokeObjectURL(item.url);
      item.url = URL.createObjectURL(new Blob([item.result.bytes], { type: mimeOf(item.result.name) }));
      item.urlFor = item.result;
    }
    const a = document.createElement('a');
    a.className = 'download';
    a.href = item.url;
    a.download = item.result.name;
    a.textContent = t('act.download');
    row.append(a);
    const file = asFile(item.result);
    if (canShare([file])) row.append(button(t('act.share'), () => share([file], [item.result])));
  }
  if (item.result && inbox) {
    row.append(button(item.inboxed ? `✓ ${t('st.inboxSent')}` : t('act.inbox'), () => sendToInbox(item).catch((e) => { item.status = e.message; item.statusClass = 'err'; renderItem(item); }), item.inboxed));
  }
  const rm = button(t('act.remove'), () => { items.splice(items.indexOf(item), 1); if (item.url) URL.revokeObjectURL(item.url); el.remove(); render(); }, item.busy);
  rm.className = 'ghost remove';
  row.append(rm);
  el.append(row);

  // Title/author override for outputs that carry metadata.
  if (/epub|kepub|pdf-text|comic-cbz/.test(item.mode || '')) {
    const det = document.createElement('details');
    det.open = !!wasOpen;
    const sum = document.createElement('summary');
    sum.textContent = t('act.meta');
    det.append(sum);
    for (const [key, label] of [['title', 'meta.title'], ['author', 'meta.author']]) {
      const lab = document.createElement('label');
      lab.className = 'metaField';
      const inp = document.createElement('input');
      inp.value = item[key];
      inp.placeholder = t(label);
      inp.onchange = () => { item[key] = inp.value.trim(); item.result = null; item.status = ''; render(); };
      lab.append(`${t(label)} `, inp);
      det.append(lab);
    }
    el.append(det);
  }

  if (item.progress != null) { const p = document.createElement('progress'); p.max = 1; p.value = item.progress; el.append(p); }
  const note = noteFor(item.type, device());
  const status = item.status || (!item.modes.length ? note || t('note.unknown') : '');
  if (status) { const s = document.createElement('div'); s.className = `status ${item.statusClass || (!item.modes.length ? 'warn' : '')}`; s.textContent = status; el.append(s); }
  if (note && item.modes.length) { const s = document.createElement('div'); s.className = 'status warn'; s.textContent = note; el.append(s); }
  if (item.notes?.length) {
    const ul = document.createElement('ul');
    for (const n of item.notes) { const li = document.createElement('li'); li.textContent = n; ul.append(li); }
    el.append(ul);
  }
}

function updateBars() {
  const onConvert = (document.body.dataset.view || 'convert') === 'convert';
  $('actions').hidden = items.length === 0 || !onConvert;
  document.body.classList.toggle('has-actions', !$('actions').hidden);
}

function render() {
  const ids = new Set(items.map((i) => String(i.id)));
  for (const el of [...$('list').children]) if (!ids.has(el.dataset.id)) el.remove();
  items.forEach(renderItem);
  const done = items.filter((i) => i.result);
  updateBars();
  $('drop').classList.toggle('compact', items.length > 0);
  document.body.classList.toggle('has-items', items.length > 0);
  const pending = items.some((i) => !i.result && i.mode);
  $('convertAll').disabled = !items.some((i) => !i.result && i.mode && !i.busy);
  $('actions').classList.toggle('all-done', !pending && done.length > 0);
  $('sendDot').hidden = !done.length;
  $('nextCard').hidden = !done.length;
  if (done.length) $('nextText').textContent = t('next.done', { n: done.length, brand: deviceSel.value === 'custom' ? t('dev.custom') : brandOf(device()).name });
  $('zipAll').disabled = !done.length;
  $('shareAll').hidden = !(done.length > 1 && canShare(done.map((i) => asFile(i.result))));
  $('inboxAll').hidden = !inbox || !done.length;
  $('listHead').hidden = !items.length;
  $('listCount').textContent = done.length ? t('list.ready', { done: done.length, n: items.length }) : t('list.count', { n: items.length });
}

// ---------- files handed over by the OS (share sheet, "open with") ----------
async function takeSharedFiles() {
  if (!new URLSearchParams(location.search).has('shared') || !('caches' in window)) return;
  const cache = await caches.open('inkready-shared');
  const files = [];
  for (const req of await cache.keys()) {
    const res = await cache.match(req);
    const name = decodeURIComponent(res.headers.get('x-name') || 'file');
    files.push(new File([await res.blob()], name, { type: res.headers.get('content-type') || '' }));
    await cache.delete(req);
  }
  history.replaceState(null, '', location.pathname);
  if (files.length) addFiles(files);
}
// ---------- sample book ("Try a sample", or ?sample in the address) ----------
async function addSample() {
  const res = await fetch('samples/inkready-sample.epub');
  if (!res.ok) throw new Error(String(res.status));
  addFiles([new File([await res.blob()], 'inkready-sample.epub', { type: 'application/epub+zip' })]);
}
$('sampleBtn').onclick = () => addSample().catch(() => toast(t('sample.failed')));
if (new URLSearchParams(location.search).has('sample')) {
  history.replaceState(null, '', location.pathname);
  addSample().catch(() => toast(t('sample.failed')));
}

if ('launchQueue' in window) {
  window.launchQueue.setConsumer(async (params) => {
    const files = await Promise.all((params.files || []).map((h) => h.getFile()));
    if (files.length) addFiles(files);
  });
}

// ---------- e-ink mode ----------
const einkBtn = $('einkBtn');
function setEink(on, save) {
  document.documentElement.classList.toggle('eink', on);
  einkBtn.setAttribute('aria-pressed', String(on));
  $('einkSwitch').checked = on;
  if (save) localStorage.setItem('eink', on ? '1' : '0');
}
einkBtn.onclick = () => setEink(!document.documentElement.classList.contains('eink'), true);
$('einkSwitch').onchange = () => setEink($('einkSwitch').checked, true);
setEink(document.documentElement.classList.contains('eink'), false);

// ---------- installable app (PWA) ----------
let installEvent = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installEvent = e;
  $('installBtn').hidden = false;
});
$('installBtn').onclick = async () => {
  if (!installEvent) return;
  installEvent.prompt();
  await installEvent.userChoice.catch(() => {});
  installEvent = null;
  $('installBtn').hidden = true;
};
window.addEventListener('appinstalled', () => { $('installBtn').hidden = true; toast(t('pwa.installed')); });

const standalone = native || window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone;
const ios = /iPad|iPhone|iPod/.test(navigator.userAgent || '') || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
if (ios && !standalone && !localStorage.getItem('iosHint')) $('iosBanner').hidden = false;
$('iosClose').onclick = () => { $('iosBanner').hidden = true; localStorage.setItem('iosHint', '1'); };

const onlineState = () => { $('offlineBanner').hidden = navigator.onLine !== false; };
window.addEventListener('online', onlineState);
window.addEventListener('offline', onlineState);
onlineState();

async function registerSW() {
  if (native || !('serviceWorker' in navigator) || location.protocol !== 'https:') return;
  const reg = await navigator.serviceWorker.register('sw.js');
  const offer = (w) => {
    if (!w || !navigator.serviceWorker.controller) return; // first install: nothing to update
    $('updateBanner').hidden = false;
    $('updateBtn').onclick = () => w.postMessage('skip-waiting');
  };
  offer(reg.waiting);
  reg.addEventListener('updatefound', () => {
    const w = reg.installing;
    w?.addEventListener('statechange', () => { if (w.state === 'installed') offer(w); });
  });
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!reloading) { reloading = true; location.reload(); } });
  setInterval(() => reg.update().catch(() => {}), 60 * 60 * 1000);
}

restore();
applyI18n();
showView();
detectInbox();
takeSharedFiles();
registerSW().catch(() => {});
