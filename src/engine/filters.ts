/** Original colour looks, each generated as a 33-point 3D LUT from a short recipe. */
type C3 = [number, number, number];
export type Recipe = { id: string; name: string; group: string; c?: number; s?: number; t?: number; ti?: number; f?: number; g?: number; sh?: C3; hi?: C3; skin?: number; mono?: C3; blue?: number; green?: number; roll?: number };
const G = (group: string, l: (Omit<Recipe, 'group' | 'id'>)[]) => l.map(r => ({ ...r, group, id: r.name.toLowerCase().replace(/\W/g, '') }));
export const FILTERS: Recipe[] = [
  ...G('Portrait', [
    { name: 'Dew', g: .12, s: -.06, t: -.01, hi: [.01, .005, .015], skin: .35, f: .03 }, { name: 'Peach Milk', g: .1, t: .05, s: -.04, f: .05, hi: [.03, .01, -.005], skin: .3 },
    { name: 'Porcelain', g: .16, s: -.2, t: -.03, f: .04, skin: .5 }, { name: 'Honeyed', t: .1, g: .05, s: .04, hi: [.025, .01, -.03], skin: .15 },
    { name: 'Petal', g: .08, ti: .05, s: .02, sh: [.02, 0, .02], skin: .25, f: .03 }, { name: 'Bare', c: .06, g: .05, s: -.08, skin: .2 }, { name: 'Studio', c: .16, g: .04, s: -.03, roll: .3, skin: .2 },
  ]),
  ...G('Fresh', [
    { name: 'Morning', g: .13, t: -.04, s: .06, hi: [0, .01, .02], green: .15 }, { name: 'Linen', g: .08, f: .09, s: -.16, t: .03 }, { name: 'Seaglass', t: -.06, ti: -.04, s: .02, f: .04, sh: [-.02, .015, .02], blue: .2 },
    { name: 'Matcha', ti: -.03, t: .02, s: -.06, f: .05, green: -.35, g: .05 }, { name: 'Lychee', g: .12, ti: .03, s: .08, f: .03 }, { name: 'Bluebird', t: -.05, s: .12, c: .06, blue: .35 },
  ]),
  ...G('Film', [
    { name: 'Roll 200', c: .1, t: .05, f: .06, s: .04, sh: [-.01, .015, .01], hi: [.03, .015, -.02], roll: .5 }, { name: 'Roll 400', c: .06, f: .08, s: -.05, ti: -.02, sh: [-.01, .02, .015], hi: [.015, .01, -.01], roll: .6 },
    { name: 'Tungsten', t: -.12, c: .12, s: -.04, sh: [-.02, .01, .05], hi: [.03, .005, -.02], roll: .5 }, { name: 'Matinee', c: .15, s: -.1, sh: [-.03, .02, .03], hi: [.05, .02, -.03], roll: .5 },
    { name: 'Faded Card', f: .16, c: -.08, s: -.2, t: .06, sh: [.03, .01, .02], hi: [.02, .015, -.03] }, { name: 'Expired', f: .1, ti: .05, s: .02, sh: [.03, -.01, .04], hi: [.02, .025, -.04] }, { name: 'Chrome', c: .26, s: .1, blue: .25, roll: .3 },
  ]),
  ...G('Mood', [
    { name: 'Dusk', t: -.03, ti: .05, c: .08, sh: [.01, -.01, .05], hi: [.05, .01, .01] }, { name: 'Ember', t: .13, c: .14, s: .05, sh: [.03, 0, -.02], hi: [.04, .01, -.03], roll: .4 },
    { name: 'Rainy', t: -.09, s: -.28, c: .06, f: .06, sh: [-.01, .01, .03] }, { name: 'Neon Alley', c: .18, s: .16, sh: [-.02, .01, .09], hi: [.05, -.02, .04] }, { name: 'Teal Hour', c: .14, sh: [-.05, .02, .04], hi: [.05, .015, -.04], skin: .1 }, { name: 'Moss', green: -.4, t: .03, c: .1, s: -.08, f: .05, sh: [0, .015, -.01] },
  ]),
  ...G('Food', [{ name: 'Fresh Plate', g: .1, s: .18, t: .04, c: .06 }, { name: 'Toasted', t: .11, s: .1, c: .12, hi: [.02, .01, -.02] }, { name: 'Citrus', g: .08, t: .05, s: .24, green: .2 }, { name: 'Cocoa', t: .08, c: .16, s: -.05, g: -.03, sh: [.02, .005, -.01] }]),
  ...G('Mono', [{ name: 'Silver', mono: [.3, .59, .11], c: .1, f: .03 }, { name: 'Ink', mono: [.42, .48, .1], c: .34 }, { name: 'Pearl', mono: [.55, .38, .07], g: .14, f: .07 }, { name: 'Sepia Letter', mono: [.35, .55, .1], c: .06, f: .06, sh: [.03, .01, -.01], hi: [.05, .02, -.05] }, { name: 'Cold Press', mono: [.25, .6, .15], c: .16, sh: [-.01, 0, .03], hi: [0, .005, .02] }]),
];
/** Endless extra looks: the number in the id is the whole recipe, so a saved id always gives the same filter. */
const NA = ['Sleepy', 'Midnight', 'Salty', 'Golden', 'Lazy', 'Rainy', 'Velvet', 'Lucky', 'Sunday', 'Electric', 'Quiet', 'Cosy', 'Frozen', 'Spicy', 'Lost', 'Toasty'], NB = ['Panda', 'Noodle', 'Laundry', 'Mango', 'Tuk-tuk', 'Balcony', 'Cassette', 'Lagoon', 'Deadline', 'Iced Tea', 'Campus', 'Neon', 'Biscuit', 'Moon', 'Postcard', 'Durian'];
export const surprise = () => 'mix-' + (1 + Math.floor(Math.random() * 999998));
export function mix(seed: number): Recipe {
  let s = seed >>> 0; const R = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }, u = (a: number, b: number) => a + (b - a) * R(), warm = u(-1, 1), tone = u(.006, .045), hue = R() * 6.283, c = (h: number, k: number): C3 => [Math.cos(h) * k, Math.cos(h - 2.094) * k, Math.cos(h + 2.094) * k];
  return { id: 'mix-' + seed, group: 'Surprise', name: `${NA[Math.floor(R() * NA.length)]} ${NB[Math.floor(R() * NB.length)]}`, t: warm * .1, ti: u(-.03, .05), s: u(-.22, .16), c: u(-.04, .2), g: u(0, .13), f: R() < .5 ? u(.02, .1) : 0, roll: R() < .5 ? u(.3, .6) : 0, skin: u(.1, .35), sh: c(hue, tone), hi: c(hue + 3.14 + u(-.6, .6), tone * .8), ...(R() < .08 ? { mono: [.35, .52, .13] as C3 } : {}) };
}
export const byId = (id: string | null) => id?.startsWith('mix-') ? mix(+id.slice(4)) : FILTERS.find(f => f.id === id);
const cl = (v: number) => v < 0 ? 0 : v > 1 ? 1 : v;
export function shade(r: Recipe, a: C3): C3 {
  let c: C3 = [...a]; const lum = (x: C3) => .299 * x[0] + .587 * x[1] + .114 * x[2];
  const warm = cl((c[0] - c[2]) * 3) * cl((c[0] - c[1]) * 5) * cl(1 - Math.abs(c[1] - c[2] - .1) * 3);
  c = c.map(v => 1 - Math.pow(1 - cl(v), 1 + (r.g ?? 0) * 2.2)) as C3;
  if (r.mono) { const v = c[0] * r.mono[0] + c[1] * r.mono[1] + c[2] * r.mono[2]; c = [v, v, v]; }
  const gb = cl((c[1] - Math.max(c[0] * .92, c[2])) * 4), bb = cl((c[2] - Math.max(c[0], c[1] * .92)) * 4), sat = 1 + (r.s ?? 0) + (r.green ?? 0) * gb + (r.blue ?? 0) * bb; let l = lum(c);
  c = c.map(v => l + (v - l) * sat) as C3;
  c = [c[0] * (1 + (r.t ?? 0) * .5) + (r.ti ?? 0) * .4 * l, c[1] * (1 - (r.ti ?? 0) * .7), c[2] * (1 - (r.t ?? 0) * .75) + (r.ti ?? 0) * .4 * l];
  const k = r.c ?? 0; c = c.map(v => { v = cl(v); const s = v * v * (3 - 2 * v); return k >= 0 ? v + (s - v) * k * 1.8 : .5 + (v - .5) * (1 + k * 1.5); }) as C3;
  if (r.roll) c = c.map(v => v > .72 ? .72 + (1 - Math.exp(-(v - .72) / .28)) * .28 * (1 + .55 * (1 - r.roll!)) : v) as C3;
  l = cl(lum(c)); const S = (1 - l) * (1 - l) * 1.6, H = l * l * 1.5;
  c = c.map((v, i) => v + (r.sh?.[i] ?? 0) * S + (r.hi?.[i] ?? 0) * H) as C3;
  if (r.f) c = c.map(v => v * (1 - r.f! * 1.15) + r.f!) as C3;
  if (r.skin) { const q = warm * r.skin, m = lum(c); c = [c[0] + (m + (1 - m) * .5 - c[0]) * q * .3, c[1] + (m + (1 - m) * .32 - c[1]) * q * .35, c[2] + (m + (1 - m) * .3 - c[2]) * q * .35]; }
  return c.map(cl) as C3;
}
export function buildLut(r: Recipe, n = 33) {
  const d = new Uint8Array(n * n * n * 4); let i = 0;
  for (let b = 0; b < n; b++) for (let g = 0; g < n; g++) for (let q = 0; q < n; q++) { const c = shade(r, [q / (n - 1), g / (n - 1), b / (n - 1)]); d[i++] = c[0] * 255 + .5; d[i++] = c[1] * 255 + .5; d[i++] = c[2] * 255 + .5; d[i++] = 255; }
  return d;
}
