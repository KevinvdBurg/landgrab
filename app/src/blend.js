// The rules move everything 30 times a second; the screen draws 60 times or more. This draws the in-between positions,
// then puts the exact ones back, so the rules never see a rounded number.
const FAR = 9; // a jump longer than 3 metres in one step is a real jump and is not smoothed
export class Blend {
  constructor() { this.was = new Map(); this.back = []; }
  snap(s) { const w = this.was; w.clear(); for (const i of s.islands) w.set(i, [i.x, i.z]); for (const c of s.chunks.values()) { const p = s.pos(c); w.set(c, [p.x, p.z]); } for (const u of s.units) w.set(u, [u.x, u.z, u.s]); for (const r of s.ropes) w.set(r, [r.x, r.z]); for (const o of s.shots) w.set(o, [o.t]); }
  put(s, k) {
    const w = this.was, B = this.back; if (k >= 1 || !w.size) return; const move = o => { const a = w.get(o); if (!a) return; const dx = o.x - a[0], dz = o.z - a[1]; if (dx * dx + dz * dz > FAR) return; B.push(o, o.x, o.z); o.x = a[0] + dx * k; o.z = a[1] + dz * k; };
    for (const i of s.islands) move(i); for (const c of s.chunks.values()) if (c.isl < 0) move(c); for (const u of s.units) { move(u); const a = w.get(u); if (a && u.s > a[2] && u.s - a[2] < .2) { this.crew ??= []; this.crew.push(u, u.s); u.s = a[2] + (u.s - a[2]) * k; } } for (const r of s.ropes) move(r); for (const o of s.shots) { const a = w.get(o); if (a) { (this.air ??= []).push(o, o.t); o.t = a[0] + (o.t - a[0]) * k; } }
  }
  undo() { const B = this.back; for (let i = 0; i < B.length; i += 3) { B[i].x = B[i + 1]; B[i].z = B[i + 2]; } B.length = 0; if (this.crew) { for (let i = 0; i < this.crew.length; i += 2) this.crew[i].s = this.crew[i + 1]; this.crew.length = 0; } if (this.air) { for (let i = 0; i < this.air.length; i += 2) this.air[i].t = this.air[i + 1]; this.air.length = 0; } }
}
