// The computer players. They only use the same commands a person has.
import { C, hexPos, rng } from './sim.js';
const hyp = Math.hypot;
export class AI {
  constructor(p, seed, opt = {}) {
    this.p = p; this.rnd = rng(seed * 977 + p * 131 + 7); this.next = 1 + this.rnd() * 2; this.opt = { slow: 1, passive: false, ...opt };
    this.bold = this.rnd(); this.greed = .35 + this.rnd() * .3; this.seen = new Map(); this.choices = new Map(); this.taste = this.rnd();
  }
  step(s) {
    const p = this.p; if (!s.players[p].alive || s.over || s.t < this.next) return;
    this.next = s.t + (.6 + this.rnd() * .7) * this.opt.slow;
    const pl = s.players[p]; if (pl.offer) s.pick(p, pl.offer[this.rnd() * pl.offer.length | 0]); if (this.opt.passive) s.stance(p, 'home'); this.dock(s); this.ropes(s); this.spend(s); this.hunt(s);
  }
  dock(s) {
    const p = this.p, n = s.islands[p].grid.size;
    for (const c of [...s.chunks.values()]) {
      if (c.state !== 'docked' || c.dockP !== p) continue;
      const a = this.choices.get(c.id) || s.t + (.5 + this.rnd() * 1.5) * this.opt.slow; this.choices.set(c.id, a); if (s.t < a) continue;
      let keep = this.greed + (c.origin >= 0 ? .1 : -.1); if (n < 13) keep += .3; if (n < 8) keep += .2; if (n > 24) keep -= .25; if (s.players[p].fuel < 2) keep -= .15; if (s.t > 420) keep += .15;
      keep += { gold: .15, fort: .3, powder: -.4 }[c.kind] || 0; if (c.origin === p || this.rnd() < keep) s.keep(p, c.id); else s.burn(p, c.id);
    }
  }
  ropes(s) {
    const p = this.p;
    for (const r of [...s.ropes]) {
      const c = s.chunks.get(r.target); if (!c || r.st !== 'hook') continue;
      const mine = c.isl === p, rival = r.p !== p && s.ropes.some(o => o.p === p && o.target === r.target);
      if (r.p !== p && (mine || rival)) {
        const a = this.seen.get(r.id) || s.t + (1 + this.rnd() * 4.5) * this.opt.slow; this.seen.set(r.id, a); if (s.t < a) continue;
        const sent = s.units.some(u => u.p === p && u.rope === r.id && u.st === 'cut') || s.useRope(p, r.id) === true;
        if (mine && (!sent || c.kind) && c.hp > 30 && !s.ropes.some(o => o.p === p && o.target === c.id) && typeof s.canFire(p, c) !== 'string') s.fire(p, c.id);
        if (mine && c.origin !== p && c.hp < 22 && s.burnValue(p, c) > 0) s.burn(p, c.id);
      }
    }
  }
  spend(s) {
    const p = this.p, f = s.players[p].fuel, n = k => s.count(p, k), sites = s.held(p).filter(c => !c.b && !c.kind);
    const spot = far => sites.map(c => ({ c, d: hyp(hexPos(c.q, c.r).x, hexPos(c.q, c.r).z) * (far ? -1 : 1) + s.dist0(c) * .5 + this.rnd() })).sort((a, b) => a.d - b.d)[0];
    if (!n('tower')) { const o = spot(false); if (o) s.build(p, 'tower', o.c.id); return; }
    const want = [];
    const lv = s.players[p].level, can = k => lv >= C.UNLOCK[k];
    if (n('cutter') < 1) want.push('cutter'); if (n('crew') < 1) want.push('crew'); if (can('tower') && n('tower') < 2) want.push('tower');
    if (can('cannon') && n('cannon') < 1) want.push('cannon'); if (n('crew') < 2) want.push('crew'); if (n('cutter') < 2) want.push('cutter'); if (n('crew') < 3) want.push('crew');
    if (can('cannon') && n('cannon') < 2) want.push('cannon'); if (can('tower') && n('tower') < 3) want.push('tower'); if (n('crew') < 5) want.push('crew'); if (can('cannon') && n('cannon') < 3) want.push('cannon'); if (n('crew') < 6) want.push('crew');
    const k = want[0]; if (!k || f < C.COST[k]) return;
    if (k === 'tower' || k === 'cannon') { const o = spot(k === 'cannon'); if (o) s.build(p, k, o.c.id); } else s.build(p, k);
  }
  hunt(s) {
    const p = this.p; if (!s.towers(p).some(t => !s.busy(t.id))) return;
    const me = s.islands[p]; let best = null, bs = 0;
    // Everyone turns on a different rival now and then, so nobody is left out.
    if (!(s.t < this.foeT) || !s.players[this.foe]?.alive) { const o = s.players.filter(q => q.alive && q.id !== p && q.id !== this.foe); if (o.length) this.foe = o[this.rnd() * o.length | 0].id; this.foeT = s.t + 40 + this.rnd() * 30; }
    const size = s.islands.map(i => s.players[i.id].alive ? i.grid.size : 0), big = Math.max(...size);
    for (const c of s.chunks.values()) {
      if (c.isl === p || s.ropes.some(r => r.p === p && r.target === c.id)) continue;
      if (typeof s.canFire(p, c) === 'string') continue;
      const a = s.pos(c), d = hyp(a.x - me.x, a.z - me.z); let v;
      if (c.isl < 0) { if (c.state === 'docked' && this.opt.passive) continue; v = (c.origin === p ? 3 : c.value + .6) / (2 + d / 9); if (s.ropes.some(r => r.target === c.id)) v *= .5; }
      else {
        if (this.opt.passive && c.origin !== p) continue;
        const cutters = s.count(c.isl, 'cutter'); v = (c.value + .8) / (4 + d / 9 + c.hp / 14 + cutters * .8);
        if (size[c.isl] === big) v *= C.GANG; if (c.isl === this.foe) v *= 2.1; if (s.hunger(p) < 25) v *= 1.6; if (Math.abs(c.q) <= 1 && Math.abs(c.r) <= 1 && Math.abs(c.q + c.r) <= 1) v *= 1.3 + s.count(p, 'cannon') * .3;
        if (s.exposed(c.isl)) v *= 1.15; if (c.b) v *= 1.3; if (c.origin === p) v *= 1.3; v *= .8 + this.bold * .5;
      }
      v *= { gold: 1.7, fort: .55, powder: 1.25 }[c.kind] || 1; v *= .75 + this.rnd() * .5; if (v > bs) { bs = v; best = c; }
    }
    if (best) s.fire(p, best.id);
  }
}
