import { ctx, mk } from './engine';
let worker: Worker | null = null, n = 0;
/** Fill the white area of `mask` (any size, same framing as src) and return a new canvas. */
export async function inpaint(src: HTMLCanvasElement, mask: HTMLCanvasElement): Promise<HTMLCanvasElement | null> {
  const W = src.width, H = src.height, md = ctx(mask, true).getImageData(0, 0, mask.width, mask.height).data; let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
  for (let y = 0; y < mask.height; y++) for (let x = 0; x < mask.width; x++) if (md[(y * mask.width + x) * 4 + 3] > 40) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return null;
  const kx = W / mask.width, ky = H / mask.height, bw = (x1 - x0 + 1) * kx, bh = (y1 - y0 + 1) * ky, pad = Math.max(48, Math.max(bw, bh) * .9);
  const X = Math.max(0, Math.floor(x0 * kx - pad)), Y = Math.max(0, Math.floor(y0 * ky - pad)), w = Math.min(W, Math.ceil(x1 * kx + kx + pad)) - X, h = Math.min(H, Math.ceil(y1 * ky + ky + pad)) - Y;
  const rc = mk(w, h), rx = ctx(rc, true); rx.drawImage(src, X, Y, w, h, 0, 0, w, h); const px = rx.getImageData(0, 0, w, h);
  const mc = mk(w, h), mx = ctx(mc, true); mx.drawImage(mask, X / kx, Y / ky, w / kx, h / ky, 0, 0, w, h); const ma = mx.getImageData(0, 0, w, h).data, m = new Uint8Array(w * h);
  for (let i = 0; i < m.length; i++) m[i] = ma[i * 4 + 3] > 24 ? 1 : 0;
  worker ??= new Worker(new URL('./inpaint.worker.ts', import.meta.url), { type: 'module' });
  const id = ++n, wk = worker, res = await new Promise<Uint8ClampedArray<ArrayBuffer> | null>((ok, no) => { const f = (e: MessageEvent) => { if (e.data.id === id) { wk.removeEventListener('message', f); ok(e.data.px); } }; wk.addEventListener('message', f); wk.onerror = no; wk.postMessage({ id, px: px.data, mask: m, w, h }); });
  if (!res) return null; rx.putImageData(new ImageData(res, w, h), 0, 0);
  const out = mk(W, H), o = ctx(out); o.drawImage(src, 0, 0); o.drawImage(rc, X, Y); return out;
}
