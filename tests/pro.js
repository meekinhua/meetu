// Dev check for the newer tools: `await (await import('/tests/pro.js')).pro('jeans.jpg', [[id, label, fn]...])`. Bakes without committing, so no history or drafts are written.
export const wait = ms => new Promise(r => setTimeout(r, ms));
export const P = (x, y) => ({ x, y, e: {} });
export const click = t => { const b = [...document.querySelectorAll('.panel button')].find(b => b.textContent.trim() === t); if (!b) throw new Error('no button ' + t); b.click(); };
export const set = (l, v) => { const i = [...document.querySelectorAll('.panel input[type=range]')].find(i => i.getAttribute('aria-label') === l); if (!i) throw new Error('no slider ' + l); i.value = v; i.dispatchEvent(new Event('input')); };
export const idle = async () => { await wait(80); while (document.querySelector('.busy')) await wait(40); };
export async function load(url) { const { loadImage } = await import('/src/ui.ts'), c = await loadImage(await (await fetch(url)).blob(), 4096), { openEditor } = await import('/src/editor.ts').catch(() => ({})); return [c, openEditor]; }
export async function pro(items, { crop = null, cols = 4 } = {}) {
  const ed = window.__ed, { TOOLS } = await import('/src/tools/index.ts'), errs = [], out = [], on = e => errs.push(e.message || String(e.reason)); addEventListener('error', on); addEventListener('unhandledrejection', on);
  document.querySelector('#sheet')?.remove(); const res = [['original', ed.base]];
  for (const [id, label, fn] of items) { const t = performance.now(); try { await ed.openTool(TOOLS.find(t => t.id === id)); await idle(); const s = ed.session; if (!s) { out.push(label + ' NO SESSION'); continue; } await fn?.(s, ed); await idle(); const c = s.apply ? await s.apply() : ed.engine.bake(); if (c) { const k = document.createElement('canvas'); k.width = c.width; k.height = c.height; k.getContext('2d').drawImage(c, 0, 0); res.push([label, k]); } out.push(`${label} ${Math.round(performance.now() - t)}ms ${c ? c.width + 'x' + c.height : 'NULL'}`); } catch (e) { out.push(label + ' ERR ' + e.message); } ed.closeTool(); }
  removeEventListener('error', on); removeEventListener('unhandledrejection', on);
  const b = document.createElement('div'); b.id = 'sheet'; b.style.cssText = `position:fixed;inset:0;z-index:99;background:#222;display:grid;grid-template-columns:repeat(${cols},1fr);gap:4px;overflow:auto;color:#fff;font-size:12px;align-content:start`; const rows = Math.ceil(res.length / cols);
  for (const [n, c] of res) { const [x, y, w, h] = (crop && c.width / c.height === ed.base.width / ed.base.height && crop) || [0, 0, 1, 1], k = document.createElement('canvas'); k.width = 900; k.height = Math.round(900 * h * c.height / (w * c.width)); k.style.cssText = `width:100%;max-height:${Math.floor(94 / rows)}vh;object-fit:contain;display:block`; const q = k.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(c, x * c.width, y * c.height, w * c.width, h * c.height, 0, 0, k.width, k.height); const d = document.createElement('div'); d.append(k, n); b.append(d); }
  document.body.append(b); await wait(60); return JSON.stringify({ out, errs, gl: ed.engine.g.gl.getError() });
}
