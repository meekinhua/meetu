// The small AI relay. It checks the visitor's Google sign-in, counts their edits for the day, adds your Gemini key and
// passes the request on. It does no image processing and stores no photos: only a daily count per hashed account.
//   GEMINI_API_KEY=...  GOOGLE_CLIENT_ID=...  ALLOWED_ORIGINS=https://your.site  node ai-server.mjs
import { createHash, createPublicKey, verify } from 'node:crypto';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';

const RATIOS = ['1:1', '1:4', '1:8', '2:3', '3:2', '3:4', '4:1', '4:3', '4:5', '5:4', '8:1', '9:16', '16:9', '21:9'], MAX_BODY = 14e6;
class Fail extends Error { constructor(status, code) { super(code); this.status = status; this.code = code; } }

export function aiRelay(env = process.env) {
  const key = env.GEMINI_API_KEY, client = env.GOOGLE_CLIENT_ID, origins = (env.ALLOWED_ORIGINS ?? '').split(',').map(s => s.trim()).filter(Boolean);
  const num = (v, d) => { const n = Number(v); return v !== undefined && v !== '' && Number.isFinite(n) && n >= 0 ? n : d; };
  const perUser = num(env.DAILY_PER_USER, 5), perDay = num(env.DAILY_TOTAL, 100), model = env.GEMINI_MODEL || 'gemini-nano-banana-3', file = env.USAGE_FILE || fileURLToPath(new URL('./ai-usage.json', import.meta.url));
  const upstream = env.GEMINI_URL || 'https://generativelanguage.googleapis.com/v1beta/interactions', certs = env.GOOGLE_CERTS_URL || 'https://www.googleapis.com/oauth2/v3/certs';
  const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: env.QUOTA_TIMEZONE || 'Asia/Bangkok' }).format(new Date());
  let use = { day: today(), total: 0, users: {} }; if (existsSync(file)) use = JSON.parse(readFileSync(file, 'utf8')); // a damaged file stops the start instead of silently resetting the budget
  const save = () => { writeFileSync(file + '.tmp', JSON.stringify(use)); renameSync(file + '.tmp', file); };
  const roll = () => { const d = today(); if (use.day !== d) { use = { day: d, total: 0, users: {} }; save(); } };
  let keys = new Map(), keysUntil = 0; const running = new Set();
  async function loadKeys() { const r = await fetch(certs, { signal: AbortSignal.timeout(10000) }); if (!r.ok) throw new Fail(503, 'signin_check'); keys = new Map((await r.json()).keys.map(k => [k.kid, createPublicKey({ key: k, format: 'jwk' })])); keysUntil = Date.now() + 1000 * Math.max(60, Number(/max-age=(\d+)/.exec(r.headers.get('cache-control') ?? '')?.[1] ?? 3600)); }
  async function who(req) {
    const [h, p, s, extra] = (/^Bearer (\S+)$/.exec(req.headers.authorization ?? '')?.[1] ?? '').split('.'); if (!s || extra !== undefined) throw new Fail(401, 'signin');
    let head, body; try { head = JSON.parse(Buffer.from(h, 'base64url')); body = JSON.parse(Buffer.from(p, 'base64url')); } catch { throw new Fail(401, 'signin'); }
    if (head.alg !== 'RS256') throw new Fail(401, 'signin'); if (Date.now() > keysUntil) await loadKeys();
    const k = keys.get(head.kid), now = Date.now() / 1000;
    if (!k || !verify('RSA-SHA256', Buffer.from(h + '.' + p), k, Buffer.from(s, 'base64url')) || body.aud !== client || !['accounts.google.com', 'https://accounts.google.com'].includes(body.iss) || !(body.exp > now) || !body.sub) throw new Fail(401, 'signin');
    return createHash('sha256').update('meetu:' + body.sub).digest('hex').slice(0, 32);
  }
  async function read(req) { if (Number(req.headers['content-length']) > MAX_BODY) throw new Fail(413, 'too_big'); const a = []; let n = 0; for await (const c of req) { n += c.length; if (n > MAX_BODY) throw new Fail(413, 'too_big'); a.push(c); } try { return JSON.parse(Buffer.concat(a)); } catch { throw new Fail(400, 'bad_request'); } }
  const check = b => { const ok = b && typeof b.prompt === 'string' && b.prompt.trim() && b.prompt.length <= 4000 && Array.isArray(b.images) && b.images.length >= 1 && b.images.length <= 4 && b.images.every(i => i?.mime === 'image/jpeg' && typeof i.data === 'string' && /^[A-Za-z0-9+/]+=*$/.test(i.data)) && RATIOS.includes(b.aspect) && ['1K', '2K'].includes(b.size); if (!ok) throw new Fail(400, 'bad_request'); return b; };
  async function generate(b) {
    let r; try { r = await fetch(upstream, { method: 'POST', signal: AbortSignal.timeout(180000), headers: { 'content-type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify({ model, store: false, input: [{ type: 'text', text: b.prompt }, ...b.images.map(i => ({ type: 'image', mime_type: i.mime, data: i.data }))], response_format: { type: 'image', mime_type: 'image/jpeg', aspect_ratio: b.aspect, image_size: b.size } }) }); } catch { throw new Fail(504, 'slow'); }
    const j = await r.json().catch(() => null); if (!r.ok) { console.error('Gemini', r.status, j?.error?.status ?? j?.error?.code ?? '', String(j?.error?.message ?? '').slice(0, 200)); throw new Fail(r.status === 429 ? 429 : 502, r.status === 429 ? 'provider_busy' : 'provider'); }
    const img = (j?.steps ?? []).filter(s => s.type === 'model_output').flatMap(s => s.content ?? []).filter(c => c.type === 'image' && c.data).pop(); if (!img) throw new Fail(422, 'no_image'); return { mime: img.mime_type || 'image/jpeg', data: img.data };
  }
  return async (req, res) => {
    const origin = req.headers.origin, head = { 'content-type': 'application/json', 'cache-control': 'no-store', vary: 'Origin' }, send = (s, o) => { if (!res.destroyed) { res.writeHead(s, head); res.end(o === undefined ? '' : JSON.stringify(o)); } };
    try {
      if (!key || !client || !origins.length) throw new Fail(503, 'not_set_up');
      if (origin ? !origins.includes(origin) : req.method !== 'GET') throw new Fail(403, 'origin');
      if (origin) Object.assign(head, { 'access-control-allow-origin': origin, 'access-control-allow-headers': 'authorization, content-type', 'access-control-allow-methods': 'GET, POST' });
      if (req.method === 'OPTIONS') return send(204);
      const id = await who(req), left = () => Math.max(0, Math.min(perUser - (use.users[id] ?? 0), perDay - use.total)); roll();
      if (req.method === 'GET') return send(200, { left: left(), limit: perUser }); if (req.method !== 'POST') throw new Fail(405, 'method');
      if (running.has(id)) throw new Fail(409, 'running'); running.add(id);
      try {
        const b = check(await read(req)); roll(); if (use.total >= perDay) throw new Fail(429, 'site_limit'); if ((use.users[id] ?? 0) >= perUser) throw new Fail(429, 'user_limit');
        const day = use.day; use.total++; use.users[id] = (use.users[id] ?? 0) + 1; save(); // counted first, so parallel requests cannot pass the limit
        try { const image = await generate(b); send(200, { image, left: left(), limit: perUser }); }
        catch (e) { if (e.code !== 'slow' && e.code !== 'no_image' && use.day === day) { use.total--; use.users[id]--; save(); } throw e; } // those two may still have been billed
      } finally { running.delete(id); }
    } catch (e) { if (!(e instanceof Fail)) console.error(e); send(e.status ?? 500, { error: e.code ?? 'server' }); if (!req.complete) res.once('finish', () => req.destroy()); }
  };
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) { const run = aiRelay(), port = Number(process.env.PORT) || 8787; createServer(run).listen(port, '127.0.0.1', () => console.log('meetu AI relay on 127.0.0.1:' + port)); }
