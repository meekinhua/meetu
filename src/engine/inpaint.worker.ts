/** Multi-scale PatchMatch fill: rebuilds the masked area from matching texture elsewhere in the picture. */
const R = 3;
type Img = { d: Float32Array; m: Uint8Array; w: number; h: number };
function half(a: Img): Img {
  const w = a.w >> 1, h = a.h >> 1, d = new Float32Array(w * h * 3), m = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let n = 0; const o = y * w + x;
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { const q = (y * 2 + j) * a.w + x * 2 + i; if (!a.m[q]) { n++; for (let c = 0; c < 3; c++) d[o * 3 + c] += a.d[q * 3 + c]; } }
    if (n) for (let c = 0; c < 3; c++) d[o * 3 + c] /= n; if (n < 3) m[o] = 1;
  }
  return { d, m, w, h };
}
/** Onion-peel fill so the coarsest level starts from smooth surroundings. */
function seed(a: Img) {
  const m = a.m.slice(), { w, h, d } = a; let left = m.reduce((s, v) => s + v, 0);
  while (left > 0) {
    const done: number[] = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const o = y * w + x; if (!m[o]) continue; let n = 0; const s = [0, 0, 0];
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const u = x + i, v = y + j; if (u < 0 || v < 0 || u >= w || v >= h || m[v * w + u]) continue; n++; for (let c = 0; c < 3; c++) s[c] += d[(v * w + u) * 3 + c]; }
      if (n) { for (let c = 0; c < 3; c++) d[o * 3 + c] = s[c] / n; done.push(o); }
    }
    if (!done.length) break; for (const o of done) m[o] = 0; left -= done.length;
  }
}
let rs = 12345; const rnd = () => { rs = (rs * 1664525 + 1013904223) >>> 0; return rs / 4294967296; };

function fill(top: Img): Int32Array | null {
  const pyr = [top]; while (Math.min(pyr[pyr.length - 1].w, pyr[pyr.length - 1].h) > 36 && pyr.length < 7) pyr.push(half(pyr[pyr.length - 1]));
  let prev: Int32Array | null = null, pw = 0;
  for (let lv = pyr.length - 1; lv >= 0; lv--) {
    const a = pyr[lv], { w, h, d, m } = a, N = w * h, bad = new Uint8Array(N), need = new Uint8Array(N);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (x < R || y < R || x >= w - R || y >= h - R) bad[y * w + x] = 1;
      if (m[y * w + x]) for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const u = x + i, v = y + j; if (u >= 0 && v >= 0 && u < w && v < h) { bad[v * w + u] = 1; need[v * w + u] = 1; } }
    }
    const src: number[] = [], tgt: number[] = []; for (let o = 0; o < N; o++) { if (!bad[o]) src.push(o); if (need[o]) tgt.push(o); }
    if (src.length < 12) { if (lv === 0) return null; prev = null; continue; }
    const nn = new Int32Array(N).fill(-1), cost = new Float32Array(N), conf = new Float32Array(N).fill(1);
    { const dt = new Float32Array(N); for (let o = 0; o < N; o++) dt[o] = m[o] ? 1e6 : 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = y * w + x; if (x) dt[o] = Math.min(dt[o], dt[o - 1] + 1); if (y) dt[o] = Math.min(dt[o], dt[o - w] + 1); } for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const o = y * w + x; if (x < w - 1) dt[o] = Math.min(dt[o], dt[o + 1] + 1); if (y < h - 1) dt[o] = Math.min(dt[o], dt[o + w] + 1); conf[o] = Math.pow(1.3, -Math.min(40, dt[o])); } }
    if (!prev) seed(a);
    for (const o of tgt) {
      let s = -1;
      if (prev) { const x = o % w, y = (o / w) | 0, q = Math.min(pyr[lv + 1].h - 1, y >> 1) * pw + Math.min(pw - 1, x >> 1), e = prev[q]; if (e >= 0) { const sx = (e % pw) * 2 + (x & 1), sy = ((e / pw) | 0) * 2 + (y & 1), z = sy * w + sx; if (sx < w && sy < h && !bad[z]) s = z; } }
      nn[o] = s < 0 ? src[(rnd() * src.length) | 0] : s;
    }
    if (prev) for (let o = 0; o < N; o++) if (m[o]) for (let c = 0; c < 3; c++) d[o * 3 + c] = d[nn[o] * 3 + c];
    const dist = (t: number, s: number, best: number) => {
      const tx = t % w, ty = (t / w) | 0; let e = 0;
      for (let j = -R; j <= R; j++) { const v = ty + j; if (v < 0 || v >= h) { e += .02; continue; }
        for (let i = -R; i <= R; i++) { const u = tx + i; if (u < 0 || u >= w) { e += .003; continue; } const p = (v * w + u) * 3, q = (s + j * w + i) * 3, k = m[v * w + u] ? .25 + .6 * conf[v * w + u] : 1.6, r = d[p] - d[q], g = d[p + 1] - d[q + 1], b = d[p + 2] - d[q + 2]; e += k * (r * r + g * g + b * b); }
        if (e >= best) return e; }
      return e;
    };
    const ems = lv === 0 ? 2 : lv === 1 ? 3 : 5, big = Math.max(w, h);
    for (let em = 0; em < ems; em++) {
      for (const o of tgt) cost[o] = dist(o, nn[o], Infinity);
      for (let it = 0; it < (lv === 0 ? 2 : 3); it++) {
        const f = it % 2 === 0, st = f ? 1 : -1;
        for (let k = f ? 0 : tgt.length - 1; k >= 0 && k < tgt.length; k += st) {
          const o = tgt[k], x = o % w, y = (o / w) | 0;
          const tryS = (s: number) => { if (s >= 0 && s < N && !bad[s]) { const e = dist(o, s, cost[o]); if (e < cost[o]) { cost[o] = e; nn[o] = s; } } };
          const px = x - st, py = y - st; if (px >= 0 && px < w && nn[o - st] >= 0) tryS(nn[o - st] + st); if (py >= 0 && py < h && nn[o - st * w] >= 0) tryS(nn[o - st * w] + st * w);
          for (let r = lv === 0 ? 12 : big; r >= 1; r = r / 2) { const bx = nn[o] % w, by = (nn[o] / w) | 0, u = Math.round(bx + (rnd() * 2 - 1) * r), v = Math.round(by + (rnd() * 2 - 1) * r); if (u >= R && v >= R && u < w - R && v < h - R) tryS(v * w + u); }
        }
      }
      const nd = new Float32Array(tgt.length * 3); let ti = 0;
      for (const o of tgt) { const z = ti++ * 3; if (!m[o]) continue; const x = o % w, y = (o / w) | 0; let ws = 0;
        for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const u = x + i, v = y + j; if (u < 0 || v < 0 || u >= w || v >= h) continue; const t = v * w + u; if (nn[t] < 0) continue; const s = (nn[t] - j * w - i) * 3, wt = (Math.exp(-cost[t] * (lv === 0 ? 9 : 4)) + 1e-6) * conf[t]; ws += wt; nd[z] += d[s] * wt; nd[z + 1] += d[s + 1] * wt; nd[z + 2] += d[s + 2] * wt; }
        nd[z] /= ws; nd[z + 1] /= ws; nd[z + 2] /= ws; }
      ti = 0; for (const o of tgt) { const z = ti++ * 3; if (m[o]) { d[o * 3] = nd[z]; d[o * 3 + 1] = nd[z + 1]; d[o * 3 + 2] = nd[z + 2]; } }
    }
    prev = nn; pw = w;
  }
  return prev;
}
self.onmessage = (e: MessageEvent<{ id: number; px: Uint8ClampedArray; mask: Uint8Array; w: number; h: number }>) => {
  const { id, px, mask, w, h } = e.data, f = Math.max(1, Math.ceil(Math.max(w, h) / 460)), sw = Math.floor(w / f), sh = Math.floor(h / f);
  const a: Img = { d: new Float32Array(sw * sh * 3), m: new Uint8Array(sw * sh), w: sw, h: sh };
  for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) { const o = (y * sw + x) * 3; for (let j = 0; j < f; j++) for (let i = 0; i < f; i++) { const q = (y * f + j) * w + x * f + i; for (let c = 0; c < 3; c++) a.d[o + c] += px[q * 4 + c] / 255; if (mask[q]) a.m[y * sw + x] = 1; } for (let c = 0; c < 3; c++) a.d[o + c] /= f * f; }
  const nn = fill(a); if (!nn) { (self as any).postMessage({ id, px: null }); return; }
  const out = new Uint8ClampedArray(px);
  // Copy real full-size detail from the matched places, corrected to the solved local colour.
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = y * w + x; if (!mask[o]) continue; const lx = Math.min(sw - 1, (x / f) | 0), ly = Math.min(sh - 1, (y / f) | 0), t = ly * sw + lx, s = nn[t]; if (s < 0) continue;
    if (f === 1) { for (let c = 0; c < 3; c++) out[o * 4 + c] = a.d[t * 3 + c] * 255; continue; }
    const sx = Math.min(w - 1, (s % sw) * f + (x - lx * f)), sy = Math.min(h - 1, ((s / sw) | 0) * f + (y - ly * f)), q = (sy * w + sx) * 4;
    const fx = Math.max(0, Math.min(sw - 1.001, (x + .5) / f - .5)), fy = Math.max(0, Math.min(sh - 1.001, (y + .5) / f - .5)), x0 = fx | 0, y0 = fy | 0, u = fx - x0, v = fy - y0, i0 = y0 * sw + x0;
    const gx = Math.max(0, Math.min(sw - 1.001, (sx + .5) / f - .5)), gy = Math.max(0, Math.min(sh - 1.001, (sy + .5) / f - .5)), x1 = gx | 0, y1 = gy | 0, u1 = gx - x1, v1 = gy - y1, i1 = y1 * sw + x1;
    for (let c = 0; c < 3; c++) {
      const bl = (i: number, p: number, r: number) => (a.d[i * 3 + c] * (1 - p) + a.d[(i + 1) * 3 + c] * p) * (1 - r) + (a.d[(i + sw) * 3 + c] * (1 - p) + a.d[(i + sw + 1) * 3 + c] * p) * r;
      out[o * 4 + c] = px[q + c] + (bl(i0, u, v) - bl(i1, u1, v1)) * 255;
    }
  }
  (self as any).postMessage({ id, px: out }, [out.buffer]);
};
