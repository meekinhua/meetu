import { ctx, mk } from '../engine/engine';
import type { Editor, P } from '../editor';
import { btn, chips, h, ibtn, sec, slider, toast } from '../ui';

/** A paintable mask with a tinted overlay. White alpha = selected. */
export class MaskPad {
  mask: HTMLCanvasElement; ov: HTMLCanvasElement; size = 34; erase = false; hard = .75; onEnd?: () => void; private ring: HTMLElement; private hist: ImageData[] = [];
  constructor(public ed: Editor, public tint = 'rgba(255,90,54,.55)', init?: HTMLCanvasElement) {
    const { width: w, height: hh } = ed.base, k = Math.min(1, 1600 / Math.max(w, hh)); this.mask = mk(w * k, hh * k); this.ov = mk(w * k, hh * k); this.ov.className = 'ov'; if (init) this.fromGrey(init);
    this.ring = h('div', { class: 'ring' }); ed.layer.append(this.ov, this.ring); this.paint(); ed.stage.addEventListener('pointermove', this.hover);
  }
  private hover = (e: PointerEvent) => { const p = this.ed.point(e), d = this.r * 2 / this.mask.width * 100; Object.assign(this.ring.style, { left: p.x * 100 + '%', top: p.y * 100 + '%', width: d + '%', display: e.pointerType === 'touch' ? 'none' : 'block' }); };
  /** Brush radius in mask pixels; stays the same size on screen when zoomed. */
  get r() { return (6 + this.size * .8) / this.ed.px * this.mask.width; }
  fromGrey(g: HTMLCanvasElement) { const x = ctx(this.mask, true), t = mk(this.mask.width, this.mask.height), y = ctx(t, true); y.drawImage(g, 0, 0, t.width, t.height); const d = y.getImageData(0, 0, t.width, t.height), a = d.data; for (let i = 0; i < a.length; i += 4) { a[i + 3] = a[i]; a[i] = a[i + 1] = a[i + 2] = 255; } x.putImageData(d, 0, 0); }
  toGrey() { const c = mk(this.mask.width, this.mask.height), x = ctx(c); x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height); x.drawImage(this.mask, 0, 0); return c; }
  stroke(a: P, b: P) {
    const x = ctx(this.mask), r = this.r, W = this.mask.width, H = this.mask.height, n = Math.max(1, Math.ceil(Math.hypot((a.x - b.x) * W, (a.y - b.y) * H) / (r * .3))); x.globalCompositeOperation = this.erase ? 'destination-out' : 'source-over';
    for (let i = 0; i <= n; i++) { const t = i / n, cx = (b.x + (a.x - b.x) * t) * W, cy = (b.y + (a.y - b.y) * t) * H, g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, '#fff'); g.addColorStop(this.hard, '#fff'); g.addColorStop(1, '#fff0'); x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); } x.globalCompositeOperation = 'source-over'; this.paint();
  }
  paint() { const x = ctx(this.ov); x.globalCompositeOperation = 'copy'; x.drawImage(this.mask, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = this.tint; x.fillRect(0, 0, this.ov.width, this.ov.height); x.globalCompositeOperation = 'source-over'; }
  clear() { ctx(this.mask).clearRect(0, 0, this.mask.width, this.mask.height); this.paint(); }
  snap() { if (this.hist.length > 12) this.hist.shift(); this.hist.push(ctx(this.mask).getImageData(0, 0, this.mask.width, this.mask.height)); }
  undo() { const d = this.hist.pop(); if (d) { ctx(this.mask).putImageData(d, 0, 0); this.paint(); this.onEnd?.(); } }
  handlers() { return { down: (p: P) => { this.snap(); this.stroke(p, p); }, move: (p: P, q: P) => this.stroke(p, q), up: () => this.onEnd?.() }; }
  close() { this.ed.stage.removeEventListener('pointermove', this.hover); }
  controls(add = 'Add', sub = 'Erase') { return sec('Brush', chips([{ v: 0, label: add }, { v: 1, label: sub }], 0, v => { this.erase = !!v; }), slider('Brush size', this.size, v => { this.size = v; }, { min: 2, max: 140, reset: 34 })); }
}
/** Tint a mask canvas (alpha) with a fill. */
export function fillMask(mask: HTMLCanvasElement, fill: string, w: number, hh: number) { const c = mk(w, hh), x = ctx(c); x.imageSmoothingQuality = 'high'; x.drawImage(mask, 0, 0, w, hh); x.globalCompositeOperation = 'source-in'; x.fillStyle = fill; x.fillRect(0, 0, w, hh); return c; }
export function previewCanvas(ed: Editor, max = 1600) { const k = Math.min(1, max / Math.max(ed.base.width, ed.base.height)), c = mk(ed.base.width * k, ed.base.height * k); ctx(c).drawImage(ed.base, 0, 0, c.width, c.height); return c; }

/** "My looks": settings the user saves once and reuses on any photo. Kept in this browser. */
export function mine<T>(key: string, get: () => T, use: (v: T) => void): HTMLElement {
  type S = { n: string; v: T }; const id = 'meetu-' + key, read = (): S[] => { try { return JSON.parse(localStorage.getItem(id) ?? '[]'); } catch { return []; } }, write = (l: S[]) => { try { localStorage.setItem(id, JSON.stringify(l)); return true; } catch { toast('This browser blocked saving'); return false; } }, row = h('div', { class: 'row wrap' });
  const show = () => { const l = read(); row.replaceChildren(...l.map((s, i) => h('span', { class: 'saved' }, h('button', { type: 'button', class: 'chip', onclick: () => use(structuredClone(s.v)) }, s.n), ibtn('x', 'Delete ' + s.n, () => { const k = read(); k.splice(i, 1); write(k); show(); }))), btn('Save current', () => { const k = read(); if (k.length >= 12) { toast('Delete a saved look first'); return; } let n = k.length + 1; while (k.some(s => s.n === 'Mine ' + n)) n++; if (write([...k, { n: 'Mine ' + n, v: structuredClone(get()) }])) { show(); toast('Saved. Use it on any photo.'); } }, 'ghost', 'plus')); };
  show(); return sec('My looks', row);
}
