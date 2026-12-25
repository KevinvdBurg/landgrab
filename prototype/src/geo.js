// Builds every shape in the game from code: land, trees, houses, towers, units.
import * as THREE from 'three';
import { C, rng } from './sim.js';
export const COL = [0x3f8cff, 0xff4a3a, 0x3fd070, 0xffc62e];
const col = h => new THREE.Color(h);
const THEME = {
  '-1': { top: [0x8b8f86, 0x77806f], soil: 0x6d5a48, rock: 0x6b6660 },
  0: { top: [0x5f9c7c, 0x4b8a72], soil: 0x6a4a35, rock: 0x596476, leaf: [0x1f5a55, 0x2b6f66], wall: 0xe8ecef, roof: 0x2f6fd8 },
  1: { top: [0xb0894a, 0xa3753f], soil: 0x7a3f2a, rock: 0x7d5548, leaf: [0xc8451f, 0xe0702a], wall: 0xf0dcc0, roof: 0xc0382a },
  2: { top: [0x6fae3c, 0x5b9c36], soil: 0x5b4229, rock: 0x5d6655, leaf: [0x2f7d32, 0x49983a], wall: 0xe9e2c8, roof: 0x3d8f55 },
  3: { top: [0xd3b04a, 0xc49a3c], soil: 0x85602f, rock: 0x85765a, leaf: [0x7f8f2c, 0xa8a436], wall: 0xf7ecd0, roof: 0xe0a51e },
};
class Build {
  constructor() { this.p = []; this.c = []; this.g = []; }
  tri(a, b, c, k, glow = 0) { for (const v of [a, b, c]) { this.p.push(v[0], v[1], v[2]); this.c.push(k.r, k.g, k.b); this.g.push(glow); } }
  quad(a, b, c, d, k, glow) { this.tri(a, b, c, k, glow); this.tri(a, c, d, k, glow); }
  add(geo, k, m, glow = 0) { const g = geo.index ? geo.toNonIndexed() : geo, a = g.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(m); this.p.push(v.x, v.y, v.z); this.c.push(k.r, k.g, k.b); this.g.push(glow); } }
  put(geo, k, x, y, z, s = [1, 1, 1], ry = 0, rx = 0, rz = 0, glow = 0) { this.add(geo, k, new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(...s)), glow); }
  done() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('glow', new THREE.Float32BufferAttribute(this.g, 1)); g.computeVertexNormals(); g.computeBoundingSphere(); return g; }
}
const CONE = new THREE.ConeGeometry(1, 1, 6), BOX = new THREE.BoxGeometry(1, 1, 1), BALL = new THREE.IcosahedronGeometry(1, 0), CYL = new THREE.CylinderGeometry(1, 1, 1, 8), ROOF = new THREE.ConeGeometry(.72, 1, 4, 1).rotateY(Math.PI / 4);
const WARM = col(0xffb35a);

// Special land is known by its shape alone: a crystal hill, a stone keep, a stack of red barrels.
const PROPS = {
  gold(b) { const k = col(0xffc930), y = col(0xffe28a); b.put(BALL, col(0x6b5a48), 0, .15, 0, [1.25, .55, 1.25]); [[0, 0, .5, 2.7, 0, 0], [.62, .25, .34, 1.8, .1, -.4], [-.55, .4, .36, 1.9, .3, .4], [.1, -.7, .32, 1.6, -.45, 0], [-.5, -.45, .24, 1.2, -.3, .4]].forEach(([x, z, w, h, rx, rz], i) => b.put(BALL, i % 2 ? y : k, x, h * .42, z, [w, h * .62, w], i, rx, rz, .55)); },
  fort(b) { const s = col(0xc3bcae), d = col(0x8e887c); b.put(BOX, s, 0, .55, 0, [2.1, 1.1, 2.1]); b.put(BOX, d, 0, 1.12, 0, [2.25, .14, 2.25]); for (const x of [-1, 1]) for (const z of [-1, 1]) { b.put(CYL, s, x, .95, z, [.4, 1.9, .4]); b.put(CYL, d, x, 1.95, z, [.5, .2, .5]); for (let i = 0; i < 4; i++) b.put(BOX, s, x + Math.cos(i * 1.57) * .38, 2.15, z + Math.sin(i * 1.57) * .38, [.22, .26, .22]); } b.put(BOX, s, 0, 1.6, 0, [1, 1.1, 1]); b.put(BOX, d, 0, 2.2, 0, [1.15, .16, 1.15]); b.put(BOX, col(0x3a2a20), 0, .4, 1.07, [.6, .8, .05]); },
  powder(b) { const r = col(0xd22a1c), i = col(0x2a2426), w = col(0xf3e6cf), keg = (x, y, z, s) => { b.put(CYL, r, x, y + .55 * s, z, [.46 * s, 1.1 * s, .46 * s], 0, 0, 0, .12); for (const h of [.2, .9]) b.put(CYL, i, x, y + h * s, z, [.49 * s, .1 * s, .49 * s]); b.put(CYL, w, x, y + .55 * s, z, [.475 * s, .22 * s, .475 * s]); }; b.put(CYL, col(0x6a4a30), 0, .1, 0, [1.35, .16, 1.35]); for (let k = 0; k < 5; k++) { const a = k * 1.2566; keg(Math.cos(a) * .82, .15, Math.sin(a) * .82, 1); } keg(0, 1.15, 0, 1.15); b.put(CYL, w, .1, 2.65, 0, [.05, .5, .05], 0, 0, -.3); b.put(BALL, col(0xffb040), .18, 2.95, 0, [.16, .2, .16], 0, 0, 0, 1); },
};
export function landGeo(origin, seed, core = false, kind = '') {
  const R = rng(seed * 7919 + 13), b = new Build(), th = THEME[origin], j = a => (R() - .5) * a, N = 12;
  const vary = (h, a) => { const k = col(h); const f = 1 + j(a); return k.multiplyScalar(f); };
  const rad = i => { const a = i / N * 6.2832; const m = ((a + 1e-6) % 1.0472) - .5236; return { a, r: C.HEX * .8660 / Math.cos(m) }; };
  const deep = 4.2 + R() * 2.6 + (core ? 3 : 0), prof = [[1, 0, 0], [1.005, -.22, 0], [.97, -.85, .1], [.9, -1.7, .28], [.72, -deep * .5, .5], [.42, -deep * .76, .6]];
  const rings = prof.map(([s, y, jit]) => [...Array(N).keys()].map(i => { const { a, r } = rad(i), q = r * s + j(jit); return [Math.cos(a) * q, y + j(jit * .8), Math.sin(a) * q]; }));
  const bumps = [...Array(N).keys()].map(i => { const { a, r } = rad(i); return [Math.cos(a) * r * .55, .06 + R() * .12, Math.sin(a) * r * .55]; });
  const grass = () => vary(th.top[R() < .5 ? 0 : 1], .16);
  for (let i = 0; i < N; i++) { const n = (i + 1) % N; b.quad(rings[0][i], bumps[i], bumps[n], rings[0][n], grass()); b.tri(bumps[i], [0, .14, 0], bumps[n], grass()); }
  const strata = [col(th.top[1]).multiplyScalar(.8), col(th.soil), col(th.soil).multiplyScalar(.72), col(th.rock), col(th.rock).multiplyScalar(.8)];
  for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < N; i++) { const n = (i + 1) % N, c = strata[k].clone().multiplyScalar(1 + j(.25)); b.quad(rings[k + 1][i], rings[k][i], rings[k][n], rings[k + 1][n], c); }
  const tip = [j(.8), -deep, j(.8)], last = rings.at(-1); for (let i = 0; i < N; i++) b.tri(tip, last[i], last[(i + 1) % N], col(th.rock).multiplyScalar(.65 + R() * .2));
  if (core) return b.done(); if (kind) { PROPS[kind](b); return b.done(); }
  const spot = (min, max) => { const a = R() * 6.28, d = min + R() * (max - min); return [Math.cos(a) * d, Math.sin(a) * d]; };
  if (origin < 0) { for (let i = 0; i < 5; i++) { const [x, z] = spot(.3, 1.5), s = .15 + R() * .35; b.put(BALL, vary(0x9a978e, .2), x, s * .4, z, [s, s * .8, s], R() * 6); } return b.done(); }
  const mix = R(), trees = mix < .45 ? 7 : mix < .8 ? 3 : 1;
  for (let i = 0; i < trees; i++) {
    const [x, z] = spot(.75, 1.62), s = .75 + R() * .55, leaf = vary(th.leaf[R() < .5 ? 0 : 1], .2); b.put(CYL, vary(0x4a3526, .1), x, .25 * s, z, [.06 * s, .5 * s, .06 * s]);
    if (origin === 0) for (let k = 0; k < 3; k++) b.put(CONE, leaf, x, (.55 + k * .33) * s, z, [(.42 - k * .1) * s, .55 * s, (.42 - k * .1) * s], R());
    else if (origin === 3) b.put(CONE, leaf, x, .95 * s, z, [.2 * s, 1.5 * s, .2 * s], R());
    else { b.put(BALL, leaf, x, .8 * s, z, [.42 * s, .4 * s, .42 * s], R() * 3); b.put(BALL, leaf, x + .2 * s, .62 * s, z + .1, [.28 * s, .26 * s, .28 * s], R() * 3); }
  }
  if (mix >= .45) for (let i = 0; i < (mix > .8 ? 4 : 2); i++) {
    const a = i * 1.7 + R(), d = mix > .8 ? .85 : .6, x = Math.cos(a) * d, z = Math.sin(a) * d, w = .42 + R() * .15, h = .38 + R() * .25, y = R() * 3;
    b.put(BOX, vary(th.wall, .08), x, h / 2 + .08, z, [w, h, w], y); b.put(ROOF, vary(th.roof, .12), x, h + .24, z, [w * 1.12, .36, w * 1.12], y);
    for (const s of [0, 1.5708, 3.1416, 4.7124]) b.put(BOX, WARM, x + Math.sin(y + s) * w * .5, h * .55 + .08, z + Math.cos(y + s) * w * .5, [.13, .15, .03], y + s, 0, 0, 1);
  }
  return b.done();
}
export function towerGeo(p) {
  const b = new Build(), k = col(COL[p]), stone = col(0xb9b2a4), wood = col(0x6a4a30);
  b.put(CYL, stone, 0, .4, 0, [.62, .8, .62]); b.put(CYL, col(0x8d877c), 0, .84, 0, [.72, .14, .72]); b.put(CYL, wood, 0, 1.45, 0, [.13, 1.2, .13]); b.put(CYL, k, 0, 1.0, 0, [.66, .12, .66], 0, 0, 0, .5);
  b.put(BOX, wood, 0, 2.05, 0, [1.5, .12, .16]); b.put(BOX, wood, 0, 2.05, .1, [.18, .18, 1.6]); b.put(CONE, col(0xd8dde2), 0, 2.05, 1.1, [.16, .5, .16], 0, Math.PI / 2); b.put(BOX, k, .0, 2.65, -.3, [.04, .62, .72], 0, 0, 0, .35); b.put(CYL, wood, 0, 2.4, .05, [.05, 1.2, .05]);
  return b.done();
}
export function cannonGeo(p) {
  const b = new Build(), k = col(COL[p]), iron = col(0x3a3f47);
  b.put(CYL, col(0x9c958a), 0, .2, 0, [.85, .4, .85]); b.put(CYL, k, 0, .43, 0, [.78, .08, .78], 0, 0, 0, .5); b.put(BOX, col(0x5e432c), -.32, .7, 0, [.14, .6, .9]); b.put(BOX, col(0x5e432c), .32, .7, 0, [.14, .6, .9]);
  b.put(CYL, iron, 0, 1.05, .35, [.26, 1.7, .26], 0, Math.PI / 2 - .3); b.put(CYL, iron, 0, 1.29, 1.1, [.34, .2, .34], 0, Math.PI / 2 - .3); return b.done();
}
export function unitGeo(type, p) {
  const b = new Build(), k = col(COL[p]), skin = col(0xe6b98f), dark = col(0x2c2f38);
  if (type === 'cutter') { b.put(CONE, dark, 0, 0, .15, [.2, 1.5, .2], 0, Math.PI / 2); for (const s of [-1, 1]) { b.put(BOX, k, s * .75, .06, -.1, [1.2, .05, .55], s * -.35, 0, s * .16, .35); b.put(BOX, col(0xdfe6ee), s * 1.3, .15, .18, [.5, .04, .16], s * -.6); } b.put(BOX, k, 0, .22, -.6, [.05, .4, .35], 0, 0, 0, .35); }
  else {
    const g = false, s = 1.05; b.put(CYL, k, 0, .5 * s, 0, [.25 * s, .6 * s, .22 * s], 0, 0, 0, .25); b.put(BALL, skin, 0, .98 * s, 0, [.2 * s, .2 * s, .2 * s]); b.put(CONE, g ? col(0xcfd6de) : dark, 0, 1.13 * s, 0, [.24 * s, .22 * s, .24 * s]);
    for (const e of [-1, 1]) b.put(CYL, dark, e * .11 * s, .13, 0, [.08, .26, .08]);
    if (g) { b.put(CYL, col(0xe8edf2), 0, .6, .36, [.42, .07, .42], 0, Math.PI / 2); b.put(CYL, k, 0, .6, .4, [.24, .07, .24], 0, Math.PI / 2, 0, .4); b.put(CYL, col(0x6a4a30), .4, .85, 0, [.035, 1.7, .035]); }
    else { b.put(CYL, col(0x6a4a30), .36, .85, .2, [.04, 1.15, .04], 0, .5); b.put(BOX, col(0xf2f6fa), .36, 1.3, .5, [.06, .22, .26], 0, .5); b.put(CYL, col(0xe8edf2), -.34, .6, .12, [.3, .06, .3], 0, 0, Math.PI / 2); b.put(BOX, k, 0, .55, -.24, [.4, .55, .05], 0, .2, 0, .25); }
  }
  return b.done();
}
export const plinthGeo = p => { const b = new Build(), s = col(0xc9c2b2); b.put(CYL, s, 0, .2, 0, [1.35, .4, 1.35]); b.put(CYL, s.clone().multiplyScalar(.85), 0, .55, 0, [1, .35, 1]); b.put(CYL, col(COL[p]), 0, .42, 0, [1.2, .07, 1.2], 0, 0, 0, 1); for (let i = 0; i < 4; i++) { const a = i * 1.57 + .78; b.put(BOX, s, Math.cos(a) * 1.15, 1, Math.sin(a) * 1.15, [.22, 1.7, .22], -a, 0, .18); } return b.done(); };
export const ringGeo = (inner = .9, outer = .975) => { const g = new THREE.RingGeometry(C.HEX * inner, C.HEX * outer, 6, 1); g.rotateX(-Math.PI / 2); return g; };
export const hexGeo = () => { const g = new THREE.CircleGeometry(C.HEX * .88, 6); g.rotateX(-Math.PI / 2); return g; };
