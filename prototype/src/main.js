// Ties it together: input, on-screen controls, tutorial and the game loop.
import { Sim, C, NAMES, UPS, KINDS, hexPos } from './sim.js'; import { AI } from './ai.js'; import { View } from './render.js'; import { sfx } from './sfx.js'; import { icon, LOOK } from './icons.js';
const $ = q => document.querySelector(q), ME = 0, args = new URLSearchParams(location.search);
const view = new View($('#c')); let s, ais = [], playing = false, paused = false, acc = 0, prev = 0, fps = 60, level = 'easy', endAt = 0, simT = 0;
const ui = { hover: 0, ok: false, slots: [], slot: null, rope: 0, place: '', sel: 0, gun: 0, open: false, calm: 0 }, mouse = { x: -1, y: -1, down: null, over: false }, held = new Set();
const CARDS = [['cutter', 'Cutter', 'Cuts rival ropes. Click a rope or its red tag'], ['crew', 'Crew', 'Rides your ropes, hacks land loose and guards home'], ['cannon', 'Cannon', 'Cracks rival land so it tears faster'], ['tower', 'Harpoon', 'Pulls one more piece at once']];
$('#pause').innerHTML = icon('pause'); $('#hint span').innerHTML = icon('hand');
$('#cards').innerHTML = CARDS.map(([k, n, d], i) => `<button class="card" data-k="${k}" aria-label="${n}. ${d}"><kbd>${i + 1}</kbd><i class="n"></i>${icon(k)}<em></em><span class="more"><b>${n}</b>${d}</span></button>`).join('');
const put = (e, h) => { if (e._h !== h) { e._h = h; e.innerHTML = h; } };
$('#ranks').innerHTML = NAMES.map((n, i) => `<div class="rk c${i}"><b>${i ? n : 'You'}</b><span></span><i><u></u></i></div>`).join('');
const warned = new Set();
// First-match hints: a ring, a hand and one word on the thing to click. Each goes away for good once you have done it.
const HINTS = ['hold', 'fire', 'burn', 'build', 'keep', 'steal', 'raid', 'level'], KEEP = 'landgrab-hints'; let seen = new Set(), hintId = 0, alert = '', offerKey = '';
try { seen = new Set(JSON.parse(localStorage.getItem(KEEP) || '[]')); } catch { /* storage is off: hints simply show again */ }
const save = () => { try { localStorage.setItem(KEEP, JSON.stringify([...seen])); } catch { /* same */ } };
const coach = k => { if (!seen.has(k)) { seen.add(k); save(); } };
const onScreen = q => q.ok && q.x > 60 && q.x < innerWidth - 60 && q.y > 150 && q.y < innerHeight - 190;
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
  if (k === 'steal') return got || busy ? 'wait' : land(c => c.isl > 0, 'Steal');
  if (k === 'raid') return pl.fuel >= C.COST.crew ? over('[data-k=crew]', 'Build') : null;
  return pl.offer && !ui.open ? over('#ready', 'Upgrade') : null;
}
function drawHint() {
  let h = null; if (!paused && !s.over && s.players[ME].alive && !ui.place && !ui.gun && !ui.open && !alert && s.t > 1) for (const k of HINTS) if (!seen.has(k) && (h = findHint(k))) break;
  const e = $('#hint'); e.hidden = !h || h === 'wait'; if (e.hidden) return; e.style.transform = `translate(${h.x}px,${h.y}px)`; const r = e.firstElementChild.style; r.width = h.w + 'px'; r.height = h.h + 'px'; e.children[1].style.marginTop = h.h / 2 - 12 + 'px'; const b = e.lastElementChild; b.style.marginTop = -h.h / 2 - 40 + 'px'; if (b.textContent !== h.word) b.textContent = h.word;
}
let toastT = 0; const toast = (m, bad) => { $('#toast').textContent = m; $('#toast').classList.add('on'); toastT = 2.6; if (bad) sfx.play('no'); };
const canHold = c => c.isl === ME && !s.ropes.some(r => r.target === c.id && r.p === ME) && typeof s.canFire(ME, c) !== 'string';
const pulledLand = () => s.held(ME).filter(c => s.ropes.some(r => r.target === c.id && r.p !== ME && r.st === 'hook') && !s.ropes.some(r => r.target === c.id && r.p === ME)).sort((a, b) => a.hp - b.hp), hold = id => { if (act(s.fire(ME, id))) coach('hold'); };
const nudge = q => { const e = $(q); e.classList.remove('nudge'); void e.offsetWidth; e.classList.add('nudge'); };
const act = r => { if (r !== true) { toast(r, true); return false; } return true; };
function fresh(l) { level = l; const seed = +args.get('seed') || (Math.random() * 1e6 | 0), slow = { easy: 2.6, normal: 1.4, hard: 1 }[l]; s = new Sim(seed); ais = [1, 2, 3].map(p => new AI(p, seed, { slow })); view.reset(); Object.assign(ui, { hover: 0, slots: [], slot: null, rope: 0, place: '', sel: 0, gun: 0, open: false, calm: 0 }); acc = 0; endAt = 0; alert = offerKey = ''; warned.clear(); window.__game = { get s() { return s; }, view, ui, build: BUILD_ID, get fps() { return fps; }, get paused() { return paused; }, skip(sec) { const me = new AI(ME, seed); for (let i = 0; i < sec * 30 && !s.over && s.players[ME].alive; i++) { s.step(); me.step(s); for (const a of ais) a.step(s); s.events.length = 0; } } }; }
function start(l) { sfx.start(); fresh(l); playing = true; paused = false; $('#menu').hidden = $('#end').hidden = true; $('#paused').hidden = true; $('#hud').hidden = false; view.begin(s.islands[ME]); }
fresh('easy');
const docked = () => [...s.chunks.values()].filter(c => c.state === 'docked' && c.dockP === ME).sort((a, b) => b.dockT - a.dockT);
const burn = id => { if (act(s.burn(ME, id))) { coach('burn'); ui.sel = 0; } }, keep = (id, q, r) => { if (act(s.keep(ME, id, q, r))) coach('keep'); };
// Choosing slows the match, for at most CALM seconds a pick, so an open panel is never a way to stall.
const CALM = 8, show = v => { if (v && (!playing || paused || s.over || !s.players[ME].offer)) return; ui.open = v; };
function card(k) {
  if (!playing || paused || s.over || !s.players[ME].alive) return; ui.sel = ui.gun = 0; const pl = s.players[ME];
  if (k === 'tower' || k === 'cannon') { const free = k === 'tower' && !s.towers(ME).length; if (!free && (pl.level < C.UNLOCK[k] || pl.fuel < C.COST[k] || s.count(ME, k) >= C.CAP[k])) return act(s.build(ME, k, 0)); ui.place = ui.place === k ? '' : k; }
  else { ui.place = ''; if (act(s.build(ME, k))) { coach(k === 'crew' ? 'raid' : 'build'); if (k === 'crew' && pl.stance === 'home') nudge('#stance'); } }
}
const stance = () => { if (!playing || paused) return; const v = s.players[ME].stance === 'raid' ? 'home' : 'raid'; s.stance(ME, v); nudge('#stance'); };
$('#stance').onclick = stance; const choose = i => { const o = s.players[ME].offer; if (playing && !paused && o?.[i]) { const k = o[i]; if (act(s.pick(ME, k))) { coach('level'); ui.calm = CALM; if (!s.players[ME].offer) ui.open = false; } } };
$('#offer').onclick = e => { const b = e.target.closest('button'); if (b) choose(+b.dataset.i); };
$('#cards').onclick = e => { const b = e.target.closest('.card'); if (b) card(b.dataset.k); }; $('#lvl').onclick = () => show(!ui.open); $('#pause').onclick = () => pause();
addEventListener('click', e => { if (e.detail) document.activeElement?.blur(); }); // Enter must not repeat the last mouse click
function pause() { if (!playing || s.over || !s.players[ME].alive) return; paused = !paused; $('#paused').hidden = !paused; $('#pause').blur(); }
$('#levels').onclick = e => { const b = e.target.closest('button'); if (b) start(b.dataset.l); }; $('#again').onclick = () => start(level);
const ropeAt = (x, y) => { let best = null, bd = 15; for (const r of s.ropes) { let a = null; for (let i = 0; i <= 12; i++) { const p = view.ropePoint(s, r, .08 + i / 12 * .8); if (!p) break; const q = view.project(p);
  if (a) { const dx = q.x - a.x, dy = q.y - a.y, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1))), d = Math.hypot(a.x + dx * t - x, a.y + dy * t - y); if (d < bd) { bd = d; best = r; } } a = q; } } return best; };
const dots = c => { const n = [...new Set(s.sight(ME, c).map(o => o.isl))].sort(); return n.length ? n.map(i => `<i class="dot c${i}"></i>`).join('') : 'No target'; }, burnt = v => icon('flame') + v, KIC = { gold: 'gold', fort: 'shield', powder: 'bomb' }, named = c => c.kind ? icon(KIC[c.kind]) + KINDS[c.kind] + ' ' : '';
const bomb = c => { const t = c.kind === 'powder' && s.blastAt(ME, s.pos(c)); return t ? `${icon('bomb')}<i class="dot c${t.isl}"></i>` : ''; };
function aim() {
  if (ui.gun && s.chunks.get(ui.gun)?.isl !== ME) { ui.gun = 0; toast('Cannon lost'); }
  Object.assign(ui, { hover: 0, ok: false, slot: null, rope: 0 }); let tip = ''; const { x, y } = mouse; const d = docked(); ui.slots = d.length && !ui.place && !ui.gun ? s.slots(ME) : [];
  if (!playing || paused || s.over || !mouse.over || mouse.drag || !s.players[ME].alive) { put($('#tip'), ''); return; }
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
  const T = $('#tip'); put(T, tip); T.style.left = Math.min(x, innerWidth - 170) + 'px'; T.style.top = Math.min(y, innerHeight - 80) + 'px'; $('#c').style.cursor = ui.rope || ui.slot || ui.ok ? 'pointer' : 'default';
}
function click(right) {
  if (!playing || paused || s.over || !s.players[ME].alive) return; aim();
  if (right) { ui.place = ''; ui.sel = ui.gun = 0; return; }
  if (ui.slot) return keep(docked()[0].id, ui.slot.q, ui.slot.r);
  if (ui.rope && !ui.gun) { if (s.ropes.find(r => r.id === ui.rope)?.p !== ME) act(s.useRope(ME, ui.rope)); return; }
  const c = s.chunks.get(ui.hover); if (!c) { ui.sel = ui.gun = 0; return; }
  if (ui.gun) { if (c.id !== ui.gun && act(s.aim(ME, ui.gun, c.id))) sfx.play('build'); ui.gun = 0; return; }
  if (!ui.place && c.isl === ME && c.b?.type === 'cannon') { ui.sel = 0; if (!s.sight(ME, c).length) toast('No target in reach', true); else ui.gun = c.id; return; }
  if (ui.place) { if (act(s.build(ME, ui.place, c.id))) { ui.place = ''; } return; }
  if (canHold(c)) return hold(c.id);
  if (c.isl === ME) { ui.sel = s.burnValue(ME, c) > 0 && ui.sel !== c.id ? c.id : 0; return; } if (c.state === 'docked' && c.dockP === ME) return;
  const enemy = c.isl > 0; if (act(s.fire(ME, c.id))) { coach('fire'); if (enemy) coach('steal'); }
}
const cv = $('#c'); cv.addEventListener('pointerdown', e => { mouse.down = { x: e.clientX, y: e.clientY, b: e.button, wx: view.want.x, wz: view.want.z }; cv.setPointerCapture(e.pointerId); });
cv.addEventListener('pointermove', e => { mouse.x = e.clientX; mouse.y = e.clientY; mouse.over = true; const d = mouse.down; if (d && playing && (mouse.drag || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 7)) { mouse.drag = true; const k = view.dist / innerHeight * .8, dx = (e.clientX - d.x) * k, dy = (e.clientY - d.y) * k * 1.4, a = view.yaw; pan(d.wx - Math.sin(a) * dx - Math.cos(a) * dy, d.wz + Math.cos(a) * dx - Math.sin(a) * dy); } });
cv.addEventListener('pointerup', e => { const d = mouse.down, g = mouse.drag; mouse.down = null; mouse.drag = false; mouse.x = e.clientX; mouse.y = e.clientY; mouse.over = true; if (d && !g) click(d.b === 2); }); cv.addEventListener('pointerleave', () => mouse.over = false); addEventListener('contextmenu', e => e.preventDefault());
const pan = (x, z) => { view.want.x = Math.max(-34, Math.min(34, x)); view.want.z = Math.max(-34, Math.min(34, z)); };
addEventListener('wheel', e => { if (playing) view.want.dist = Math.max(18, Math.min(108, view.want.dist * Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * .0022))); }, { passive: true }); addEventListener('resize', () => view.size()); addEventListener('blur', () => held.clear());
addEventListener('keydown', e => { if (e.repeat || e.metaKey || e.ctrlKey) return; const k = e.key.toLowerCase(); held.add(k); if (!playing) return; const n = +k; if (n >= 1 && n <= 4) card(CARDS[n - 1][0]); else if (k === 'b' || k === 'k') { if (paused || s.over || !s.players[ME].alive) return; const d = docked()[0]; if (d) k === 'b' ? burn(d.id) : keep(d.id); else if (k === 'b' && ui.sel) burn(ui.sel); else toast('Nothing caught yet', true); } else if (k === 'e') show(!ui.open); else if ('zxc'.includes(k)) ui.open ? choose('zxc'.indexOf(k)) : show(true); else if (k === 'h') { seen.clear(); save(); toast('Hints on'); } else if (k === 'f') { const l = pulledLand(), c = l.find(c => typeof s.canFire(ME, c) !== 'string') || l[0]; if (paused || s.over || !s.players[ME].alive) return; c ? hold(c.id) : toast('Nothing to hold', true); } else if (k === 't') stance(); else if (k === 'escape') { ui.place = ''; ui.sel = ui.gun = 0; show(false); } else if (k === 'm') { sfx.mute(!sfx.muted); toast(sfx.muted ? 'Sound off' : 'Sound on'); } else if (k === 'v') { view.shakeOn = !view.shakeOn; toast(view.shakeOn ? 'Camera shake on' : 'Camera shake off'); } else if (k === 'p') pause(); else if (k === ' ') { e.preventDefault(); const i = s.islands[ME]; view.want.x = i.x; view.want.z = i.z; } });
addEventListener('keyup', e => held.delete(e.key.toLowerCase()));
function keysPan(dt) { const f = (held.has('w') || held.has('arrowup')) - (held.has('s') || held.has('arrowdown')), r = (held.has('d') || held.has('arrowright')) - (held.has('a') || held.has('arrowleft')); if (!f && !r) return; const v = view.want.dist * .75 * dt, a = view.yaw; pan(view.want.x + (-Math.cos(a) * f + Math.sin(a) * r) * v, view.want.z + (-Math.sin(a) * f - Math.cos(a) * r) * v); }
const PH = ['Day', 'Sunset', 'Night', 'Storm']; let tagKey = '', lastFuel = 0;
function hud(dt) {
  const me = s.players[ME]; $('#phase').textContent = PH[s.phase()]; $('#time').textContent = `${s.t / 60 | 0}:${String(s.t % 60 | 0).padStart(2, '0')}`; $('#sunmark').style.left = Math.min(100, s.t / 600 * 100) + '%';
  const big = s.biggest(); document.querySelectorAll('.rk').forEach((e, i) => { const p = s.players[i]; e.classList.toggle('out', !p.alive); put(e.children[1], p.alive ? `${i === big ? icon('crown') : ''}${icon('hex')}${s.islands[i].grid.size}${icon('up')}${p.level}` : 'out'); e.classList.toggle('big', i === big); e.querySelector('u').style.width = Math.max(0, s.islands[i].hp / s.islands[i].max * 100) + '%'; });
  if (me.fuel !== lastFuel) { const f = $('#fuel'); f.firstChild.textContent = me.fuel; if (me.fuel > lastFuel) { f.classList.remove('pop'); void f.offsetWidth; f.classList.add('pop'); } lastFuel = me.fuel; }
  document.querySelectorAll('.card').forEach((e, i) => { const k = CARDS[i][0], free = k === 'tower' && !s.towers(ME).length, c = free ? 0 : C.COST[k], n = s.count(ME, k); const lock = !free && me.level < C.UNLOCK[k]; e.classList.toggle('no', lock || me.fuel < c || n >= C.CAP[k]); e.classList.toggle('lock', lock); e.classList.toggle('sel', ui.place === k); put(e.children[1], n ? String(n) : ''); put(e.children[3], lock ? icon('lock') + C.UNLOCK[k] : n >= C.CAP[k] ? 'max' : icon('flame') + c); });
  const lo = s.levelAt(me.level), hi = s.levelAt(me.level + 1); put($('#lvl b'), icon('up') + me.level); put($('#lvl span'), icon({ 2: 'tower', 3: 'cannon' }[me.level + 1] || 'up') + (me.level + 1)); $('#lvl u').style.width = (me.xp - lo) / (hi - lo) * 100 + '%'; $('#lvl').classList.toggle('ready', !!me.offer);
  put($('#stance'), `${icon('crew')}<b>${me.stance === 'raid' ? 'Raid' : 'Home'}</b><kbd>T</kbd>`); $('#stance').classList.toggle('home', me.stance === 'home'); $('#stance').hidden = !s.count(ME, 'crew');
  // An upgrade waits beside your core until you open it.
  if (!me.alive || !me.offer || s.over) ui.open = false; const ok = (me.offer || []).join(); if (ok !== offerKey) { offerKey = ok; ui.calm = CALM; $('#picks').innerHTML = (me.offer || []).map((k, i) => { const [ic, n, w, kind] = LOOK[k]; return `<button class="${kind}" data-i="${i}" aria-label="${UPS[k].name}. ${UPS[k].text}"><kbd>${'ZXC'[i]}</kbd>${icon(ic)}<b>${n}</b><span>${w}</span><span class="more"><b>${UPS[k].name}</b>${UPS[k].text}</span></button>`; }).join(''); }
  $('#offer').hidden = !ui.open || paused; $('#tags').hidden = paused; if (ui.open && !paused) { ui.calm = Math.max(0, ui.calm - dt); $('#calm u').style.width = ui.calm / CALM * 100 + '%'; }
  put($('#got'), Object.entries(me.ups).map(([k, n]) => `<span class="${LOOK[k][3]}">${icon(LOOK[k][0])}${n > 1 ? n : ''}</span>`).join(''));
  // The danger itself shows on the island. This is the two-word echo of it, with its own sound.
  const h = s.hunger(ME); let w = '', kind = ''; if (me.alive && !s.over) { if (s.islands[ME].grid.size <= 3) [w, kind] = ['Last land', 'open']; else if (s.exposed(ME)) [w, kind] = ['Core open', 'open']; else if (h < 15) [w, kind] = [h > 0 ? `Steal land ${Math.ceil(h)}` : 'Steal land', 'hungry']; } put($('#warn'), w); const a = kind && w.replace(/ \d+$/, ''); if (a !== alert) { if (a) sfx.play(kind); alert = a; }
  if ((toastT -= dt) < 0) $('#toast').classList.remove('on');
  // floating choices beside caught land, and alarms on land being pulled
  const list = []; if (me.alive && me.offer && !ui.open && !s.over) list.push({ k: 'up', id: 'core', html: `<button id="ready" data-a="open" aria-label="Pick an upgrade">${icon('up')}<kbd>E</kbd></button>` }); for (const c of docked()) list.push({ k: 'd' + c.id, id: c.id, html: c.origin === ME ? `<button class="keepb" data-a="keep">Keep</button>` : `<button class="keepb" data-a="keep">Keep<i class="auto"></i></button><button class="burnb" data-a="burn">Burn +${s.burnValue(ME, c)}${bomb(c)}</button>` });
  if (ui.sel) { const c = s.chunks.get(ui.sel); if (!c || c.isl !== ME) ui.sel = 0; else list.push({ k: 's' + c.id, id: c.id, html: `<button class="burnb" data-a="burn">Burn +${s.burnValue(ME, c)}${bomb(c)}</button>` }); }
  const pulledBy = new Map();
  for (const r of s.ropes) { const c = s.chunks.get(r.target); if (r.p !== ME && r.st === 'hook' && c?.isl === ME) { pulledBy.set(c.id, [...(pulledBy.get(c.id) || []), r]); if (!warned.has(r.id)) { warned.add(r.id); sfx.play('alarm'); if (!s.count(ME, 'cutter')) nudge('[data-k=cutter]'); } } }
  const tugBar = p => `<span class="tug c${p}"><i><u></u></i>${icon('tower')}</span>`;
  for (const [id, rs] of pulledBy) { const c = s.chunks.get(id); list.push({ k: 'r' + id, id, html: rs.map(r => `<button class="al b${r.p}" data-a="cut" data-r="${r.id}" aria-label="Cut ${NAMES[r.p]}'s rope">${icon('cutter')}<i class="tb"><u></u></i></button>`).join('') + (s.ropes.some(o => o.p === ME && o.target === id) ? tugBar(rs[0].p) : canHold(c) ? `<button class="holdb" data-a="hold" aria-label="Hold on to it">${icon('tower')}<kbd>F</kbd></button>` : '') + (s.burnValue(ME, c) > 0 && ui.sel !== id ? `<button class="burnb" data-a="burn">Burn +${s.burnValue(ME, c)}${bomb(c)}</button>` : '') }); }
  const pulls = new Set(); for (const r of s.ropes) { const c = s.chunks.get(r.target); if (r.p === ME && r.st === 'hook' && c?.isl > 0 && r.tug && !pulls.has(c.id)) { pulls.add(c.id); list.push({ k: 't' + c.id, id: c.id, html: tugBar(c.isl) }); } else if (r.p === ME && r.st === 'hook' && c?.isl > 0 && !pulls.has(c.id)) { pulls.add(c.id); const n = s.units.filter(u => u.p === ME && u.type === 'crew' && u.st === 'raid' && u.at === c.id).length, g = s.held(ME).filter(o => o.b?.tgt?.chunk === c.id).length; list.push({ k: 'p' + c.id, id: c.id, html: `<span class="pl">${n ? icon('crew') + n : ''}${g ? icon('cannon') : ''}<i class="tb"><u></u></i></span>` }); } }
  const key = list.map(x => x.k + x.html).join(); if (key !== tagKey) { tagKey = key; $('#tags').innerHTML = list.map(x => `<div class="tag" data-id="${x.id}">${x.html}</div>`).join(''); }
  const used = []; for (const e of $('#tags').children) { const core = e.dataset.id === 'core', v = core ? view.cores[ME] : view.cv.get(+e.dataset.id); if (!v) continue; const au = e.querySelector('.auto'); if (au) au.style.width = 100 - Math.min(1, s.chunks.get(+e.dataset.id)?.dockT / C.DOCK_TIME || 0) * 100 + '%'; const tb = e.querySelector('.tb u'); for (const u of e.querySelectorAll('.tb u')) u.style.width = 100 - Math.max(0, s.chunks.get(+e.dataset.id)?.hp ?? 0) + '%'; const tg = e.querySelector('.tug u'); if (tg) { const rs = s.ropes.filter(r => r.target === +e.dataset.id && r.st === 'hook'), m = Math.max(0, ...rs.filter(r => r.p === ME).map(r => r.strain)), f = Math.max(0, ...rs.filter(r => r.p !== ME).map(r => r.strain)); tg.style.width = Math.max(4, Math.min(96, 50 + (f - m) * 90)) + '%'; }
    const p = v.g.position.clone(); p.y += core ? 5.5 : tb ? 6 : 3; const q = view.project(p); const w = e.offsetWidth + 6, h = e.offsetHeight + 6, x = Math.max(110, Math.min(innerWidth - 110, q.x)); let y = Math.max(190, Math.min(innerHeight - 200, q.y)); for (const o of used) if (Math.abs(o.x - x) < (o.w + w) / 2 && y > o.y - o.h && y - h < o.y) y = o.y - o.h; used.push({ x, y, w, h }); e.style.left = x + 'px'; e.style.top = y + 'px'; }
}
$('#tags').onclick = e => { const b = e.target.closest('button'); if (!b || paused) return; const id = +b.closest('.tag').dataset.id, a = b.dataset.a; a === 'open' ? show(true) : a === 'hold' ? hold(id) : a === 'cut' ? act(s.useRope(ME, +b.dataset.r)) : a === 'burn' ? burn(id) : keep(id); };
function end() { const w = s.winner === ME, p = s.players[ME]; $('#end').hidden = false; $('#end h1').textContent = w ? 'You win' : s.over ? `${NAMES[s.winner]} wins` : p.why === 'landless' ? 'You ran out of land' : 'Your core fell'; $('#end p').textContent = w ? 'Last core standing, on an island built from everyone else.' : `You finished number ${p.rank} of 4.`; $('#end dl').innerHTML = [['Core level', p.level], ['Land stolen', p.stolen], ['Pieces kept', p.kept], ['Pieces burned', p.burned], ['Time', $('#time').textContent]].map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join(''); }
let slow = 0; function frame(now) {
  requestAnimationFrame(frame); const raw = Math.min(.25, (now - prev) / 1000 || .016); prev = now; const dt = Math.min(.05, raw); fps += (1 / raw - fps) * .05;
  // If the machine struggles, lower the picture resolution before anything else.
  slow = playing && fps < 45 ? slow + raw : 0; if (slow > 4 && view.ratio > .75) { view.ratio = Math.max(.75, view.ratio - .25); view.size(); slow = 0; }
  const rate = ui.open && ui.calm > 0 ? .2 : 1; ui.raw = paused ? 0 : dt; if (playing && !paused) { acc += dt * rate; let n = 0; while (acc >= C.DT && n++ < 4) { s.step(); for (const a of ais) a.step(s); acc -= C.DT; } keysPan(dt); for (const e of s.events) { if (e.type === 'fall' && e.p === ME) toast('Crew lost'); if (e.type === 'snap' && e.p === ME && e.why === 'strain') toast('Rope snapped'); if (e.type === 'held' && e.p === ME) toast('Held!'); if (e.type === 'level' && e.p === ME) { const u = { 2: ['Second harpoon unlocked', 'tower'], 3: ['Cannons unlocked', 'cannon'] }[e.level]; if (u) { toast(u[0]); nudge(`[data-k=${u[1]}]`); } } if ((e.type === 'tear' && e.from === ME) || (e.type === 'boom' && Math.hypot(e.x - s.islands[ME].x, e.z - s.islands[ME].z) < s.islands[ME].ext)) view.hurt = Math.min(1, view.hurt + .5); if (e.type === 'coredeath' && e.p !== ME) toast(`${NAMES[e.p]} is out`); } }
  aim(); view.update(s, paused ? 0 : dt * rate, ui); if (playing) { hud(dt); drawHint(); }
  if (playing && (s.over || !s.players[ME].alive) && $('#end').hidden) { endAt ||= now + 3200; if (now > endAt) end(); }
}
document.documentElement.dataset.build = BUILD_ID; requestAnimationFrame(frame);
