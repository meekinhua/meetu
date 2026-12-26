// Copies the model runtimes (with their models) next to the app so everything works offline.
import { cpSync, mkdirSync, readdirSync } from 'node:fs';
for (const p of ['face_mesh', 'selfie_segmentation', 'pose']) {
  const from = `node_modules/@mediapipe/${p}`, to = `public/ml/${p}`;
  mkdirSync(to, { recursive: true });
  for (const f of readdirSync(from)) if (!/\.(md|ts|json)$/.test(f) && !/pose_landmark_(full|heavy)/.test(f)) cpSync(`${from}/${f}`, `${to}/${f}`);
}
mkdirSync('public/ml/sr', { recursive: true });
for (const f of readdirSync('node_modules/@upscalerjs/esrgan-slim/models/x2')) cpSync(`node_modules/@upscalerjs/esrgan-slim/models/x2/${f}`, `public/ml/sr/${f}`);
