// Loads the web UI in jsdom, adds files, converts them and checks the page.
import { JSDOM } from 'jsdom';
import { readFileSync } from 'node:fs';
import './browser-shim.mjs';

const html = readFileSync(new URL('../web/index.html', import.meta.url), 'utf8').replace(/<script[\s\S]*?<\/script>/g, '');
const dom = new JSDOM(html, { url: 'https://example.test/inkready/', pretendToBeVisual: true });
const { window } = dom;
for (const k of ['window', 'document', 'localStorage', 'HTMLElement', 'Option', 'File', 'Blob', 'location', 'history', 'alert', 'DOMParser', 'XMLSerializer']) {
  try { Object.defineProperty(globalThis, k, { value: window[k], configurable: true, writable: true }); } catch {}
}
Object.defineProperty(globalThis, 'navigator', { value: { language: 'tr-TR', canShare: ({ files }) => files.every((f) => /pdf|epub/.test(f.type)), share: async () => {} }, configurable: true });
window.URL.createObjectURL = () => 'blob:x';
window.URL.revokeObjectURL = () => {};
globalThis.URL.createObjectURL = () => 'blob:x';
globalThis.URL.revokeObjectURL = () => {};
globalThis.fetch = async () => { throw new Error('offline'); };

await import('../web/app.js');
const $ = (s) => document.querySelector(s);
const fail = (m) => { console.log('✗', m); process.exitCode = 1; };

if ($('h1').textContent !== 'InkReady') fail('title');
if (!/Your e-reader/.test($('.device-label').textContent)) fail('English should be the default: ' + $('.device-label').textContent);
if (!/Books become (KEPUB|EPUB|AZW3)/.test($('#deviceInfo').textContent)) fail('device summary: ' + $('#deviceInfo').textContent);
if (!/Version 0\./.test($('#version').textContent)) fail('version in footer');
// Tabs: convert is the start view; #send shows the send panel.
if ($('#view-convert').hidden || !$('#view-send').hidden) fail('start view');
if ($('.tab[aria-current="page"]')?.dataset.tab !== 'convert') fail('active tab');
window.location.hash = '#send';
window.dispatchEvent(new window.HashChangeEvent('hashchange'));
if (!$('#view-convert').hidden || $('#view-send').hidden) fail('send tab');
window.location.hash = '#convert';
window.dispatchEvent(new window.HashChangeEvent('hashchange'));
// Device sheet: search narrows the list, a tap picks the device.
$('#deviceBtn').click();
if (!$('#deviceSheet').hasAttribute('open')) fail('device sheet open');
$('#deviceSearch').value = 'colorsoft';
$('#deviceSearch').dispatchEvent(new window.Event('input'));
const found = [...document.querySelectorAll('#deviceList .dev-row')].map((b) => b.querySelector('.dv-name').textContent);
console.log('search colorsoft:', found.join(' | '));
if (!found.length || !found.every((n) => /Colorsoft/i.test(n))) fail('device search');
document.querySelector('#deviceList .dev-row').click();
if ($('#deviceSheet').hasAttribute('open') || !/Colorsoft/.test($('#deviceName').textContent)) fail('device pick: ' + $('#deviceName').textContent);
// Switch to Turkish for the rest of the run.
$('#uiLang').value = 'tr';
$('#uiLang').dispatchEvent(new window.Event('change'));
if (!/E-okuyucun/.test($('.device-label').textContent)) fail('Turkish switch: ' + $('.device-label').textContent);
const groups = [...document.querySelectorAll('#device optgroup')].map((g) => g.label);
console.log('device groups:', groups.join(' | '));
if (groups.length < 7) fail('device groups');

// Pick a Kobo and add files through the hidden input.
const sel = $('#device');
sel.value = 'kobo-libra';
sel.dispatchEvent(new window.Event('change'));
if (!/Kobo/.test($('#sendHelp h3').textContent)) fail('send help not updated');
if (!/KEPUB/.test($('#deviceInfo').textContent)) fail('device summary not updated for Kobo');
const fx = (n) => new window.File([readFileSync(new URL(`./fixtures/${n}`, import.meta.url))], n);
const input = $('#file');
Object.defineProperty(input, 'files', { value: [fx('turkce-1254.txt'), fx('bozuk.epub'), fx('belge.odt'), new window.File([new Uint8Array(70)], 'kitap.mobi')], configurable: true });
input.dispatchEvent(new window.Event('change'));
await new Promise((r) => setTimeout(r, 300));
const rows = [...document.querySelectorAll('.item')];
console.log('items:', rows.map((r) => `${r.querySelector('.name').textContent} → ${r.querySelector('select')?.selectedOptions[0]?.textContent || '-'}`).join(' | '));
if (rows.length !== 4) fail('items count');
$('#convertAll').click();
await new Promise((r) => setTimeout(r, 1500));
const after = [...document.querySelectorAll('.item')].map((r) => `${r.querySelector('.name').textContent}: ${[...r.querySelectorAll('.status')].map((s) => s.textContent).join(' / ')} ${r.querySelector('a.download')?.download || ''} ${[...r.querySelectorAll('button')].map((b) => b.textContent).join('/')}`);
console.log(after.join('\n'));
if (!after[0].includes('.kepub.epub') || !after[1].includes('.kepub.epub')) fail('kepub outputs');
if (!/Paylaş/.test(after[0])) fail('share button');
if (!/MOBI/.test(after[3])) fail('mobi note');
if (!/4 dosyadan 4 tanesi hazır/.test($('#listCount').textContent)) fail('list count: ' + $('#listCount').textContent);
if (!document.querySelector('.item.done .badge')) fail('badge / done state');
if ($('#nextCard').hidden || $('#sendDot').hidden) fail('next step card / send dot');
if (!$('#drop').classList.contains('compact')) fail('compact drop zone');
// E-ink toggle.
$('#einkBtn').click();
if (!document.documentElement.classList.contains('eink') || localStorage.getItem('eink') !== '1') fail('e-ink toggle');

// A Kindle Colorsoft gets AZW3 for an EPUB (Kindles ignore EPUB copied over USB).
document.querySelectorAll('.item button').forEach((b) => { if (/Kaldır|Remove/.test(b.textContent)) b.click(); });
sel.value = 'kcs';
sel.dispatchEvent(new window.Event('change'));
if (!/AZW3/.test($('#deviceInfo').textContent)) fail('device summary not updated for Kindle: ' + $('#deviceInfo').textContent);
Object.defineProperty(input, 'files', { value: [fx('bozuk.epub')], configurable: true });
input.dispatchEvent(new window.Event('change'));
await new Promise((r) => setTimeout(r, 300));
const kRow = [...document.querySelectorAll('.item')].pop();
const kOpts = [...kRow.querySelectorAll('select option')].map((o) => o.textContent);
console.log('kindle epub modes:', kOpts.join(' | '));
if (!/AZW3/.test(kRow.querySelector('select').selectedOptions[0].textContent) || !kOpts.some((o) => /Send to Kindle/.test(o))) fail('kindle modes');
if (!/USB/.test(kRow.textContent)) fail('kindle EPUB note');
$('#convertAll').click();
await new Promise((r) => setTimeout(r, 1500));
const kDone = [...document.querySelectorAll('.item')].pop();
if (!/\.azw3$/.test(kDone.querySelector('a.download')?.download || '')) fail('azw3 output: ' + kDone.textContent);

// Switch UI language.
$('#uiLang').value = 'en';
$('#uiLang').dispatchEvent(new window.Event('change'));
if (!/Your e-reader/.test($('.device-label').textContent)) fail('English switch');
console.log(process.exitCode ? 'FAILED' : 'UI smoke test passed');
