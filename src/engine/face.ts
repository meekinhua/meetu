import type { Params } from './params';
export type Pt = [number, number, number?];
export type Face = Pt[];

export const OVAL = [10,338,297,332,284,251,389,356,454,323,361,288,397,365,379,378,400,377,152,148,176,149,150,136,172,58,132,93,234,127,162,21,54,103,67,109];
const LIP_O = [61,146,91,181,84,17,314,405,321,375,291,409,270,269,267,0,37,39,40,185];
const LIP_I = [78,95,88,178,87,14,317,402,318,324,308,415,310,311,312,13,82,81,80,191];
type Side = { out: number; up: number[]; low: number[]; iris: number; browT: number[]; browB: number[]; bag: number[]; fold: number[]; cheek: number; ear: number; side: number; bone: number[]; hollow: number[] };
const R: Side = { out: 33, up: [33,246,161,160,159,158,157,173,133], low: [133,155,154,153,145,144,163,7,33], iris: 468, browT: [70,63,105,66,107], browB: [55,65,52,53,46], bag: [111,117,118,119,120,121,128], fold: [129,203,206,216,212], cheek: 50, ear: 234, side: -1, bone: [116,117,118], hollow: [93,137,147,187] };
const L: Side = { out: 263, up: [263,466,388,387,386,385,384,398,362], low: [362,382,381,380,374,373,390,249,263], iris: 473, browT: [300,293,334,296,336], browB: [285,295,282,283,276], bag: [340,346,347,348,349,350,357], fold: [358,423,426,436,432], cheek: 280, ear: 454, side: 1, bone: [345,346,347], hollow: [323,366,376,411] };
export const SKIN_SAMPLES = [50, 280, 205, 425, 101, 330, 151, 108, 337, 36, 266];
export const LIP_SAMPLES = [17, 84, 314, 37, 267, 40, 270, 181, 405];

// ---------- models ----------
function frame(src: string, fn: string): Promise<any> {
  return new Promise((res, rej) => {
    const f = document.createElement('iframe'); f.src = src; f.tabIndex = -1; f.setAttribute('aria-hidden', 'true');
    f.style.cssText = 'position:fixed;width:2px;height:2px;left:-10px;top:0;border:0;opacity:0;pointer-events:none';
    f.onload = () => { const w = f.contentWindow as any; w && w[fn] ? res(w) : rej(new Error('Model page failed to load')); };
    f.onerror = rej; document.body.append(f);
  });
}
let faceW: Promise<any> | null = null, segW: Promise<any> | null = null, lock: Promise<unknown> = Promise.resolve();
const serial = <T>(f: () => Promise<T>): Promise<T> => { const p = lock.then(f, f); lock = p.catch(() => {}); return p; };
const fit = (src: CanvasImageSource, w: number, h: number, max: number, crop?: [number, number, number, number]) => {
  const [cx, cy, cw, ch] = crop ?? [0, 0, w, h], k = Math.min(1, max / Math.max(cw, ch)), c = document.createElement('canvas');
  c.width = Math.round(cw * k); c.height = Math.round(ch * k); const x = c.getContext('2d')!; x.imageSmoothingQuality = 'high';
  x.drawImage(src, cx, cy, cw, ch, 0, 0, c.width, c.height); return c;
};
/** Finds faces. The detector is tuned for near faces, so smaller ones are searched for in overlapping tiles, each round finer than the last. `all` runs every round to catch people in the background too. */
export async function detectFaces(src: CanvasImageSource, w: number, h: number, all = false): Promise<Face[]> {
  faceW ??= frame('ml/face.html', 'detect'); const win = await faceW, wide = (f: Face) => Math.hypot((f[234][0] - f[454][0]) * w, (f[234][1] - f[454][1]) * h);
  return serial(async () => {
    const out: Face[] = await win.detect(fit(src, w, h, 1024), 6, false); if (out.length && !all) return out;
    for (const t of [.62, .32]) {
      const s = Math.min(w, h) * t, at = (L: number) => { const n = Math.max(1, Math.ceil((L - s) / (s * .5)) + 1); return Array.from({ length: n }, (_, i) => n > 1 ? (L - s) * i / (n - 1) : 0); };
      for (const y of at(h)) for (const x of at(w)) for (const l of await win.scan(fit(src, w, h, 512, [x, y, s, s])) as Face[]) {
        const m = l.map(p => [(x + p[0] * s) / w, (y + p[1] * s) / h, p[2]] as Pt), xs = OVAL.map(i => m[i][0] * w), ys = OVAL.map(i => m[i][1] * h);
        if (Math.min(...xs) < x + 2 && x > 1 || Math.max(...xs) > x + s - 2 && x + s < w - 1 || Math.min(...ys) < y + 2 && y > 1 || Math.max(...ys) > y + s - 2 && y + s < h - 1) continue; // cut by the tile; a neighbour has it whole
        const k = wide(m); if (!out.some(o => Math.hypot((o[1][0] - m[1][0]) * w, (o[1][1] - m[1][1]) * h) < Math.max(k, wide(o)) * .7)) out.push(m);
      }
      if (out.length && !all) break;
    }
    return out.sort((a, b) => wide(b) - wide(a)).slice(0, all ? 24 : 6);
  });
}
export async function detectVideo(src: CanvasImageSource): Promise<Face[]> { faceW ??= frame('ml/face.html', 'detect'); return (await faceW).detect(src, 2, true); }
/** Person mask as a small greyscale canvas (white = person). */
export async function segment(src: CanvasImageSource, w: number, h: number): Promise<HTMLCanvasElement> {
  segW ??= frame('ml/seg.html', 'segment'); const win = await segW;
  return serial(async () => {
    const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d', { willReadFrequently: true })!, base = fit(src, w, h, 768), sum = new Float32Array(65536);
    for (const flip of [false, true]) {
      let im = base; if (flip) { im = document.createElement('canvas'); im.width = base.width; im.height = base.height; const y = im.getContext('2d')!; y.translate(im.width, 0); y.scale(-1, 1); y.drawImage(base, 0, 0); }
      const m: HTMLCanvasElement = await win.segment(im); x.clearRect(0, 0, 256, 256); x.drawImage(m, 0, 0, 256, 256); const a = x.getImageData(0, 0, 256, 256).data; let opaque = true;
      for (let i = 3; i < a.length; i += 4) if (a[i] < 250) { opaque = false; break; }
      for (let i = 0; i < 65536; i++) sum[flip ? (i | 255) - (i & 255) : i] += a[i * 4 + (opaque ? 0 : 3)];
    }
    const d = x.createImageData(256, 256); for (let i = 0; i < 65536; i++) { d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = Math.min(255, sum[i] * .5); d.data[i * 4 + 3] = 255; }
    x.putImageData(d, 0, 0); return c;
  });
}

/** 33 body points [x, y, z, visibility] of the main person. This model is only fetched when a body tool is first opened. */
let poseW: Promise<any> | null = null;
export async function detectPose(src: CanvasImageSource, w: number, h: number): Promise<number[][] | null> {
  poseW ??= frame('ml/pose.html', 'pose').catch(e => { poseW = null; throw e; }); const win = await poseW; return serial(async () => win.pose(fit(src, w, h, 1024)));
}

// ---------- geometry ----------
type V = [number, number];
const geo = (f: Face, asp: number) => {
  const p = (i: number): V => [f[i][0] * asp, f[i][1]];
  const dist = (a: number, b: number) => Math.hypot(p(a)[0] - p(b)[0], p(a)[1] - p(b)[1]);
  const mid = (...ids: number[]): V => [ids.reduce((s, i) => s + p(i)[0], 0) / ids.length, ids.reduce((s, i) => s + p(i)[1], 0) / ids.length];
  const a = p(33), b = p(263), ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
  return { p, dist, mid, ang, W: Math.max(dist(234, 454), dist(10, 152) * .62), H: dist(10, 152) };
};
export const faceWidth = (f: Face, asp: number) => geo(f, asp).W;
const pick = (faces: Face[], i: number) => i < 0 ? faces : faces.filter((_, k) => k === i);

/** Turn the reshape sliders into a list of smooth local moves (3 texels each). */
export function buildWarps(faces: Face[], s: Params['shape'], asp: number, sel: number): Float32Array {
  const out: number[] = [];
  for (const f of pick(faces, sel)) {
    const g = geo(f, asp), { p, W, H, mid } = g, cs = Math.cos(g.ang), sn = Math.sin(g.ang);
    const add = (c: V, rx: number, ry: number, dx: number, dy: number, sx = 0, sy = 0) => { if (dx || dy || sx || sy) out.push(c[0], c[1], rx, ry, dx, dy, sx, sy, cs, sn, 0, 0); };
    const v = Object.fromEntries(Object.entries(s).map(([k, n]) => [k, n / 100])) as typeof s;
    const both = (ids: [number, number][], r: number, dx: number, dy = 0) => ids.forEach(([a, b]) => { add(p(a), r, r, dx, dy); add(p(b), r, r, -dx, dy); });
    both([[132, 361], [58, 288], [172, 397], [136, 365]], W * .33, v.slim * W * .021);
    both([[172, 397], [136, 365], [150, 379], [149, 378]], W * .28, v.vline * W * .023, -v.vline * W * .004);
    both([[58, 288], [172, 397]], W * .26, v.jaw * W * .034);
    both([[234, 454], [93, 323]], W * .27, v.cheekbone * W * .03);
    add(p(152), W * .5, H * .26, 0, v.chin * H * .06);
    add(p(10), W * .7, H * .32, 0, -v.forehead * H * .06);
    add(mid(10, 152, 234, 454), W * 1.25, H * 1.2, 0, 0, v.headSize * .2, v.headSize * .2);
    for (const e of [R, L]) {
      const c = mid(e.up[0], e.up[8], e.up[4], e.low[4]), w = Math.max(g.dist(e.up[0], e.up[8]), W * .16);
      add(c, w * 1.05, w * .9, 0, 0, v.eyeSize * .3 + v.eyeWidth * .26, v.eyeSize * .3 + v.eyeHeight * .36);
      add(c, w * 1.15, w * .95, e.side * v.eyeGap * w * .13, 0);
      add(p(e.out), w * .75, w * .7, 0, -v.eyeTilt * w * .14);
      const b = mid(...e.browT, ...e.browB);
      add(b, W * .3, H * .12, 0, -v.browY * H * .032); add(p(e.browT[0]), W * .2, H * .12, 0, -v.browTilt * H * .034);
    }
    add(mid(1, 2, 129, 358), W * .29, W * .2, 0, 0, -v.noseWidth * .32, 0);
    add(mid(6, 197), W * .19, H * .2, 0, 0, -v.noseBridge * .3, 0);
    add(p(4), W * .15, W * .13, 0, 0, -v.noseTip * .25, -v.noseTip * .2);
    add(mid(1, 2), W * .28, H * .17, 0, v.noseLength * H * .035);
    const m = mid(61, 291, 0, 17), mw = Math.max(g.dist(61, 291), W * .28);
    add(m, mw * .95, mw * .7, 0, 0, v.mouthSize * .26, v.mouthSize * .26);
    add(m, mw * .8, mw * .42, 0, 0, 0, v.lipFull * .4);
    add(m, mw * 1.05, mw * .7, 0, v.mouthY * H * .03);
    add(p(61), mw * .42, mw * .42, -v.smile * mw * .035, -v.smile * mw * .1); add(p(291), mw * .42, mw * .42, v.smile * mw * .035, -v.smile * mw * .1);
  }
  return new Float32Array(out);
}

// ---------- region masks ----------
type Ctx = CanvasRenderingContext2D;
/** Paint a feathered shape. Uses the canvas shadow as the blur, which every browser supports. */
function soft(x: Ctx, color: string, blur: number, path: (x: Ctx) => void, opt: { stroke?: number; op?: GlobalCompositeOperation; a?: number; rule?: CanvasFillRule } = {}) {
  const off = x.canvas.width * 3; x.save(); x.globalCompositeOperation = opt.op ?? 'lighter'; x.globalAlpha = opt.a ?? 1;
  x.shadowColor = color; x.shadowBlur = Math.max(.6, blur * 2); x.shadowOffsetX = off; x.translate(-off, 0); x.beginPath(); path(x);
  if (opt.stroke) { x.lineWidth = opt.stroke; x.lineCap = x.lineJoin = 'round'; x.strokeStyle = '#000'; x.stroke(); } else { x.fillStyle = '#000'; x.fill(opt.rule ?? 'nonzero'); }
  x.restore();
}
const closed = (x: Ctx, q: V[]) => { const n = q.length, m = (i: number): V => [(q[i % n][0] + q[(i + 1) % n][0]) / 2, (q[i % n][1] + q[(i + 1) % n][1]) / 2]; x.moveTo(...m(0)); for (let i = 1; i <= n; i++) x.quadraticCurveTo(...q[i % n], ...m(i)); x.closePath(); };
const open = (x: Ctx, q: V[]) => { x.moveTo(...q[0]); for (let i = 1; i < q.length - 1; i++) x.quadraticCurveTo(...q[i], (q[i][0] + q[i + 1][0]) / 2, (q[i][1] + q[i + 1][1]) / 2); x.lineTo(...q[q.length - 1]); };
const RED = '#f00', GRN = '#0f0', BLU = '#00f';

/** Six RGB mask sheets; channel meaning is listed in shaders.ts. */
export function drawMasks(cv: HTMLCanvasElement[], faces: Face[], w: number, h: number, sel: number, blushStyle: number, linerStyle: number, lens = 1) {
  const asp = w / h, xs = cv.map(c => { c.width = w; c.height = h; const x = c.getContext('2d')!; x.fillStyle = '#000'; x.fillRect(0, 0, w, h); return x; });
  for (const f of pick(faces, sel)) {
    const g = geo(f, asp), P = (i: number): V => [f[i][0] * w, f[i][1] * h], W = g.W * h, ps = (a: number[]) => a.map(P);
    const mix = (a: V, b: V, t: number): V => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], up: V = [Math.sin(g.ang), -Math.cos(g.ang)];
    const lift = (a: V, d: number): V => [a[0] + up[0] * d * W, a[1] + up[1] * d * W], rgt: V = [Math.cos(g.ang), Math.sin(g.ang)];
    const eye = (e: Side) => [...ps(e.up), ...ps(e.low).slice(1, -1)], [m1, m2, m3, m4, m5] = xs;
    const oval = OVAL.map((id, i) => { const q = P(id), t = Math.max(0, Math.cos((i / OVAL.length) * Math.PI * 2)); return lift(q, t * .09); });
    soft(m1, RED, W * .025, x => closed(x, oval));
    for (const e of [R, L]) {
      soft(m1, '#000', W * .008, x => closed(x, eye(e)), { op: 'source-over' }); soft(m1, '#000', W * .008, x => closed(x, eye(e)), { op: 'source-over', stroke: W * .02 });
      soft(m1, '#000', W * .012, x => closed(x, [...ps(e.browT), ...ps(e.browB)]), { op: 'source-over', a: .85 });
    }
    soft(m1, '#000', W * .008, x => closed(x, ps(LIP_O)), { op: 'source-over' });
    for (const n of [[98, 97, 60, 99], [327, 326, 290, 328]]) soft(m1, '#000', W * .008, x => closed(x, ps(n)), { op: 'source-over', a: .7 });
    soft(m1, GRN, W * .005, x => { closed(x, ps(LIP_O)); closed(x, ps(LIP_I)); }, { rule: 'evenodd' });
    if (g.dist(13, 14) > g.W * .012) soft(m1, BLU, W * .004, x => closed(x, ps(LIP_I)));
    for (const e of [R, L]) {
      const isOpen = g.dist(e.up[4], e.low[4]) > g.W * .016, o = P(e.out), inn = P(e.up[8]), ew = Math.hypot(o[0] - inn[0], o[1] - inn[1]);
      if (isOpen) soft(m2, RED, W * .003, x => closed(x, eye(e)));
      const lo = ps(e.low).reverse().map(q => lift(q, -.022)); // outer -> inner, just under the lashes
      soft(m2, GRN, W * .02, x => closed(x, [...lo, ...ps(e.bag).reverse().map((q, i) => mix(q, lo[Math.max(0, 8 - i)], .25))]));
      soft(m2, BLU, W * .014, x => open(x, ps(e.fold)), { stroke: W * .035 });
      if (isOpen && f[e.iris]) {
        const c = P(e.iris), r = [1, 2, 3, 4].reduce((s, k) => s + Math.hypot(P(e.iris + k)[0] - c[0], P(e.iris + k)[1] - c[1]), 0) / 4;
        m3.save(); m3.beginPath(); closed(m3, eye(e)); m3.clip(); soft(m3, RED, r * .12, x => x.arc(c[0], c[1], r * .96 * lens, 0, 7)); m3.restore();
      }
      const hol = ps(e.hollow); soft(m3, GRN, W * .04, x => open(x, hol), { stroke: W * .07, a: .85 });
      soft(m3, GRN, W * .035, x => open(x, ps(e === R ? [58, 172, 136, 150] : [288, 397, 365, 379])), { stroke: W * .04, a: .6 });
      soft(m3, GRN, W * .012, x => open(x, [mix(P(e.up[8]), P(6), .45), P(e === R ? 198 : 420), P(e === R ? 129 : 358)]), { stroke: W * .02, a: .4 });
      soft(m3, BLU, W * .025, x => open(x, ps(e.bone).map(q => lift(q, -.005))), { stroke: W * .035, a: .9 });
      soft(m3, BLU, W * .012, x => open(x, ps(e.browB).slice(1, 4).map(q => lift(q, -.022))), { stroke: W * .012, a: .6 });
      // blush: 0 apple, 1 lifted, 2 sun-kissed, 3 under-eye
      const ck = P(e.cheek), bl = (c: V, rx: number, ry: number, rot: number, a: number) => soft(m4, RED, W * .055, x => x.ellipse(c[0], c[1], W * rx, W * ry, g.ang + rot, 0, 7), { a });
      if (blushStyle === 0) bl(mix(ck, P(e === R ? 205 : 425), .35), .07, .055, 0, .9);
      if (blushStyle === 1) bl(mix(ck, P(e === R ? 116 : 345), .45), .11, .038, -e.side * .55, .95);
      if (blushStyle === 2) { bl(mix(ck, P(5), .15), .1, .04, 0, .8); if (e === R) bl(P(5), .09, .025, 0, .55); }
      if (blushStyle === 3) bl(mix(P(e === R ? 118 : 347), P(e.low[4]), .15), .085, .028, 0, .9);
      soft(m4, GRN, W * .008, x => closed(x, [...ps(e.browT), ...ps(e.browB)]), { a: .95 });
      // liner: thickens towards the outer corner, optional wing
      const lid = ps(e.up).map((q, i) => lift(q, .003 + .004 * Math.max(0, 1 - i / 7))), wing = [0, .055, .1][linerStyle] ?? 0, dir = e.side;
      const tip: V = lift([o[0] + rgt[0] * dir * W * (wing + .012), o[1] + rgt[1] * dir * W * (wing + .012)], wing * .55 + .006);
      const top = lid.map((q, i) => lift(q, .013 * Math.pow(1 - i / 8, .8) + .002));
      soft(m4, BLU, W * .0022, x => { x.moveTo(...tip); for (const q of top) x.lineTo(...q); for (const q of [...lid].reverse()) x.lineTo(...q); x.closePath(); });
      // eyeshadow: wash up to the crease, deeper outer corner
      const lidUp = ps(e.up), brow = ps(e.browB).reverse(), crease = lidUp.map((q, i) => mix(q, brow[Math.min(4, Math.round(i / 2))], .55));
      soft(m5, RED, W * .018, x => closed(x, [lift([o[0] + rgt[0] * dir * W * .04, o[1] + rgt[1] * dir * W * .04], .02), ...crease, ...[...lidUp].reverse()]), { a: .95 });
      soft(m5, GRN, W * .012, x => open(x, [lift([o[0] + rgt[0] * dir * W * .022, o[1] + rgt[1] * dir * W * .022], .016), ...lidUp.slice(0, 6).map((q, i) => lift(q, .012 - i * .001))]), { stroke: W * .022, a: .9 });
      soft(m5, GRN, W * .008, x => open(x, ps(e.low).reverse().slice(0, 4).map(q => lift(q, -.008))), { stroke: W * .008, a: .5 });
      lashes(xs[5], ps(e.up), up, rgt, dir, ew);
    }
    soft(m3, BLU, W * .01, x => open(x, ps([168, 6, 197, 195, 5])), { stroke: W * .018 }); soft(m3, BLU, W * .012, x => x.arc(...P(4), W * .012, 0, 7), { a: .8 });
    soft(m3, BLU, W * .006, x => open(x, ps([37, 0, 267]).map(q => lift(q, .008))), { stroke: W * .006, a: .7 }); soft(m3, BLU, W * .03, x => x.arc(...P(199), W * .03, 0, 7), { a: .5 });
    soft(m3, GRN, W * .04, x => open(x, [21, 54, 103].map(i => lift(P(i), .06))), { stroke: W * .05, a: .5 }); soft(m3, GRN, W * .04, x => open(x, [251, 284, 332].map(i => lift(P(i), .06))), { stroke: W * .05, a: .5 });
  }
}
/** Tapered curved lashes fanning outwards along the upper lid. */
function lashes(x: Ctx, lid: V[], up: V, rgt: V, dir: number, ew: number) {
  const at = (t: number): V => { const f = t * (lid.length - 1), i = Math.min(lid.length - 2, Math.floor(f)), k = f - i; return [lid[i][0] + (lid[i + 1][0] - lid[i][0]) * k, lid[i][1] + (lid[i + 1][1] - lid[i][1]) * k]; };
  x.fillStyle = RED;
  for (let i = 0; i < 26; i++) {
    const t = .01 + i / 25 * .88, b = at(t), len = ew * (.2 - .1 * t) * (.8 + .35 * Math.abs(Math.sin(i * 2.4))), lean = dir * (.95 - 1.35 * t), wd = ew * .011;
    const d: V = [up[0] + rgt[0] * lean, up[1] + rgt[1] * lean], n = Math.hypot(...d), e: V = [b[0] + d[0] / n * len, b[1] + d[1] / n * len];
    const c: V = [b[0] + rgt[0] * lean * len * .55 + up[0] * len * .2, b[1] + rgt[1] * lean * len * .55 + up[1] * len * .2];
    x.beginPath(); x.moveTo(b[0] - rgt[0] * wd, b[1] - rgt[1] * wd); x.quadraticCurveTo(c[0] - rgt[0] * wd * .6, c[1] - rgt[1] * wd * .6, ...e); x.quadraticCurveTo(c[0] + rgt[0] * wd * .6, c[1] + rgt[1] * wd * .6, b[0] + rgt[0] * wd, b[1] + rgt[1] * wd); x.fill();
  }
}
