import type { LayersModel } from '@tensorflow/tfjs-layers';
import { ctx, mk } from './engine';
let load: Promise<{ tf: typeof import('@tensorflow/tfjs-core'); m: LayersModel }> | null = null;
/** Doubles a picture with a small neural network (ESRGAN-slim, MIT) running on this device's graphics chip. */
export async function upscale2x(src: HTMLCanvasElement, step: (p: number) => void): Promise<HTMLCanvasElement> {
  load ??= (async () => { const tf = await import('@tensorflow/tfjs-core'); await import('@tensorflow/tfjs-backend-webgl'); const { loadLayersModel } = await import('@tensorflow/tfjs-layers'); await tf.setBackend('webgl'); await tf.ready(); return { tf, m: await loadLayersModel('ml/sr/model.json') }; })().catch(e => { load = null; throw e; });
  const { tf, m } = await load, W = src.width, H = src.height, T = 224, P = 8, out = mk(W * 2, H * 2), o = ctx(out), t = mk(T, T), x = ctx(t, true), nx = Math.ceil(W / (T - P * 2)), ny = Math.ceil(H / (T - P * 2)); let n = 0;
  o.imageSmoothingQuality = 'high'; o.drawImage(src, 0, 0, W * 2, H * 2);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const sx = i * (T - P * 2) - P, sy = j * (T - P * 2) - P;
    const cx = Math.min(Math.max(0, sx), Math.max(0, W - T)), cy = Math.min(Math.max(0, sy), Math.max(0, H - T)); x.clearRect(0, 0, T, T); x.drawImage(src, -cx, -cy);
    const a = tf.tidy(() => { const r = m.predict(tf.expandDims(tf.cast(tf.browser.fromPixels(t), 'float32'), 0)) as any; return tf.cast(tf.clipByValue(tf.squeeze(r, [0]), 0, 255), 'int32') as any; }), d = await a.data(); a.dispose();
    const im = new ImageData(T * 2, T * 2); for (let k = 0, q = 0; k < im.data.length; k += 4) { im.data[k] = d[q++]; im.data[k + 1] = d[q++]; im.data[k + 2] = d[q++]; im.data[k + 3] = 255; }
    const l = Math.max(0, sx + P) - cx, u = Math.max(0, sy + P) - cy, w = Math.min(T - P * 2, W - Math.max(0, sx + P)), h = Math.min(T - P * 2, H - Math.max(0, sy + P)); if (w > 0 && h > 0) o.putImageData(im, cx * 2, cy * 2, l * 2, u * 2, w * 2, h * 2); step(++n / (nx * ny)); }
  return out;
}
