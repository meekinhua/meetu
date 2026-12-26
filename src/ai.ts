import { ctx, mk } from './engine/engine';
import { btn, dialog, h, note, toast, toBlob } from './ui';
/** Nano Banana edits. Two ways in: Google sign-in through the site's relay, or the visitor's own Gemini key, sent straight to Google. */
const MODEL = 'gemini-nano-banana-3', API = 'https://generativelanguage.googleapis.com/v1beta/interactions', K = 'meetu-gemini-key', T = 'meetu-google', OK = 'meetu-ai-ok', WAY = 'meetu-ai-way';
const RATIOS = ['1:1', '2:3', '3:2', '3:4', '4:3', '4:5', '5:4', '9:16', '16:9', '21:9', '1:4', '4:1', '1:8', '8:1'];
const val = (r: string) => { const [a, b] = r.split(':').map(Number); return a / b; };
type Config = { googleClientId: string; aiUrl: string }; let conf: Config | null = null, left: number | null = null;
const store = (s: 'localStorage' | 'sessionStorage') => { try { return window[s]; } catch { return null; } };
const ownKey = () => store('sessionStorage')?.getItem(K) ?? store('localStorage')?.getItem(K) ?? null;
const forget = () => { for (const s of ['sessionStorage', 'localStorage'] as const) { store(s)?.removeItem(K); store(s)?.removeItem(T); } left = null; };
function google(): { token: string; name: string } | null { try { const token = store('sessionStorage')?.getItem(T); if (!token) return null; const p = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)))); return p.exp * 1000 > Date.now() + 20000 ? { token, name: p.name || p.email || 'Google account' } : null; } catch { return null; } }
async function config(): Promise<Config> { if (conf) return conf; try { const r = await fetch('./config.json', { cache: 'no-store' }); if (r.ok) return conf = { googleClientId: '', aiUrl: './api/ai', ...await r.json() }; } catch { /* offline, or not set up */ } return { googleClientId: '', aiUrl: '' }; }

const SAY: Record<string, string> = {
  signin: 'Your sign-in has expired. Sign in again.', user_limit: 'You have used all your AI edits for today. They come back tomorrow.', site_limit: 'All AI edits for today are used up. Try again tomorrow, or use your own Gemini key.', running: 'Your last AI edit is still running. Wait a moment.', provider_busy: 'Google is busy or the key has reached its limit. Try again in a minute.', slow: 'That took too long. Try again.', no_image: 'Google did not return a picture for this request. Try different words or another photo.', too_big: 'These photos are too large to send.', not_set_up: 'AI edits are not set up on this site yet.', key: 'Google did not accept this key. Check it, and that billing is on for its project.', offline: 'AI tools need the internet. Everything else works offline.',
};
export class AiError extends Error { constructor(public code: string) { super(SAY[code] ?? 'The AI edit did not work. Your photo is unchanged.'); } }
export const status = () => ownKey() ? 'Using your own Gemini key' : google() ? left === null ? google()!.name : `${left} AI edit${left === 1 ? '' : 's'} left today` : 'Using your own Gemini, no key needed';
const watch = new Set<() => void>(); const tell = () => watch.forEach(f => f()); export const onStatus = (f: () => void) => { watch.add(f); return () => { watch.delete(f); }; };
async function count() { const g = google(); if (!g || ownKey()) return; try { const r = await fetch((await config()).aiUrl, { headers: { authorization: 'Bearer ' + g.token } }); if (r.ok) { left = (await r.json()).left; tell(); } } catch { /* shown after the next edit */ } }

let gis: Promise<any> | null = null;
const loadGis = () => gis ??= new Promise((ok, no) => { const s = h('script', { src: 'https://accounts.google.com/gsi/client', async: true }); s.onload = () => ok((window as any).google.accounts.id); s.onerror = () => { gis = null; s.remove(); no(new AiError('offline')); }; document.head.append(s); });
/** Sign in with Google, or use an own key. Resolves true once connected. */
export async function account(): Promise<boolean> {
  let app = false;
  const c = await config(), body = h('div', { class: 'stack' }); let d: HTMLDialogElement;
  const done = () => { d.close(); tell(); count(); };
  if (ownKey() || google()) body.append(note(ownKey() ? 'You are using your own Gemini key. Google bills its project for each picture.' : `Signed in as ${google()!.name}.`), btn(ownKey() ? 'Remove key' : 'Sign out', () => { forget(); (window as any).google?.accounts.id.disableAutoSelect(); d.close(); tell(); toast('Disconnected'); }, 'ghost wide'));
  else {
    body.append(btn('Use my own Gemini app', () => { store('localStorage')?.setItem(WAY, 'app'); app = true; d.close(); tell(); }, 'pri wide', 'aiedit'), note('No key and no set-up. meetu prepares the photo and the instructions, and you paste them into Gemini.'));
    if (c.googleClientId) { const slot = h('div', { class: 'gsi' }, 'Loading Google sign-in…'); body.append(h('strong', {}, 'Sign in with Google'), slot, note('Signing in only tells us who you are, so we can count your free daily edits. We cannot see your Gmail or files.'));
      loadGis().then(id => { id.initialize({ client_id: c.googleClientId, callback: (r: { credential: string }) => { try { sessionStorage.setItem(T, r.credential); } catch { toast('This browser blocked sign-in storage'); return; } done(); } }); slot.replaceChildren(); id.renderButton(slot, { theme: 'outline', size: 'large', shape: 'pill', text: 'signin_with', width: 280 }); }).catch(() => { slot.textContent = SAY.offline; }); }
    const inp = h('input', { type: 'password', autocomplete: 'off', spellcheck: 'false', placeholder: 'Gemini API key', 'aria-label': 'Gemini API key' }), keep = h('input', { type: 'checkbox' });
    const use = () => { const v = inp.value.trim(); if (!/^[\w.-]{20,}$/.test(v)) { toast('That does not look like a Gemini API key'); return; } try { (keep.checked ? localStorage : sessionStorage).setItem(K, v); } catch { toast('This browser blocked storage'); return; } done(); };
    body.append(h('details', {}, h('summary', {}, 'For developers: use a Gemini API key'), h('div', { class: 'stack' }, inp, h('label', { class: 'tick' }, keep, 'Remember on this device'), btn('Use this key', use, 'ghost wide'), h('p', { class: 'note' }, 'The key stays in this browser and is sent only to Google, which bills you for each picture. ', h('a', { href: 'https://aistudio.google.com/apikey', target: '_blank', rel: 'noopener' }, 'Get a key')))));
  }
  return new Promise(r => { d = dialog('AI account', body, []); d.addEventListener('close', () => r(app || !!(ownKey() || google()))); });
}
/** Asked once, before any photo leaves the device. */
function consent(): Promise<boolean> {
  if (store('localStorage')?.getItem(OK)) return Promise.resolve(true);
  return new Promise(r => { let yes = false; const d = dialog('Send this photo to Google?', h('div', { class: 'stack' }, note('AI tools send your photo to Google Gemini each time you press Create. All other tools keep working on this device only.'), note('Results carry an invisible mark that shows they were made with AI. Only use photos of people who are fine with it.'), note('You must be 18 or older to use AI tools.')), [btn('Not now', () => d.close(), 'ghost'), btn('I am 18+, continue', () => { yes = true; try { localStorage.setItem(OK, '1'); } catch { /* asks again next time */ } d.close(); }, 'pri')]); d.addEventListener('close', () => r(yes)); });
}
const joined = () => !!(ownKey() || google());
/** How this edit will be made: here through the API, or in the visitor's own Gemini. False if they closed the question. */
export async function ready(): Promise<'api' | 'app' | false> {
  if (!navigator.onLine) throw new AiError('offline');
  if (!joined() && (await config()).googleClientId && store('localStorage')?.getItem(WAY) !== 'app' && !(await account())) return false;
  if (!joined()) return 'app'; return (await consent()) && 'api';
}

/** Pads a picture to a shape the model supports, so the answer can be cut back to exactly the same framing. */
export function frame(src: HTMLCanvasElement) {
  const a = src.width / src.height, aspect = RATIOS.reduce((p, q) => Math.abs(Math.log(val(q) / a)) < Math.abs(Math.log(val(p) / a)) ? q : p), v = val(aspect), W = Math.max(src.width, src.height * v), H = W / v, k = Math.min(1, 2048 / Math.max(W, H)), c = mk(W * k, H * k), x = ctx(c), w = src.width * k, hh = src.height * k, ox = (c.width - w) / 2, oy = (c.height - hh) / 2;
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high';
  if (ox > .5) { x.drawImage(src, 0, 0, 1, src.height, 0, 0, ox + 1, c.height); x.drawImage(src, src.width - 1, 0, 1, src.height, c.width - ox - 1, 0, ox + 1, c.height); } if (oy > .5) { x.drawImage(src, 0, 0, src.width, 1, 0, 0, c.width, oy + 1); x.drawImage(src, 0, src.height - 1, src.width, 1, 0, c.height - oy - 1, c.width, oy + 1); } x.drawImage(src, ox, oy, w, hh);
  const back = (r: HTMLCanvasElement) => { const s = r.width / c.width, t = r.height / c.height, o = mk(w * s, hh * t); ctx(o).drawImage(r, ox * s, oy * t, w * s, hh * t, 0, 0, o.width, o.height); return o; };
  return { c, aspect, back };
}
export const fit = (c: HTMLCanvasElement, max: number) => { const k = Math.min(1, max / Math.max(c.width, c.height)), o = mk(c.width * k, c.height * k), x = ctx(o); x.fillStyle = '#fff'; x.fillRect(0, 0, o.width, o.height); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, o.width, o.height); return o; };
const b64 = async (c: HTMLCanvasElement) => { const b = await toBlob(c, 'image/jpeg', .92); return new Promise<string>((r, n) => { const f = new FileReader(); f.onload = () => r((f.result as string).split(',')[1]); f.onerror = () => n(f.error); f.readAsDataURL(b); }); };
export async function generate(prompt: string, images: HTMLCanvasElement[], aspect: string, signal: AbortSignal): Promise<HTMLCanvasElement> {
  const key = ownKey(), g = google(), size = Math.max(images[0].width, images[0].height) > 1300 ? '2K' : '1K', pics = await Promise.all(images.map(b64)); if (!key && !g) throw new AiError('signin');
  let r: Response, j: any; const post = (url: string, headers: Record<string, string>, body: unknown) => fetch(url, { method: 'POST', signal, headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
  try { r = key ? await post(API, { 'x-goog-api-key': key }, { model: MODEL, store: false, input: [{ type: 'text', text: prompt }, ...pics.map(data => ({ type: 'image', mime_type: 'image/jpeg', data }))], response_format: { type: 'image', mime_type: 'image/jpeg', aspect_ratio: aspect, image_size: size } }) : await post((await config()).aiUrl, { authorization: 'Bearer ' + g!.token }, { prompt, aspect, size, images: pics.map(data => ({ mime: 'image/jpeg', data })) }); j = await r.json().catch(() => null); } catch (e) { if (signal.aborted) throw e; throw new AiError(navigator.onLine ? 'provider' : 'offline'); }
  if (!r.ok) { const code = key ? r.status === 429 ? 'provider_busy' : r.status === 401 || r.status === 403 || /API key/i.test(j?.error?.message ?? '') ? 'key' : 'provider' : j?.error ?? (r.status === 404 ? 'not_set_up' : 'provider'); if (code === 'signin') { store('sessionStorage')?.removeItem(T); tell(); } if (code === 'user_limit') { left = 0; tell(); } throw new AiError(code); }
  if (!key) { left = j?.left ?? left; tell(); }
  const img = key ? (j?.steps ?? []).filter((s: any) => s.type === 'model_output').flatMap((s: any) => s.content ?? []).filter((c: any) => c.type === 'image' && c.data).pop() : j?.image; if (!img?.data) throw new AiError('no_image');
  const i = new Image(); i.src = `data:${img.mime_type ?? img.mime ?? 'image/jpeg'};base64,${img.data}`; try { await i.decode(); } catch { throw new AiError('no_image'); } const c = mk(i.naturalWidth, i.naturalHeight); ctx(c).drawImage(i, 0, 0); return c;
}
export const refresh = count;
