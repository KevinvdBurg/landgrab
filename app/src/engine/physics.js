// Loose rubble, trees, huts and barrels that really fall, bounce on islands and drop into the clouds. For show only: the rules never read it.
import * as THREE from 'three/webgpu'; import R from '@dimforge/rapier3d-compat';
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
export class Debris {
  constructor(scene, kinds, onCloud) { // kinds: name -> { geo, mat, max, shape(size) }
    this.kinds = kinds; this.on = onCloud; this.list = []; this.solid = new Map(); this.ready = false; for (const k of Object.values(kinds)) { k.mesh = new THREE.InstancedMesh(k.geo, k.mat, k.max); k.mesh.castShadow = k.mesh.receiveShadow = true; k.mesh.frustumCulled = false; k.mesh.count = 0; k.mesh.setColorAt(0, new THREE.Color(1, 1, 1)); k.n = 0; scene.add(k.mesh); }
    R.init().then(() => { this.w = new R.World({ x: 0, y: -13, z: 0 }); this.ready = true; });
  }
  clear() { if (!this.ready) return; for (const o of this.list) this.w.removeRigidBody(o.b); this.list = []; for (const s of this.solid.values()) this.w.removeRigidBody(s.b); this.solid.clear(); for (const k of Object.values(this.kinds)) k.n = 0; }
  throw(kind, x, y, z, vx, vy, vz, size, color, spin = 4) {
    const k = this.kinds[kind]; if (!this.ready) return; if (k.n >= k.max) { const i = this.list.findIndex(o => o.kind === kind); if (i < 0) return; this.w.removeRigidBody(this.list[i].b); this.list.splice(i, 1); k.n--; }
    const r = () => (Math.random() - .5) * 2 * spin, q = Q.setFromEuler(new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6)); if (kind !== 'rock') q.setFromEuler(new THREE.Euler(0, Math.random() * 6, 0)); const b = this.w.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(x, y, z).setRotation(q).setLinvel(vx, vy, vz).setAngvel({ x: r(), y: r(), z: r() }).setLinearDamping(.12).setAngularDamping(.3)); this.w.createCollider(k.shape(size).setRestitution(.32).setFriction(.8), b); k.n++; this.list.push({ b, kind, size, c: color, t: 0, wet: false });
  }
  // The land pieces near falling things become solid; the rest are left out to save time.
  step(dt, lands) {
    if (!this.ready || dt <= 0) return; if (this.list.length) {
      for (const [id, v] of lands) { let s = this.solid.get(id); if (!s) { const b = this.w.createRigidBody(R.RigidBodyDesc.kinematicPositionBased()); this.w.createCollider(R.ColliderDesc.cylinder(.45, 2.02).setTranslation(0, -.42, 0).setFriction(.9), b); this.w.createCollider(R.ColliderDesc.cone(1.9, 1.75).setTranslation(0, -2.7, 0).setRotation({ x: 1, y: 0, z: 0, w: 0 }), b); s = { b }; this.solid.set(id, s); b.setTranslation(v.g.position, false); } s.b.setNextKinematicTranslation(v.g.position); s.b.setNextKinematicRotation(v.g.quaternion); }
      for (const [id, s] of this.solid) if (!lands.has(id)) { this.w.removeRigidBody(s.b); this.solid.delete(id); }
      this.w.timestep = Math.min(.033, dt); this.w.step();
    }
    for (const k of Object.values(this.kinds)) k.i = 0;
    this.list = this.list.filter(o => { o.t += dt; const p = o.b.translation(), k = this.kinds[o.kind]; if (!o.wet && p.y < -9.5) { o.wet = true; this.on(p.x, p.z, o.size, o.b.linvel()); } const fade = Math.min(1, (9 - o.t) * 1.5); if (p.y < -26 || fade <= 0) { this.w.removeRigidBody(o.b); k.n--; return false; } M4.compose(P.copy(p), Q.copy(o.b.rotation()), S.setScalar(o.size * fade)); k.mesh.setMatrixAt(k.i, M4); k.mesh.setColorAt(k.i++, o.c); return true; });
    for (const k of Object.values(this.kinds)) { k.mesh.count = k.i; k.mesh.instanceMatrix.needsUpdate = true; if (k.mesh.instanceColor) k.mesh.instanceColor.needsUpdate = true; }
  }
}
export const shapes = { rock: s => R.ColliderDesc.ball(s * .75), tree: s => R.ColliderDesc.capsule(s * .5, s * .2), hut: s => R.ColliderDesc.cuboid(s * .28, s * .3, s * .34), keg: s => R.ColliderDesc.cylinder(s * .5, s * .42) };
void ZERO;
// A rope as a chain of points. Held at both ends it hangs and trembles; cut, each half whips back and falls.
export class Rope {
  constructor(n = 26) { this.n = n; this.p = Array.from({ length: n }, () => new THREE.Vector3()); this.o = this.p.map(v => v.clone()); this.fresh = true; }
  hold(A, B, slack, dt, shake = 0) { const n = this.n; if (this.fresh) { for (let i = 0; i < n; i++) { this.p[i].lerpVectors(A, B, i / (n - 1)); this.o[i].copy(this.p[i]); } this.fresh = false; } this.sim(dt, A, B, A.distanceTo(B) * (1 + slack) / (n - 1), 5, 26); if (shake) for (let i = 1; i < n - 1; i++) { const s = Math.sin(i / (n - 1) * Math.PI) * shake; this.p[i].y += (Math.random() - .5) * s; this.p[i].x += (Math.random() - .5) * s; } }
  sim(dt, A, B, rest, g, iter) { const h = Math.min(.033, dt), n = this.n, p = this.p, o = this.o; if (h > 0) for (let i = 0; i < n; i++) { const a = p[i], b = o[i], x = a.x, y = a.y, z = a.z, d = .965; a.x += (x - b.x) * d; a.y += (y - b.y) * d - g * h * h; a.z += (z - b.z) * d; b.set(x, y, z); } for (let k = 0; k < iter; k++) { if (A) p[0].copy(A); if (B) p[n - 1].copy(B); for (let i = 0; i < n - 1; i++) { const a = p[i], b = p[i + 1], dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-4, q = (l - rest) / l * .5; if (l < rest) continue; a.x += dx * q; a.y += dy * q; a.z += dz * q; b.x -= dx * q; b.y -= dy * q; b.z -= dz * q; } } if (A) p[0].copy(A); if (B) p[n - 1].copy(B); }
  cut(at = .5) { const n = this.n, k = Math.max(3, Math.min(n - 3, at * n | 0)), mk = pts => { const r = new Rope(pts.length); pts.forEach((q, i) => { r.p[i].copy(q); r.o[i].copy(q); }); r.fresh = false; r.rest = pts[0].distanceTo(pts.at(-1)) / (pts.length - 1) * .97; return r; }, a = mk(this.p.slice(0, k)), b = mk(this.p.slice(k).reverse()); for (const r of [a, b]) { const e = r.p.at(-1), f = r.p[0], d = f.clone().sub(e).normalize(); for (let i = 1; i < r.n; i++) { const s = i / r.n; r.o[i].addScaledVector(d, -.42 * s).add(new THREE.Vector3((Math.random() - .5) * .16, -.2 * s, (Math.random() - .5) * .16)); } } return [a, b]; }
  at(t) { const f = Math.max(0, Math.min(.9999, t)) * (this.n - 1), i = f | 0; return this.p[i].clone().lerp(this.p[i + 1], f - i); }
}
