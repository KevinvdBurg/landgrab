import { chromium } from 'playwright-core'; import { pathToFileURL } from 'node:url'; import path from 'node:path';
export async function open(q = '?seed=7') {
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
  const page = await b.newPage({ viewport: { width: 1728, height: 1117 }, deviceScaleFactor: 2 }), errors = [];
  page.on('pageerror', e => errors.push(String(e))); page.on('console', m => { if (['error', 'warning'].includes(m.type())) errors.push(m.text()); });
  await page.goto(pathToFileURL(path.resolve('landgrab.html')) + q); await page.waitForFunction(() => window.__game); return { b, page, errors };
}
