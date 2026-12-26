import { icon } from './icons';
type Kid = Node | string | null | undefined | false;
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, any> = {}, ...kids: (Kid | Kid[])[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) { if (v === undefined || v === false || v === null) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'html') e.innerHTML = v; else if (k === 'class') e.className = v; else if (k === 'style' && typeof v === 'object') for (const [a, b] of Object.entries(v)) e.style.setProperty(a, String(b)); else e.setAttribute(k, v === true ? '' : v); }
  e.append(...kids.flat().filter(Boolean) as (Node | string)[]); return e;
}
export const ibtn = (ic: string, label: string, on: (e: Event) => void, cls = '') => h('button', { class: 'ib ' + cls, type: 'button', 'aria-label': label, title: label, html: icon(ic), onclick: on });
export const btn = (label: string, on: (e: Event) => void, cls = '', ic?: string) => h('button', { class: 'btn ' + cls, type: 'button', onclick: on }, ic ? h('span', { class: 'i', html: icon(ic) }) : null, label);
export type Slider = HTMLElement & { set(v: number): void };
export function slider(label: string, val: number, on: (v: number) => void, o: { min?: number; max?: number; reset?: number; done?: () => void } = {}): Slider {
  const min = o.min ?? 0, max = o.max ?? 100, zero = o.reset ?? 0, out = h('output', {}, String(val));
  const inp = h('input', { type: 'range', min, max, step: 1, value: val, 'aria-label': label });
  const paint = () => { const v = +inp.value, a = (Math.min(Math.max(min, 0), max) - min) / (max - min) * 100, b = (v - min) / (max - min) * 100; inp.style.setProperty('--a', Math.min(a, b) + '%'); inp.style.setProperty('--b', Math.max(a, b) + '%'); out.textContent = (min < 0 && v > 0 ? '+' : '') + v; root.classList.toggle('on', v !== zero); };
  inp.addEventListener('input', () => { if (min < 0 && Math.abs(+inp.value) < 3) inp.value = '0'; paint(); on(+inp.value); }); inp.addEventListener('change', () => o.done?.());
  const root = h('label', { class: 'sl', title: 'Double-click to reset', ondblclick: () => { inp.value = String(zero); paint(); on(zero); o.done?.(); } }, h('span', {}, label), out, inp) as unknown as Slider;
  root.set = v => { inp.value = String(v); paint(); }; paint(); return root;
}
export type Drop = { label: string; get: () => number; set: (v: number) => void; two?: boolean; reset?: number };
/** Dewdrop gauges: each drop fills to show its value; one shared slider edits the selected drop. */
export function drops(items: Drop[]): HTMLElement {
  const slot = h('div', { class: 'dslot' }), row = h('div', { class: 'drops', role: 'group' });
  const paint = (i: number) => { const v = items[i].get(), b = row.children[i] as HTMLElement; b.style.setProperty('--v', Math.abs(v) + '%'); b.classList.toggle('neg', v < 0); b.querySelector('b')!.textContent = String(v); b.setAttribute('aria-label', `${items[i].label}, ${v}`); };
  const pick = (i: number) => { const d = items[i]; [...row.children].forEach((b, k) => b.setAttribute('aria-pressed', String(k === i))); slot.replaceChildren(slider(d.label, d.get(), v => { d.set(v); paint(i); }, { min: d.two ? -100 : 0, reset: d.reset ?? 0 })); };
  items.forEach((d, i) => { row.append(h('button', { type: 'button', class: 'drop-b', onclick: (e: Event) => { pick(i); (e.currentTarget as HTMLElement).scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }); } }, h('i', {}, h('b')), h('span', {}, d.label))); paint(i); });
  pick(0); return h('div', { class: 'dial' }, slot, row);
}
export function chips<T extends string | number>(items: { v: T; label: string }[], cur: T, on: (v: T) => void, cls = ''): HTMLElement & { set(v: T): void } {
  const root = h('div', { class: 'chips ' + cls, role: 'group' }) as any;
  root.set = (v: T) => [...root.children].forEach((b: any, i) => b.setAttribute('aria-pressed', String(items[i].v === v)));
  for (const it of items) root.append(h('button', { type: 'button', class: 'chip', onclick: () => { root.set(it.v); on(it.v); } }, it.label)); root.set(cur); return root;
}
export function swatches(colors: string[], cur: string, on: (c: string) => void, custom = true): HTMLElement {
  const root = h('div', { class: 'sw', role: 'group' }), mark = (c: string) => root.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.c === c)));
  for (const c of colors) root.append(h('button', { type: 'button', 'data-c': c, 'aria-label': 'Colour ' + c, style: { '--c': c }, onclick: () => { mark(c); on(c); } }));
  if (custom) root.append(h('label', { class: 'pick', title: 'Pick any colour' }, h('input', { type: 'color', value: /^#.{6}$/.test(cur) ? cur : '#f5204e', 'aria-label': 'Pick any colour', oninput: (e: any) => { mark(''); on(e.target.value); } }))); mark(cur); return root;
}
export const note = (t: string) => h('p', { class: 'note' }, t);
export const sec = (title: string, ...k: Kid[]) => h('section', { class: 'sec' }, h('h3', {}, title), ...k);
let tt = 0;
export function toast(msg: string) { let e = document.querySelector<HTMLElement>('.toast'); if (!e) e = h('div', { class: 'toast', role: 'status' }); const host = document.querySelector('dialog[open]') ?? document.body; if (e.parentElement !== host) host.append(e); /* an open dialog covers everything outside it */ e.textContent = msg; e.classList.add('show'); clearTimeout(tt); tt = window.setTimeout(() => e!.classList.remove('show'), 3200); }
export async function busy<T>(msg: string, f: () => Promise<T>): Promise<T> {
  const e = h('div', { class: 'busy', role: 'status' }, h('i'), msg); document.body.append(e);
  try { await new Promise(r => setTimeout(r, 30)); return await f(); } finally { e.remove(); }
}
export function dialog(title: string, body: HTMLElement, foot: HTMLElement[]): HTMLDialogElement {
  const d = h('dialog', { 'aria-label': title }, h('header', {}, h('h2', {}, title), ibtn('x', 'Close', () => d.close())), body, h('footer', {}, ...foot)); document.body.append(d); d.addEventListener('close', () => d.remove()); d.addEventListener('click', e => { if (e.target === d && !d.dataset.keep) d.close(); }); d.showModal(); return d;
}
export const confirmBox = (title: string, text: string, yes: string) => new Promise<boolean>(r => { let ok = false; const d = dialog(title, note(text), [btn('Cancel', () => d.close(), 'ghost'), btn(yes, () => { ok = true; d.close(); }, 'pri')]); d.addEventListener('close', () => r(ok)); });
export const pickFiles = (multiple = false, accept = 'image/*,' + RAW) => new Promise<File[]>(r => { const i = h('input', { type: 'file', accept, multiple, style: { display: 'none' } }); i.onchange = () => { r([...(i.files ?? [])]); i.remove(); }; i.addEventListener('cancel', () => { r([]); i.remove(); }); document.body.append(i); i.click(); });
const RAW = '.dng,.cr2,.cr3,.nef,.arw,.raf,.orf,.rw2,.pef,.srw';
export const isPhoto = (f: File) => f.type.startsWith('image/') || RAW.split(',').some(e => f.name.toLowerCase().endsWith(e));
/** Camera RAW files carry a finished JPEG inside. This finds the largest one and turns it the way the camera was held. */
async function rawPicture(f: Blob): Promise<ImageBitmap | null> {
  if (f.size < 1e4 || f.size > 2.5e8) return null; const u = new Uint8Array(await f.arrayBuffer()), v = new DataView(u.buffer), at: number[] = []; for (let i = u.indexOf(255); i >= 0 && i < u.length - 3 && at.length < 400; i = u.indexOf(255, i + 1)) if (u[i + 1] === 0xd8 && u[i + 2] === 255 && u[i + 3] >= 0xc0) at.push(i);
  let best: ImageBitmap | null = null, own = 1; for (const i of at) { try { const b = await createImageBitmap(new Blob([u.subarray(i)], { type: 'image/jpeg' })); if (!best || b.width * b.height > best.width * best.height) { best?.close(); best = b; own = u[i + 3] === 0xe1 ? 0 : 1; } else b.close(); } catch { /* sensor data or a cut-off copy */ } } if (!best) return null;
  let turn = 1; const le = u[0] === 0x49 && u[1] === 0x49; if (own && (le || (u[0] === 0x4d && u[1] === 0x4d))) try { const p = v.getUint32(4, le); for (let k = 0, n = v.getUint16(p, le); k < n; k++) if (v.getUint16(p + 2 + k * 12, le) === 0x112) turn = v.getUint16(p + 10 + k * 12, le); } catch { /* no direction stored */ }
  if (![3, 6, 8].includes(turn) || (turn !== 3 && best.height > best.width)) return best; const side = turn !== 3, c = document.createElement('canvas'); c.width = side ? best.height : best.width; c.height = side ? best.width : best.height; const x = c.getContext('2d')!; x.translate(c.width / 2, c.height / 2); x.rotate(turn === 3 ? Math.PI : turn === 6 ? Math.PI / 2 : -Math.PI / 2); x.drawImage(best, -best.width / 2, -best.height / 2); best.close(); return createImageBitmap(c);
}
export async function loadImage(f: Blob, max = matchMedia('(pointer:coarse)').matches ? 3072 : 4096): Promise<HTMLCanvasElement> {
  let b: ImageBitmap; try { b = await createImageBitmap(f); } catch { const r = await rawPicture(f); if (!r) throw new Error('This file could not be opened. Use a JPG, PNG, WebP or camera RAW photo.'); b = r; }
  const k = Math.min(1, max / Math.max(b.width, b.height)), c = document.createElement('canvas'); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); const x = c.getContext('2d')!; x.imageSmoothingQuality = 'high'; x.drawImage(b, 0, 0, c.width, c.height); b.close(); return c;
}
export const toBlob = (c: HTMLCanvasElement, type = 'image/jpeg', q = .93) => new Promise<Blob>((r, n) => c.toBlob(b => b ? r(b) : n(new Error('The image could not be encoded.')), type, q));
export function download(b: Blob, name: string) { const a = h('a', { href: URL.createObjectURL(b), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 20000); }
export function saveDialog(src: HTMLCanvasElement, name = 'meetu') {
  let type = 'image/jpeg', q = 93, scale = 1, blob: Blob | null = null, run = 0; const info = h('p', { class: 'note' }, 'Preparing…');
  const make = async () => { const id = ++run; let c = src; if (scale !== 1 || type === 'image/jpeg') { c = document.createElement('canvas'); c.width = Math.round(src.width * scale); c.height = Math.round(src.height * scale); const x = c.getContext('2d')!; x.imageSmoothingQuality = 'high'; if (type === 'image/jpeg') { x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); } x.drawImage(src, 0, 0, c.width, c.height); } const b = await toBlob(c, type, q / 100); if (id !== run) return; blob = b; info.textContent = `${c.width} × ${c.height} px · ${b.size > 1e6 ? (b.size / 1e6).toFixed(1) + ' MB' : Math.round(b.size / 1e3) + ' KB'}`; };
  const ext = () => ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[type]!), fname = () => `${name}-${new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '')}.${ext()}`; let t = 0; const later = () => { clearTimeout(t); t = window.setTimeout(make, 160); };
  const ql = slider('Quality', q, v => { q = Math.max(30, v); later(); }, { min: 30, reset: 93 });
  const foot = [btn('Save photo', async () => { if (!blob) await make(); download(blob!, fname()); d.close(); toast('Photo saved to your downloads'); }, 'pri', 'save')];
  if ((navigator as any).canShare?.({ files: [new File([''], 'a.jpg', { type: 'image/jpeg' })] })) foot.unshift(btn('Share', async () => { if (!blob) await make(); try { await navigator.share({ files: [new File([blob!], fname(), { type })] }); } catch { /* closed by user */ } }, 'ghost', 'share'));
  const d = dialog('Save photo', h('div', { class: 'stack' }, chips([{ v: 'image/jpeg', label: 'JPG' }, { v: 'image/png', label: 'PNG' }, { v: 'image/webp', label: 'WebP' }], type, v => { type = v; ql.style.display = v === 'image/png' ? 'none' : ''; make(); }), chips([{ v: 1, label: 'Full size' }, { v: .5, label: 'Half' }, { v: .25, label: 'Quarter' }], 1, v => { scale = v; make(); }), ql, info), foot); make();
}
