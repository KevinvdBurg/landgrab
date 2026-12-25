// Landgrab rules. No graphics, no DOM: runs the same in the browser and in tests.
export const C = {
  HEX: 2.2, DT: 1 / 30,
  GAP: 40, RANGE: 48, FLY: 26, REEL: 7, TEAR: 10, HEAL: 5, HEAL_DELAY: 3,
  CORE_HP: 800, DOCK_TIME: 15,
  COST: { tower: 4, cutter: 1, crew: 2, cannon: 3 },
  CAP: { tower: 3, cutter: 4, crew: 6, cannon: 3 },
  HP: { cutter: 30, crew: 80, tower: 60, cannon: 50 },
  CANNON_RANGE: 32, CANNON_CD: 3.5, CANNON_CHUNK: 12,
  HOLD: .3, TUG: .19, GRIP: 1.62, LIGHT: .3, HEFT: .5, SLIP: 5, BLAST: 55, BLAST_R: 4.4,
  CREW_CORE: 3, WEIGHT: 2.6, CROWN: 2, GANG: 1.7, LEVELS: [0, 4, 10, 18, 28, 40], LEVEL_MORE: 14, UNLOCK: { cutter: 1, crew: 1, tower: 2, cannon: 3 }, WORK: 60, ROCKS: 28,
  SUNSET: 120, NIGHT: 360, STORM: 540, STORM_EVERY: 5, HUNGER: 60, HUNGER_NEXT: 20,
};
export const UPS = {
  winch: { name: 'Strong winch', text: 'Your ropes tear and reel 25% faster', max: 2 }, steel: { name: 'Steel ropes', text: 'Your ropes take twice as long to cut', max: 1 },
  furnace: { name: 'Hot furnace', text: 'Rival land burns for 1 more fuel', max: 1 }, crew: { name: 'Battle crew', text: 'Crew have 50% more health and hit harder', max: 1 },
  roots: { name: 'Deep roots', text: 'Your land is 25% harder to tear off', max: 2 }, shells: { name: 'Heavy shells', text: 'Cannons do 50% more damage', max: 1 },
  blades: { name: 'Sharp blades', text: 'Cutters cut ropes twice as fast', max: 1 }, farms: { name: 'Busy villages', text: 'Kept rival land earns fuel twice as fast', max: 1 },
  heart: { name: 'Strong core', text: '25% more core health and a full repair', max: 2 },
};
// Three special pieces on every island. Gold is worth double, a fort takes half damage, powder blasts the biggest rival when burned.
export const KINDS = { gold: 'Gold', fort: 'Fort', powder: 'Powder' };
export const DIRS = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]];
export const NAMES = ['Blue', 'Red', 'Green', 'Yellow'];
const S3 = Math.sqrt(3);
export const hexPos = (q, r) => ({ x: C.HEX * 1.5 * q, z: C.HEX * S3 * (r + q / 2) });
export const key = (q, r) => q + ',' + r;
const hyp = Math.hypot;
export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export class Sim {
  constructor(seed = 1) {
    this.rnd = rng(seed); this.t = 0; this.nid = 1; this.over = false; this.winner = -1;
    this.players = []; this.islands = []; this.chunks = new Map(); this.ropes = []; this.units = []; this.shots = []; this.events = [];
    this.nextNeutral = 6; this.nextStorm = C.STORM;
    for (let i = 0; i < 4; i++) {
      this.players.push({ id: i, alive: true, fuel: 0, kept: 0, burned: 0, stolen: 0, saved: 0, slipped: 0, rank: 0, fed: C.SUNSET, crumb: 0, starve: 0, bored: 0, xp: 0, level: 1, due: 0, offer: null, ups: {}, stance: 'raid', first: 0 });
      const a = Math.PI * (0.75 + i * 0.5), d = C.GAP / Math.SQRT2;
      this.islands.push({ id: i, x: Math.cos(a) * d, z: Math.sin(a) * d, ang: a, vx: 0, vz: 0, hp: C.CORE_HP, max: C.CORE_HP, grid: new Map(), ext: 10 });
      for (let q = -2; q <= 2; q++) for (let r = -2; r <= 2; r++) {
        if ((!q && !r) || Math.abs(q + r) > 2) continue;
        const c = this.newChunk(i, 3); this.place(c, i, q, r); c.holder = i;
      }
      // The first tower stands on the inner ring, on the side facing the middle.
      const inner = this.held(i).filter(c => hyp(hexPos(c.q, c.r).x, hexPos(c.q, c.r).z) < 4);
      inner.sort((m, n) => this.dist0(m) - this.dist0(n));
      inner[0].b = this.newBuilding('tower');
      const rim = this.held(i).filter(c => this.edge(c)); for (const k in KINDS) rim.splice(this.rnd() * rim.length | 0, 1)[0].kind = k;
    }
    for (let i = 0; i < 16; i++) this.spawnNeutral(true);
    this.events.length = 0;
  }
  dist0(c) { const p = this.pos(c); return hyp(p.x, p.z); }
  newBuilding(type) { return { type, hp: C.HP[type], cd: 1.5, ang: 0 }; }
  newChunk(origin, value) {
    const c = { id: this.nid++, origin, value, thefts: 0, work: 0, holder: -1, hp: 100, hit: -99, isl: -1, q: 0, r: 0, x: 0, z: 0, vx: 0, vz: 0, state: 'loose', dockP: -1, dockT: 0, b: null, kind: '', slip: 0 };
    this.chunks.set(c.id, c); return c;
  }
  spawnNeutral(first) {
    const c = this.newChunk(-1, 1), a = this.rnd() * 6.283, d = first ? 3 + this.rnd() * 13 : 4 + this.rnd() * 12;
    c.x = Math.cos(a) * d; c.z = Math.sin(a) * d; c.vx = this.rnd() - .5; c.vz = this.rnd() - .5;
    this.emit('spawn', c.x, c.z, { chunk: c.id });
  }
  emit(type, x, z, more) { this.events.push({ type, x, z, t: this.t, ...more }); }
  pos(c) {
    if (c.isl < 0) return { x: c.x, z: c.z };
    const i = this.islands[c.isl], h = hexPos(c.q, c.r); return { x: i.x + h.x, z: i.z + h.z };
  }
  held(p) { const out = []; for (const id of this.islands[p].grid.values()) out.push(this.chunks.get(id)); return out; }
  towers(p) { return this.held(p).filter(c => c.b && c.b.type === 'tower'); }
  count(p, type) {
    return type === 'tower' || type === 'cannon' ? this.held(p).filter(c => c.b && c.b.type === type).length : this.units.filter(u => u.p === p && u.type === type).length;
  }
  busy(towerId) { return this.ropes.some(r => r.from === towerId); }
  neighbours(i, q, r) { let n = 0; for (const [a, b] of DIRS) if ((q + a === 0 && r + b === 0) || this.islands[i].grid.has(key(q + a, r + b))) n++; return n; }
  edge(c) { return c.isl < 0 || this.neighbours(c.isl, c.q, c.r) < 6; }
  slots(p) {
    const isl = this.islands[p], out = new Map();
    const look = (q, r) => { for (const [a, b] of DIRS) { const x = q + a, y = r + b, k = key(x, y); if ((x || y) && !isl.grid.has(k)) out.set(k, { q: x, r: y }); } };
    look(0, 0); for (const c of this.held(p)) look(c.q, c.r);
    return [...out.values()];
  }
  // Big islands are heavy, so their edges tear more easily.
  weight(i) { return Math.min(2.5, Math.max(C.LIGHT, (this.islands[i].grid.size / 18) ** C.WEIGHT)); }
  biggest() { if (this.t < C.SUNSET) return -1; const z = this.islands.map(i => this.players[i.id].alive ? i.grid.size : 0), m = Math.max(...z); return z.filter(v => v === m).length === 1 ? z.indexOf(m) : -1; }
  // Seconds until this island starts to crumble because it has stolen nothing.
  hunger(p) { return this.t < C.SUNSET ? Infinity : this.players[p].fed + C.HUNGER - this.t; }
  exposed(i, from) {
    const isl = this.islands[i];
    return DIRS.some(([q, r]) => {
      if (isl.grid.has(key(q, r))) return false; if (!from) return true;
      const h = hexPos(q, r), dx = from.x - isl.x, dz = from.z - isl.z;
      return (h.x * dx + h.z * dz) / (hyp(h.x, h.z) * hyp(dx, dz) || 1) > 0.42;
    });
  }
  place(c, i, q, r) {
    c.isl = i; c.work = 0; c.q = q; c.r = r; c.state = 'attached'; c.hp = 100; c.dockP = -1; c.vx = c.vz = 0;
    this.islands[i].grid.set(key(q, r), c.id); this.extent(i);
  }
  extent(i) { let e = 2.2; for (const c of this.held(i)) { const h = hexPos(c.q, c.r); e = Math.max(e, hyp(h.x, h.z) + 2.2); } this.islands[i].ext = e; }

  // ---- things a player can do; the AI uses exactly these ----
  canFire(p, c) {
    if (!c || c.state === 'gone') return 'That land is gone';
    if ((c.isl === p && !this.ropes.some(r => r.target === c.id && r.p !== p && r.st === 'hook')) || (c.state === 'docked' && c.dockP === p)) return 'Already yours';
    if (c.isl !== p && !this.edge(c)) return 'Only outer land';
    if (c.isl === p && this.t < c.slip) return 'Grip lost';
    if (this.ropes.some(r => r.p === p && r.target === c.id) && this.towers(p).every(t => this.busy(t.id) )) return 'Already hooked';
    const ts = this.towers(p).filter(t => t !== c); if (!ts.length) return this.towers(p).length ? 'Harpoon stands on it' : 'Build a harpoon first';
    const free = ts.filter(t => !this.busy(t.id)); if (!free.length) return 'Harpoon busy';
    const a = this.pos(c); let best = null, bd = 1e9;
    for (const t of free) { const b = this.pos(t), d = hyp(a.x - b.x, a.z - b.z); if (d < bd) { bd = d; best = t; } }
    if (bd > C.RANGE) return 'Too far';
    return best;
  }
  fire(p, id) {
    if (!this.players[p].alive) return 'You are out';
    const c = this.chunks.get(id), t = this.canFire(p, c); if (typeof t === 'string') return t;
    const a = this.pos(t);
    this.ropes.push({ id: this.nid++, p, from: t.id, target: id, st: 'fly', x: a.x, z: a.z, strain: 0, age: 0 });
    this.emit('fire', a.x, a.z, { p }); return true;
  }
  keep(p, id, q, r) {
    const c = this.chunks.get(id); if (!c || c.state !== 'docked' || c.dockP !== p) return 'Nothing to keep';
    const s = this.slots(p); let slot = s.find(o => o.q === q && o.r === r);
    if (q === undefined) {
      const isl = this.islands[p];
      slot = s.sort((m, n) => { const f = o => { const h = hexPos(o.q, o.r); return hyp(h.x, h.z) * 1.6 + hyp(isl.x + h.x - c.x, isl.z + h.z - c.z) * .5; }; return f(m) - f(n); })[0];
    }
    if (!slot) return 'No room there';
    this.dropRopes(id); if (c.origin !== p) this.players[p].kept++;
    this.place(c, p, slot.q, slot.r); const a = this.pos(c); this.emit('keep', a.x, a.z, { p, chunk: id }); return true;
  }
  burnValue(p, c) { return (c.origin === p ? 0 : c.isl === p ? Math.floor(c.value / 2) : c.value + (c.origin >= 0 && this.has(p, 'furnace') ? 1 : 0)) * (c.kind === 'gold' ? 2 : 1); }
  // What a piece will burn for once it is caught: robbing the biggest island adds fuel, a second theft costs one.
  worth(p, c) { let v = c.value; if (c.isl >= 0 && c.isl !== p && c.origin !== p && c.isl === this.biggest()) v += C.CROWN; if (c.holder !== p && c.holder !== -1 && c.thefts) v = Math.max(1, v - 1); return this.burnValue(p, { ...c, value: v, isl: -1 }); }
  // Burned powder flies at the rival with the most land and cracks a patch of its edge.
  blastAt(p, a) {
    const foe = this.islands.filter(i => i.id !== p && this.players[i.id].alive && i.grid.size).sort((m, n) => n.grid.size - m.grid.size || m.id - n.id)[0]; if (!foe) return null;
    let best = null, bd = 1e9; for (const o of this.held(foe.id)) { const b = this.pos(o), d = hyp(a.x - b.x, a.z - b.z); if (d < bd) { bd = d; best = { chunk: o.id, isl: foe.id, x: b.x, z: b.z }; } } return best;
  }
  burn(p, id) {
    const c = this.chunks.get(id); if (!c || c.state === 'gone') return 'That land is gone';
    if (!(c.isl === p || (c.state === 'docked' && c.dockP === p))) return 'Not your land';
    if (c.origin === p) return 'Home land never burns';
    const v = this.burnValue(p, c), a = this.pos(c), i = c.isl;
    if (!v && !this.ropes.some(r => r.target === id && r.p !== p)) return 'Worth no fuel';
    if (c.state === 'docked') this.players[p].burned++;
    if (v) this.gain(p, v); if (i >= 0) this.unplace(c); c.x = a.x; c.z = a.z;
    const hit = c.kind === 'powder' && this.blastAt(p, a); if (hit) this.shots.push({ id: this.nid++, p, blast: true, x0: a.x, z0: a.z, chunk: hit.chunk, isl: hit.isl, x: hit.x, z: hit.z, t: 0, dur: 1.6 });
    this.dropRopes(id); c.state = 'gone'; this.chunks.delete(id);
    this.emit('burn', a.x, a.z, { p, chunk: id, value: v }); if (i >= 0) this.shed(i); return true;
  }
  build(p, type, id) {
    const pl = this.players[p]; if (!pl.alive) return 'You are out';
    if (!(type in C.COST)) return 'Unknown';
    const free = type === 'tower' && !this.towers(p).length, cost = free ? 0 : C.COST[type];
    if (!free && pl.level < C.UNLOCK[type]) return `Unlocks at level ${C.UNLOCK[type]}`;
    if (pl.fuel < cost) return `Needs ${cost} fuel`;
    if (this.count(p, type) >= C.CAP[type]) return `${C.CAP[type]} is the maximum`;
    const isl = this.islands[p];
    if (type === 'tower' || type === 'cannon') {
      const c = this.chunks.get(id); if (!c || c.isl !== p) return 'Your own land only'; if (c.b || c.kind) return 'Spot taken';
      c.b = this.newBuilding(type); const a = this.pos(c); this.emit('build', a.x, a.z, { p, what: type });
    } else {
      const a = this.rnd() * 6.28;
      this.units.push({ id: this.nid++, p, type, hp: this.maxHp({ p, type }), st: 'idle', x: isl.x + Math.cos(a) * 3, z: isl.z + Math.sin(a) * 3, a, rope: 0, s: 0, isl: p, at: 0, foe: 0, work: 0, wait: 0 });
      this.emit('build', isl.x, isl.z, { p, what: type });
    }
    pl.fuel -= cost; return true;
  }
  // Sends a cutter to an enemy rope. Crew use your own ropes without being told.
  useRope(p, id) {
    const r = this.ropes.find(o => o.id === id); if (!r) return 'Rope is gone'; if (r.p === p) return 'Your own rope';
    const m = this.mid(r); const us = this.units.filter(u => u.p === p && u.type === 'cutter' && u.st === 'idle').sort((a, b) => hyp(a.x - m.x, a.z - m.z) - hyp(b.x - m.x, b.z - m.z));
    if (!us.length) return 'No cutter ready';
    us[0].st = 'cut'; us[0].rope = id; us[0].work = 0; return true;
  }

  // ---- helpers ----
  mid(r) { const a = this.pos(this.chunks.get(r.from)); return { x: (a.x + r.x) / 2, z: (a.z + r.z) / 2 }; }
  dropRopes(id) { this.ropes = this.ropes.filter(r => r.target !== id && r.from !== id); }
  cutRope(r, why) { const m = this.chunks.get(r.from) ? this.mid(r) : r; this.ropes = this.ropes.filter(o => o !== r); this.emit('snap', m.x, m.z, { p: r.p, why }); }
  unplace(c) { const i = c.isl, a = this.pos(c); this.islands[i].grid.delete(key(c.q, c.r)); c.isl = -1; c.x = a.x; c.z = a.z; c.state = 'loose'; this.extent(i); }
  detach(c, push) {
    const i = c.isl, isl = this.islands[i]; this.unplace(c);
    const dx = c.x - isl.x, dz = c.z - isl.z, l = hyp(dx, dz) || 1; c.vx = dx / l * push; c.vz = dz / l * push; c.hp = 100;
    if (c.b) { this.emit('wreck', c.x, c.z, { what: c.b.type, p: i }); c.b = null; this.ropes.filter(r => r.from === c.id).forEach(r => this.cutRope(r, 'tower')); }
    for (const u of this.units) if (u.st === 'raid' && u.at === c.id) {
      if (this.ropes.some(r => r.p === u.p && r.target === c.id)) { u.st = 'glide'; u.isl = u.p; } else u.at = 0;
    }
  }
  tear(c) {
    const i = c.isl, a = this.pos(c), by = this.ropes.find(r => r.target === c.id && r.st === 'hook' && r.p !== i);
    if (by) { const b = this.players[by.p]; if (c.origin !== by.p) { b.stolen++; b.fed = this.t; b.starve = 0; } if (this.biggest() === i && c.origin !== by.p) { c.value += C.CROWN; } }
    this.detach(c, 1.5);
    this.emit('tear', a.x, a.z, { chunk: c.id, from: i, by: by ? by.p : -1, cx: this.islands[i].x, cz: this.islands[i].z }); this.shed(i);
  }
  shed(i) { // land no longer joined to the core breaks loose
    const isl = this.islands[i], seen = new Set(), q = [[0, 0]];
    while (q.length) { const [a, b] = q.pop(); for (const [x, y] of DIRS) { const k = key(a + x, b + y); if (!seen.has(k) && isl.grid.has(k)) { seen.add(k); q.push([a + x, b + y]); } } }
    for (const c of this.held(i)) if (!seen.has(key(c.q, c.r))) { this.detach(c, 2.5); this.emit('shed', c.x, c.z, { chunk: c.id, from: i }); }
  }
  hurtChunk(c, d) { c.hp -= d * (c.kind === 'fort' ? .5 : 1); c.hit = this.t; if (c.hp <= 0 && c.isl >= 0) this.tear(c); }
  hurtCore(i, d, by) {
    const isl = this.islands[i]; if (!this.players[i].alive) return; isl.hp -= d; isl.hit = this.t;
    if (isl.hp <= 0) this.eliminate(i, by);
  }
  eliminate(i, by, why = 'core') {
    const pl = this.players[i], isl = this.islands[i]; pl.alive = false; isl.hp = 0;
    pl.rank = this.players.filter(p => p.alive).length + 1;
    this.emit('coredeath', isl.x, isl.z, { p: i, by, why }); pl.why = why;
    for (const c of this.held(i)) this.detach(c, 2 + this.rnd() * 3);
    for (const r of this.ropes.filter(r => r.p === i)) this.cutRope(r, 'dead');
    for (const c of this.chunks.values()) if (c.dockP === i) { c.state = 'loose'; c.dockP = -1; }
    this.units = this.units.filter(u => u.p !== i && !(u.isl === i && u.st === 'raid'));
    const live = this.players.filter(p => p.alive);
    if (live.length <= 1 && !this.over) { this.over = true; this.winner = live.length ? live[0].id : i; this.players[this.winner].rank = 1; this.emit('over', 0, 0, { winner: this.winner }); }
  }

  // ---- one tick ----
  step() {
    const dt = C.DT; if (this.over) return; this.t += dt;
    this.stepIslands(dt); this.stepRopes(dt); this.stepLoose(dt); this.stepUnits(dt); this.stepCannons(dt); this.stepWeather(); this.stepLandless();
  }
  // A core with no land left falls: nobody could hook it or reach it any more. Land caught at its edge still counts.
  // If several fall in the same tick, the most damaged core goes first, then the one that stole least.
  stepLandless() {
    const out = this.players.filter(p => p.alive && !this.islands[p.id].grid.size && ![...this.chunks.values()].some(c => c.state === 'docked' && c.dockP === p.id));
    out.sort((a, b) => this.islands[a.id].hp - this.islands[b.id].hp || a.stolen - b.stolen);
    for (const p of out) if (!this.over) this.eliminate(p.id, -1, 'landless');
  }
  stepIslands(dt) {
    const live = this.islands.filter(i => this.players[i.id].alive), n = live.length;
    const k = Math.min(1, Math.max(0, (this.t - C.SUNSET) / (C.STORM - C.SUNSET))), gap = C.GAP - 12 * k, rad = n > 1 ? gap / 2 / Math.sin(Math.PI / n) : 0;
    live.sort((a, b) => a.ang - b.ang);
    live.forEach((a, j) => { // spread the survivors evenly, slowly
      if (n > 1) { const nx = live[(j + 1) % n], pv = live[(j + n - 1) % n]; let up = nx.ang - a.ang, dn = a.ang - pv.ang; if (up <= 0) up += 6.2832; if (dn <= 0) dn += 6.2832; a.ang += (up - dn) * .06 * dt; }
      let ax = (Math.cos(a.ang) * rad - a.x) * .12, az = (Math.sin(a.ang) * rad - a.z) * .12;
      for (const b of live) if (b !== a) { const dx = a.x - b.x, dz = a.z - b.z, d = hyp(dx, dz) || 1, o = a.ext + b.ext + 1.5 - d; if (o > 0) { ax += dx / d * o * .5; az += dz / d * o * .5; } }
      a.vx += (ax - a.vx) * dt; a.vz += (az - a.vz) * dt; a.x += a.vx * dt; a.z += a.vz * dt;
    });
  }
  // Tug of war on land that is still attached: the owner hooks it too and both ropes strain until one side snaps.
  // Damaged land is harder to hold, so quick hands win it and slow ones lose it.
  pull(p, id) { return this.ropes.filter(r => r.p === p && r.target === id && r.st === 'hook').length * (1 + .25 * this.has(p, 'winch')); }
  stepTugs(dt) {
    for (const c of new Set(this.ropes.filter(r => r.st === 'hook').map(r => this.chunks.get(r.target)))) {
      if (!c || c.isl < 0) continue; const i = c.isl, mine = this.pull(i, c.id), rs = this.ropes.filter(r => r.target === c.id && r.st === 'hook'), foe = rs.filter(r => r.p !== i).reduce((a, r) => a + this.pull(r.p, c.id) / rs.filter(o => o.p === r.p).length, 0);
      const w = this.weight(i) ** C.HEFT; if (!mine || !foe) { for (const r of rs) r.tug = false; continue; }
      for (const r of rs) { if (!r.tug) { r.tug = true; r.strain = .25; } r.strain += dt * C.TUG * (r.p === i ? foe / mine * (C.GRIP - c.hp / 100) * w : mine / foe / w); }
      for (const r of rs) if (r.strain >= 1) this.cutRope(r, 'strain');
      const a = this.pos(c), left = this.ropes.filter(r => r.target === c.id); if (!left.some(r => r.p !== i)) { this.players[i].saved++; this.emit('held', a.x, a.z, { p: i, chunk: c.id }); }
      else if (!left.some(r => r.p === i)) { this.players[i].slipped++; c.slip = this.t + C.SLIP; for (const r of left) r.tug = false; }
    }
  }
  stepRopes(dt) {
    for (const r of [...this.ropes]) {
      if (!this.ropes.includes(r)) continue; r.age += dt;
      const c = this.chunks.get(r.target), t = this.chunks.get(r.from);
      if (!c || !t || t.isl !== r.p || (c.isl === r.p && !this.ropes.some(o => o.target === c.id && o.p !== r.p))) { this.ropes = this.ropes.filter(o => o !== r); continue; }
      const a = this.pos(c);
      if (r.st === 'fly') {
        const dx = a.x - r.x, dz = a.z - r.z, d = hyp(dx, dz), m = C.FLY * dt;
        if (d <= m + .3) {
          r.st = 'hook'; r.x = a.x; r.z = a.z; this.emit('hook', a.x, a.z, { p: r.p, chunk: c.id, isl: c.isl });
          if (c.state === 'docked') { c.state = 'loose'; c.dockP = -1; }
        } else { r.x += dx / d * m; r.z += dz / d * m; }
        continue;
      }
      r.x = a.x; r.z = a.z;
      if (c.isl >= 0 && c.isl !== r.p) {
        const n = this.neighbours(c.isl, c.q, c.r); if (!r.tug) r.strain = Math.min(.9, .25 + (100 - c.hp) / 140);
        this.hurtChunk(c, C.TEAR / (.4 + .2 * n) * dt * (r.tug ? C.HOLD : 1) * (c.origin === r.p ? 2 : 1) * this.weight(c.isl) * (1 + .25 * this.has(r.p, 'winch')) / (1 + .25 * this.has(c.isl, 'roots')));
      }
    }
    this.stepTugs(dt);
    for (const c of this.chunks.values()) if (c.isl >= 0 && c.origin >= 0 && c.origin !== c.isl && (c.work += dt * (c.kind === 'gold' ? 2 : 1) * (this.has(c.isl, 'farms') ? 2 : 1)) >= C.WORK) { c.work = 0; const a = this.pos(c); this.emit('earn', a.x, a.z, { p: c.isl }); this.gain(c.isl, 1); }
    for (const c of this.chunks.values()) if (c.isl >= 0 && c.hp < 100 && this.t - c.hit > C.HEAL_DELAY) c.hp = Math.min(100, c.hp + C.HEAL * dt);
  }
  stepLoose(dt) {
    for (const c of [...this.chunks.values()]) {
      if (c.isl >= 0) continue;
      const rs = this.ropes.filter(r => r.target === c.id && r.st === 'hook');
      if (c.state === 'docked') {
        const i = this.islands[c.dockP], dx = c.x - i.x, dz = c.z - i.z, d = hyp(dx, dz) || 1, w = i.ext + 2.6;
        c.x += (i.x + dx / d * w - c.x) * dt * 2.5; c.z += (i.z + dz / d * w - c.z) * dt * 2.5; c.dockT += dt;
        if (c.dockT > C.DOCK_TIME) this.keep(c.dockP, c.id);
        continue;
      }
      let wx = 0, wz = 0;
      if (rs.length) {
        const pull = {}; for (const r of rs) pull[r.p] = (pull[r.p] || 0) + 1;
        const total = rs.length;
        for (const r of rs) {
          const a = this.pos(this.chunks.get(r.from)), dx = a.x - c.x, dz = a.z - c.z, d = hyp(dx, dz) || 1, m = (c.origin === r.p ? 2 : 1) * (1 + .25 * this.has(r.p, 'winch'));
          wx += dx / d * C.REEL * m; wz += dz / d * C.REEL * m;
          const opp = total - pull[r.p];
          if (opp) { r.strain += dt * .13 * opp / pull[r.p] * (.6 + d / 40); if (r.strain >= 1) this.cutRope(r, 'strain'); }
          else r.strain += (.35 - r.strain) * dt;
        }
        const me = rs[0].p;
        if (Object.keys(pull).length === 1) {
          const i = this.islands[me];
          if (hyp(c.x - i.x, c.z - i.z) < i.ext + 3.2) {
            c.state = 'docked'; c.dockP = me; c.dockT = 0;
            if (c.holder !== me && c.holder !== -1) { if (c.thefts++) c.value = Math.max(1, c.value - 1); }
            c.holder = me; this.emit('dock', c.x, c.z, { p: me, chunk: c.id }); continue;
          }
        }
        c.vx += (wx - c.vx) * 1.3 * dt; c.vz += (wz - c.vz) * 1.3 * dt;
      } else {
        const d = hyp(c.x, c.z) || 1; wx = -c.z / d * .5; wz = c.x / d * .5; if (d > 20) { wx -= c.x / d * 1.2; wz -= c.z / d * 1.2; }
        for (const i of this.islands) if (this.players[i.id].alive) { const dx = c.x - i.x, dz = c.z - i.z, e = hyp(dx, dz) || 1, o = i.ext + 3.5 - e; if (o > 0) { wx += dx / e * (1 + o); wz += dz / e * (1 + o); } }
        for (const o of this.chunks.values()) if (o !== c && o.isl < 0) { const dx = c.x - o.x, dz = c.z - o.z, e = hyp(dx, dz); if (e < 4.4 && e > .01) { wx += dx / e * .8; wz += dz / e * .8; } }
        c.vx += (wx - c.vx) * .8 * dt; c.vz += (wz - c.vz) * .8 * dt;
      }
      c.x += c.vx * dt; c.z += c.vz * dt;
    }
  }
  kill(u, by = -1) { u.hp = 0; this.emit('die', u.x, u.z, { p: u.p, what: u.type }); }
  stepUnits(dt) {
    const go = (u, x, z, v) => { const dx = x - u.x, dz = z - u.z, d = hyp(dx, dz); if (d > .01) { const m = Math.min(d, v * dt); u.x += dx / d * m; u.z += dz / d * m; } return d; };
    for (const u of this.units) {
      if (u.hp <= 0) continue; const home = this.islands[u.p];
      if (u.type === 'cutter') {
        // Idle cutters protect their own ropes from enemy cutters.
        if (u.st === 'idle') {
          const foe = this.units.find(e => e.p !== u.p && e.type === 'cutter' && e.st === 'cut' && e.hp > 0 && this.ropes.some(r => r.id === e.rope && r.p === u.p) && !this.units.some(o => o.st === 'duel' && o.foe === e.id));
          if (foe) { u.wait += dt; if (u.wait > .8) { u.st = 'duel'; u.foe = foe.id; u.wait = 0; } } else u.wait = 0;
          u.a += dt * .5; go(u, home.x + Math.cos(u.a) * (home.ext * .6), home.z + Math.sin(u.a) * (home.ext * .6), 9);
        } else if (u.st === 'duel') {
          const e = this.units.find(o => o.id === u.foe && o.hp > 0 && o.st === 'cut'); if (!e) { u.st = 'idle'; continue; }
          if (go(u, e.x, e.z, 13) < 1.6) { e.hp -= 16 * dt; u.hp -= 11 * dt; if (e.hp <= 0) this.kill(e); if (u.hp <= 0) this.kill(u); }
        } else {
          const r = this.ropes.find(o => o.id === u.rope); if (!r) { u.st = 'idle'; continue; }
          const m = this.mid(r);
          if (go(u, m.x, m.z, 11) < 1.2) { u.work += dt; if (u.work > 2.6 * (this.has(r.p, 'steel') ? 2 : 1) / (this.has(u.p, 'blades') ? 2 : 1)) { this.cutRope(r, 'cut'); u.st = 'idle'; u.hp -= 11; if (u.hp <= 0) this.kill(u); } }
        }
      } else this.stepCrew(u, home, go, dt);
    }
    this.units = this.units.filter(u => u.hp > 0);
  }
  // Crew run themselves: defend home first, otherwise ride your ropes and hack land loose.
  stepCrew(u, home, go, dt) {
    const pl = this.players[u.p], hard = this.has(u.p, 'crew') ? 1.5 : 1; u.act = '';
    if (u.st === 'glide') { if (go(u, home.x, home.z, 8) < home.ext * .55) u.st = 'idle'; return; }
    if (u.st === 'idle') {
      let e = null, bd = 1e9; for (const o of this.units) if (o.p !== u.p && o.type === 'crew' && o.st === 'raid' && o.isl === u.p && o.hp > 0) { const d = hyp(o.x - u.x, o.z - u.z); if (d < bd) { bd = d; e = o; } }
      if (e) { if (go(u, e.x, e.z, bd > 1.3 ? 5 : 0) < 1.8) { u.act = 'fight'; e.hp -= 18 * hard * dt; if (e.hp <= 0) this.kill(e, u.p); } return; }
      u.hp = Math.min(this.maxHp(u), u.hp + 3 * dt);
      if (pl.stance === 'raid') for (const r of this.ropes) {
        const c = this.chunks.get(r.target); if (r.p !== u.p || r.st !== 'hook' || !c || c.isl < 0 || c.isl === u.p || c.hp < 25) continue;
        const n = this.units.filter(o => o.p === u.p && o.type === 'crew' && (o.rope === r.id && o.st === 'cross' || o.st === 'raid' && o.at === c.id)).length; if (n >= 3) continue;
        u.st = 'cross'; u.rope = r.id; u.s = -.06 * n; u.back = false; return;
      }
      u.a += dt * .15; go(u, home.x + Math.cos(u.a + u.id) * Math.min(5, home.ext * .5), home.z + Math.sin(u.a + u.id) * Math.min(5, home.ext * .5), 4);
    } else if (u.st === 'cross') {
      const r = this.ropes.find(o => o.id === u.rope), c = r && this.chunks.get(r.target), f = r && this.chunks.get(r.from);
      if (!r) { if (u.s > .06) { this.emit('fall', u.x, u.z, { p: u.p }); this.kill(u); } else u.st = 'idle'; return; }
      if (!c || c.isl < 0) { u.st = u.s > .06 ? 'glide' : 'idle'; return; }
      if (pl.stance === 'home' && !u.back) { u.back = true; u.s = 1 - Math.max(0, u.s); }
      const a = this.pos(f), b = this.pos(c), A = u.back ? b : a, B = u.back ? a : b, l = hyp(A.x - B.x, A.z - B.z) || 1; u.s += 9 * dt / l; const s = Math.max(0, u.s);
      if (u.s <= 0) go(u, A.x, A.z, 14); else { u.x = A.x + (B.x - A.x) * s; u.z = A.z + (B.z - A.z) * s; }
      if (u.s >= 1) { if (u.back) u.st = 'idle'; else { u.st = 'raid'; u.isl = c.isl; u.at = c.id; this.emit('land', u.x, u.z, { p: u.p }); } }
    } else {
      const isl = this.islands[u.isl]; if (!this.players[u.isl].alive) return this.kill(u);
      let c = this.chunks.get(u.at); if (!c || c.isl !== u.isl) c = null; const rope = c && this.ropes.find(r => r.p === u.p && r.target === c.id);
      if (rope && pl.stance === 'home') { u.st = 'cross'; u.rope = rope.id; u.back = true; u.s = 0; return; }
      if (pl.stance === 'home') { u.st = 'glide'; u.isl = u.p; return; }
      const g = this.units.find(e => e.type === 'crew' && e.p === u.isl && e.st === 'idle' && e.hp > 0 && hyp(e.x - u.x, e.z - u.z) < 1.8);
      if (g) { u.act = 'fight'; g.hp -= 13 * hard * dt; if (g.hp <= 0) this.kill(g, u.p); return; }
      if (this.exposed(u.isl)) { if (go(u, isl.x, isl.z, 4) < 2.4) { u.act = 'hack'; this.hurtCore(u.isl, C.CREW_CORE * hard * dt, u.p); } return; }
      if (!c) { let bd = 1e9; for (const o of this.held(u.isl)) if (this.edge(o)) { const a = this.pos(o), d = hyp(a.x - u.x, a.z - u.z) - (o.b ? 4 : 0); if (d < bd) { bd = d; c = o; } } u.at = c ? c.id : 0; if (!c) return; }
      const a = this.pos(c), o = u.id % 5;
      if (go(u, a.x + Math.cos(o * 1.257) * 1.25, a.z + Math.sin(o * 1.257) * 1.25, 4) < .6) { u.act = 'hack'; if (c.b && !rope) { c.b.hp -= 8 * hard * dt; if (c.b.hp <= 0) this.wreck(c); } else this.hurtChunk(c, 7 * hard * dt); }
    }
  }
  maxHp(u) { return C.HP[u.type] * (u.type === 'crew' && this.has(u.p, 'crew') ? 1.5 : 1); }
  has(p, k) { return this.players[p].ups[k] || 0; }
  // All fuel earned also feeds the core. Levels unlock buildings and offer upgrades.
  gain(p, v) {
    const pl = this.players[p]; pl.fuel += v; pl.xp += v;
    while (pl.xp >= this.levelAt(pl.level + 1)) { pl.level++; pl.due++; if (!pl.first) pl.first = this.t; const i = this.islands[p]; this.emit('level', i.x, i.z, { p, level: pl.level }); }
    this.offer(p);
  }
  levelAt(n) { const L = C.LEVELS; return n <= L.length ? L[n - 1] : L.at(-1) + (n - L.length) * C.LEVEL_MORE; }
  offer(p) {
    const pl = this.players[p]; if (!pl.due || pl.offer) return;
    const pool = Object.keys(UPS).filter(k => this.has(p, k) < UPS[k].max && (k !== 'shells' || pl.level >= C.UNLOCK.cannon)); pl.offer = [];
    while (pl.offer.length < 3 && pool.length) pl.offer.push(pool.splice(this.rnd() * pool.length | 0, 1)[0]); if (!pl.offer.length) { pl.offer = null; pl.due = 0; }
  }
  pick(p, k) {
    const pl = this.players[p]; if (!pl.alive || !pl.offer?.includes(k)) return 'No upgrade yet';
    pl.ups[k] = (pl.ups[k] || 0) + 1; pl.due--; pl.offer = null; const i = this.islands[p]; if (k === 'heart') { i.max += 200; i.hp = i.max; } this.emit('upgrade', i.x, i.z, { p, k }); this.offer(p); return true;
  }
  stance(p, v) { this.players[p].stance = v; return true; }
  // What a cannon can hit right now: your chosen target first, then the piece you are pulling, then the nearest land.
  sight(p, c) {
    const a = this.pos(c), out = [];
    for (const i of this.islands) {
      if (i.id === p || !this.players[i.id].alive) continue; const d = hyp(i.x - a.x, i.z - a.z);
      if (d < C.CANNON_RANGE + i.ext) for (const o of this.held(i.id)) { if (!this.edge(o)) continue; const b = this.pos(o), e = hyp(a.x - b.x, a.z - b.z); if (e <= C.CANNON_RANGE) out.push({ chunk: o.id, isl: i.id, x: b.x, z: b.z, s: 60 - e + (this.ropes.some(r => r.p === p && r.target === o.id) ? 80 : 0) + (o.b ? 8 : 0) }); }
    }
    return out;
  }
  aim(p, id, target) {
    const c = this.chunks.get(id); if (!c || c.isl !== p || c.b?.type !== 'cannon') return 'Pick a cannon';
    if (!this.sight(p, c).some(o => o.chunk === target)) return 'Out of reach'; c.b.want = target; c.b.look = 0; return true;
  }
  wreck(c) { const a = this.pos(c); this.emit('wreck', a.x, a.z, { what: c.b.type, p: c.isl }); c.b = null; this.ropes.filter(r => r.from === c.id).forEach(r => this.cutRope(r, 'tower')); }
  stepCannons(dt) {
    for (const p of this.players) if (p.alive) for (const c of this.held(p.id)) {
      if (!c.b || c.b.type !== 'cannon') continue; c.b.cd -= dt; c.b.look = (c.b.look || 0) - dt;
      if (c.b.look <= 0) { c.b.look = .3; const all = this.sight(p.id, c); let best = all.find(o => o.chunk !== undefined && o.chunk === c.b.want); if (!best) { c.b.want = 0; for (const o of all) if (!best || o.s > best.s) best = o; } c.b.tgt = best || null; }
      const best = c.b.tgt; if (!best || c.b.cd > 0) continue; const a = this.pos(c);
      c.b.cd = C.CANNON_CD; c.b.ang = Math.atan2(best.x - a.x, best.z - a.z);
      this.shots.push({ id: this.nid++, p: p.id, x0: a.x, z0: a.z, chunk: best.chunk, x: best.x, z: best.z, t: 0, dur: hyp(best.x - a.x, best.z - a.z) / 22 }); this.emit('shot', a.x, a.z, { p: p.id });
    }
    for (const s of this.shots) {
      s.t += dt; if (s.t < s.dur) continue; s.done = true; const m = this.has(s.p, 'shells') ? 1.5 : 1; this.emit(s.blast ? 'blast' : 'boom', s.x, s.z);
      if (s.blast) { for (const c of this.held(s.isl)) { const b = this.pos(c); if (hyp(b.x - s.x, b.z - s.z) < C.BLAST_R && c.isl === s.isl) this.hurtChunk(c, C.BLAST); } continue; }
      { const c = this.chunks.get(s.chunk); if (c && c.isl >= 0 && c.isl !== s.p) { if (c.b) { c.b.hp -= 14; if (c.b.hp <= 0) this.wreck(c); } this.hurtChunk(c, C.CANNON_CHUNK * m); } }
    }
    this.shots = this.shots.filter(s => !s.done);
  }
  stepWeather() {
    if (Math.floor(this.t) !== this.sec) { // mercy: a rock drifts within reach of anyone who has had no move for 8 s
      this.sec = Math.floor(this.t);
      for (const p of this.players) if (p.alive) {
        p.bored = this.canAct(p.id) ? 0 : p.bored + 1; if (p.bored < 8) continue; p.bored = 0;
        const i = this.islands[p.id], l = hyp(i.x, i.z) || 1, c = this.newChunk(-1, 1); c.x = i.x - i.x / l * (i.ext + 8); c.z = i.z - i.z / l * (i.ext + 8); this.emit('spawn', c.x, c.z, { chunk: c.id });
      }
    }
    if (this.t > this.nextNeutral) {
      this.nextNeutral += this.t < C.SUNSET ? 9 : C.ROCKS; let n = 0; for (const c of this.chunks.values()) if (c.isl < 0) n++; if (n < 26) this.spawnNeutral();
    }
    if (this.t > C.SUNSET) for (const p of this.players) {
      if (!p.alive || this.hunger(p.id) > 0 || this.t < p.crumb) continue; p.crumb = this.t + Math.max(3, C.HUNGER_NEXT - 3 * p.starve++);
      const h = this.outer(p.id); if (!h) { this.hurtCore(p.id, 20, -1); continue; }
      const a = this.pos(h); this.detach(h, 1); this.dropRopes(h.id); h.state = 'gone'; this.chunks.delete(h.id); this.emit('crumble', a.x, a.z, { chunk: h.id, p: p.id }); this.shed(p.id);
    }
    if (this.t > this.nextStorm) {
      this.nextStorm += C.STORM_EVERY;
      for (const p of this.players) {
        if (!p.alive || this.over) continue; const c = this.outer(p.id);
        if (!c) { this.hurtCore(p.id, 45, -1); continue; }
        const a = this.pos(c); this.detach(c, 1); this.dropRopes(c.id); c.state = 'gone'; this.chunks.delete(c.id); this.emit('storm', a.x, a.z, { chunk: c.id, p: p.id }); this.shed(p.id);
      }
    }
  }
  outer(p) { const f = c => { const o = hexPos(c.q, c.r); return hyp(o.x, o.z) + (c.id % 7) * .3; }; return this.held(p).sort((a, b) => f(b) - f(a))[0]; }
  canAct(p) {
    if (!this.towers(p).length || this.players[p].fuel >= 1 || this.ropes.some(r => r.p === p)) return true;
    for (const c of this.chunks.values()) if (typeof this.canFire(p, c) !== 'string') return true; return false;
  }
  phase() { return this.t < C.SUNSET ? 0 : this.t < C.NIGHT ? 1 : this.t < C.STORM ? 2 : 3; }
}
