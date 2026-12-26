// Run from the dev console after opening the sample: await (await import('/tests/ai.js')).default()
// Answers in place of Google, so it costs nothing: returns the sent picture, tinted, in the size the model would use.
const wait = ms => new Promise(r => setTimeout(r, ms));
export const sent = [];
export function fake(delay = 50) {
  const real = window.fetch; sessionStorage.setItem('meetu-gemini-key', 'test-only-not-a-real-key'); localStorage.setItem('meetu-ai-ok', '1');
  window.fetch = async (u, o) => {
    if (!String(u).includes('generativelanguage')) return real(u, o);
    const b = JSON.parse(o.body), pics = b.input.filter(i => i.type === 'image'), i = new Image(); i.src = 'data:image/jpeg;base64,' + pics[0].data; await i.decode();
    sent.push({ prompt: b.input[0].text, pics: pics.length, w: i.naturalWidth, h: i.naturalHeight, ...b.response_format, store: b.store });
    const [p, q] = b.response_format.aspect_ratio.split(':').map(Number), m = (b.response_format.image_size === '2K' ? 2048 : 1024) ** 2, c = document.createElement('canvas'); c.width = Math.round(Math.sqrt(m * p / q)); c.height = Math.round(Math.sqrt(m * q / p));
    const x = c.getContext('2d'); x.drawImage(i, 0, 0, c.width, c.height); x.globalCompositeOperation = 'multiply'; x.fillStyle = '#9fe0ff'; x.fillRect(0, 0, c.width, c.height); await wait(delay); if (o.signal?.aborted) throw new DOMException('', 'AbortError');
    return new Response(JSON.stringify({ status: 'completed', steps: [{ type: 'thought' }, { type: 'model_output', content: [{ type: 'image', mime_type: 'image/jpeg', data: c.toDataURL('image/jpeg').split(',')[1] }] }] }));
  }; return () => { window.fetch = real; sessionStorage.removeItem('meetu-gemini-key'); };
}
export default async function run() {
  const ed = window.__ed, off = fake(), out = [], { TOOLS } = await import('/src/tools/index.ts'), btn = t => [...document.querySelectorAll('.panel button')].find(b => b.textContent.trim().startsWith(t));
  for (const t of TOOLS.filter(t => t.group === 'AI')) {
    const w = ed.base.width, h = ed.base.height; await ed.openTool(t); const n = sent.length;
    if (t.id === 'aigroup' || t.id === 'aiedit' || t.id === 'aitext' || t.id === 'aireplace') { btn('Create').click(); await wait(80); if (sent.length !== n) out.push(t.id + ' SENT WITHOUT INPUT'); }
    if (t.id === 'aigroup') { ed.closeTool(); out.push('aigroup asks for photos first'); continue; }
    document.querySelectorAll('.panel textarea').forEach(a => { a.value = 'red "hat" ก้'; });
    if (t.id === 'aireplace') { const v = ed.view.getBoundingClientRect(), at = (x, y) => ({ clientX: v.left + v.width * x, clientY: v.top + v.height * y, pointerId: 5, bubbles: true, pointerType: 'mouse' }); ed.layer.dispatchEvent(new PointerEvent('pointerdown', at(.2, .2))); ed.layer.dispatchEvent(new PointerEvent('pointermove', at(.3, .25))); ed.layer.dispatchEvent(new PointerEvent('pointerup', at(.3, .25))); }
    btn('Create').click(); for (let i = 0; i < 100 && !btn('Create another'); i++) await wait(60);
    const c = ed.view.querySelector('canvas'), s = sent.at(-1); await ed.apply(); const b = ed.base; out.push(`${t.id} ${sent.length - n} sent ${s.pics}x ${s.w}x${s.h} ${s.aspect_ratio} ${s.image_size} -> ${b.width}x${b.height} ratio drift ${(b.width / b.height / (w / h) - 1).toFixed(4)}`); if (!c) out.push('no canvas');
    window.__shots ??= {}; window.__shots[t.id] = b; ed.go(-1);
  }
  off(); return out;
}
