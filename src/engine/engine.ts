import { GL, type Target, type Tex } from './gl';
import * as S from './shaders';
import { fresh, hex, type Params, type RGB } from './params';
import { buildWarps, drawMasks, faceWidth, SKIN_SAMPLES, LIP_SAMPLES, type Face } from './face';
import { buildLut, byId } from './filters';

export const mk = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
export const ctx = (c: HTMLCanvasElement, read = false) => c.getContext('2d', read ? { willReadFrequently: true } : undefined)!;

/** Monotone cubic through the curve points, so a curve never overshoots. */
export function curveLut(pts: [number, number][]): number[] {
  const p = [...pts].sort((a, b) => a[0] - b[0]), n = p.length, d: number[] = [], m: number[] = [];
  for (let i = 0; i < n - 1; i++) d.push((p[i + 1][1] - p[i][1]) / Math.max(1e-4, p[i + 1][0] - p[i][0]));
  for (let i = 0; i < n; i++) m.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]));
  return Array.from({ length: 256 }, (_, k) => {
    const x = k / 255; if (x <= p[0][0]) return p[0][1]; if (x >= p[n - 1][0]) return p[n - 1][1];
    let i = 0; while (x > p[i + 1][0]) i++; const h = p[i + 1][0] - p[i][0], t = (x - p[i][0]) / h, t2 = t * t, t3 = t2 * t;
    return Math.min(1, Math.max(0, p[i][1] * (2 * t3 - 3 * t2 + 1) + h * m[i] * (t3 - 2 * t2 + t) + p[i + 1][1] * (3 * t2 - 2 * t3) + h * m[i + 1] * (t3 - t2)));
  });
}
const any = (o: Record<string, number>, skip: string[] = []) => Object.entries(o).some(([k, v]) => v !== 0 && !skip.includes(k));

export class Engine {
  g: GL; p: Params = fresh(); w = 1; h = 1; faces: Face[] = [];
  private base: Tex | null = null; private small: Target | null = null; private masks: HTMLCanvasElement[] = Array.from({ length: 6 }, () => mk(1, 1));
  private mt: (Tex | null)[] = Array(6).fill(null); private maskKey = ''; private faceRev = 0;
  private list: Tex | null = null; private fieldT: Tex | null = null; private hasField = false; private curveT: Tex | null = null; private curveKey = '';
  private matteT: Tex | null = null; private luts = new Map<string, WebGLTexture>(); private tone: RGB = [.8, .62, .54]; private lipL = .4; private fw = .3;
  /** Extra reshape moves (body, hair), in the same format as buildWarps. */
  extra = new Float32Array();
  constructor(public canvas: HTMLCanvasElement = mk(1, 1)) { this.g = new GL(canvas); }
  get asp() { return this.w / this.h; }

  setBase(src: TexImageSource, w: number, h: number) {
    if (w !== this.w || h !== this.h) { this.g.trim(); this.g.free(this.small); this.small = null; }
    this.w = w; this.h = h; this.base = this.g.upload(src, w, h, this.base);
    const m = Math.max(w, h);
    if (m > 1700) { const k = 1500 / m; this.small ??= this.g.take(w * k, h * k); this.g.pass(S.DOWN, this.small, { s: this.base, step_: [1 / k / w, 1 / k / h] }); }
  }
  setFaces(f: Face[], sample?: HTMLCanvasElement | HTMLVideoElement) {
    this.faces = f; this.faceRev++; if (!f.length) return;
    this.fw = f.reduce((a, q) => Math.max(a, faceWidth(q, this.asp)), 0);
    if (!sample) return;
    const c = mk(256, 256), x = ctx(c, true); x.drawImage(sample, 0, 0, 256, 256); const d = x.getImageData(0, 0, 256, 256).data;
    const sel = this.p.face < 0 ? f : [f[this.p.face] ?? f[0]];
    const med = (ids: number[]): RGB => { const v = sel.flatMap(q => ids.map(i => { const a = Math.min(255, Math.max(0, Math.round(q[i][0] * 256))), b = Math.min(255, Math.max(0, Math.round(q[i][1] * 256))), o = (b * 256 + a) * 4; return [d[o] / 255, d[o + 1] / 255, d[o + 2] / 255]; })); v.sort((a, b) => a[0] + a[1] + a[2] - b[0] - b[1] - b[2]); return v[v.length >> 1] as RGB; };
    this.tone = med(SKIN_SAMPLES); const l = med(LIP_SAMPLES); this.lipL = l[0] * .299 + l[1] * .587 + l[2] * .114;
  }
  setMatte(c: HTMLCanvasElement | null) { if (c) this.matteT = this.g.upload(c, c.width, c.height, this.matteT); else { this.g.free(this.matteT); this.matteT = null; } }
  /** Painted reshape field, in aspect-true units. */
  setField(d: Float32Array | null, w = 0, h = 0) { this.hasField = !!d; if (d) this.fieldT = this.g.data(d, w, h, 2, true, this.fieldT); }

  private ensureMasks(live: boolean) {
    const key = [this.faceRev, this.p.face, this.p.makeup.blush.style, this.p.makeup.liner.style, this.p.makeup.iris.size, this.w, this.h].join(); if (key === this.maskKey) return; this.maskKey = key;
    const k = Math.min(1, (live ? 720 : 2048) / Math.max(this.w, this.h));
    drawMasks(this.masks, this.faces, Math.round(this.w * k), Math.round(this.h * k), this.p.face, this.p.makeup.blush.style, this.p.makeup.liner.style, this.p.makeup.iris.size / 100);
    this.masks.forEach((c, i) => { this.mt[i] = this.g.upload(c, c.width, c.height, this.mt[i]); });
  }
  private blur(src: Tex, r: number, w: number, h: number, kind: '8' | '16' = '16'): Target {
    const a = this.g.take(w, h, kind), b = this.g.take(w, h, kind), asp = this.asp;
    this.g.pass(S.BLUR, a, { s: src, dir: [1 / asp, 0], r }); this.g.pass(S.BLUR, b, { s: a, dir: [0, 1], r }); this.g.give(a); return b;
  }
  /** Fast guided filter: coefficients solved small, applied at full detail. */
  private guided(src: Tex, r: number, eps: number): Target {
    const lh = Math.min(900, Math.max(180, 7 / r)), k = lh / Math.max(1, this.h), w = Math.max(8, Math.min(src.w, this.w * k)), h = w / this.asp, g = this.g;
    const d = g.take(w, h, '16'); g.pass(S.DOWN, d, { s: src, step_: [1 / d.w, 1 / d.h] });
    const m = this.blur(d, r, w, h), q = g.take(w, h, '16'); g.pass(S.GF_SQ, q, { s: d }); const mq = this.blur(q, r, w, h);
    g.pass(S.GF_A, q, { m, sq: mq, eps }); g.pass(S.GF_B, d, { m, a: q }); const o = this.blur(d, r, w, h); g.give(d, m, q, mq); return o;
  }
  /** Low-res person mask -> clean edge-aware matte canvas. */
  refineMatte(raw: HTMLCanvasElement): HTMLCanvasElement {
    const k = Math.min(1, 1280 / Math.max(this.w, this.h)), w = Math.round(this.w * k), h = Math.round(this.h * k), g = this.g;
    const r = g.upload(raw, raw.width, raw.height); let a: Tex = r, prev: Target | null = null;
    for (const s of [5, 2.5, 1.2]) { const t = g.take(w, h); g.pass(S.MATTE, t, { s: this.base!, m: a, px: [s / w, s / h] }); g.give(prev); prev = t; a = t; }
    const out = this.toCanvas(prev!); g.give(prev); g.free(r); return out;
  }
  private toCanvas(t: Target): HTMLCanvasElement { this.canvas.width = t.w; this.canvas.height = t.h; this.g.pass(S.SCREEN, null, { s: t }); const c = mk(t.w, t.h); ctx(c).drawImage(this.canvas, 0, 0); return c; }

  /** Runs only the passes that the current settings need. Returns a target owned by the pool. */
  private run(full: boolean, live: boolean): { t: Tex; own: Target | null } {
    const g = this.g, p = this.p, src: Tex = !full && this.small ? this.small : this.base!, w = src.w, h = src.h; let cur: Tex = src, own: Target | null = null;
    const step = (fs: string, u: Record<string, any>) => { const t = g.take(w, h); g.pass(fs, t, { s: cur, ...u }); g.give(own); own = t; cur = t; };
    const v = (n: number) => n / 100, face = this.faces.length > 0, sk = p.skin, mu = p.makeup;
    const useMake = face && [mu.lip, mu.blush, mu.brow, mu.shadow, mu.liner, mu.lash, mu.iris, mu.contour, mu.glow].some(x => x.on > 0), useSkin = face && any(sk, ['texture']);
    if (useSkin || useMake) this.ensureMasks(live);
    const [m1, m2, m3, m4, m5, m6] = this.mt as Tex[];
    if (useSkin) {
      const gf = this.guided(cur, this.fw * .055, .0008 + .0045 * v(sk.smooth) ** 1.5), sf = this.blur(cur, Math.max(this.fw * .008, 1.2 / h), w, h, '8'), lw = this.blur(cur, this.fw * .075, Math.min(w, 420), Math.min(w, 420) / this.asp);
      step(S.SKIN_FS, { gf, soft: sf, low: lw, m1, m2, tone: this.tone, smooth_: v(sk.smooth), texture_: v(sk.texture), even_: v(sk.even), bright: v(sk.bright), rosy: v(sk.rosy), matte: v(sk.matte), dewy: v(sk.dewy), dark: v(sk.darkCircle), lines: v(sk.smile_lines), teeth: v(sk.teeth), eyeB: v(sk.eyeBright), eyeD: v(sk.eyeDetail), body: .85 });
      g.give(gf, sf, lw);
    }
    if (useMake) step(S.MAKEUP_FS, { m1, m2, m3, m4, m5, m6, lipC: hex(mu.lip.color), blushC: hex(mu.blush.color), browC: hex(mu.brow.color), shC: hex(mu.shadow.color), shD: hex(mu.shadow.color2), irisC: hex(mu.iris.color), lip: v(mu.lip.on), gloss: v(mu.lip.gloss), blush: v(mu.blush.on), brow: v(mu.brow.on), shadow: v(mu.shadow.on), line: v(mu.liner.on), lash: v(mu.lash.on), iris: v(mu.iris.on), contour: v(mu.contour.on), glow: v(mu.glow.on), lipL: this.lipL, lens: mu.iris.size > 103 ? 1 : 0 });
    if (p.blur > 0 && this.matteT) step(S.BOKEH, { m: this.matteT, r: v(p.blur) * .055, shape: p.blurShape, asp: this.asp });
    const fw = face ? buildWarps(this.faces, p.shape, this.asp, p.face) : new Float32Array(), wl = new Float32Array(fw.length + this.extra.length); wl.set(fw); wl.set(this.extra, fw.length);
    if (wl.length || this.hasField) {
      this.list = g.data(wl.length ? wl : new Float32Array(12), 3, Math.max(1, wl.length / 12), 4, false, this.list);
      this.fieldT ??= g.data(new Float32Array(2), 1, 1, 2, true);
      step(S.WARP, { list: this.list, field: this.fieldT, n: wl.length / 12, asp: this.asp, hasField: this.hasField ? 1 : 0 });
    }
    const c = p.color, own3 = p.filter?.startsWith('@') && this.luts.has(p.filter) ? p.filter : null, rec = own3 ? { id: own3 } as { id: string } : byId(p.filter), curves = p.curves.some(k => k.length > 2 || k[0][0] || k[0][1] || k[k.length - 1][0] !== 1 || k[k.length - 1][1] !== 1), hsl = p.hsl.some(Boolean);
    if (any(c) || rec || curves || hsl) {
      const local = ['shadows', 'highlights', 'brilliance', 'clarity', 'dehaze'].some(k => (c as any)[k]); let gt: Target | null = null, sf: Target | null = null;
      if (local) { const gf = this.guided(cur, .045, .006); gt = g.take(w, h); g.pass('uniform sampler2D s,gf;void main(){vec4 a=texture(gf,uv);o=vec4(clamp(texture(s,uv).rgb*a.a+a.rgb,0.,1.),1.);}', gt, { s: cur, gf }); g.give(gf); }
      if (c.sharpen) sf = this.blur(cur, Math.max(.0016, 1.3 / h), w, h, '8');
      if (rec && !this.luts.has(rec.id)) this.luts.set(rec.id, g.lut(buildLut(rec as any), 33));
      if (!this.luts.size) this.luts.set('_', g.lut(new Uint8Array(32).fill(0), 2));
      const ck = JSON.stringify(p.curves);
      if (ck !== this.curveKey) { this.curveKey = ck; const l = p.curves.map(curveLut), d = new Uint8Array(1024); for (let i = 0; i < 256; i++) { d[i * 4] = l[1][i] * 255 + .5; d[i * 4 + 1] = l[2][i] * 255 + .5; d[i * 4 + 2] = l[3][i] * 255 + .5; d[i * 4 + 3] = l[0][i] * 255 + .5; } this.curveT = g.bytes(d, 256, 1, this.curveT); }
      const u: Record<string, any> = Object.fromEntries(Object.entries(c).map(([k, n]) => [k, v(n)]));
      step(S.COLOR_FS, { ...u, guide: gt ?? cur, soft: sf ?? cur, curve: this.curveT!, lut: { lut: this.luts.get(rec?.id ?? [...this.luts.keys()][0])! }, size: [w, h], hsl: p.hsl.map(v), lutAmt: v(p.filterAmt), lutOn: rec ? 1 : 0, hslOn: hsl ? 1 : 0, curveOn: curves ? 1 : 0 });
      g.give(gt, sf);
    }
    if (p.flash.on || p.flash.snow) { const f = this.faces[0], ct = f ? [f[4][0] * this.asp, f[4][1]] : [this.asp / 2, .45], lw = this.blur(cur, .05, Math.min(w, 420), Math.min(w, 420) / this.asp, '8'); step(S.FLASH, { m: this.matteT ?? lw, low: lw, hasM: this.matteT ? 1 : 0, k: v(p.flash.on), look: p.flash.look, snow: v(p.flash.snow), seed: p.flash.seed, asp: this.asp, ctr: ct, size: [w, h] }); g.give(lw); }
    if (p.art.mode) { const d = 1 - v(p.art.detail), f0 = this.faces[0], fw = f0 ? Math.abs(f0[454][0] - f0[234][0]) * this.asp : 1, r = Math.min([0, .009, .014, .011, .007, .009, .011][p.art.mode], fw * .035) * (.45 + d * 1.1), q0 = g.take(w, h), q = g.take(w, h); g.pass(S.KUWAHARA, q0, { s: cur, r, asp: this.asp }); g.pass(S.KUWAHARA, q, { s: q0, r: r * .6, asp: this.asp }); const thin = p.art.mode === 1 || p.art.mode === 6, sf = this.blur(q0, thin ? .0015 : .0022, w, h, '8'), wd = this.blur(q0, thin ? .005 : .0085, w, h, '8'), photo = cur; step(S.ART, { s0: photo, q, soft: sf, wide: wd, mode: p.art.mode, k: v(p.art.amt), det: v(p.art.detail), asp: this.asp, size: [w, h] }); g.give(q0, q, sf, wd); }
    if (p.effect) { const gl = this.blur(cur, .06, Math.min(w, 420), Math.min(w, 420) / this.asp, '8'); step(S.EFFECT, { glow: gl, mode: p.effect, k: v(p.effectAmt), asp: this.asp, size: [w, h] }); g.give(gl); }
    return { t: cur, own };
  }
  /** Register a ready-made 33-point colour table under an id starting with "@". */
  setLut(id: string, d: Uint8Array) { const o = this.luts.get(id); if (o) this.g.gl.deleteTexture(o); this.luts.set(id, this.g.lut(d, 33)); }
  /** Noise removal and deblurring at full resolution. */
  restore(noise: number, sharp: number, radius = 1.4): HTMLCanvasElement {
    const g = this.g, w = this.w, h = this.h, px = [1 / w, 1 / h], d = g.take(w, h, '16'); if (noise > 0) { const a = g.take(w, h, '16'); g.pass(S.DENOISE, a, { s: this.base!, px, k: noise }); g.pass(S.DENOISE, d, { s: a, px: [1.7 / w, 1.7 / h], k: noise * .8 }); g.give(a); } else g.pass(S.COPY, d, { s: this.base! }); let cur = d;
    if (sharp > 0) { const n = Math.round(2 + sharp * 6), r = radius / h * 1.6; for (let i = 0; i < n; i++) { const e = this.blur(cur, r, w, h), q = g.take(w, h, '16'), t = g.take(w, h, '16'); g.pass(S.RL_RATIO, q, { s: d, est: e }); const c = this.blur(q, r, w, h); g.pass(S.RL_STEP, t, { s: d, cur, corr: c, px, k: .5 + sharp }); g.give(e, q, c); if (cur !== d) g.give(cur); cur = t; } }
    const out = this.toCanvas(cur); g.give(cur); if (cur !== d) g.give(d); return out;
  }
  /** Draw to the visible canvas. */
  render(opt: { full?: boolean; original?: boolean; live?: boolean } = {}) {
    if (!this.base) return; const r = opt.original ? { t: (opt.full || !this.small ? this.base : this.small) as Tex, own: null } : this.run(!!opt.full, !!opt.live);
    if (this.canvas.width !== r.t.w || this.canvas.height !== r.t.h) { this.canvas.width = r.t.w; this.canvas.height = r.t.h; }
    this.g.pass(S.SCREEN, null, { s: r.t }); this.g.give(r.own);
  }
  /** Full-resolution result as a 2D canvas. */
  bake(): HTMLCanvasElement { this.render({ full: true }); const c = mk(this.w, this.h); ctx(c).drawImage(this.canvas, 0, 0); return c; }
  /** Straighten, flip and perspective. */
  transform(u: { ang: number; ph: number; pv: number; zoom: number; flip: [number, number] }, full = false): HTMLCanvasElement {
    const s: Tex = full || !this.small ? this.base! : this.small, t = this.g.take(s.w, s.h); this.g.pass(S.TRANSFORM, t, { s, asp: this.asp, ang: u.ang, ph: u.ph, pv: u.pv, zoom: u.zoom, flip: u.flip });
    const c = this.toCanvas(t); this.g.give(t); return c;
  }
}
