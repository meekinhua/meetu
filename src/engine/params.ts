export type RGB = [number, number, number];
export const hex = (s: string): RGB => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16) / 255) as RGB;

/** Every slider in the app. Two-way sliders run -100..100, the rest 0..100. */
export const SKIN = { smooth: 0, texture: 45, even: 0, bright: 0, rosy: 0, matte: 0, dewy: 0, darkCircle: 0, smile_lines: 0, teeth: 0, eyeBright: 0, eyeDetail: 0 };
export const SHAPE = {
  slim: 0, vline: 0, jaw: 0, cheekbone: 0, chin: 0, forehead: 0, headSize: 0,
  eyeSize: 0, eyeHeight: 0, eyeWidth: 0, eyeGap: 0, eyeTilt: 0,
  noseWidth: 0, noseLength: 0, noseTip: 0, noseBridge: 0,
  mouthSize: 0, lipFull: 0, smile: 0, mouthY: 0, browY: 0, browTilt: 0,
};
export const COLOR = {
  exposure: 0, brilliance: 0, contrast: 0, highlights: 0, shadows: 0, whites: 0, blacks: 0, temp: 0, tint: 0,
  vibrance: 0, saturation: 0, clarity: 0, sharpen: 0, dehaze: 0, fade: 0, grain: 0, vignette: 0,
};
export type Makeup = {
  lip: { on: number; color: string; gloss: number }; blush: { on: number; color: string; style: number };
  brow: { on: number; color: string }; shadow: { on: number; color: string; color2: string };
  liner: { on: number; style: number }; lash: { on: number }; iris: { on: number; color: string; size: number };
  contour: { on: number }; glow: { on: number };
};
export const MAKEUP: Makeup = {
  lip: { on: 0, color: '#c2424f', gloss: 30 }, blush: { on: 0, color: '#f08a86', style: 0 }, brow: { on: 0, color: '#4a3429' },
  shadow: { on: 0, color: '#c98a72', color2: '#6b4038' }, liner: { on: 0, style: 0 }, lash: { on: 0 },
  iris: { on: 0, color: '#7a5a3c', size: 100 }, contour: { on: 0 }, glow: { on: 0 },
};
export type Params = {
  skin: typeof SKIN; shape: typeof SHAPE; color: typeof COLOR; makeup: Makeup;
  filter: string | null; filterAmt: number; effect: number; effectAmt: number;
  hsl: number[]; curves: [number, number][][]; blur: number; blurShape: number; face: number;
  flash: { on: number; look: number; snow: number; seed: number }; art: { mode: number; amt: number; detail: number };
};
export const fresh = (): Params => ({
  skin: { ...SKIN }, shape: { ...SHAPE }, color: { ...COLOR }, makeup: structuredClone(MAKEUP),
  filter: null, filterAmt: 80, effect: 0, effectAmt: 60, hsl: new Array(24).fill(0),
  curves: [0, 1, 2, 3].map(() => [[0, 0], [1, 1]] as [number, number][]), blur: 0, blurShape: 0, face: -1, flash: { on: 0, look: 0, snow: 0, seed: 0 }, art: { mode: 0, amt: 100, detail: 50 },
});
