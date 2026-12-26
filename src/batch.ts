import { Engine } from './engine/engine';
import { fresh } from './engine/params';
import { detectFaces } from './engine/face';
import { applyLook, LOOKS } from './tools/beauty';
import { filterThumbs } from './tools/edit';
import { analyse, LIGHT, relight } from './engine/light';
import { btn, chips, download, h, ibtn, loadImage, note, pickFiles, sec, slider, toast, toBlob } from './ui';
export async function openBatch(exit: () => void) {
  const files = (await pickFiles(true)).slice(0, 50); if (!files.length) { exit(); return; }
  let look = -1, amt = 70, auto = true, filt: string | null = null, famt = 70, stop = false; const first = await loadImage(files[0], 1200).catch(() => null), urls = files.map(f => URL.createObjectURL(f)), tiles = files.map((f, i) => h('figure', {}, h('img', { src: urls[i], alt: f.name }), h('figcaption', {}, 'Ready')));
  const leave = () => { stop = true; urls.forEach(u => URL.revokeObjectURL(u)); exit(); };
  const run = async () => { go.disabled = true; const e = new Engine(); let ok = 0;
    for (let i = 0; i < files.length && !stop; i++) { const cap = tiles[i].lastElementChild!; cap.textContent = 'Working…'; try { let c = await loadImage(files[i]); if (auto) c = relight(c, analyse(c, await detectFaces(c, c.width, c.height).catch(() => [])), LIGHT); e.p = fresh(); e.setBase(c, c.width, c.height); if (look >= 0) { const f = await detectFaces(c, c.width, c.height); e.setFaces(f, c); applyLook(e.p, look, amt / 100); } e.p.filter = filt; e.p.filterAmt = famt; const b = await toBlob(e.bake()); download(b, files[i].name.replace(/\.\w+$/, '') + '-meetu.jpg'); const u = URL.createObjectURL(b); urls.push(u); (tiles[i].firstElementChild as HTMLImageElement).src = u; cap.textContent = 'Saved'; ok++; } catch { cap.textContent = 'Could not open'; } await new Promise(r => setTimeout(r, 120)); }
    e.g.gl.getExtension('WEBGL_lose_context')?.loseContext(); go.disabled = false; if (!stop) toast(`${ok} of ${files.length} photos saved`); };
  const go = btn('Process and save all', run, 'pri wide', 'save');
  document.querySelector('#app')!.replaceChildren(h('main', { class: 'editor open' }, h('header', { class: 'top' }, ibtn('back', 'Back to home', leave), h('div', { class: 'mid' }, h('strong', {}, `Batch · ${files.length} photo${files.length > 1 ? 's' : ''}`)), h('span')), h('div', { class: 'stage flat scroll' }, h('div', { class: 'tiles' }, ...tiles)), h('aside', { class: 'side' }, h('div', { class: 'panel' }, h('div', { class: 'pb' }, h('div', { class: 'stack' }, go, sec('Light', chips([{ v: 1, label: 'Fix light' }, { v: 0, label: 'Leave as is' }], 1, v => { auto = !!v; })), sec('Portrait retouch', chips([{ v: -1, label: 'Off' }, ...LOOKS.map((l, v) => ({ v, label: l.name }))], -1, v => { look = v; }), slider('Strength', amt, v => { amt = v; }, { reset: 70 })), first ? sec('Filter', filterThumbs(first, null, id => { filt = id; }), slider('Strength', famt, v => { famt = v; }, { reset: 70 })) : null, note('Each finished photo is saved as a separate JPG. Your originals are not changed.')))))));
}
