import { cleanMatte } from './engine/pix';
import { Engine, ctx, mk } from './engine/engine';
import { fresh } from './engine/params';
import { detectFaces, segment, type Face } from './engine/face';
import { btn, busy, confirmBox, h, ibtn, saveDialog, toast, toBlob } from './ui';
import { icon } from './icons';
import { putDraft } from './store';
import { TOOLS, GROUPS } from './tools';

export type P = { x: number; y: number; e: PointerEvent };
export type Session = { panel: HTMLElement; apply?: () => HTMLCanvasElement | null | Promise<HTMLCanvasElement | null>; close?: () => void; down?: (p: P) => void; move?: (p: P, q: P) => void; up?: (p: P) => void; resize?: () => void; wide?: boolean };
export type Tool = { id: string; name: string; icon: string; group: string; face?: boolean; open: (ed: Editor) => Session | Promise<Session> };

export class Editor {
  engine = new Engine(); root: HTMLElement; base: HTMLCanvasElement; original: HTMLCanvasElement;
  private hist: HTMLCanvasElement[] = []; private at = 0; faces: Face[] | null = null; private rawMatte: HTMLCanvasElement | null = null; matte: HTMLCanvasElement | null = null;
  stage: HTMLElement; view: HTMLElement; layer: HTMLElement; private alt: HTMLCanvasElement | null = null; private panel: HTMLElement; private rail: HTMLElement;
  private session: Session | null = null; private tool: Tool | null = null; private z = 1; private ox = 0; private oy = 0; private fitW = 1; private fitH = 1; private raf = 0; private idle = 0; private ro: ResizeObserver;
  private bUndo: HTMLButtonElement; private bRedo: HTMLButtonElement; private draftId: number;  private rev = 0; private keys: (e: KeyboardEvent) => void; dirty = false;
  constructor(img: HTMLCanvasElement, private exit: () => void, id?: number, private group = 'Retouch') {
    this.base = this.original = img; this.hist = [img]; this.draftId = id ?? Date.now();
    this.layer = h('div', { class: 'layer' }); this.view = h('div', { class: 'view' }, this.engine.canvas, this.layer); this.stage = h('div', { class: 'stage' }, this.view);
    this.panel = h('div', { class: 'panel' }); this.rail = h('nav', { class: 'rail', 'aria-label': 'Tools' });
    this.bUndo = ibtn('undo', 'Undo', () => this.go(-1)); this.bRedo = ibtn('redo', 'Redo', () => this.go(1));
    const cmp = ibtn('compare', 'Hold to compare', () => {}); const on = (e: Event) => { e.preventDefault(); this.compare(true); }, off = () => this.compare(false);
    cmp.addEventListener('pointerdown', on); for (const k of ['pointerup', 'pointerleave', 'pointercancel']) cmp.addEventListener(k, off); cmp.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') on(e); }); cmp.addEventListener('keyup', off);
    const top = h('header', { class: 'top' }, ibtn('back', 'Back to home', () => this.leave()), h('div', { class: 'mid' }, this.bUndo, this.bRedo, cmp), btn('Save', () => saveDialog(this.base), 'pri', 'save'));
    this.root = h('main', { class: 'editor' }, top, this.stage, h('aside', { class: 'side' }, this.panel, this.rail));
    this.gestures(); this.ro = new ResizeObserver(() => this.fit()); this.ro.observe(this.stage);
    this.keys = e => { if ((e.target as HTMLElement).matches?.('input,textarea') || document.querySelector('dialog[open]')) return; const m = e.ctrlKey || e.metaKey; if (m && e.key.toLowerCase() === 'z') { e.preventDefault(); this.go(e.shiftKey ? 1 : -1); } else if (m && e.key.toLowerCase() === 'y') { e.preventDefault(); this.go(1); } else if (e.key === 'Escape' && this.session) this.closeTool(); };
    addEventListener('keydown', this.keys); this.load(); this.drawRail(); this.history();
  }
  // ---------- picture state ----------
  private load() { this.rev++; this.engine.p = fresh(); this.engine.setField(null); this.engine.extra = new Float32Array(); this.engine.setMatte(null); this.engine.setBase(this.base, this.base.width, this.base.height); this.engine.faces = []; this.faces = null; this.rawMatte = this.matte = null; this.engine.render({ full: true }); this.fit(); }
  async needFaces(): Promise<Face[]> { if (this.faces) return this.faces; const r = this.rev, f = await detectFaces(this.base, this.base.width, this.base.height); if (r === this.rev) { this.faces = f; this.engine.setFaces(f, this.base); } return f; }
  async needMatte(): Promise<HTMLCanvasElement> { if (this.matte) return this.matte; this.rawMatte ??= await segment(this.base, this.base.width, this.base.height); this.matte = cleanMatte(this.engine.refineMatte(this.rawMatte), this.base); this.draw(true); return this.matte; }
  commit(c: HTMLCanvasElement) {
    this.hist.splice(this.at + 1); this.hist.push(c); let px = this.hist.reduce((s, k) => s + k.width * k.height, 0); while (px > 110e6 && this.hist.length > 3) { px -= this.hist[0].width * this.hist[0].height; this.hist.shift(); }
    this.at = this.hist.length - 1; this.base = c; this.dirty = true; this.load(); this.history(); this.draft();
  }
  private go(d: number) { if (this.session) { this.closeTool(); return; } const n = this.at + d; if (n < 0 || n >= this.hist.length) return; this.at = n; this.base = this.hist[n]; this.load(); this.history(); this.draft(); }
  private history() { this.bUndo.disabled = this.at === 0; this.bRedo.disabled = this.at === this.hist.length - 1; }
  private async draft() { const c = this.base, k = Math.min(1, 360 / Math.max(c.width, c.height)), t = mk(c.width * k, c.height * k); ctx(t).drawImage(c, 0, 0, t.width, t.height); try { await putDraft({ id: this.draftId, blob: await toBlob(c, 'image/png'), thumb: await toBlob(t), at: Date.now() }); } catch { /* storage full or blocked: editing still works */ } }
  private async leave() { if (this.session && !(await confirmBox('Leave this tool?', 'Changes you have not applied will be lost. Applied edits stay in Recent.', 'Leave'))) return; this.closeTool(); this.destroy(); this.exit(); }
  destroy() { removeEventListener('keydown', this.keys); this.ro.disconnect(); cancelAnimationFrame(this.raf); clearTimeout(this.idle); this.engine.g.gl.getExtension('WEBGL_lose_context')?.loseContext(); }
  // ---------- drawing ----------
  /** Fast preview now, full detail once the slider rests. */
  draw(full = false) { cancelAnimationFrame(this.raf); clearTimeout(this.idle); if (full) { this.engine.render({ full: true }); return; } this.raf = requestAnimationFrame(() => { this.engine.render(); this.idle = window.setTimeout(() => this.engine.render({ full: true }), 220); }); }
  /** Show a 2D canvas instead of the GPU result (crop, cutout, frames…). */
  show(c: HTMLCanvasElement | null) { if (this.alt === c) { this.fit(); return; } this.alt?.remove(); this.alt = c; this.engine.canvas.style.display = c ? 'none' : ''; if (c) this.view.prepend(c); this.fit(); }
  private cmpC: HTMLCanvasElement | null = null;
  private compare(on: boolean) { if (on === !!this.cmpC) return; if (on) { const s = this.session ? this.base : this.original; this.cmpC = mk(s.width, s.height); ctx(this.cmpC).drawImage(s, 0, 0); this.cmpC.className = 'cmp'; this.view.append(this.cmpC); } else { this.cmpC?.remove(); this.cmpC = null; } }
  get size() { const c = this.alt ?? this.base; return { w: c.width, h: c.height }; }
  /** On-screen pixels per picture width. */
  get px() { return this.fitW * this.z; }
  fit() { const b = this.stage.getBoundingClientRect(), { w, h: hh } = this.size, pad = b.width < 700 ? 12 : 36, k = Math.min((b.width - pad * 2) / w, (b.height - pad * 2) / hh); this.fitW = Math.max(1, w * k); this.fitH = Math.max(1, hh * k); this.view.style.width = this.fitW + 'px'; this.view.style.height = this.fitH + 'px'; this.place(); this.session?.resize?.(); }
  private place() { const b = this.stage.getBoundingClientRect(), mx = Math.max(0, (this.fitW * this.z - b.width) / 2 + 60), my = Math.max(0, (this.fitH * this.z - b.height) / 2 + 60); if (this.z <= 1.001) this.ox = this.oy = 0; this.ox = Math.min(mx, Math.max(-mx, this.ox)); this.oy = Math.min(my, Math.max(-my, this.oy)); this.view.style.transform = `translate(-50%,-50%) translate(${this.ox}px,${this.oy}px) scale(${this.z})`; this.view.style.setProperty('--inv', String(1 / this.z)); }
  private zoomAt(k: number, cx: number, cy: number) { const b = this.stage.getBoundingClientRect(), x = cx - b.left - b.width / 2, y = cy - b.top - b.height / 2, n = Math.min(12, Math.max(1, this.z * k)), r = n / this.z; this.ox = x - (x - this.ox) * r; this.oy = y - (y - this.oy) * r; this.z = n; this.place(); this.session?.resize?.(); }
  point(e: PointerEvent): P { const r = this.view.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height, e }; }
  private gestures() {
    const ptr = new Map<number, PointerEvent>(); let last: P | null = null, act = false, pan = false; const s = this.stage;
    s.addEventListener('wheel', e => { e.preventDefault(); this.zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0016)), e.clientX, e.clientY); }, { passive: false });
    s.addEventListener('dblclick', e => { if (!this.session?.down) { this.z > 1.01 ? (this.z = 1, this.place()) : this.zoomAt(2.5, e.clientX, e.clientY); this.session?.resize?.(); } });
    s.addEventListener('pointerdown', e => { if ((e.target as HTMLElement).closest('.grab')) return; try { s.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ } ptr.set(e.pointerId, e); if (ptr.size === 2) { if (act) this.session?.up?.(last!); act = false; pan = false; return; } pan = e.button === 1 || e.shiftKey || !this.session?.down; last = this.point(e); if (!pan) { act = true; this.session!.down!(last); } });
    s.addEventListener('pointermove', e => {
      const o = ptr.get(e.pointerId); if (!o) return;
      if (ptr.size === 2) { const [i] = [...ptr.keys()].filter(k => k !== e.pointerId), b = ptr.get(i)!, d0 = Math.hypot(o.clientX - b.clientX, o.clientY - b.clientY), d1 = Math.hypot(e.clientX - b.clientX, e.clientY - b.clientY); this.ox += (e.clientX - o.clientX) / 2; this.oy += (e.clientY - o.clientY) / 2; this.zoomAt(d1 / Math.max(1, d0), (e.clientX + b.clientX) / 2, (e.clientY + b.clientY) / 2); }
      else if (pan) { this.ox += e.clientX - o.clientX; this.oy += e.clientY - o.clientY; this.place(); this.session?.resize?.(); }
      else if (act) { const p = this.point(e); this.session?.move?.(p, last!); last = p; }
      ptr.set(e.pointerId, e);
    });
    const end = (e: PointerEvent) => { if (!ptr.delete(e.pointerId)) return; if (act) { act = false; this.session?.up?.(this.point(e)); } }; s.addEventListener('pointerup', end); s.addEventListener('pointercancel', end);
  }
  // ---------- tools ----------
  private drawRail() {
    const one = (ic: string, name: string, on: () => void, id = '') => h('button', { type: 'button', class: 'tool', 'data-tool': id, onclick: on }, h('span', { html: icon(ic) }), name);
    const grid = h('div', { class: 'tools' }, ...TOOLS.filter(t => t.group === this.group || (this.group === 'Edit' && t.group === 'Create')).map(t => one(t.icon, t.name, () => this.openTool(t), t.id)));
    const swap = h('div', { class: 'swap', role: 'group', 'aria-label': 'More tools' }, ...GROUPS.filter(g => g.name !== this.group).map(g => one(g.icon, g.name, () => { this.group = g.name; this.drawRail(); }, 'go-' + g.name)));
    grid.addEventListener('wheel', e => { if (!e.deltaX) grid.scrollLeft += e.deltaY; }, { passive: true });
    this.rail.replaceChildren(grid, swap);
  }
  async openTool(t: Tool) {
    if (this.session || this.tool) return; this.tool = t;
    try {
      if (t.face) { const f = await busy('Finding faces', () => this.needFaces()); if (!f.length) { toast('No face found. Try a photo where the face is larger and facing the camera.'); this.tool = null; return; } }
      this.engine.p = fresh(); const s = await t.open(this); this.session = s;
      const ok = ibtn('check', 'Apply', () => this.apply(), 'pri');
      this.panel.replaceChildren(h('div', { class: 'ph' }, ibtn('x', 'Cancel', () => this.closeTool(), 'no'), h('h2', {}, t.name), ok), h('div', { class: 'pb' }, s.panel)); this.root.classList.add('open'); this.fit(); requestAnimationFrame(() => this.fit());
    } catch (e) { console.error(e); this.tool = null; toast(e instanceof Error ? e.message : 'This tool could not start.'); this.closeTool(); }
  }
  async apply() {
    const s = this.session; if (!s) return;
    try { const c = await busy('Applying', async () => s.apply ? s.apply() : this.engine.bake()); this.teardown(); if (c) this.commit(c); else this.load(); } catch (e) { console.error(e); toast('That edit could not be applied. Your photo is unchanged.'); }
  }
  private teardown() { this.session?.close?.(); this.session = null; this.tool = null; this.layer.replaceChildren(); this.layer.className = 'layer'; this.show(null); this.panel.replaceChildren(); this.root.classList.remove('open'); clearTimeout(this.idle); cancelAnimationFrame(this.raf); }
  closeTool() { if (!this.session && !this.root.classList.contains('open')) return; const f = this.faces, m = this.rawMatte, mm = this.matte; this.teardown(); this.engine.p = fresh(); this.engine.setField(null); this.engine.extra = new Float32Array(); this.engine.setMatte(null); this.engine.render({ full: true }); this.faces = f; this.rawMatte = m; this.matte = mm; this.fit(); }
}
