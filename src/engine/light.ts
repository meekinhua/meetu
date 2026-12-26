import { ctx, mk } from './engine';
import { OVAL, type Face } from './face';
import { boxBlur } from './pix';
/** Rescue for badly lit photos: removes a colour cast, stretches flat or dark pictures and lifts what sits in shadow while bright parts stay. */
export type Light = { cast: [number, number, number]; lo: number; k: number; gamma: number; found: string[]; face: [number, number, number] | null };
export type LightOpt = { amount: number; shadows: number; face: number; warmth: number; noise: number };
export const LIGHT: LightOpt = { amount: 100, shadows: 0, face: 0, warmth: 0, noise: 50 };
const lum = (r: number, g: number, b: number) => .299 * r + .587 * g + .114 * b, st = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); }, clamp = (a: number, b: number, v: number) => Math.min(b, Math.max(a, v));
const mid = (l: number[], q = .5) => l.length ? [...l].sort((a, b) => a - b)[Math.floor(q * (l.length - 1))] : 0;
const small = (c: HTMLCanvasElement, max: number) => { const k = Math.min(1, max / Math.max(c.width, c.height)), t = mk(c.width * k, c.height * k), x = ctx(t, true); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, t.width, t.height); return x.getImageData(0, 0, t.width, t.height); };
/** Gains that turn this colour neutral without changing its brightness. */
export const neutral = (r: number, g: number, b: number): [number, number, number] => { const l = lum(r, g, b), q = (v: number) => clamp(.3, 4, l / Math.max(1, v)); return [q(r), q(g), q(b)]; };

export function analyse(src: HTMLCanvasElement, faces: Face[] = []): Light {
  const { data: d, width: w, height: h } = small(src, 260), n = w * h, sum = [0, 0, 0]; let c = 0;
  for (let i = 0; i < n; i++) { const p = [d[i * 4], d[i * 4 + 1], d[i * 4 + 2]], mx = Math.max(...p); if (mx > 250 || mx < 8) continue; for (let k = 0; k < 3; k++) sum[k] += (p[k] / 255) ** 6; c++; }
  const e = sum.map(v => (v / Math.max(1, c)) ** (1 / 6) * 255), full = c > n * .04 ? neutral(e[0], e[1], e[2]) : [1, 1, 1] as [number, number, number], size = Math.log(Math.max(...full) / Math.min(...full));
  // Skin is the best reference for the colour of the light.
  const f = faces[0], skin: number[][] = []; if (f) { const box = OVAL.map(i => f[i]), x0 = Math.min(...box.map(p => p[0])) * w, x1 = Math.max(...box.map(p => p[0])) * w, y0 = f[10][1] * h, y1 = f[152][1] * h; for (let y = Math.max(0, y0 + (y1 - y0) * .15); y < Math.min(h, y1 - (y1 - y0) * .12); y++) for (let x = Math.max(0, x0 + (x1 - x0) * .22); x < Math.min(w, x1 - (x1 - x0) * .22); x++) { const i = (Math.floor(y) * w + Math.floor(x)) * 4; skin.push([d[i], d[i + 1], d[i + 2]]); } }
  const pow = (g: number[], t: number) => g.map(v => v ** t) as [number, number, number]; let cast = pow(full, size > .12 ? .7 : .4);
  if (skin.length > 12) { const s = [0, 1, 2].map(k => mid(skin.map(p => p[k])) + 1), off = (g: number[]) => { const a = s[0] * g[0] / (s[1] * g[1]), b = s[2] * g[2] / (s[1] * g[1]); return Math.max(0, 1.1 - a, a - 1.55) + Math.max(0, .62 - b, b - .96); }, top = off([1, 1, 1]) < .02 ? .45 : 1; let best = 1e9; for (let t = 0; t <= top + .001; t += .05) { const g = pow(full, t), v = off(g) * 10 + (1 - t) * Math.min(1, size * 2); if (v < best) { best = v; cast = g; } }
    if (off(cast) > .02) { const a = s[0] * cast[0] / (s[1] * cast[1]), b = s[2] * cast[2] / (s[1] * cast[1]), g = [cast[0] * clamp(1.1, 1.55, a) / a, cast[1], cast[2] * clamp(.62, .96, b) / b], l = lum(...s as [number, number, number]) / lum(s[0] * g[0], s[1] * g[1], s[2] * g[2]); cast = g.map(v => clamp(.3, 4, v * l)) as [number, number, number]; } }
  const L: number[] = []; for (let i = 0; i < n; i++) L.push(lum(d[i * 4] * cast[0], d[i * 4 + 1] * cast[1], d[i * 4 + 2] * cast[2]) / 255); const lo0 = mid(L, .005), hi = mid(L, .995), lo = lo0 > .06 ? Math.min(.5, lo0 - .035) : 0, k = hi - lo < .9 ? clamp(1, 6, .96 / Math.max(.05, hi - lo)) : 1, at = (v: number) => clamp(.004, 1, (v - lo) * k);
  const all = at(mid(L)), me = skin.length > 12 ? at(mid(skin.map(p => lum(p[0] * cast[0], p[1] * cast[1], p[2] * cast[2]) / 255))) : null; let want = me ?? all;
  // Only a face far too dark for its scene is lifted: a deep skin tone that is well lit stays as it is.
  if (me !== null) want = me < .42 ? .52 + (me - .52) * st(.26, .42, me) : me > .8 ? .8 + (me - .8) * .3 - .06 : me; else want = all < .4 ? .42 + (all - .42) * st(.24, .4, all) : all > .78 ? .7 : all;
  const gamma = clamp(.3, 1.9, Math.log(want) / Math.log(me ?? all)), found: string[] = [], C = Math.log(cast[0] / cast[2]);
  if (k > 1.5 && hi < .62) found.push('too dark'); else if (gamma < .8) found.push(me !== null ? 'face in shadow' : 'dark middle tones'); if (gamma > 1.15) found.push('too bright'); if (lo > .06) found.push('hazy'); else if (k > 1.25 && !found.length) found.push('flat'); if (Math.max(...cast) / Math.min(...cast) > 1.12) found.push(C < -.08 ? 'yellow light' : C > .08 ? 'blue light' : cast[1] < 1 ? 'green light' : 'pink light');
  return { cast, lo, k, gamma, found, face: f ? [f[1][0], f[1][1], Math.hypot(f[234][0] - f[454][0], (f[234][1] - f[454][1]) * src.height / src.width)] : null };
}
/** Edge-keeping smooth of a plane: returns local slope and offset. */
function guide(I: Float32Array, w: number, h: number, r: number, eps: number) { const m = boxBlur(I, w, h, r), q = boxBlur(I.map(v => v * v), w, h, r), a = new Float32Array(I.length), b = new Float32Array(I.length); for (let i = 0; i < I.length; i++) { const v = Math.max(0, q[i] - m[i] * m[i]); a[i] = v / (v + eps); b[i] = m[i] * (1 - a[i]); } return [boxBlur(a, w, h, r), boxBlur(b, w, h, r)]; }
export function relight(src: HTMLCanvasElement, p: Light, o: LightOpt): HTMLCanvasElement {
  const s = o.amount / 100, W = src.width, H = src.height, N = W * H, out = mk(W, H), x = ctx(out, true); x.drawImage(src, 0, 0); const img = x.getImageData(0, 0, W, H), d = img.data, w0 = o.warmth / 100, cast = p.cast.map((v, i) => v ** s * (i === 0 ? 1 + w0 * .14 : i === 2 ? 1 - w0 * .2 : 1)), lo = p.lo * s, k = p.k ** s, gam = p.gamma ** s, tone = (v: number, c: number) => Math.max(0, (v / 255 * c - lo) * k);
  // Light map at low size, then read back at full size through its own edges.
  const S = small(src, 640), w = S.width, h = S.height, I = new Float32Array(w * h); for (let i = 0; i < I.length; i++) I[i] = Math.min(1, lum(tone(S.data[i * 4], cast[0]), tone(S.data[i * 4 + 1], cast[1]), tone(S.data[i * 4 + 2], cast[2]))); const [a, b] = guide(I, w, h, Math.max(w, h) * .03, .012);
  const lift = k / Math.max(.3, gam), clean = o.noise / 100 * st(1.25, 3.2, lift * (1 + o.shadows / 100)), sh = o.shadows / 100, fl = o.face / 100 * .9, asp = H / W;
  const R = new Float32Array(N), G = new Float32Array(N), B = new Float32Array(N); for (let i = 0; i < N; i++) { R[i] = tone(d[i * 4], cast[0]); G[i] = tone(d[i * 4 + 1], cast[1]); B[i] = tone(d[i * 4 + 2], cast[2]); }
  const Y = new Float32Array(N); for (let i = 0; i < N; i++) Y[i] = lum(R[i], G[i], B[i]); let ya: Float32Array | undefined, yb: Float32Array | undefined, u: Float32Array | undefined, v: Float32Array | undefined;
  if (clean > .02) { const r = Math.max(1, Math.max(W, H) / 900); [ya, yb] = guide(Y, W, H, r, .0011); u = boxBlur(R.map((q, i) => q - Y[i]), W, H, r * 2.5); v = boxBlur(B.map((q, i) => q - Y[i]), W, H, r * 2.5); }
  for (let yy = 0; yy < H; yy++) { const fy = Math.min(h - 1.001, Math.max(0, (yy + .5) * h / H - .5)), j = fy | 0, ty = fy - j; for (let xx = 0; xx < W; xx++) { const i = yy * W + xx, fx = Math.min(w - 1.001, Math.max(0, (xx + .5) * w / W - .5)), q = fx | 0, tx = fx - q, c = j * w + q, e = (m: Float32Array) => (m[c] * (1 - tx) + m[c + 1] * tx) * (1 - ty) + (m[c + w] * (1 - tx) + m[c + w + 1] * tx) * ty;
    const base = clamp(.02, 1, e(a) * Y[i] + e(b)); let g = base ** (gam - 1); if (sh) g *= 1 + sh * 1.4 * (1 - base) ** 3; if (fl && p.face) { const dx = (xx / W - p.face[0]) / p.face[2], dy = (yy / H - p.face[1]) * asp / p.face[2]; g *= 1 + fl * Math.exp(-(dx * dx * 1.5 + dy * dy) * 1.1) * (1 - base * .7); }
    let y0 = Y[i], cr = R[i] - y0, cb = B[i] - y0; if (ya && yb && u && v) { y0 += (ya[i] * y0 + yb[i] - y0) * clean; cr += (u[i] - cr) * clean; cb += (v[i] - cb) * clean; }
    let r = (y0 + cr) * g, bl = (y0 + cb) * g, gr = (y0 - (cr * .299 + cb * .114) / .587) * g; const mx = Math.max(r, gr, bl); if (mx > .92) { const l = lum(r, gr, bl), z = Math.min(1, .92 + (1 - Math.exp(-(mx - .92) / .08)) * .08), t = l < z ? (z - l) / Math.max(1e-4, mx - l) : 0; const m = Math.min(l, z); r = m + (r - l) * t; gr = m + (gr - l) * t; bl = m + (bl - l) * t; }
    d[i * 4] = r * 255 + .5; d[i * 4 + 1] = gr * 255 + .5; d[i * 4 + 2] = bl * 255 + .5; } }
  x.putImageData(img, 0, 0); return out;
}
