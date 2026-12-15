#!/usr/bin/env node
// Kindle Dönüştür komut satırı: metin tabanlı dosyaları doğrudan çevirir,
// PDF ve çizgi roman için web arayüzünü yerelde açar (Termux dahil).
import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync, createReadStream } from 'node:fs';
import { createServer } from 'node:http';
import { join, basename, extname, resolve, normalize, sep } from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { convertText, detectType, NOTES } from '../web/core/convert.js';

const WEB = fileURLToPath(new URL('../web/', import.meta.url));
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url)));

const HELP = `Kindle Dönüştür ${pkg.version}

Kullanım:
  kindle-donustur <dosya...> [seçenekler]   Dosyaları Kindle biçimine çevirir
  kindle-donustur arayuz [--port 8787]      Tarayıcı arayüzünü açar (PDF ve çizgi roman için)

Seçenekler:
  -o, --cikti <klasör>   Çıktı klasörü (varsayılan: ./kindle)
  --dil <kod>            Kitap dili (varsayılan: tr)
  --baslik <ad>          Kitap adını elle ver (tek dosyada)
  --yazar <ad>           Yazar adını elle ver
  --port <sayı>          Arayüz portu (varsayılan: 8787)
  --ag                   Arayüzü yerel ağa da aç (aynı Wi-Fi'deki bilgisayardan erişim)
  -h, --yardim           Bu yardımı gösterir

Komutla çevrilenler: EPUB (onarım), TXT, MD, HTML, DOCX, FB2
Arayüz gerektirenler: PDF, CBZ/ZIP, resimler`;

function parseArgs(argv) {
  const opts = { files: [], out: 'kindle', lang: 'tr', port: 8787 };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => argv[++i];
    if (a === '-h' || a === '--help' || a === '--yardim') opts.help = true;
    else if (a === '-o' || a === '--cikti' || a === '--out') opts.out = next();
    else if (a === '--dil' || a === '--lang') opts.lang = next();
    else if (a === '--baslik' || a === '--title') opts.title = next();
    else if (a === '--yazar' || a === '--author') opts.author = next();
    else if (a === '--port') opts.port = Number(next());
    else if (a === '--ag' || a === '--lan') opts.lan = true;
    else if (a === '-v' || a === '--version' || a === '--surum') opts.version = true;
    else opts.files.push(a);
  }
  return opts;
}

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.json': 'application/json',
};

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

function serve(opts) {
  const host = opts.lan ? '0.0.0.0' : '127.0.0.1';
  const server = createServer((req, res) => {
    let path;
    try { path = decodeURIComponent((req.url || '/').split(/[?#]/)[0]); } catch { path = '/'; }
    if (path.endsWith('/')) path += 'index.html';
    const file = normalize(join(WEB, path));
    if (!file.startsWith(normalize(WEB)) || !existsSync(file) || !statSync(file).isFile()) {
      res.writeHead(404); res.end('Bulunamadı'); return;
    }
    res.writeHead(200, { 'Content-Type': MIME[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    createReadStream(file).pipe(res);
  });
  server.listen(opts.port, host, () => {
    const url = `http://127.0.0.1:${opts.port}/`;
    console.log(`Arayüz hazır: ${url}`);
    if (opts.lan) console.log('Yerel ağdan erişim açık: bu cihazın IP adresiyle aynı portu kullan.');
    console.log('Durdurmak için Ctrl+C.');
    if (!openUrl(url)) console.log('Tarayıcıda yukarıdaki adresi aç.');
  });
  server.on('error', (e) => {
    console.error(e.code === 'EADDRINUSE' ? `Port ${opts.port} kullanımda. --port ile başka bir port seç.` : e.message);
    process.exit(1);
  });
}

async function convertFiles(opts) {
  mkdirSync(opts.out, { recursive: true });
  let ok = 0;
  let needUi = 0;
  for (const f of opts.files) {
    const name = basename(f);
    if (!existsSync(f)) { console.log(`✗ ${name}: dosya bulunamadı`); continue; }
    const bytes = new Uint8Array(readFileSync(f));
    const type = detectType(name, bytes);
    try {
      const r = await convertText(type, bytes, name, { lang: opts.lang, title: opts.files.length === 1 ? opts.title : undefined, author: opts.author });
      if (!r) {
        if (['pdf', 'comic', 'zip', 'image'].includes(type)) { needUi++; console.log(`→ ${name}: ${type.toUpperCase()} için arayüzü kullan (kindle-donustur arayuz)`); }
        else console.log(`✗ ${name}: ${NOTES[type] || NOTES.unknown}`);
        continue;
      }
      const dest = join(opts.out, r.name);
      writeFileSync(dest, r.bytes);
      ok++;
      console.log(`✓ ${name} → ${dest} (${Math.max(1, Math.round(r.bytes.length / 1024))} KB)`);
      for (const n of r.notes || []) console.log(`    · ${n}`);
    } catch (e) {
      console.log(`✗ ${name}: ${e.message}`);
    }
  }
  console.log(`\n${ok} dosya hazır: ${resolve(opts.out)}${sep}`);
  if (needUi) console.log(`${needUi} dosya için: kindle-donustur arayuz`);
}

const opts = parseArgs(process.argv.slice(2));
if (opts.help) console.log(HELP);
else if (opts.version) console.log(pkg.version);
else if (opts.files.length === 0 || ['arayuz', 'arayüz', 'ui', 'serve'].includes(opts.files[0])) serve(opts);
else await convertFiles(opts);
