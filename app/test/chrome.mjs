import { chromium } from 'playwright-core'; import { pathToFileURL, fileURLToPath } from 'node:url'; import path from 'node:path';
export const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
export async function open(q = '?seed=7') {
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--mute-audio', '--autoplay-policy=no-user-gesture-required', ...(process.env.UNCAP ? ['--disable-frame-rate-limit', '--disable-gpu-vsync'] : [])] });
  const page = await b.newPage({ viewport: { width: 1728, height: 1117 }, deviceScaleFactor: +process.env.SCALE || 2 }), errors = [];
  page.on('pageerror', e => errors.push(String(e.stack || e).slice(0, 700))); page.on('console', m => { if (['error', 'warning'].includes(m.type())) errors.push(m.text().slice(0, 700)); });
  // HZ=120 makes the page see a 120 Hz screen: callbacks arrive on that beat, and one that is not ready in time waits for the next
  if (process.env.HZ) await page.addInitScript(hz => { const raw = requestAnimationFrame.bind(window), H = 1000 / hz; let q = [], id = 0, beat = 0; const pump = () => { raw(pump); const n = Math.floor(performance.now() / H); if (n <= beat) return; if (n - beat > 1) (window.__miss ??= new Set()).add(n); window.__beat = beat = n; const run = q; q = []; for (const [, f] of run) f(n * H); }; raw(pump); window.requestAnimationFrame = f => { q.push([++id, f]); return id; }; window.cancelAnimationFrame = i => { q = q.filter(x => x[0] !== i); }; }, +process.env.HZ);
  await page.goto(pathToFileURL(path.join(root, 'landgrab.html')) + q); 
  // stop at the first page error instead of waiting out the clock
  for (let i = 0; ; i++) { if (await page.evaluate(() => window.__game?.view.ready || window.__game?.view.failed)) break; if (errors.some(e => /Error/.test(e)) || i > 60) { console.log('page did not start:\n' + errors.slice(0, 4).join('\n---\n')); await b.close(); process.exit(1); } await new Promise(r => setTimeout(r, 150)); }
  return { b, page, errors };
}
