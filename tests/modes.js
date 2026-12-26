// Dev check: feed the file picker and camera with generated pictures, so collage, batch and camera can run unattended.
const photo = new Image(); photo.src = '/src/sample.jpg'; await photo.decode();
const samplePortrait = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(photo, 0, 0, w, h); return c; };
export async function fakeInputs(n = 4) {
  const files = []; for (let i = 0; i < n; i++) { const s = samplePortrait(600, 750), c = document.createElement('canvas'); c.width = 600; c.height = i % 2 ? 750 : 520; const x = c.getContext('2d'); x.filter = `hue-rotate(${i * 25}deg)`; x.drawImage(s, 0, 0); files.push(new File([await new Promise(r => c.toBlob(r, 'image/jpeg'))], `p${i}.jpg`, { type: 'image/jpeg' })); }
  const real = HTMLInputElement.prototype.click; HTMLInputElement.prototype.click = function () { if (this.type !== 'file') return real.call(this); const d = new DataTransfer(); files.forEach(f => d.items.add(f)); this.files = d.files; this.dispatchEvent(new Event('change')); };
}
export function fakeCamera() { const s = samplePortrait(720, 900), c = document.createElement('canvas'); c.width = 1280; c.height = 720; const x = c.getContext('2d'); let t = 0; setInterval(() => { t += .05; x.fillStyle = '#7b8f86'; x.fillRect(0, 0, 1280, 720); x.drawImage(s, 0, 60, 720, 720, 280 + Math.sin(t) * 60, 0, 720, 720); }, 33); navigator.mediaDevices.getUserMedia = async () => c.captureStream(30); }
export const home = async name => { [...document.querySelectorAll('.card')].find(b => b.textContent.includes(name)).click(); };
