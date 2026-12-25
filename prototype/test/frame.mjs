// Frame rate on its own, so nothing else shares the graphics chip. Mid-match, when the most is on screen.
import { open } from './chrome.mjs'; const { b, page } = await open('?seed=3'); await page.click('[data-l=easy]'); await page.waitForTimeout(1500);
const r = await page.evaluate(async () => {
  const g = document.createElement('canvas').getContext('webgl2'), gpu = g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL); __game.skip(200); await new Promise(r => setTimeout(r, 1500));
  const t = await new Promise(r => { const t = []; const f = n => { t.push(n); n - t[0] < 8000 ? requestAnimationFrame(f) : r(t); }; requestAnimationFrame(f); }), d = t.slice(1).map((x, i) => x - t[i]).sort((a, b) => a - b);
  return { avg: 1000 * (t.length - 1) / (t.at(-1) - t[0]), low: 1000 / d[d.length * .99 | 0], ratio: __game.view.ratio, gpu };
}); await b.close(); console.log(`${r.avg >= 55 ? 'PASS' : 'FAIL'}  frame rate >= 55                      ${r.avg.toFixed(1)} fps, slowest 1% ${r.low.toFixed(0)} fps, picture scale ${r.ratio}, ${r.gpu}`); process.exit(r.avg >= 55 ? 0 : 1);
