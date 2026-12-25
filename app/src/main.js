// The match: input, on-screen controls, hints and the game loop, for one player against rivals or for friends over the network.
import { Sim, C, NAMES, UPS, KINDS, hexPos } from '../../prototype/src/sim.js'; import { AI } from '../../prototype/src/ai.js'; import { View } from './engine/view.js'; import { sfx } from './sfx.js'; import { icon, LOOK } from '../../prototype/src/icons.js'; import { ART, gem } from './art.js'; import { Menu, set } from './menu.js';
const $ = q => document.querySelector(q), args = new URLSearchParams(location.search), esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const view = new View($('#c')); let ME = 0, net = null, s, ais = [], playing = false, paused = false, acc = 0, prev = 0, drawn = 0, fps = 60, level = 'easy', endAt = 0, watching = false, seed = 0;
const ui = { hover: 0, ok: false, slots: [], slot: null, rope: 0, place: '', sel: 0, gun: 0, open: false, calm: 0, alpha: 1 }, mouse = { x: -1, y: -1, down: null, over: false }, held = new Set(), SLOW = { easy: 2.6, normal: 1.4, hard: 1 };
const CARDS = [['cutter', 'Cutter', 'Cuts rival ropes. Click a rope or its red tag'], ['crew', 'Crew', 'Rides your ropes, hacks land loose and guards home'], ['cannon', 'Cannon', 'Cracks rival land so it tears faster'], ['tower', 'Harpoon', 'Pulls one more piece at once']];
// names: friends have their own, rivals are called by their colour
const nameOf = i => net?.match?.seats[i]?.name ?? NAMES[i], callOf = i => i === ME ? 'You' : nameOf(i);
$('#pause').innerHTML = icon('pause'); $('#hint span').innerHTML = icon('hand');
const put = (e, h) => { if (e._h !== h) { e._h = h; e.innerHTML = h; } }, wide = (e, v) => { v = Math.round(v * 10) / 10 + '%'; if (e._w !== v) { e._w = v; e.style.width = v; } };
let R = [], K = [];
function dress() { // colours, names and pictures of this match
  document.body.dataset.me = ME; $('#ranks').innerHTML = [0, 1, 2, 3].map(i => `<div class="rk c${i}">${gem(i)}<em></em><b>${esc(callOf(i))}</b><span></span><i><u></u></i></div>`).join(''); R = [...document.querySelectorAll('.rk')].map(e => ({ e, lv: e.querySelector('em'), n: e.querySelector('span'), hp: e.querySelector('u') }));
  $('#cards').innerHTML = CARDS.map(([k, n, d], i) => `<button class="card" data-k="${k}" aria-label="${n}. ${d}"><span class="tile"></span><img src="${ART[k][ME]}" alt="" draggable="false"><kbd>${i + 1}</kbd><i class="n"></i><em></em><span class="more"><b>${n}</b>${d}</span></button>`).join(''); K = [...document.querySelectorAll('.card')].map((e, i) => ({ e, k: CARDS[i][0], n: e.querySelector('.n'), c: e.querySelector('em') }));
}
const warned = new Set();
// First-match hints: a ring, a hand and one word on the thing to click. Each goes away for good once you have done it.
const HINTS = ['hold', 'fire', 'burn', 'build', 'keep', 'steal', 'raid', 'level'], KEEP = 'landgrab-hints'; let seen = new Set(), hintId = 0, alert = '', offerKey = '';
try { seen = new Set(JSON.parse(localStorage.getItem(KEEP) || '[]')); } catch { /* storage is off: hints simply show again */ }
const save = () => { try { localStorage.setItem(KEEP, JSON.stringify([...seen])); } catch { /* same */ } };
const coach = k => { if (!seen.has(k)) { seen.add(k); save(); } };
const onScreen = q => q.ok && q.x > 60 && q.x < innerWidth - 60 && q.y > 150 && q.y < innerHeight - 200;
function land(want, word) { // the nearest piece you can hook; it stays on the same piece while that is still true
  const good = c => c && want(c) && typeof s.canFire(ME, c) !== 'string' && view.cv.has(c.id) && onScreen(view.project(view.cv.get(c.id).g.position)); let c = s.chunks.get(hintId);
  if (!good(c)) { const i = s.islands[ME]; let bd = 1e9; c = null; for (const o of s.chunks.values()) if (good(o)) { const p = s.pos(o), d = Math.hypot(p.x - i.x, p.z - i.z); if (d < bd) { bd = d; c = o; } } }
  if (!c) return 'wait'; hintId = c.id; return { word, ...view.project(view.cv.get(c.id).g.position), w: 74, h: 74 };
}
const rock = c => c.origin < 0 && c.isl < 0 && c.state !== 'docked', over = (q, word) => { const e = $(q); if (!e) return null; const r = e.getBoundingClientRect(); return { word, x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width + 14, h: r.height + 14 }; };
function findHint(k) { // a place to point at, 'wait' to show nothing for now, or null to move on to the next hint
  const pl = s.players[ME], got = docked().length, busy = s.ropes.some(r => r.p === ME);
  if (k === 'hold') return $('.holdb') ? over('.holdb', 'Hold') : null;
  if (k === 'fire') return got || busy ? 'wait' : land(rock, 'Grab');
  if (k === 'burn' || k === 'keep') return got ? over(k === 'burn' ? '.burnb' : '.keepb', k === 'burn' ? 'Burn' : 'Keep') : busy ? 'wait' : land(rock, 'Grab');
  if (k === 'build') return pl.fuel >= C.COST.cutter ? over('[data-k=cutter]', 'Build') : null;
  if (k === 'steal') return got || busy ? 'wait' : land(c => c.isl >= 0 && c.isl !== ME, 'Steal');
  if (k === 'raid') return pl.fuel >= C.COST.crew ? over('[data-k=crew]', 'Build') : null;
  return pl.offer && !ui.open ? over('#ready', 'Upgrade') : null;
}
let hintT = 0, hintH = null; function drawHint(now) {
  if (now - hintT > 100 || hintH?.w === 74) { hintT = now; hintH = null; if (!paused && !s.over && s.players[ME].alive && !ui.place && !ui.gun && !ui.open && !alert && s.t > 1) for (const k of HINTS) if (!seen.has(k) && (hintH = findHint(k))) break; }
  const h = hintH, e = $('#hint'); e.hidden = !h || h === 'wait'; if (e.hidden) return; e.style.transform = `translate(${h.x}px,${h.y}px)`; const r = e.firstElementChild.style; r.width = h.w + 'px'; r.height = h.h + 'px'; e.children[1].style.marginTop = h.h / 2 - 12 + 'px'; const b = e.lastElementChild; b.style.marginTop = -h.h / 2 - 40 + 'px'; if (b.textContent !== h.word) b.textContent = h.word;
}
let toastT = 0; const toast = (m, bad) => { $('#toast').textContent = m; $('#toast').classList.add('on'); toastT = 2.6; if (bad) sfx.play('no'); };
// ---- orders. Alone they happen at once. With friends they are tried on a copy first, so you hear 'no' at once, and then sent to everyone.
// Orders on their way count too, so the same fuel is never spent twice.
let flight = []; function copy() { const { rnd, events, ...rest } = s, t = Object.assign(Object.create(Sim.prototype), structuredClone(rest), { rnd: () => .5, events: [] }); void rnd; void events; const now = performance.now(); flight = flight.filter(o => now - o.t < 3000); for (const o of flight) t[o.k](ME, ...o.a); return t; }
function order(k, ...a) { if (!net) return s[k](ME, ...a); const r = copy()[k](ME, ...a); if (r === true) { flight.push({ k, a, t: performance.now() }); net.order(k, a); sfx.play('tap'); } return r; }
const canHold = c => c.isl === ME && !s.ropes.some(r => r.target === c.id && r.p === ME) && typeof s.canFire(ME, c) !== 'string';
const pulledLand = () => s.held(ME).filter(c => s.ropes.some(r => r.target === c.id && r.p !== ME && r.st === 'hook') && !s.ropes.some(r => r.target === c.id && r.p === ME)).sort((a, b) => a.hp - b.hp), hold = id => { if (act(order('fire', id))) coach('hold'); };
const nudge = q => { const e = $(q); if (!e) return; e.classList.remove('nudge'); void e.offsetWidth; e.classList.add('nudge'); };
const act = r => { if (r !== true) { toast(r, true); return false; } return true; };
const live = () => playing && !paused && !s.over && s.players[ME].alive;
function fresh(sd, robots) {
  seed = sd; flight = []; s = new Sim(seed); ais = robots.map((on, p) => on ? new AI(p, seed, { slow: SLOW[level] }) : null); view.reset(); view.blend.snap(s); Object.assign(ui, { hover: 0, slots: [], slot: null, rope: 0, place: '', sel: 0, gun: 0, open: false, calm: 0 }); acc = 0; endAt = 0; watching = false; alert = offerKey = ''; hintH = null; warned.clear(); view.quiet = false;
  window.__game = { get s() { return s; }, view, ui, build: BUILD_ID, get fps() { return fps; }, get paused() { return paused; }, get net() { return net; }, get me() { return ME; }, get ais() { return ais; }, skip(sec) { const me = new AI(ME, seed); for (let i = 0; i < sec * 30 && !s.over && s.players[ME].alive; i++) { s.step(); me.step(s); for (const a of ais) a?.step(s); s.events.length = 0; } view.blend.snap(s); } };
}
const enter = () => { playing = true; paused = false; menu.hide(); $('#hud').hidden = false; dress(); view.begin(s.islands[ME]); };
// ---- alone
export function start(l) { sfx.start(); link(null); level = l; ME = 0; view.seat(0); fresh(+args.get('seed') || (Math.random() * 1e6 | 0), [false, true, true, true]); enter(); }
// ---- with friends: every computer plays the same rules from the same orders
function join(m) { const again = playing && m.turns > 0; ME = m.you; level = m.level; view.seat(ME); fresh(m.seed, m.seats.map(p => !p)); if (again) { view.menu = false; dress(); } else enter(); }
function obey([p, k, a]) { if (p === ME) { const i = flight.findIndex(o => o.k === k); if (i >= 0) flight.splice(i, 1); } if (k === 'robot') ais[p] = new AI(p, seed + net.match.tick, { slow: SLOW[level] }); else if (k === 'human') ais[p] = null; else s[k](p, ...a.map(v => v ?? undefined)); }
function tick() { view.blend.snap(s); if (net) for (const o of net.due()) obey(o); s.step(); for (const a of ais) a?.step(s); if (net) { net.check(s); if (s.over && !net.match.told) { net.match.told = true; net.say({ t: 'done' }); } } }
function leave() { net?.quit(); net = null; playing = paused = watching = false; $('#hud').hidden = true; level = 'easy'; ME = 0; view.seat(0); fresh(1, [false, true, true, true]); view.menu = true; menu.go('home'); }
function link(n) { net?.quit(); net = n; }
// a hidden page gets no frames but still gets turns, so it keeps up and never holds up its friends
addEventListener('net-hidden', () => { if (net?.match && playing) while (net.ready > 2) { tick(); s.events.length = 0; } });
addEventListener('net-start', e => join(e.detail)); addEventListener('net-down', () => { if (net?.room) $('#lost').hidden = false; }); addEventListener('net-up', () => $('#lost').hidden = true);
addEventListener('net-fail', e => { $('#lost').hidden = true; const was = playing && net; net = null; if (was) leave(); menu.fail(e.detail); }); addEventListener('net-note', e => { if (playing && net) toast(e.detail.k === 'gone' ? `${nameOf(e.detail.p)} left. A rival takes over` : `${nameOf(e.detail.p)} is back`); });
const docked = () => [...s.chunks.values()].filter(c => c.state === 'docked' && c.dockP === ME).sort((a, b) => b.dockT - a.dockT);
const burn = id => { if (act(order('burn', id))) { coach('burn'); ui.sel = 0; } }, keep = (id, q, r) => { if (act(order('keep', id, q, r))) coach('keep'); };
// Choosing slows a match against rivals, for at most CALM seconds a pick, so an open panel is never a way to stall. With friends nothing slows down.
const CALM = 8, show = v => { if (v && (!live() || !s.players[ME].offer)) return; ui.open = v; };
function card(k) {
  if (!live()) return; ui.sel = ui.gun = 0; const pl = s.players[ME];
  if (k === 'tower' || k === 'cannon') { const free = k === 'tower' && !s.towers(ME).length; if (!free && (pl.level < C.UNLOCK[k] || pl.fuel < C.COST[k] || s.count(ME, k) >= C.CAP[k])) return act(order('build', k, 0)); ui.place = ui.place === k ? '' : k; }
  else { ui.place = ''; if (act(order('build', k))) { coach(k === 'crew' ? 'raid' : 'build'); if (k === 'crew' && pl.stance === 'home') nudge('#stance'); } }
}
const stance = () => { if (!live()) return; order('stance', (net ? copy() : s).players[ME].stance === 'raid' ? 'home' : 'raid'); nudge('#stance'); };
$('#stance').onclick = stance; const choose = i => { const o = s.players[ME].offer; if (live() && o?.[i]) { if (act(order('pick', o[i]))) { coach('level'); ui.calm = CALM; if (net || !s.players[ME].offer) ui.open = false; } } };
$('#offer').onclick = e => { const b = e.target.closest('button'); if (b) choose(+b.dataset.i); };
$('#cards').onclick = e => { const b = e.target.closest('.card'); if (b) card(b.dataset.k); }; $('#lvl').onclick = () => show(!ui.open); $('#pause').onclick = () => pause();
addEventListener('click', e => { if (e.detail && !e.target.closest('input,select')) document.activeElement?.blur(); }); // Enter must not repeat the last mouse click
// A match with friends cannot stop, so there the same key only opens the menu.
function pause() { if (!playing || !$('#end').hidden) return; if ($('#paused').hidden) { paused = !net; menu.go('paused'); } else if (menu.sub) menu.go('paused'); else { paused = false; menu.hide(); } $('#pause').blur(); }
const again = () => { if (net) { net.say({ t: 'done' }); playing = false; $('#hud').hidden = true; view.menu = true; menu.lobby(net.room); } else start(level); };
$('#again').onclick = again; $('#watchon').onclick = () => { watching = true; menu.hide(); toast('Watching'); };
const menu = new Menu({ start, leave, link, resume: pause, view, sfx, hints: () => { seen.clear(); save(); }, get net() { return net; }, get playing() { return playing; } });
fresh(1, [false, true, true, true]); view.seat(0);
const ropeAt = (x, y) => { let best = null, bd = 15; for (const r of s.ropes) { let a = null; for (let i = 0; i <= 12; i++) { const p = view.ropePoint(s, r, .08 + i / 12 * .8); if (!p) break; const q = view.project(p);
  if (a) { const dx = q.x - a.x, dy = q.y - a.y, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1))), d = Math.hypot(a.x + dx * t - x, a.y + dy * t - y); if (d < bd) { bd = d; best = r; } } a = q; } } return best; };
const dots = c => { const n = [...new Set(s.sight(ME, c).map(o => o.isl))].sort(); return n.length ? n.map(i => `<i class="dot c${i}"></i>`).join('') : 'No target'; }, burnt = v => icon('flame') + v, KIC = { gold: 'gold', fort: 'shield', powder: 'bomb' }, named = c => c.kind ? icon(KIC[c.kind]) + KINDS[c.kind] + ' ' : '';
const bomb = c => { const t = c.kind === 'powder' && s.blastAt(ME, s.pos(c)); return t ? `${icon('bomb')}<i class="dot c${t.isl}"></i>` : ''; };
function aim() {
  if (ui.gun && s.chunks.get(ui.gun)?.isl !== ME) { ui.gun = 0; toast('Cannon lost'); }
  Object.assign(ui, { hover: 0, ok: false, slot: null, rope: 0 }); let tip = ''; const { x, y } = mouse; const d = docked(); ui.slots = live() && d.length && !ui.place && !ui.gun ? s.slots(ME) : [];
  if (!live() || !mouse.over || mouse.drag) { put($('#tip'), ''); return; }
  const f = view.floor(x, y), isl = s.islands[ME]; if (ui.slots.length) { let bd = 1.9; for (const o of ui.slots) { const h = hexPos(o.q, o.r), e = Math.hypot(isl.x + h.x - f.x, isl.z + h.z - f.z); if (e < bd) { bd = e; ui.slot = o; } } }
  const r = !ui.place && !ui.slot && !ui.gun && ropeAt(x, y), c = s.chunks.get(view.pick(x, y));
  if (r) { ui.rope = r.id; tip = r.p === ME ? '' : icon('cutter') + 'Cut'; }
  else if (ui.slot) tip = 'Keep';
  else if (c) {
    ui.hover = c.id;
    if (ui.place) { ui.ok = c.isl === ME && !c.b && !c.kind; tip = !ui.ok ? c.isl === ME ? 'Spot taken' : 'Your own land only' : ui.place === 'tower' ? '' : dots(c); }
    else if (ui.gun) { const g = s.chunks.get(ui.gun); ui.ok = !!g && s.sight(ME, g).some(o => o.chunk === c.id); tip = ui.ok ? 'Aim' : 'Out of reach'; }
    else if (c.isl === ME && c.b?.type === 'cannon') { ui.ok = true; tip = s.chunks.has(c.b.tgt?.chunk) ? 'Aim' : 'No target'; }
    else if (canHold(c)) { ui.ok = true; tip = icon('tower') + 'Hold'; }
    else if (c.isl === ME) { ui.ok = s.burnValue(ME, c) > 0; tip = named(c) + (ui.ok ? burnt(s.burnValue(ME, c)) : ''); }
    else if (c.state === 'docked' && c.dockP === ME) tip = ''; else { const k = s.canFire(ME, c); ui.ok = typeof k !== 'string'; tip = !ui.ok ? k === 'Already hooked' ? '' : k : named(c) + (c.origin === ME ? icon('house') : burnt(s.worth(ME, c))); }
  }
  const T = $('#tip'); put(T, tip); T.style.transform = `translate(${Math.min(x, innerWidth - 170) + 16}px,${Math.min(y, innerHeight - 80) + 18}px)`; const cur = ui.rope || ui.slot || ui.ok ? 'pointer' : 'default'; if (cv._c !== cur) cv.style.cursor = cv._c = cur;
}
function click(right) {
  if (!live()) return; aim();
  if (right) { ui.place = ''; ui.sel = ui.gun = 0; return; }
  if (ui.slot) return keep(docked()[0].id, ui.slot.q, ui.slot.r);
  if (ui.rope && !ui.gun) { if (s.ropes.find(r => r.id === ui.rope)?.p !== ME) act(order('useRope', ui.rope)); return; }
  const c = s.chunks.get(ui.hover); if (!c) { ui.sel = ui.gun = 0; return; }
  if (ui.gun) { if (c.id !== ui.gun && act(order('aim', ui.gun, c.id))) sfx.play('build'); ui.gun = 0; return; }
  if (!ui.place && c.isl === ME && c.b?.type === 'cannon') { ui.sel = 0; if (!s.sight(ME, c).length) toast('No target in reach', true); else ui.gun = c.id; return; }
  if (ui.place) { if (act(order('build', ui.place, c.id))) { ui.place = ''; } return; }
  if (canHold(c)) return hold(c.id);
  if (c.isl === ME) { ui.sel = s.burnValue(ME, c) > 0 && ui.sel !== c.id ? c.id : 0; return; } if (c.state === 'docked' && c.dockP === ME) return;
  const enemy = c.isl >= 0; if (act(order('fire', c.id))) { coach('fire'); if (enemy) coach('steal'); }
}
const cv = $('#c'); cv.addEventListener('pointerdown', e => { mouse.down = { x: e.clientX, y: e.clientY, b: e.button, wx: view.want.x, wz: view.want.z }; cv.setPointerCapture(e.pointerId); });
cv.addEventListener('pointermove', e => { mouse.x = e.clientX; mouse.y = e.clientY; mouse.over = true; const d = mouse.down; if (d && playing && (mouse.drag || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 7)) { mouse.drag = true; const k = view.dist / innerHeight * .8, dx = (e.clientX - d.x) * k, dy = (e.clientY - d.y) * k * 1.4, a = view.yaw; pan(d.wx - Math.sin(a) * dx - Math.cos(a) * dy, d.wz + Math.cos(a) * dx - Math.sin(a) * dy); } });
cv.addEventListener('pointerup', e => { const d = mouse.down, g = mouse.drag; mouse.down = null; mouse.drag = false; mouse.x = e.clientX; mouse.y = e.clientY; mouse.over = true; if (d && !g) click(d.b === 2); }); cv.addEventListener('pointerleave', () => mouse.over = false); addEventListener('contextmenu', e => e.preventDefault());
const pan = (x, z) => { view.want.x = Math.max(-34, Math.min(34, x)); view.want.z = Math.max(-34, Math.min(34, z)); };
cv.addEventListener('wheel', e => { if (playing) view.want.dist = Math.max(18, Math.min(108, view.want.dist * Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * .0022))); }, { passive: true }); addEventListener('resize', () => view.size()); addEventListener('blur', () => held.clear());
addEventListener('keydown', e => {
  if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.target.matches?.('input[type=text]')) return; const k = e.key.toLowerCase(); if (!playing || !$('#end').hidden) return; if (k === 'p') return pause(); if (k === 'escape') { if (!$('#paused').hidden || menu.sub) return pause(); const any = ui.place || ui.sel || ui.gun || ui.open; ui.place = ''; ui.sel = ui.gun = 0; show(false); if (!any) pause(); return; } if (k === 'm') { sfx.mute(!sfx.muted); return toast(sfx.muted ? 'Sound off' : 'Sound on'); }
  if (!$('#paused').hidden || menu.sub) return; held.add(k); const n = +k; if (n >= 1 && n <= 4) card(CARDS[n - 1][0]);
  else if (k === 'b' || k === 'k') { if (!live()) return; const d = docked()[0]; if (d) k === 'b' ? burn(d.id) : keep(d.id); else if (k === 'b' && ui.sel) burn(ui.sel); else toast('Nothing caught yet', true); }
  else if (k === 'e') show(!ui.open); else if ('zxc'.includes(k)) ui.open ? choose('zxc'.indexOf(k)) : show(true); else if (k === 'h') { seen.clear(); save(); toast('Hints on'); }
  else if (k === 'f') { if (!live()) return; const l = pulledLand(), c = l.find(c => typeof s.canFire(ME, c) !== 'string') || l[0]; c ? hold(c.id) : toast('Nothing to hold', true); }
  else if (k === 't') stance(); else if (k === 'v') { set.shake = !set.shake; menu.save(); toast(set.shake ? 'Camera shake on' : 'Camera shake off'); }
  else if (k === ' ' && !e.target.closest?.('button')) { e.preventDefault(); const i = s.islands[ME]; view.want.x = i.x; view.want.z = i.z; }
});
addEventListener('keyup', e => held.delete(e.key.toLowerCase()));
function keysPan(dt) { const f = (held.has('w') || held.has('arrowup')) - (held.has('s') || held.has('arrowdown')), r = (held.has('d') || held.has('arrowright')) - (held.has('a') || held.has('arrowleft')); if (!f && !r) return; const v = view.want.dist * .75 * dt, a = view.yaw; pan(view.want.x + (-Math.cos(a) * f + Math.sin(a) * r) * v, view.want.z + (-Math.sin(a) * f - Math.cos(a) * r) * v); }
const PH = ['Day', 'Sunset', 'Night', 'Storm']; let tagKey = '', lastFuel = 0, hudT = 0;
// Words and bars change ten times a second. Only things pinned to the world move on every frame.
function panels() {
  const me = s.players[ME]; put($('#phase'), PH[s.phase()]); put($('#time'), `${s.t / 60 | 0}:${String(s.t % 60 | 0).padStart(2, '0')}`); const a = Math.PI * (1 - Math.min(1, s.t / 600)); $('#sunmark').setAttribute('transform', `translate(${(110 + Math.cos(a) * 96).toFixed(1)} ${(66 - Math.sin(a) * 52).toFixed(1)})`); $('#sunmark').setAttribute('class', s.t > C.NIGHT ? 'moon' : '');
  const big = s.biggest(); R.forEach(({ e, lv, n, hp }, i) => { const p = s.players[i]; e.classList.toggle('out', !p.alive); e.classList.toggle('robot', !!net?.match?.seats[i] && !!ais[i]); put(lv, String(p.level)); put(n, p.alive ? `${i === big ? icon('crown') : ''}${s.islands[i].grid.size}` : 'out'); wide(hp, Math.max(0, s.islands[i].hp / s.islands[i].max * 100)); });
  if (me.fuel !== lastFuel) { const f = $('#fuel'); f.firstElementChild.textContent = me.fuel; if (me.fuel > lastFuel) { f.classList.remove('pop'); void f.offsetWidth; f.classList.add('pop'); } lastFuel = me.fuel; }
  for (const { e, k, n: num, c: cost } of K) { const free = k === 'tower' && !s.towers(ME).length, c = free ? 0 : C.COST[k], n = s.count(ME, k); const lock = !free && me.level < C.UNLOCK[k]; e.classList.toggle('no', lock || me.fuel < c || n >= C.CAP[k]); e.classList.toggle('lock', lock); e.classList.toggle('sel', ui.place === k); put(num, n ? String(n) : ''); put(cost, lock ? icon('lock') + C.UNLOCK[k] : n >= C.CAP[k] ? 'max' : icon('flame') + c); }
  const lo = s.levelAt(me.level), hi = s.levelAt(me.level + 1); put($('#lvl b'), String(me.level)); wide($('#lvl u'), (me.xp - lo) / (hi - lo) * 100); $('#lvl').classList.toggle('ready', !!me.offer);
  put($('#stance'), `${icon('crew')}<b>${me.stance === 'raid' ? 'Raid' : 'Home'}</b><kbd>T</kbd>`); $('#stance').classList.toggle('home', me.stance === 'home'); $('#stance').hidden = !s.count(ME, 'crew');
  put($('#got'), Object.entries(me.ups).map(([k, n]) => `<span class="${LOOK[k][3]}">${icon(LOOK[k][0])}${n > 1 ? n : ''}</span>`).join(''));
  // The danger itself shows on the island. This is the two-word echo of it, with its own sound.
  const h = s.hunger(ME); let w = '', kind = ''; if (me.alive && !s.over) { if (s.islands[ME].grid.size <= 3) [w, kind] = ['Last land', 'open']; else if (s.exposed(ME)) [w, kind] = ['Core open', 'open']; else if (h < 15) [w, kind] = [h > 0 ? `Steal land ${Math.ceil(h)}` : 'Steal land', 'hungry']; } put($('#warn'), w); const al = kind && w.replace(/ \d+$/, ''); if (al !== alert) { if (al) sfx.play(kind); alert = al; }
}
const tugBar = p => `<span class="tug c${p}"><i><u></u></i>${icon('tower')}</span>`;
function hud(dt, now) {
  const me = s.players[ME]; if (now - hudT > 95) { hudT = now; panels(); }
  // An upgrade waits beside your core until you open it.
  if (!me.alive || !me.offer || s.over) ui.open = false; const ok = (me.offer || []).join(); if (ok !== offerKey) { offerKey = ok; ui.calm = CALM; $('#picks').innerHTML = (me.offer || []).map((k, i) => { const [ic, n, w, kind] = LOOK[k]; return `<button class="${kind}" data-i="${i}" aria-label="${UPS[k].name}. ${UPS[k].text}"><kbd>${'ZXC'[i]}</kbd>${icon(ic)}<b>${n}</b><span>${w}</span><span class="more"><b>${UPS[k].name}</b>${UPS[k].text}</span></button>`; }).join(''); }
  $('#offer').hidden = !ui.open || paused; $('#calm').hidden = !!net; $('#tags').hidden = paused || !!s.over; if (ui.open && !paused) { ui.calm = Math.max(0, ui.calm - dt); wide($('#calm u'), ui.calm / CALM * 100); }
  if ((toastT -= dt) < 0) $('#toast').classList.remove('on');
  // floating choices beside caught land, and alarms on land being pulled
  const list = []; if (me.alive && me.offer && !ui.open && !s.over) list.push({ k: 'up', id: 'core', html: `<button id="ready" data-a="open" aria-label="Pick an upgrade">${icon('up')}<kbd>E</kbd></button>` }); if (me.alive) for (const c of docked()) list.push({ k: 'd' + c.id, id: c.id, html: c.origin === ME ? `<button class="keepb" data-a="keep">Keep</button>` : `<button class="keepb" data-a="keep">Keep<i class="auto"></i></button><button class="burnb" data-a="burn">Burn +${s.burnValue(ME, c)}${bomb(c)}</button>` });
  if (ui.sel) { const c = s.chunks.get(ui.sel); if (!c || c.isl !== ME) ui.sel = 0; else list.push({ k: 's' + c.id, id: c.id, html: `<button class="burnb" data-a="burn">Burn +${s.burnValue(ME, c)}${bomb(c)}</button>` }); }
  const pulledBy = new Map();
  for (const r of s.ropes) { const c = s.chunks.get(r.target); if (r.p !== ME && r.st === 'hook' && c?.isl === ME) { pulledBy.set(c.id, [...(pulledBy.get(c.id) || []), r]); if (!warned.has(r.id)) { warned.add(r.id); sfx.play('alarm'); if (!s.count(ME, 'cutter')) nudge('[data-k=cutter]'); } } }
  for (const [id, rs] of pulledBy) { const c = s.chunks.get(id); list.push({ k: 'r' + id, id, html: rs.map(r => `<button class="al b${r.p}" data-a="cut" data-r="${r.id}" aria-label="Cut the rope of ${esc(nameOf(r.p))}">${icon('cutter')}<i class="tb"><u></u></i></button>`).join('') + (s.ropes.some(o => o.p === ME && o.target === id) ? tugBar(rs[0].p) : canHold(c) ? `<button class="holdb" data-a="hold" aria-label="Hold on to it">${icon('tower')}<kbd>F</kbd></button>` : '') + (s.burnValue(ME, c) > 0 && ui.sel !== id ? `<button class="burnb" data-a="burn">Burn +${s.burnValue(ME, c)}${bomb(c)}</button>` : '') }); }
  const pulls = new Set(); for (const r of s.ropes) { const c = s.chunks.get(r.target); if (r.p !== ME || r.st !== 'hook' || !c || c.isl < 0 || c.isl === ME || pulls.has(c.id)) continue; pulls.add(c.id); if (r.tug) list.push({ k: 't' + c.id, id: c.id, html: tugBar(c.isl) }); else { const n = s.units.filter(u => u.p === ME && u.type === 'crew' && u.st === 'raid' && u.at === c.id).length, g = s.held(ME).filter(o => o.b?.tgt?.chunk === c.id).length; list.push({ k: 'p' + c.id, id: c.id, html: `<span class="pl">${n ? icon('crew') + n : ''}${g ? icon('cannon') : ''}<i class="tb"><u></u></i></span>` }); } }
  const key = list.map(x => x.k + x.html).join(); if (key !== tagKey) { tagKey = key; $('#tags').innerHTML = list.map(x => `<div class="tag" data-id="${x.id}">${x.html}</div>`).join(''); for (const e of $('#tags').children) { e._s = [e.offsetWidth + 6, e.offsetHeight + 6]; e._b = [e.querySelector('.auto'), e.querySelectorAll('.tb u'), e.querySelector('.tug u')]; } }
  const used = []; for (const e of $('#tags').children) { const core = e.dataset.id === 'core', id = +e.dataset.id, v = core ? view.cores[ME] : view.cv.get(id); if (!v) continue; const [au, tbs, tg] = e._b, c = s.chunks.get(id); if (au) wide(au, 100 - Math.min(1, c?.dockT / C.DOCK_TIME || 0) * 100); for (const u of tbs) wide(u, 100 - Math.max(0, c?.hp ?? 0)); if (tg) { const rs = s.ropes.filter(r => r.target === id && r.st === 'hook'), m = Math.max(0, ...rs.filter(r => r.p === ME).map(r => r.strain)), f = Math.max(0, ...rs.filter(r => r.p !== ME).map(r => r.strain)); wide(tg, Math.max(4, Math.min(96, 50 + (f - m) * 90))); }
    const p = v.g.position.clone(); p.y += core ? 5.5 : tbs.length ? 6 : 3; const q = view.project(p), [w, h] = e._s, x = Math.max(110, Math.min(innerWidth - 110, q.x)); let y = Math.max(190, Math.min(innerHeight - 210, q.y)); for (const o of used) if (Math.abs(o.x - x) < (o.w + w) / 2 && y > o.y - o.h && y - h < o.y) y = o.y - o.h; used.push({ x, y, w, h }); e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`; }
}
$('#tags').onclick = e => { const b = e.target.closest('button'); if (!b || paused) return; const id = +b.closest('.tag').dataset.id, a = b.dataset.a; a === 'open' ? show(true) : a === 'hold' ? hold(id) : a === 'cut' ? act(order('useRope', +b.dataset.r)) : a === 'burn' ? burn(id) : keep(id); };
function end() {
  const w = s.winner === ME, p = s.players[ME], order = [...s.players].sort((a, b) => (a.rank || 0) - (b.rank || 0)); menu.go('end'); $('#end h1').textContent = w ? 'You win' : s.over ? `${nameOf(s.winner)} wins` : p.why === 'landless' ? 'You ran out of land' : 'Your core fell'; $('#end h1').className = 'land ' + (w ? 'won' : 'fell');
  $('#end p').textContent = w ? 'Last core standing, on an island built from everyone else.' : `You finished number ${p.rank} of 4.`; const live = !s.over;
  $('#end table').innerHTML = `<tr><th></th><th>Core level</th><th>Land stolen</th><th>Pieces kept</th><th>Pieces burned</th></tr>` + (live ? s.players : order).map(q => `<tr class="c${q.id}${q.id === ME ? ' me' : ''}"><th>${gem(q.id)}<b>${esc(callOf(q.id))}</b></th><td>${q.level}</td><td>${q.stolen}</td><td>${q.kept}</td><td>${q.burned}</td></tr>`).join(''); $('#end small').textContent = `${s.t / 60 | 0}:${String(s.t % 60 | 0).padStart(2, '0')}`;
  $('#again').textContent = net ? 'Back to the lobby' : 'Play again'; $('#again').hidden = false; $('#watchon').hidden = !net || !live;
}
// How tense it is. The clock alone takes the music from calm to frantic; danger to you pushes it further, and it never falls below where the clock is.
let heatT = 0, heatV = 0; function heat() {
  if (s.over) return .05; if (s.t === heatT) return heatV; heatT = s.t; const T = s.t, k = [[0, .04], [60, .16], [C.SUNSET, .32], [240, .46], [C.NIGHT, .62], [450, .74], [C.STORM, .88], [660, 1]]; let v = 1; for (let i = 1; i < k.length; i++) if (T < k[i][0]) { const [a, x] = k[i - 1], [b, y] = k[i]; v = x + (y - x) * (T - a) / (b - a); break; }
  const me = s.players[ME]; if (me.alive) { const pulled = s.ropes.filter(r => r.p !== ME && r.st === 'hook' && s.chunks.get(r.target)?.isl === ME).length, mine = s.ropes.some(r => r.p === ME && r.st === 'hook' && s.chunks.get(r.target)?.isl >= 0 && s.chunks.get(r.target).isl !== ME); v += Math.min(.16, pulled * .08) + (mine ? .05 : 0) + (s.exposed(ME) ? .14 : 0) + (s.islands[ME].hp < s.islands[ME].max * .4 ? .1 : 0) + (s.hunger(ME) < 15 ? .08 : 0); }
  return heatV = Math.min(1, v + [0, 0, .16, .06, 0][s.players.filter(p => p.alive).length]);
}
let boot = 0; function frame(now) {
  requestAnimationFrame(frame); if (set.pace !== 'full' && now - drawn < 12.6) return; // steady pace: a fast screen gets every second frame, all evenly spaced
  drawn = now; const raw = Math.min(.25, (now - prev) / 1000 || .016); prev = now; const dt = Math.min(.05, raw); fps += (1 / raw - fps) * .05; if (!view.ready) { view.update(s, 0, ui); return; } if (!boot) { boot = 1; menu.ready(); }
  const rate = !net && ui.open && ui.calm > 0 ? .2 : 1; ui.raw = paused ? 0 : dt;
  if (playing && !paused) {
    if (net) { // stay a few steps behind the newest turn, more after a hiccup so the next one goes unnoticed; far behind (a hidden tab, a rejoin) means playing it back at full speed
      if (net.ready > 45) { const t0 = performance.now(); while (net.ready > 5 && performance.now() - t0 < 11) { tick(); s.events.length = 0; } acc = 0; } else { net.slack = Math.max(4, (net.slack ?? 4) - dt * .08); acc += dt * (1 + Math.max(-.12, Math.min(.4, (net.ready - net.slack - acc / C.DT) * .05))); while (acc >= C.DT && net.ready > 0) { tick(); acc -= C.DT; net.dry = false; } if (acc >= C.DT) { acc = C.DT; if (!net.dry && s.t > .1 && !s.over) { net.dry = true; net.dried = (net.dried || 0) + 1; net.slack = Math.min(16, net.slack + 3); } } }
    } else { acc += dt * rate; let n = 0; while (acc >= C.DT && n++ < 4) { tick(); acc -= C.DT; } }
    ui.alpha = Math.min(1, acc / C.DT); keysPan(dt); for (const e of s.events) { if (e.type === 'fall' && e.p === ME) toast('Crew lost'); if (e.type === 'snap' && e.p === ME && e.why === 'strain') toast('Rope snapped'); if (e.type === 'held' && e.p === ME) toast('Held!'); if (e.type === 'level' && e.p === ME) { const u = { 2: ['Second harpoon unlocked', 'tower'], 3: ['Cannons unlocked', 'cannon'] }[e.level]; if (u) { toast(u[0]); nudge(`[data-k=${u[1]}]`); } } if ((e.type === 'tear' && e.from === ME) || (e.type === 'boom' && Math.hypot(e.x - s.islands[ME].x, e.z - s.islands[ME].z) < s.islands[ME].ext)) view.hurt = Math.min(1, view.hurt + .5); if (e.type === 'coredeath' && e.p !== ME) toast(`${nameOf(e.p)} is out`); }
  }
  aim(); view.shakeOn = set.shake; view.update(s, paused ? 0 : dt * rate, ui); sfx.music(playing ? heat() : 0, raw, paused); if (playing) { hud(dt, now); drawHint(now); }
  if (playing && (s.over || !s.players[ME].alive) && $('#end').hidden && !(watching && !s.over)) { endAt ||= now + 3200; view.quiet = true; if (now > endAt) end(); } else if (watching) endAt = 0;
}
document.documentElement.dataset.build = BUILD_ID; requestAnimationFrame(frame);
