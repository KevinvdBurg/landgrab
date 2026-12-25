// Starts the game and adds the showcase button.
import './main.js'; import { Show } from './show.js'; import { sfx } from './sfx.js';
const $ = q => document.querySelector(q), G = () => window.__game, args = new URLSearchParams(location.search);
addEventListener('no-webgpu', () => { $('#nogpu').hidden = false; $('#boot').hidden = true; for (const q of ['#menu', '#hud']) $(q).inert = true; $('#nogpu a').focus(); });
const stop = () => { const v = G().view; if (!v.show) return; v.show = null; v.reset(); document.body.classList.remove('show'); $('#skip').hidden = true; $('#watch').focus(); };
export const watch = at => { sfx.start(); const v = G().view; document.body.classList.add('show'); $('#skip').hidden = false; v.show = new Show(v, { at, end: stop }); };
$('#watch').onclick = e => { e.stopPropagation(); watch(''); }; for (const k of ['keydown', 'pointerdown']) addEventListener(k, e => { if (G().view.show && G().view.show.t > .5) { e.preventDefault(); e.stopPropagation(); stop(); } }, true);
window.__watch = watch; window.__sfx = sfx; const q = args.get('show'); if (q !== null) { const go = () => G().view.ready ? watch(q) : setTimeout(go, 100); go(); }
