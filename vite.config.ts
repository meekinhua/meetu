import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
/** Lists the built files in the service worker and versions app and models separately, by content. */
const precache = (): Plugin => ({ name: 'precache', apply: 'build', closeBundle() {
  const skip = /(^sw\.js|^_headers|^config\.json|^share\.jpg|^\.htaccess|\.woff|_solution_wasm_bin\.\w+|_landscape\.tflite|^ml\/pose(\.html|\/.*))$/; // body points are fetched when first used
  const all = (readdirSync('dist', { recursive: true }) as string[]).map(f => f.replaceAll('\\', '/')).filter(f => /\.[a-z0-9]+$/i.test(f) && !skip.test(f)).sort();
  const ml = all.filter(f => f.startsWith('ml/')), app = all.filter(f => !f.startsWith('ml/')), src = readFileSync('public/sw.js', 'utf8');
  const ver = (l: string[]) => { const h = createHash('sha256'); for (const f of l) h.update(f).update(readFileSync('dist/' + f)); return h.digest('hex').slice(0, 12); }, list = (l: string[]) => JSON.stringify(l.map(f => './' + f));
  writeFileSync('dist/sw.js', src.replace('__APPV__', ver(app)).replace('__MLV__', ver(ml)).replace('__APPF__', list(['', ...app])).replace('__MLF__', list(ml)));
} });
export default defineConfig({ base: './', plugins: [precache()], build: { target: 'es2022', chunkSizeWarningLimit: 900 }, worker: { format: 'es' } });
