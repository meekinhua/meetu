// const t = await import('/tests/light.js'); await t.sheet()  Ruins the sample in six ways (top row) and shows Auto fix (bottom row).
const wait = ms => new Promise(r => setTimeout(r, ms)), idle = async () => { await wait(200); for (let i = 0; i < 400 && document.querySelector('.busy'); i++) await wait(50); await wait(300); };
export const BAD = {
  fine: (r, g, b) => [r, g, b],
  dark: (r, g, b) => [r, g, b].map(v => (v / 255) ** 1.25 * 62), yellow: (r, g, b) => [r * .92, g * .68, b * .3], blue: (r, g, b) => [r * .5, g * .72, b * .98], bright: (r, g, b) => [r, g, b].map(v => 70 + v * 1.15), haze: (r, g, b) => [r, g, b].map(v => 110 + v * .38),
  backlit: (r, g, b, m) => { const k = m * .17 + (1 - m) * 1.2; return [r * k, g * k, b * k * (1 - .1 * m)]; },
};
export async function ruin(base, how, matte) { const c = document.createElement('canvas'); c.width = 800; c.height = 1000; const x = c.getContext('2d', { willReadFrequently: true }); let m = null; if (matte) { x.drawImage(matte, 0, 0, 800, 1000); m = x.getImageData(0, 0, 800, 1000).data; } x.drawImage(base, 0, 0, 800, 1000); const d = x.getImageData(0, 0, 800, 1000); for (let i = 0; i < d.data.length; i += 4) { const q = BAD[how](d.data[i], d.data[i + 1], d.data[i + 2], m ? m[i] / 255 : 0), n = (Math.random() - .5) * (how === 'dark' || how === 'backlit' ? 7 : 2); for (let k = 0; k < 3; k++) d.data[i + k] = q[k] + n; } x.putImageData(d, 0, 0); return c; }
export async function sheet() {
  const ed = __ed, { TOOLS } = await import('/src/tools/index.ts'), base = ed.base, matte = await ed.needMatte(), out = [], s = document.createElement('canvas'); s.width = 1020; s.height = 700; s.id = 'zz'; s.style.cssText = 'position:fixed;left:0;top:0;z-index:99;background:#fff'; const x = s.getContext('2d'); let i = 0; x.font = '14px sans-serif';
  for (const k of Object.keys(BAD)) { const c = await ruin(base, k, matte); ed.commit(c); await ed.openTool(TOOLS.find(t => t.id === 'enhance')); await idle(); const t = document.querySelector('.side .pb p')?.textContent, t0 = performance.now(); await ed.apply(); const ms = Math.round(performance.now() - t0); x.drawImage(c, i * 146, 18, 142, 208 * 1.6); x.drawImage(ed.base, i * 146, 360, 142, 208 * 1.6); x.fillText(k, i * 146 + 4, 13); out.push([k, t, ms]); i++; } document.body.append(s); return out;
}
