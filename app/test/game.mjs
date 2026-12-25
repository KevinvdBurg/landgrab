// The prototype's own mouse-and-keyboard test, unchanged, pointed at the new build. Smaller picture, because several browsers share the graphics chip.
import { readFileSync, writeFileSync, rmSync } from 'node:fs'; import { root } from './chrome.mjs'; process.env.SCALE ??= '1'; process.chdir(root);
const f = new URL('./.game.gen.mjs', import.meta.url), src = readFileSync(new URL('../../prototype/test/browser.mjs', import.meta.url), 'utf8'); writeFileSync(f, src); process.on('exit', () => rmSync(f, { force: true })); await import(f);
