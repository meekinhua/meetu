// Dev check: hair colour on several portraits side by side. Pass picture URLs served by the dev server.
import { openSample } from '/tests/sweep.js';
export async function hairSheet(urls = ['/src/sample.jpg']) {
  const ed = window.__ed ?? await openSample(), { TOOLS } = await import('/src/tools/index.ts'), orig = ed.base, out = [];
  for (const u of urls) { const i = new Image(); i.src = u; await i.decode(); const c = document.createElement('canvas'); c.width = 1200; c.height = Math.round(1200 * i.naturalHeight / i.naturalWidth); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); ed.commit(c); await ed.openTool(TOOLS.find(t => t.id === 'hair')); await ed.apply(); out.push(ed.base); }
  ed.commit(orig); document.querySelector('#sheet')?.remove(); const b = document.createElement('div'); b.id = 'sheet'; b.style.cssText = 'position:fixed;inset:0;z-index:100;background:#222;display:flex;gap:4px'; for (const c of out) { c.style.cssText = `position:static;width:${100 / out.length - 1}%;height:auto;align-self:start`; b.append(c); } document.body.append(b); return out.length;
}
