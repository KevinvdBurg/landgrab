// One small tiling 3D noise texture feeds clouds, rock, water, burning cracks and particle motion.
import * as THREE from 'three/webgpu'; import { texture3D } from 'three/tsl';
const N = 64, hash = (x, y, z, s) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483647 ^ 1274126177) + Math.imul(s, 1103515245) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
const sm = t => t * t * t * (t * (t * 6 - 15) + 10), mix = (a, b, t) => a + (b - a) * t;
function value(f, seed) { // smooth value noise with period f
  const g = new Float32Array(f * f * f); for (let i = 0; i < g.length; i++) g[i] = hash(i % f, (i / f | 0) % f, i / f / f | 0, seed);
  return (x, y, z) => { x *= f; y *= f; z *= f; const X = x | 0, Y = y | 0, Z = z | 0, u = sm(x - X), v = sm(y - Y), w = sm(z - Z), X1 = (X + 1) % f, Y1 = (Y + 1) % f, Z1 = (Z + 1) % f, at = (a, b, c) => g[a + b * f + c * f * f]; return mix(mix(mix(at(X, Y, Z), at(X1, Y, Z), u), mix(at(X, Y1, Z), at(X1, Y1, Z), u), v), mix(mix(at(X, Y, Z1), at(X1, Y, Z1), u), mix(at(X, Y1, Z1), at(X1, Y1, Z1), u), v), w); };
}
function cells(f, seed) { // rounded billows: 1 in the middle of a cell, 0 at its border
  const p = new Float32Array(f * f * f * 3); for (let i = 0; i < f * f * f; i++) for (let k = 0; k < 3; k++) p[i * 3 + k] = hash(i, k, 7, seed);
  return (x, y, z) => { x *= f; y *= f; z *= f; const X = x | 0, Y = y | 0, Z = z | 0; let m = 9; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) { const i = ((X + a + f) % f + (Y + b + f) % f * f + (Z + c + f) % f * f * f) * 3, dx = X + a + p[i] - x, dy = Y + b + p[i + 1] - y, dz = Z + c + p[i + 2] - z, d = dx * dx + dy * dy + dz * dz; if (d < m) m = d; } return 1 - Math.min(1, Math.sqrt(m)); };
}
export function makeNoise() {
  const v = [4, 8, 16, 32].map((f, i) => value(f, i + 1)), w = [value(6, 11), value(12, 12), value(24, 13)], c = [cells(4, 21), cells(8, 22), cells(16, 23)], d = new Uint8Array(N * N * N * 4); let i = 0;
  for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const a = x / N, b = y / N, e = z / N, fb = v[0](a, b, e) * .53 + v[1](a, b, e) * .27 + v[2](a, b, e) * .13 + v[3](a, b, e) * .07, bl = c[0](a, b, e) * .6 + c[1](a, b, e) * .28 + c[2](a, b, e) * .12;
    d[i++] = 255 * Math.min(1, Math.max(0, bl * .72 + fb * .42)); d[i++] = 255 * (c[1](a, b, e) * .62 + c[2](a, b, e) * .38); d[i++] = 255 * fb; d[i++] = 255 * (w[0](a, b, e) * .57 + w[1](a, b, e) * .29 + w[2](a, b, e) * .14);
  }
  const t = new THREE.Data3DTexture(d, N, N, N); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}
export const NOISE = makeNoise();
export const noise = p => texture3D(NOISE, p, 0);
