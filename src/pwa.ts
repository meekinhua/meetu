import { btn, dialog, h, toast } from './ui';
let prompt: any = null, ready = false; const bars = new Set<HTMLElement>();
const standalone = () => matchMedia('(display-mode:standalone)').matches || (navigator as any).standalone;
// iPhone has no install prompt, and browsers inside chat apps cannot install at all, so those visitors get the steps instead.
const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1), inChat = /\bLine\/|FBAN|FBAV|Instagram|MicroMessenger/i.test(navigator.userAgent);
const guide = () => { const line = /\bLine\//i.test(navigator.userAgent), out = new URL(location.href); out.searchParams.set('openExternalBrowser', '1');
  dialog('ลง meetu ไว้ในเครื่อง', h('div', { class: 'stack hand', lang: 'th' }, inChat ? h('p', {}, line ? 'เบราว์เซอร์ใน LINE ลงแอปไม่ได้ กดปุ่มนี้เพื่อเปิดในเบราว์เซอร์ของเครื่องก่อน' : 'เบราว์เซอร์ในแอปนี้ลงแอปไม่ได้ กดเมนู ⋯ แล้วเลือกเปิดในเบราว์เซอร์ก่อน') : h('ol', {}, ...['กดปุ่มแชร์ (สี่เหลี่ยมมีลูกศรชี้ขึ้น) ของเบราว์เซอร์', 'เลือก "เพิ่มไปยังหน้าจอโฮม" หรือ Add to Home Screen', 'กด "เพิ่ม" แล้วเปิด meetu จากหน้าจอโฮมได้เลย'].map(t => h('li', {}, h('p', {}, t)))), line ? btn('เปิดในเบราว์เซอร์', () => { location.href = out.href; }, 'pri wide') : null), []); };
const paint = () => bars.forEach(b => { if (!b.isConnected && b.dataset.seen) { bars.delete(b); return; } b.dataset.seen = '1'; b.replaceChildren(...[prompt && !standalone() ? btn('Install on this device', async () => { const p = prompt; prompt = null; p.prompt(); await p.userChoice; paint(); }, 'ghost', 'save') : (ios || inChat) && !standalone() ? btn('Install on this device', guide, 'ghost', 'save') : null, ready ? h('span', {}, 'Ready to use offline') : null].filter(Boolean) as HTMLElement[]); });
/** Install button and offline status for the home screen. */
export function pwaBar() { const b = h('div', { class: 'pwa', role: 'status' }); bars.add(b); queueMicrotask(paint); return b; }
export function pwa(open: (f: File) => void) {
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); prompt = e; paint(); });
  addEventListener('appinstalled', () => { prompt = null; paint(); toast('meetu is installed'); });
  // "Open with meetu" from the file manager, once installed
  (window as any).launchQueue?.setConsumer(async (p: any) => { const f = p.files?.[0]; if (f) open(await f.getFile()); });
  if (!('serviceWorker' in navigator) || !import.meta.env.PROD) return;
  // Move to a new version as soon as nothing is being edited: now on the home screen, otherwise on the way back to it.
  const had = !!navigator.serviceWorker.controller; let fresh = false; const move = () => { if (fresh && document.querySelector('main.home') && !document.querySelector('dialog[open],.busy')) { fresh = false; location.reload(); } };
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) { fresh = true; move(); } }); new MutationObserver(move).observe(document.querySelector('#app')!, { childList: true });
  navigator.serviceWorker.ready.then(r => { r.active?.postMessage('tidy'); document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update().catch(() => {}); }); });
  // The first visit downloads about 45 MB for offline use, so let the page settle first.
  const calm = had ? Promise.resolve() : new Promise<void>(r => { const go = () => setTimeout(r, 4000); document.readyState === 'complete' ? go() : addEventListener('load', go, { once: true }); });
  calm.then(() => navigator.serviceWorker.register('./sw.js')).then(() => navigator.serviceWorker.ready).then(() => { ready = true; paint(); navigator.storage?.persist?.(); }).catch(() => {});
}
