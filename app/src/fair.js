// Maths that gives the same answer to the last digit on every machine and browser. Browsers may round sin, cos and powers differently;
// in a match where every player's computer works out the rules for itself, one different digit grows into a different match.
// Only + - * / and sqrt are used below, and those are exact by standard. The build puts this in place of Math inside sim.js and ai.js.
const PI = Math.PI, TAU = PI * 2, LN2 = Math.LN2;
const sin = v => { let x = v - Math.floor(v / TAU + .5) * TAU; if (x > PI / 2) x = PI - x; else if (x < -PI / 2) x = -PI - x; const q = x * x; let t = x, s = x; for (let n = 2; n < 22; n += 2) { t *= -q / (n * (n + 1)); s += t; } return s; };
const atan = v => { if (v < 0) return -atan(-v); if (v > 1) return PI / 2 - atan(1 / v); let x = v / (1 + Math.sqrt(1 + v * v)); x /= 1 + Math.sqrt(1 + x * x); const q = x * x; let p = x, s = 0; for (let n = 1; n < 24; n += 2) { s += p / n; p *= -q; } return s * 4; };
const log = v => { let k = 0, m = v; while (m > 1.5) { m /= 2; k++; } while (m < .75) { m *= 2; k--; } const z = (m - 1) / (m + 1), q = z * z; let p = z, s = 0; for (let n = 1; n < 30; n += 2) { s += p / n; p *= q; } return 2 * s + k * LN2; };
const exp = v => { const k = Math.floor(v / LN2 + .5), r = v - k * LN2; let t = 1, s = 1; for (let n = 1; n < 18; n++) { t *= r / n; s += t; } for (let i = 0; i < k; i++) s *= 2; for (let i = 0; i > k; i--) s /= 2; return s; };
export const M = Object.defineProperties({}, Object.getOwnPropertyDescriptors(Math));
for (const [k, f] of Object.entries({ sin, cos: v => sin(v + PI / 2), atan2: (y, x) => x > 0 ? atan(y / x) : x < 0 ? atan(y / x) + (y >= 0 ? PI : -PI) : y > 0 ? PI / 2 : y < 0 ? -PI / 2 : 0, hypot: (a, b) => Math.sqrt(a * a + b * b), pow: (x, y) => x <= 0 ? (y === 0 ? 1 : 0) : exp(y * log(x)), exp, log })) Object.defineProperty(M, k, { value: f });
// A short fingerprint of everything that matters in a match. Two computers that agree have the same one.
export function fingerprint(s) {
  const f = new Float64Array(1), u = new Uint32Array(f.buffer); let h = 2166136261; const add = v => { f[0] = v; h = Math.imul(h ^ u[0], 16777619); h = Math.imul(h ^ u[1], 16777619); }, txt = t => { for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619); };
  add(s.t); add(s.nid); for (const i of s.islands) { add(i.x); add(i.z); add(i.hp); } for (const p of s.players) { add(p.fuel); add(p.xp); add(p.level); add(+p.alive); txt(p.stance); txt((p.offer || []).join()); txt(JSON.stringify(p.ups)); }
  for (const c of s.chunks.values()) { add(c.id); add(c.isl); add(c.q); add(c.r); add(c.x); add(c.z); add(c.hp); txt(c.state); if (c.b) { txt(c.b.type); add(c.b.hp); add(c.b.cd); } } for (const v of s.units) { add(v.id); add(v.x); add(v.z); add(v.hp); txt(v.st); } for (const r of s.ropes) { add(r.id); add(r.x); add(r.z); add(r.strain); } for (const o of s.shots) { add(o.id); add(o.t); }
  return h >>> 0;
}
