// Serves dist/ to this computer only. Needed once to install the app; after that meetu opens without it.
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { exec } from 'node:child_process';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { aiRelay } from '../deploy/ai-server.mjs';
const root = fileURLToPath(new URL('../dist', import.meta.url)), port = 47184, url = `http://localhost:${port}/`;
const types = { '.jpg': 'image/jpeg', '.webp': 'image/webp', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.woff': 'font/woff', '.webmanifest': 'application/manifest+json' };
// AI sign-in on this computer: active once deploy/ai.env exists (copy ai.env.example).
const envFile = process.env.MEETU_ENV || fileURLToPath(new URL('../deploy/ai.env', import.meta.url)); if (existsSync(envFile)) process.loadEnvFile(envFile);
const ai = aiRelay({ ...process.env, ALLOWED_ORIGINS: `http://localhost:${port}` });
const open = () => { if (!process.argv.includes('--no-open')) exec(process.platform === 'win32' ? `start "" "${url}"` : process.platform === 'darwin' ? `open "${url}"` : `xdg-open "${url}"`); };
if (!existsSync(join(root, 'index.html'))) { console.error('Run "npm run build" first.'); process.exit(1); }
createServer((q, s) => {
  let p; try { p = decodeURIComponent(new URL(q.url, url).pathname); } catch { s.writeHead(400).end(); return; }
  if (p === '/api/ai') { ai(q, s); return; }
  if (p === '/config.json') { s.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify({ googleClientId: process.env.GEMINI_API_KEY ? process.env.GOOGLE_CLIENT_ID ?? '' : '', aiUrl: './api/ai' })); return; }
  const f = normalize(join(root, p.endsWith('/') ? p + 'index.html' : p));
  if (!f.startsWith(root + sep) || !existsSync(f) || !statSync(f).isFile()) { s.writeHead(404).end('Not found'); return; }
  s.writeHead(200, { 'content-type': types[extname(f)] ?? 'application/octet-stream', 'content-length': statSync(f).size, 'cache-control': 'no-cache' }); createReadStream(f).pipe(s);
}).on('error', e => { if (e.code !== 'EADDRINUSE') throw e;
  // Only reuse the port if it really is meetu that answers there.
  fetch(url + 'manifest.webmanifest').then(r => r.json()).then(m => { if (m.short_name !== 'meetu') throw 0; console.log('meetu is already running.'); open(); }).catch(() => { console.error(`Another program is using port ${port}. Close it and try again.`); process.exitCode = 1; }); }).listen(port, 'localhost', () => { console.log(`meetu: ${url}\nInstall it from the browser, then you can close this window.`); open(); });
