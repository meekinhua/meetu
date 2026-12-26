// Dev check: open the sample in the editor, then `await (await import('/tests/sweep.js')).sweep()` in the console.
export const wait = ms => new Promise(r => setTimeout(r, ms));
export async function openSample() { [...document.querySelectorAll('button')].find(b => b.textContent.includes('Try the sample')).click(); await wait(700); return window.__ed; }
export async function sweep(ids) {
  const ed = window.__ed ?? await openSample(), { TOOLS } = await import('/src/tools/index.ts'), out = [], errs = [], orig = ed.base;
  const on = e => errs.push(e.message || String(e.reason)); addEventListener('error', on); addEventListener('unhandledrejection', on);
  const px = s => { const k = document.createElement('canvas'); k.width = k.height = 128; const x = k.getContext('2d'); x.drawImage(s, 0, 0, 128, 128); return x.getImageData(0, 0, 128, 128).data; };
  const diff = (a, b) => { const p = px(a), q = px(b); let s = 0; for (let i = 0; i < p.length; i++) s += Math.abs(p[i] - q[i]); return +(s / p.length).toFixed(2); };
  for (const t of TOOLS.filter(t => !ids || ids.includes(t.id))) {
    if (ed.base !== orig) ed.commit(orig); const t0 = performance.now(); await ed.openTool(t); const t1 = performance.now(), s = ed.session; if (!s) { out.push(t.id + ' NO SESSION'); continue; }
    const inp = document.querySelector('.panel input[type=range]'); if (inp && ['shape', 'adjust', 'hsl', 'crop'].includes(t.id)) { inp.value = 25; inp.dispatchEvent(new Event('input')); }
    if (t.id === 'curve') ed.engine.p.curves[0] = [[0, 0], [.5, .65], [1, 1]]; if (t.id === 'filter') document.querySelectorAll('.ft')[2].click(); if (t.id === 'sticker') document.querySelector('.stk').click();
    if (['push', 'heal', 'erase', 'draw', 'mosaic'].includes(t.id)) { const P = (x, y) => ({ x, y, e: {} }), pts = t.id === 'heal' ? [[.356, .515], [.357, .516]] : [[.4, .5], [.45, .52], [.5, .54]]; s.down(P(...pts[0])); for (let i = 1; i < pts.length; i++) s.move(P(...pts[i]), P(...pts[i - 1])); const u = performance.now(); await s.up?.(P(...pts.at(-1))); if (t.id === 'heal') out.push('  heal fill ' + Math.round(performance.now() - u) + 'ms'); if (t.id === 'erase') { const v = performance.now(); [...document.querySelectorAll('.panel button')].find(b => b.textContent.includes('Remove painted')).click(); await wait(80); while (document.querySelector('.busy')) await wait(30); out.push('  erase fill ' + Math.round(performance.now() - v) + 'ms'); } }
    const t2 = performance.now(); await ed.apply(); out.push(`${t.id} open ${Math.round(t1 - t0)} apply ${Math.round(performance.now() - t2)} ${ed.base === orig ? 'UNCHANGED' : 'diff ' + diff(orig, ed.base)} ${ed.base.width}x${ed.base.height}`);
  }
  if (ed.base !== orig) ed.commit(orig); removeEventListener('error', on); removeEventListener('unhandledrejection', on); return JSON.stringify({ out, errs, gl: ed.engine.g.gl.getError() });
}
