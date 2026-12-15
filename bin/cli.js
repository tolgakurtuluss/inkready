#!/usr/bin/env node
// InkReady command line: converts text-based books directly, opens the web UI
// locally, runs a Wi-Fi inbox for e-reader browsers and emails books.
import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync, readdirSync, createReadStream, copyFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join, basename, extname, resolve, normalize, sep, dirname } from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { networkInterfaces, homedir } from 'node:os';
import { randomBytes } from 'node:crypto';
import { convertText, detectType, noteFor, modesFor } from '../web/core/convert.js';
import { DEVICES, BRANDS, findDevice } from '../web/core/devices.js';
import { setLang, getLang } from '../web/core/i18n.js';

const WEB = fileURLToPath(new URL('../web/', import.meta.url));
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url)));
const BIN = 'inkready';

// ---------- messages ----------
const MSG = {
  en: {
    help: `InkReady ${pkg.version}: get any book ready for your e-reader

Usage:
  ${BIN} <file...> [options]         Convert books (EPUB, TXT, MD, HTML, DOCX, ODT, FB2)
  ${BIN} ui [--lan]                  Open the web app locally (PDF, comics, everything)
  ${BIN} inbox [file...]             Wi-Fi inbox: open the printed address on your e-reader
  ${BIN} send --to <target> <file...> Email books (Send to Kindle, Send-to-PocketBook…)
  ${BIN} devices                     List e-reader profiles
  ${BIN} config                      Show the email settings file

Options:
  -d, --device <id|brand>   E-reader (default: kpw5). Kobo devices get KEPUB.
  -o, --out <folder>        Output folder (default: ./inkready-out)
  --lang <code>             Book language (default: en)
  --title <text>            Book title (single file)
  --author <text>           Author
  --send <target>           Email the results right after converting
  --lan                     With "ui": also start the Wi-Fi inbox on your network
  --port <n>                UI port (default: 8787); inbox uses the next port
  --dry-run                 With "send": show what would be sent, send nothing
  --ui-lang <en|tr>         Language of these messages
  -h, --help                This help`,
    notFound: 'file not found',
    useUi: 'use the web app for this: {bin} ui',
    ready: '{n} file(s) ready in {dir}',
    needUi: '{n} file(s) need the web app: {bin} ui',
    uiReady: 'Web app ready: {url}',
    stop: 'Press Ctrl+C to stop.',
    openManually: 'Open the address above in your browser.',
    portBusy: 'Port {port} is in use. Pick another with --port.',
    inboxReady: 'Wi-Fi inbox: open this on your e-reader (same Wi-Fi):',
    inboxDir: 'Serving books from {dir}',
    inboxNoIp: 'No Wi-Fi address found. Is this device on Wi-Fi?',
    inboxKindle: "Kindle: convert to AZW3 first. The Kindle browser only downloads .azw/.mobi/.txt, so the inbox offers AZW3 books to it as .azw.",
    inboxGot: 'Received {name}',
    added: 'Added {name}',
    devices: 'E-reader profiles (use the id with --device):',
    cfgPath: 'Email settings file: {path}',
    cfgMissing: 'It does not exist yet. Create it like this:',
    cfgPass: 'Put the SMTP password in the INKREADY_SMTP_PASS environment variable (for Gmail, an app password).',
    sendNoCfg: 'No email settings yet. Run: {bin} config',
    sendNoTo: 'Say where to send: --to kindle, --to pocketbook or --to an@address',
    sendBadTo: 'No address saved for "{to}". Add it under "to" in the settings file or pass an email address.',
    sendNoPass: 'No SMTP password. Set INKREADY_SMTP_PASS.',
    sendBatch: 'Email {i}/{n} to {to}: {files}',
    sendDry: '(dry run, nothing sent)',
    sendOk: 'Sent.',
    sendTooBig: '{name} is {mb} MB, over the {limit} MB email limit; copy it over USB instead.',
    sendKindle: 'Kindle: your sending address must be on the approved list in your Amazon account. Mailed books show under Library → Documents.',
    sendNoAzw3: '{name}: Send to Kindle does not take AZW3/MOBI; copy it over USB, or convert again with --to kindle to get an EPUB.',
    badDevice: 'Unknown device "{q}". See: {bin} devices',
    device: 'Device: {name}',
  },
  tr: {
    help: `InkReady ${pkg.version}: her kitabı e-okuyucuna hazırlar

Kullanım:
  ${BIN} <dosya...> [seçenekler]       Kitapları çevirir (EPUB, TXT, MD, HTML, DOCX, ODT, FB2)
  ${BIN} ui [--lan]                    Web uygulamasını yerelde açar (PDF, çizgi roman, hepsi)
  ${BIN} inbox [dosya...]              Wi-Fi kutusu: yazılan adresi e-okuyucunda aç
  ${BIN} send --to <hedef> <dosya...>  Kitapları e-postayla gönderir (Send to Kindle, PocketBook…)
  ${BIN} devices                       E-okuyucu profillerini listeler
  ${BIN} config                        E-posta ayar dosyasını gösterir

Seçenekler:
  -d, --device <kimlik|marka>  E-okuyucu (varsayılan: kpw5). Kobo cihazlara KEPUB yapılır.
  -o, --out <klasör>           Çıktı klasörü (varsayılan: ./inkready-out)
  --lang <kod>                 Kitap dili (varsayılan: tr)
  --title <metin>              Kitap adı (tek dosyada)
  --author <metin>             Yazar
  --send <hedef>               Çevirdikten hemen sonra e-postayla gönder
  --lan                        "ui" ile birlikte Wi-Fi kutusunu da ağda açar
  --port <sayı>                Arayüz portu (varsayılan: 8787); kutu bir sonrakini kullanır
  --dry-run                    "send" ile: neyin gideceğini gösterir, göndermez
  --ui-lang <en|tr>            Bu mesajların dili
  -h, --help                   Bu yardım`,
    notFound: 'dosya bulunamadı',
    useUi: 'bunun için web uygulamasını kullan: {bin} ui',
    ready: '{n} dosya hazır: {dir}',
    needUi: '{n} dosya web uygulaması istiyor: {bin} ui',
    uiReady: 'Web uygulaması hazır: {url}',
    stop: 'Durdurmak için Ctrl+C.',
    openManually: 'Yukarıdaki adresi tarayıcında aç.',
    portBusy: 'Port {port} kullanımda. --port ile başka bir port seç.',
    inboxReady: 'Wi-Fi kutusu: bunu e-okuyucunda aç (aynı Wi-Fi):',
    inboxDir: 'Kitaplar şu klasörden sunuluyor: {dir}',
    inboxNoIp: 'Wi-Fi adresi bulunamadı. Bu cihaz Wi-Fi\'a bağlı mı?',
    inboxKindle: "Kindle: önce AZW3'e çevir. Kindle tarayıcısı yalnızca .azw/.mobi/.txt indirdiği için kutu AZW3 kitapları ona .azw adıyla verir.",
    inboxGot: 'Geldi: {name}',
    added: 'Eklendi: {name}',
    devices: 'E-okuyucu profilleri (--device ile kimliği kullan):',
    cfgPath: 'E-posta ayar dosyası: {path}',
    cfgMissing: 'Henüz yok. Şöyle oluştur:',
    cfgPass: 'SMTP parolasını INKREADY_SMTP_PASS ortam değişkenine koy (Gmail için uygulama şifresi).',
    sendNoCfg: 'Henüz e-posta ayarı yok. Çalıştır: {bin} config',
    sendNoTo: 'Nereye gideceğini söyle: --to kindle, --to pocketbook ya da --to bir@adres',
    sendBadTo: '"{to}" için kayıtlı adres yok. Ayar dosyasında "to" altına ekle ya da bir e-posta adresi ver.',
    sendNoPass: 'SMTP parolası yok. INKREADY_SMTP_PASS değişkenini ayarla.',
    sendBatch: 'E-posta {i}/{n} → {to}: {files}',
    sendDry: '(deneme, hiçbir şey gönderilmedi)',
    sendOk: 'Gönderildi.',
    sendTooBig: '{name} {mb} MB, {limit} MB e-posta sınırının üstünde; USB ile kopyala.',
    sendKindle: 'Kindle: gönderen adresin Amazon hesabındaki onaylı listede olmalı. Gönderilen kitaplar Kitaplık → Belgeler altında görünür.',
    sendNoAzw3: "{name}: Send to Kindle AZW3/MOBI kabul etmiyor; USB ile kopyala ya da EPUB almak için --to kindle ile yeniden dönüştür.",
    badDevice: 'Bilinmeyen cihaz "{q}". Bak: {bin} devices',
    device: 'Cihaz: {name}',
  },
};
const say = (key, params = {}) => (MSG[getLang()][key] || MSG.en[key]).replace(/\{(\w+)\}/g, (m, k) => params[k] ?? (k === 'bin' ? BIN : m));

// ---------- args ----------
function parseArgs(argv) {
  const o = { files: [], out: 'inkready-out', port: 8787 };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => argv[++i];
    if (['-h', '--help', '--yardim'].includes(a)) o.help = true;
    else if (['-o', '--out', '--cikti'].includes(a)) o.out = next();
    else if (['-d', '--device', '--cihaz'].includes(a)) o.device = next();
    else if (['--lang', '--dil'].includes(a)) o.lang = next();
    else if (['--title', '--baslik'].includes(a)) o.title = next();
    else if (['--author', '--yazar'].includes(a)) o.author = next();
    else if (a === '--port') o.port = Number(next());
    else if (['--lan', '--ag', '--wifi'].includes(a)) o.lan = true;
    else if (['--to', '--send', '--gonder'].includes(a)) o.to = next();
    else if (a === '--dry-run') o.dry = true;
    else if (a === '--ui-lang') o.uiLang = next();
    else if (['-v', '--version'].includes(a)) o.version = true;
    else o.files.push(a);
  }
  return o;
}

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.json': 'application/json',
  '.epub': 'application/epub+zip', '.pdf': 'application/pdf', '.cbz': 'application/vnd.comicbook+zip', '.cbr': 'application/vnd.comicbook-rar',
  '.mobi': 'application/x-mobipocket-ebook', '.azw3': 'application/x-mobi8-ebook', '.azw': 'application/vnd.amazon.ebook', '.txt': 'text/plain; charset=utf-8',
  '.fb2': 'application/x-fictionbook+xml', '.djvu': 'image/vnd.djvu', '.rtf': 'application/rtf', '.png': 'image/png',
};
const BOOK_EXT = new Set(['.epub', '.pdf', '.cbz', '.cbr', '.mobi', '.azw3', '.azw', '.txt', '.fb2', '.djvu', '.rtf', '.prc']);

function openUrl(url) {
  const cmds = [['termux-open-url', [url]], ['xdg-open', [url]], ['open', [url]], ['cmd', ['/c', 'start', '', url]]];
  for (const [cmd, args] of cmds) {
    const which = spawnSync(process.platform === 'win32' ? 'where' : 'which', [cmd], { stdio: 'ignore' });
    if (which.status === 0) {
      spawn(cmd, args, { stdio: 'ignore', detached: true }).unref();
      return true;
    }
  }
  return false;
}

function lanAddress() {
  const all = Object.values(networkInterfaces()).flat().filter((n) => n && n.family === 'IPv4' && !n.internal);
  const score = (a) => (a.startsWith('192.168.') ? 0 : a.startsWith('10.') ? 1 : a.startsWith('172.') ? 2 : 3);
  return all.map((n) => n.address).sort((a, b) => score(a) - score(b))[0] || null;
}

function safeName(name) {
  const s = basename(String(name)).replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_').trim().slice(0, 180);
  return s && !s.startsWith('.') ? s : `book-${Date.now()}`;
}

function contentDisposition(name) {
  const ascii = name.normalize('NFKD').replace(/[^\x20-\x7e]/g, '').replace(/["\\]/g, '_') || 'book';
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// ---------- Wi-Fi inbox ----------
// A tiny, e-ink friendly page served on the LAN. A random path token keeps
// other people on the same network from guessing it.
function startInbox(dir, port) {
  mkdirSync(dir, { recursive: true });
  const token = randomBytes(4).toString('hex').slice(0, 6);
  const books = () => readdirSync(dir).filter((f) => BOOK_EXT.has(extname(f).toLowerCase()) || f.toLowerCase().endsWith('.kepub.epub'))
    .map((f) => ({ f, st: statSync(join(dir, f)) })).filter((x) => x.st.isFile()).sort((a, b) => b.st.mtimeMs - a.st.mtimeMs);
  const server = createServer((req, res) => {
    let path;
    try { path = decodeURIComponent((req.url || '/').split(/[?#]/)[0]); } catch { path = '/'; }
    const prefix = `/${token}/`;
    if (req.method !== 'GET' || !(path === prefix.slice(0, -1) || path.startsWith(prefix))) { res.writeHead(404); res.end(); return; }
    const rest = path.slice(prefix.length);
    if (rest === '' || path === prefix.slice(0, -1)) {
      // The Kindle browser only downloads .azw/.prc/.mobi/.txt, so an AZW3 is offered under a .azw name
      // (Kindles read the KF8 content inside whatever the extension) and other formats are left out.
      const kindle = /Kindle/i.test(req.headers['user-agent'] || '');
      const list = books().filter(({ f }) => !kindle || /\.(azw3|azw|prc|mobi|txt)$/i.test(f))
        .map((b) => ({ ...b, href: kindle && /\.azw3$/i.test(b.f) ? `${prefix}k/${encodeURIComponent(b.f.replace(/\.azw3$/i, '.azw'))}` : `${prefix}f/${encodeURIComponent(b.f)}` }));
      const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>InkReady</title>
<style>body{font:20px/1.5 sans-serif;margin:16px;color:#000;background:#fff}a{display:block;padding:14px 8px;border-bottom:2px solid #000;color:#000;text-decoration:none}small{color:#333;font-size:15px}</style></head>
<body><h1>${getLang() === 'tr' ? 'InkReady kutusu' : 'InkReady inbox'}</h1><p>${getLang() === 'tr' ? 'İndirmek için kitaba dokun.' : 'Tap a book to download it.'}</p>
${list.length ? list.map(({ f, st, href }) => `<a href="${href}">${esc(f)}<br><small>${st.size > 1048576 ? (st.size / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(st.size / 1024)) + " KB"}</small></a>`).join('') : `<p>${getLang() === 'tr' ? 'Henüz kitap yok.' : 'No books yet.'}</p>`}
<p><a href="${prefix}">↻</a></p></body></html>`;
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(html);
      return;
    }
    if (rest.startsWith('f/') || rest.startsWith('k/')) {
      const asAzw = rest.startsWith('k/');
      const name = asAzw ? rest.slice(2).replace(/\.azw$/i, '.azw3') : rest.slice(2);
      const file = join(dir, name);
      if (name !== basename(name) || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404); res.end(); return; }
      const ext = name.toLowerCase().endsWith('.kepub.epub') ? '.epub' : extname(name).toLowerCase();
      const sent = asAzw ? name.replace(/\.azw3$/i, '.azw') : name;
      res.writeHead(200, { 'Content-Type': MIME[asAzw ? '.azw' : ext] || 'application/octet-stream', 'Content-Length': statSync(file).size, 'Content-Disposition': contentDisposition(sent) });
      createReadStream(file).pipe(res);
      return;
    }
    res.writeHead(404); res.end();
  });
  return new Promise((ok) => {
    server.on('error', (e) => { console.error(e.code === 'EADDRINUSE' ? say('portBusy', { port }) : e.message); process.exit(1); });
    server.listen(port, '0.0.0.0', async () => {
      const ip = lanAddress();
      if (!ip) console.log(say('inboxNoIp'));
      const url = `http://${ip || '127.0.0.1'}:${port}/${token}/`;
      console.log(`\n${say('inboxReady')}\n  ${url}`);
      try {
        const qr = (await import('qrcode-terminal')).default;
        qr.generate(url, { small: true }, (s) => console.log(s));
      } catch { /* QR is optional */ }
      console.log(say('inboxDir', { dir: resolve(dir) }));
      console.log(say('inboxKindle'));
      ok({ url, server });
    });
  });
}

// ---------- local web app ----------
async function serveUi(o) {
  const dir = resolve(o.out);
  const inbox = o.lan ? await startInbox(dir, o.port + 1) : null;
  const allowedHosts = new Set([`127.0.0.1:${o.port}`, `localhost:${o.port}`]);
  const server = createServer((req, res) => {
    // Only answer requests addressed to this machine (guards against DNS rebinding).
    if (!allowedHosts.has(req.headers.host || '')) { res.writeHead(403); res.end(); return; }
    let path;
    try { path = decodeURIComponent((req.url || '/').split(/[?#]/)[0]); } catch { path = '/'; }

    if (path === '/api/info') {
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ app: 'inkready', version: pkg.version, inbox: inbox?.url || null, dir }));
      return;
    }
    if (path === '/api/inbox' && req.method === 'POST') {
      // A custom header forces a CORS preflight, which we never approve, so other sites cannot post here.
      const origin = req.headers.origin;
      if (req.headers['x-inkready'] !== '1' || (origin && !allowedHosts.has(origin.replace(/^https?:\/\//, '')))) { res.writeHead(403); res.end(); return; }
      const name = safeName(new URL(req.url, 'http://x').searchParams.get('name') || '');
      const chunks = [];
      let size = 0;
      req.on('data', (c) => { size += c.length; if (size > 600 * 1048576) req.destroy(); else chunks.push(c); });
      req.on('end', () => {
        mkdirSync(dir, { recursive: true });
        writeFileSync(join(dir, name), Buffer.concat(chunks));
        console.log(say('inboxGot', { name }));
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, name }));
      });
      return;
    }
    if (req.method !== 'GET') { res.writeHead(405); res.end(); return; }
    if (path.endsWith('/')) path += 'index.html';
    const file = normalize(join(WEB, path));
    if (!file.startsWith(normalize(WEB)) || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': MIME[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    createReadStream(file).pipe(res);
  });
  server.on('error', (e) => { console.error(e.code === 'EADDRINUSE' ? say('portBusy', { port: o.port }) : e.message); process.exit(1); });
  server.listen(o.port, '127.0.0.1', () => {
    const url = `http://127.0.0.1:${o.port}/`;
    console.log(`\n${say('uiReady', { url })}`);
    console.log(say('stop'));
    if (!openUrl(url)) console.log(say('openManually'));
  });
}

// ---------- convert ----------
function resolveDevice(o) {
  if (!o.device) return findDevice();
  const d = findDevice(o.device);
  if (!d) { console.error(say('badDevice', { q: o.device })); process.exit(1); }
  return d;
}

async function convertFiles(o) {
  const device = resolveDevice(o);
  console.log(say('device', { name: device.name }));
  mkdirSync(o.out, { recursive: true });
  const made = [];
  let needUi = 0;
  for (const f of o.files) {
    const name = basename(f);
    if (!existsSync(f)) { console.log(`✗ ${name}: ${say('notFound')}`); continue; }
    const bytes = new Uint8Array(readFileSync(f));
    const type = detectType(name, bytes);
    try {
      const modes = modesFor(type, device).map((x) => x.id);
      // Send to Kindle takes EPUB, not AZW3, so mail to a Kindle gets the EPUB mode.
      const mode = o.emailKindle ? (modes.find((x) => !x.includes('azw3')) || modes[0]) : modes[0];
      const r = mode && !/^(pdf|comic)-/.test(mode)
        ? await convertText(type, bytes, name, { lang: o.lang || (getLang() === 'tr' ? 'tr' : 'en'), device, title: o.files.length === 1 ? o.title : undefined, author: o.author }, mode)
        : null;
      if (!r) {
        if (['pdf', 'comic', 'zip', 'image'].includes(type)) { needUi++; console.log(`→ ${name}: ${say('useUi')}`); }
        else console.log(`✗ ${name}: ${noteFor(type, device) || type}`);
        continue;
      }
      const dest = join(o.out, r.name);
      writeFileSync(dest, r.bytes);
      made.push(dest);
      console.log(`✓ ${name} → ${dest} (${Math.max(1, Math.round(r.bytes.length / 1024))} KB)`);
      for (const n of r.notes || []) console.log(`    · ${n}`);
    } catch (e) {
      console.log(`✗ ${name}: ${e.message}`);
    }
  }
  console.log(`\n${say('ready', { n: made.length, dir: resolve(o.out) + sep })}`);
  if (needUi) console.log(say('needUi', { n: needUi }));
  return made;
}

// ---------- email ----------
const CONFIG = join(process.env.XDG_CONFIG_HOME || join(homedir(), '.config'), 'inkready', 'config.json');
const EXAMPLE = {
  smtp: { host: 'smtp.gmail.com', port: 465, secure: true, user: 'you@gmail.com' },
  from: 'you@gmail.com',
  to: { kindle: 'yourname@kindle.com', pocketbook: 'yourname@pbsync.com' },
};
const LIMITS = { kindle: { mb: 50, files: 25 } };

function showConfig() {
  console.log(say('cfgPath', { path: CONFIG }));
  if (!existsSync(CONFIG)) {
    console.log(say('cfgMissing'));
    console.log(`  mkdir -p ${dirname(CONFIG)}`);
    console.log(`  cat > ${CONFIG} <<'EOF'\n${JSON.stringify(EXAMPLE, null, 2)}\nEOF`);
  } else {
    const c = JSON.parse(readFileSync(CONFIG, 'utf8'));
    if (c.smtp) delete c.smtp.pass;
    console.log(JSON.stringify(c, null, 2));
  }
  console.log(say('cfgPass'));
}

async function sendFiles(o, files) {
  if (!o.to) { console.error(say('sendNoTo')); process.exit(1); }
  if (!existsSync(CONFIG)) { console.error(say('sendNoCfg')); process.exit(1); }
  const cfg = JSON.parse(readFileSync(CONFIG, 'utf8'));
  const key = o.to.toLowerCase();
  const to = o.to.includes('@') ? o.to : cfg.to?.[key];
  if (!to) { console.error(say('sendBadTo', { to: o.to })); process.exit(1); }
  const kind = /@(free\.)?kindle\.com$/i.test(to) ? 'kindle' : key;
  const limit = LIMITS[kind] || { mb: cfg.maxMB || 25, files: 20 };
  let list = files.filter((f) => existsSync(f)).map((f) => ({ f, size: statSync(f).size }));
  if (kind === 'kindle') {
    const kf8 = (x) => /\.(azw3|azw|mobi|prc)$/i.test(x.f);
    for (const x of list.filter(kf8)) console.log(`✗ ${say('sendNoAzw3', { name: basename(x.f) })}`);
    list = list.filter((x) => !kf8(x));
  }

  // Pack files into emails under the size/count limits.
  const batches = [];
  let cur = [];
  let curSize = 0;
  for (const it of list) {
    if (it.size > limit.mb * 1048576) { console.log(`✗ ${say('sendTooBig', { name: basename(it.f), mb: (it.size / 1048576).toFixed(1), limit: limit.mb })}`); continue; }
    if (cur.length && (cur.length >= limit.files || curSize + it.size > limit.mb * 1048576)) { batches.push(cur); cur = []; curSize = 0; }
    cur.push(it);
    curSize += it.size;
  }
  if (cur.length) batches.push(cur);
  if (!batches.length) return;

  const pass = process.env.INKREADY_SMTP_PASS || cfg.smtp?.pass;
  if (!o.dry && !pass) { console.error(say('sendNoPass')); process.exit(1); }
  const transport = o.dry ? null : (await import('nodemailer')).default.createTransport({ ...cfg.smtp, auth: { user: cfg.smtp?.user, pass } });
  for (let i = 0; i < batches.length; i++) {
    const b = batches[i];
    console.log(say('sendBatch', { i: i + 1, n: batches.length, to, files: b.map((x) => basename(x.f)).join(', ') }));
    if (o.dry) { console.log(`  ${say('sendDry')}`); continue; }
    await transport.sendMail({
      from: cfg.from || cfg.smtp?.user, to, subject: 'InkReady', text: 'Sent with InkReady.',
      attachments: b.map((x) => ({ filename: basename(x.f), path: x.f })),
    });
    console.log(`  ${say('sendOk')}`);
  }
  if (kind === 'kindle') console.log(say('sendKindle'));
}

// ---------- main ----------
const o = parseArgs(process.argv.slice(2));
if (o.uiLang) setLang(o.uiLang);
const [cmd, ...rest] = o.files;
if (o.help) console.log(say('help'));
else if (o.version) console.log(pkg.version);
else if (!cmd || ['ui', 'arayuz', 'arayüz', 'serve'].includes(cmd)) await serveUi(o);
else if (['inbox', 'kutu'].includes(cmd)) {
  mkdirSync(o.out, { recursive: true });
  for (const f of rest) if (existsSync(f)) { copyFileSync(f, join(o.out, safeName(f))); console.log(say('added', { name: basename(f) })); }
  await startInbox(o.out, o.port + 1);
  console.log(say('stop'));
} else if (['send', 'gonder', 'gönder'].includes(cmd)) await sendFiles(o, rest);
else if (['devices', 'cihazlar'].includes(cmd)) {
  console.log(say('devices'));
  for (const [brand, b] of Object.entries(BRANDS)) {
    const list = DEVICES.filter((d) => d.brand === brand);
    if (!list.length) continue;
    console.log(`\n${b.name}`);
    for (const d of list) console.log(`  ${d.id.padEnd(16)} ${d.name}  ${d.w}×${d.h}`);
  }
} else if (['config', 'ayar'].includes(cmd)) showConfig();
else {
  if (o.to) o.emailKindle = /kindle/i.test(o.to);
  const made = await convertFiles(o);
  if (o.to && made.length) await sendFiles(o, made);
}
