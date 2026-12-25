// Bundles everything into one file that opens with a double click.
import { build } from 'esbuild'; import { readFileSync, writeFileSync } from 'node:fs'; import { createHash } from 'node:crypto';
export const FILES = ['src/sim.js', 'src/ai.js', 'src/geo.js', 'src/render.js', 'src/sfx.js', 'src/icons.js', 'src/main.js', 'src/index.html', 'src/style.css'];
export const hash = () => { const h = createHash('sha256'); for (const f of FILES) h.update(readFileSync(new URL(f, import.meta.url))); return h.digest('hex').slice(0, 10); };
if (process.argv[1].endsWith('build.mjs')) {
  const id = hash(), out = await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife', write: false, define: { BUILD_ID: JSON.stringify(id) }, target: 'es2022' });
  const js = out.outputFiles[0].text.replaceAll('</script', '<\\/script');
  const html = readFileSync('src/index.html', 'utf8').replace('/*CSS*/', () => readFileSync('src/style.css', 'utf8')).replace('/*JS*/', () => js);
  writeFileSync('landgrab.html', html); console.log(`built landgrab.html ${(html.length / 1024).toFixed(0)} KB, build ${id}`);
}
