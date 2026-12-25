// The showcase: the real rules on a small stage, filmed. Sunset, one piece torn off, burned, then the same fight in a night storm.
import { Sim, C, hexPos } from '../../prototype/src/sim.js'; import { V } from './engine/sky.js';
const UI = { hover: 0, ok: false, slots: [], slot: null, rope: 0, place: '', sel: 0, gun: 0, open: false }, ease = t => t * t * (3 - 2 * t);
export class Show {
  constructor(view, { at = '', end = () => {} } = {}) { this.view = view; this.done = end; this.at = at; this.clock = 0; this.acc = 0; this.n = 0; this.stage(at === 'storm' ? 1 : 0); }
  stage(n) {
    this.part = n; this.t = 0; this.fired = this.burned = this.kept = false; const s = this.s = new Sim(n ? 11 : 7); s.t = n ? 552 : 262; for (const p of s.players) p.fed = 1e9; s.nextStorm = 1e9; s.nextNeutral = 1e9; this.view.reset(); this.view.holes?.a.fill(0);
    for (const i of [2, 3]) { for (const c of s.held(i)) s.chunks.delete(c.id); s.islands[i].grid.clear(); s.players[i].alive = false; s.players[i].rank = 4; s.islands[i].x = 400; } this.view.cores[2].fall = this.view.cores[3].fall = 99; for (const j of [2, 3]) { this.view.cores[j].g.visible = false; }
    for (const c of [...s.chunks.values()]) if (c.isl < 0 && c.id % 3) s.chunks.delete(c.id); const [a, b] = s.islands; a.x = -13; a.z = 0; b.x = 13; b.z = 0; a.vx = a.vz = b.vx = b.vz = 0; s.players.forEach(p => { p.fuel = 40; p.level = n ? 5 : 2; p.offer = null; p.due = 0; });
    const d = o => { const p = s.pos(o); return Math.hypot(p.x, p.z); }, near = i => s.held(i).filter(c => !c.kind && !c.b).sort((x, y) => d(x) - d(y)); const T = s.towers(0)[0]; if (T) T.b = null; const spots = near(0); spots[1].b = s.newBuilding('tower'); spots[3].b = s.newBuilding('tower'); if (n) spots[4].b = s.newBuilding('cannon'); this.prey = near(1)[0].id; s.players[0].ups.winch = 2; s.build(1, 'cutter'); s.players[1].stance = 'home';
  }
  frame(dt) {
    const s = this.s; this.t += dt; const t = this.t, slow = this.tornAt && t - this.tornAt < 2.2 ? .32 : 1, h = dt * slow; this.acc += h; const c = s.chunks.get(this.prey);
    while (this.acc >= C.DT) { this.acc -= C.DT; this.view.blend.snap(s); const fix = s.t; s.step(); s.t = fix + C.DT * .25; const [a, b] = s.islands; a.x = -13; a.z = 0; b.x = 13; b.z = 0; a.vx = a.vz = b.vx = b.vz = 0; const g = s.units.find(u => u.type === 'cutter'); if (g) { g.st = 'idle'; g.work = 0; } }
    if (t > 3 && !this.fired) { this.fired = true; s.fire(0, this.prey); } if (t > 5 && !this.second) { this.second = true; s.fire(0, this.prey); }
    if (s.events.some(e => e.type === 'tear')) { this.tornAt = t; } if (c?.state === 'docked' && !this.burned) { this.dockAt ??= t; if (t - this.dockAt > 1) { this.burned = true; this.burnAt = t; const r = s.burn(0, this.prey); if (r !== true) this.err = r; } }
    if (this.part && (t > (this.zap ?? 6))) { this.zap = t + 3.4 + Math.random() * 2; this.view.flash = .75; this.view.bolt = { x: (Math.random() - .5) * 90, z: -30 - Math.random() * 40, t: .3, k: Math.random() * 99 }; }
    this.focus = this.view.cv.get(this.prey)?.g.position ?? this.focus; const over = (this.burnAt && t - this.burnAt > 5) || t > 34; if (over) { this.tornAt = this.dockAt = this.burnAt = this.second = this.zap = undefined; if (this.part === 0 && !this.at) this.stage(1); else { this.over = true; queueMicrotask(() => this.done()); } }
    return { s, dt: h, ui: { ...UI, alpha: this.acc / C.DT } };
  }
  camera(cam, dt) { // starts wide and low, pushes in on the tear, then circles
    const t = this.t, k = ease(Math.min(1, t / 7)), a = (this.part ? -.32 : .3) + t * .016 * (this.part ? 1 : -1), d = 40 - k * 15, f = this.focus ?? V(0, 0, 0), look = V(f.x * .7 * k, .6 - k * .4, f.z * .55 * k); this.lk ??= look.clone(); this.lk.lerp(look, 1 - Math.exp(-dt * 1.6)); cam.position.set(this.lk.x + Math.cos(a + Math.PI * .5) * d, 5.5 + k * 3 + Math.sin(t * .12), this.lk.z + Math.sin(a + Math.PI * .5) * d); cam.lookAt(this.lk);
  }
}
void hexPos;
