import { ctx, mk } from './engine';
/** Box blur of one plane, run twice for a smooth falloff. */
export function boxBlur(a: Float32Array, w: number, h: number, r: number): Float32Array {
  r = Math.max(1, Math.round(r)); let s = a, d = new Float32Array(a.length);
  for (let k = 0; k < 2; k++) {
    for (let y = 0; y < h; y++) { const o = y * w; let t = 0; for (let x = -r; x <= r; x++) t += s[o + Math.min(w - 1, Math.max(0, x))]; for (let x = 0; x < w; x++) { d[o + x] = t / (2 * r + 1); t += s[o + Math.min(w - 1, x + r + 1)] - s[o + Math.max(0, x - r)]; } }
    const e = new Float32Array(a.length), t = new Float32Array(w); for (let y = -r; y <= r; y++) { const o = Math.min(h - 1, Math.max(0, y)) * w; for (let x = 0; x < w; x++) t[x] += d[o + x]; }
    for (let y = 0; y < h; y++) { const o = y * w, p = Math.min(h - 1, y + r + 1) * w, q = Math.max(0, y - r) * w; for (let x = 0; x < w; x++) { e[o + x] = t[x] / (2 * r + 1); t[x] += d[p + x] - d[q + x]; } } s = e;
  } return s;
}
export type Region = { x: number; y: number; w: number; h: number; d: ImageData; p: Float32Array[] };
/** Read part of a canvas as separate colour planes. */
export function region(c: HTMLCanvasElement, x0: number, y0: number, x1: number, y1: number): Region { const x = Math.max(0, Math.floor(x0)), y = Math.max(0, Math.floor(y0)), w = Math.max(1, Math.min(c.width, Math.ceil(x1)) - x), h = Math.max(1, Math.min(c.height, Math.ceil(y1)) - y), t = mk(w, h), q = ctx(t, true); q.drawImage(c, -x, -y); const d = q.getImageData(0, 0, w, h), p = [0, 1, 2].map(() => new Float32Array(w * h)); for (let i = 0; i < w * h; i++) for (let k = 0; k < 3; k++) p[k][i] = d.data[i * 4 + k]; return { x, y, w, h, d, p }; }
/** Same framing, read from a mask canvas of any size. ch 3 = alpha, 0 = grey. */
export function maskPlane(m: HTMLCanvasElement, r: Region, W: number, H: number, ch = 3) { const t = mk(r.w, r.h), q = ctx(t, true), kx = m.width / W, ky = m.height / H; q.drawImage(m, r.x * kx, r.y * ky, r.w * kx, r.h * ky, 0, 0, r.w, r.h); const d = q.getImageData(0, 0, r.w, r.h).data, o = new Float32Array(r.w * r.h); for (let i = 0; i < o.length; i++) o[i] = d[i * 4 + ch] / 255; return o; }
export function writeBack(src: HTMLCanvasElement, r: Region) { const o = mk(src.width, src.height), x = ctx(o); x.drawImage(src, 0, 0); const t = mk(r.w, r.h); ctx(t).putImageData(r.d, 0, 0); x.drawImage(t, r.x, r.y); return o; }

/** Colour table that gives one picture the colour mood of another (mean and spread in Lab). */
export function matchLut(from: HTMLCanvasElement, to: HTMLCanvasElement, n = 33): Uint8Array {
  const lin = (v: number) => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4, gam = (v: number) => v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055, f = (t: number) => t > .008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116, g = (t: number) => t > .206893 ? t ** 3 : (t - 16 / 116) / 7.787;
  const lab = (r: number, gr: number, b: number) => { r = lin(r); gr = lin(gr); b = lin(b); const x = f((.4124 * r + .3576 * gr + .1805 * b) / .9505), y = f(.2126 * r + .7152 * gr + .0722 * b), z = f((.0193 * r + .1192 * gr + .9505 * b) / 1.089); return [116 * y - 16, 500 * (x - y), 200 * (y - z)]; };
  const rgb = (L: number, a: number, b: number) => { const y = (L + 16) / 116, X = g(y + a / 500) * .9505, Y = g(y), Z = g(y - b / 200) * 1.089; return [3.2406 * X - 1.5372 * Y - .4986 * Z, -.9689 * X + 1.8758 * Y + .0415 * Z, .0557 * X - .204 * Y + 1.057 * Z].map(v => gam(Math.min(1, Math.max(0, v)))); };
  const stat = (c: HTMLCanvasElement) => { const t = mk(128, 128), x = ctx(t, true); x.drawImage(c, 0, 0, 128, 128); const d = x.getImageData(0, 0, 128, 128).data, p: number[][] = []; for (let i = 0; i < d.length; i += 4) p.push(lab(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255)); const q = (k: number) => { const v = p.map(a => a[k]).sort((a, b) => a - b), m = v.reduce((s, a) => s + a, 0) / v.length; return { m, sd: Math.sqrt(v.reduce((s, a) => s + (a - m) ** 2, 0) / v.length), lo: v[Math.floor(v.length * .02)], hi: v[Math.floor(v.length * .98)] }; }; return [q(0), q(1), q(2)]; };
  const A = stat(from), B = stat(to), K = A.map((a, i) => Math.min(i ? 1.7 : 1.35, Math.max(i ? .45 : .65, B[i].sd / Math.max(1, a.sd)))), d = new Uint8Array(n ** 3 * 4); let i = 0;
  // Light follows only part of the way, so faces keep a believable brightness.
  for (let b = 0; b < n; b++) for (let gr = 0; gr < n; gr++) for (let r = 0; r < n; r++) { const c = lab(r / (n - 1), gr / (n - 1), b / (n - 1)), ed = Math.min(1, c[0] / 12, (100 - c[0]) / 8), L = (c[0] - A[0].m) * (1 + (K[0] - 1) * .7) + A[0].m + (B[0].m - A[0].m) * .5 * Math.max(0, ed), q = rgb(Math.min(100, Math.max(0, L)), (c[1] - A[1].m) * K[1] + A[1].m + (B[1].m - A[1].m) * (.35 + .65 * Math.max(0, ed)), (c[2] - A[2].m) * K[2] + A[2].m + (B[2].m - A[2].m) * (.35 + .65 * Math.max(0, ed))); d[i++] = q[0] * 255 + .5; d[i++] = q[1] * 255 + .5; d[i++] = q[2] * 255 + .5; d[i++] = 255; }
  return d;
}
/** In front of a strongly coloured backdrop, takes out bits of that backdrop the person mask kept (gaps by the neck, hair fringes). Plain and pale rooms are left alone. */
export function cleanMatte(matte: HTMLCanvasElement, base: HTMLCanvasElement): HTMLCanvasElement {
  const k = Math.min(1, 1000 / Math.max(base.width, base.height)), s = mk(base.width * k, base.height * k), x = ctx(s, true); x.imageSmoothingQuality = 'high'; x.drawImage(base, 0, 0, s.width, s.height); const r = region(s, 0, 0, s.width, s.height), m = maskPlane(matte, r, s.width, s.height, 0), n = m.length, w = m.map(v => v < .04 ? 1 : 0), R = Math.max(s.width, s.height) * .035, q = boxBlur(w, r.w, r.h, R), B = r.p.map(p => boxBlur(p.map((v, i) => v * w[i]), r.w, r.h, R)), cut = new Float32Array(n); let any = false;
  const st = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let i = 0; i < n; i++) { if (m[i] < .04 || q[i] < .004) continue; const b = B.map(p => p[i] / q[i]), hi = Math.max(...b), sat = (hi - Math.min(...b)) / Math.max(1, hi); if (sat < .4 || hi < 60) continue; const c = r.p.map(p => p[i]), sb = b[0] + b[1] + b[2], sc = c[0] + c[1] + c[2] + 1, d = Math.hypot(c[0] / sc - b[0] / sb, c[1] / sc - b[1] / sb, c[2] / sc - b[2] / sb); const top = Math.max(...c), own = (top - Math.min(...c)) / Math.max(1, top); /* skin lit by the backdrop is paler than the backdrop */ cut[i] = (1 - st(.06, .15, d)) * st(35, 110, sc) * st(.8, .95, own / sat); if (cut[i] > .05) any = true; }
  if (!any) return matte; const soft = boxBlur(cut, r.w, r.h, 1), t = mk(r.w, r.h), y = ctx(t, true), d = y.createImageData(r.w, r.h); for (let i = 0; i < n; i++) d.data[i * 4 + 3] = Math.max(cut[i] * .6, soft[i]) * 255; y.putImageData(d, 0, 0); const out = mk(matte.width, matte.height), o = ctx(out); o.drawImage(matte, 0, 0); o.imageSmoothingQuality = 'high'; o.drawImage(t, 0, 0, out.width, out.height); return out;
}
