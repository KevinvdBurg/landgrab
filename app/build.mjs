// Bundles the game into one file that opens with a double click. The rules and rivals come from ../prototype/src; everything else is in src/.
import { build } from 'esbuild'; import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs'; import { createHash } from 'node:crypto'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), P = path.join(here, '../prototype/src'), S = path.join(here, 'src'), A = path.join(here, 'art'), F = path.join(here, 'node_modules/@fontsource'), read = f => readFileSync(f, 'utf8'), list = d => readdirSync(d).filter(f => /^[^.].*\./.test(f)).sort().map(f => path.join(d, f));
export const FILES = [path.join(here, 'build.mjs'), ...['sim.js', 'ai.js', 'geo.js', 'icons.js'].map(f => path.join(P, f)), ...list(path.join(S, 'engine')), ...list(S), ...list(A)];
export const hash = () => { const h = createHash('sha256'); for (const f of FILES) h.update(readFileSync(f)); return h.digest('hex').slice(0, 10); };
const KINDS = ['tower', 'cannon', 'cutter', 'crew', 'core', 'land'], data = (f, t) => existsSync(f) ? `data:${t};base64,${readFileSync(f).toString('base64')}` : '';
const plug = { name: 'landgrab', setup(b) {
  const n = f => path.join(here, 'node_modules/three/build', f); b.onResolve({ filter: /^three(\/webgpu)?$/ }, () => ({ path: n('three.webgpu.js') })); b.onResolve({ filter: /^three\/tsl$/ }, () => ({ path: n('three.tsl.js') })); b.onResolve({ filter: /^virtual:art$/ }, () => ({ path: 'art', namespace: 'art' }));
  b.onLoad({ filter: /.*/, namespace: 'art' }, () => ({ contents: 'export default ' + JSON.stringify(Object.fromEntries(KINDS.map(k => [k, [0, 1, 2, 3].map(p => data(path.join(A, `${k}${p}.webp`), 'image/webp'))]))), loader: 'js' }));
  // the rules and the rivals get exact maths, so that friends on different machines play the very same match
  b.onLoad({ filter: /prototype\/src\/(sim|ai)\.js$/ }, a => { const src = read(a.path).replace('(this.islands[i].grid.size / 18) ** C.WEIGHT', 'Math.pow(this.islands[i].grid.size / 18, C.WEIGHT)').replace('this.weight(i) ** C.HEFT', 'Math.pow(this.weight(i), C.HEFT)'); if (src.includes('**')) throw new Error('a power is left in ' + a.path); return { contents: `import { M as Math } from ${JSON.stringify(path.join(S, 'fair.js'))};\n` + src, loader: 'js', resolveDir: P }; });
} };
export const bundle = (entry, more = {}) => build({ entryPoints: [entry], bundle: true, write: false, define: { BUILD_ID: JSON.stringify(hash()) }, target: 'es2022', plugins: [plug], logLevel: 'error', nodePaths: [path.join(here, 'node_modules')], ...more });
if (process.argv[1]?.endsWith('build.mjs')) {
  const id = hash(), out = await bundle(path.join(S, 'game.js'), { minify: true, format: 'iife' }), js = out.outputFiles[0].text.replaceAll('</script', '<\\/script');
  const face = (n, w, f) => `@font-face{font-family:"${n}";font-weight:${w};src:url(${data(path.join(F, f), 'font/woff2')}) format("woff2")}`, sofia = 'sofia-sans-semi-condensed/files/sofia-sans-semi-condensed-latin-', css = face('Bowlby One', 400, 'bowlby-one/files/bowlby-one-latin-400-normal.woff2') + face('Sofia Sans', 600, sofia + '600-normal.woff2') + face('Sofia Sans', 800, sofia + '800-normal.woff2') + read(path.join(S, 'style.css'));
  let html = read(path.join(S, 'index.html')); for (const [a, b] of [['/*CSS*/', css], ['/*JS*/', js]]) { if (!html.includes(a)) throw new Error('page has no place for ' + a); html = html.replace(a, () => b); }
  writeFileSync(path.join(here, 'landgrab.html'), html); console.log(`built app/landgrab.html ${(html.length / 1024).toFixed(0)} KB, build ${id}`);
}
