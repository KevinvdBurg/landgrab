// Smoke, fire, sparks, dust and water. The graphics chip moves every particle; the game only says where new ones start.
import * as THREE from 'three/webgpu'; import { Fn, If, uniform, instancedArray, instanceIndex, vec2, vec3, vec4, float, int, uint, mix, smoothstep, clamp, max, min, exp, length, normalize, dot, cross, positionGeometry, cameraViewMatrix, cameraProjectionMatrix, varying, varyingProperty, uv, sqrt, fract, hash, step, screenUV, perspectiveDepthToViewZ, cameraNear, cameraFar } from 'three/tsl'; import { noise } from './noise.js'; import { U } from './sky.js';
export const N = 98304, M = 4096;
export const KIND = { smoke: 0, spark: 1, fire: 2, water: 3 };
export class Particles {
  constructor(depth) {
    this.head = 0; this.n = 0; this.live = 0; const mk = () => instancedArray(M, 'vec4'); this.sp = mk(); this.sv = mk(); this.sc = mk(); this.sm = mk(); this.P = instancedArray(N, 'vec4'); this.W = instancedArray(N, 'vec4'); this.Q = instancedArray(N, 'vec4'); this.R = instancedArray(N, 'vec4');
    const count = this.count = uniform(0, 'uint'), head = this.headU = uniform(0, 'uint'), dt = this.dt = uniform(0);
    this.spawn = Fn(() => { If(instanceIndex.lessThan(count), () => { const i = instanceIndex, o = head.add(i).mod(uint(N)); this.P.element(o).assign(this.sp.element(i)); this.W.element(o).assign(this.sv.element(i)); this.Q.element(o).assign(this.sc.element(i)); this.R.element(o).assign(this.sm.element(i)); }); })().compute(M);
    this.wipe = Fn(() => { this.P.element(instanceIndex).assign(vec4(0)); })().compute(N);
    this.tick = Fn(() => {
      const p = this.P.element(instanceIndex), v = this.W.element(instanceIndex), m = this.R.element(instanceIndex);
      If(p.w.greaterThan(0), () => {
        const kind = m.w, smoke = step(kind, .5), spark = step(.5, kind).mul(step(kind, 1.5)), fire = step(1.5, kind).mul(step(kind, 2.5)), water = step(2.5, kind);
        const q = p.xyz.mul(.045).add(vec3(0, U.time.mul(-.03), instanceIndex.toFloat().mul(.00001))), n = noise(q).rgb.sub(noise(q.add(.31)).gbr).mul(2), age = p.w.div(v.w).oneMinus();
        const drag = smoke.mul(1.5).add(spark.mul(.55)).add(fire.mul(1.9)).add(water.mul(.25)), lift = smoke.mul(.5).add(spark.mul(-5.5)).add(fire.mul(4.2)).add(water.mul(-9.5)), turb = smoke.mul(3.4).add(spark.mul(7)).add(fire.mul(6)).add(water.mul(1));
        const w = v.xyz.add(vec3(0, lift, 0).add(n.mul(turb).mul(age.add(.25))).add(vec3(U.storm.mul(3.2), 0, U.storm.mul(1.3))).mul(dt)).mul(exp(drag.mul(dt).negate())).toVar(); v.xyz.assign(w); p.xyz.addAssign(w.mul(dt)); p.w.subAssign(dt);
      });
    })().compute(N);
    const m = new THREE.NodeMaterial(); m.transparent = true; m.depthWrite = false; m.depthTest = false; m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
    const k = varyingProperty('vec4', 'vK'), info = varyingProperty('vec4', 'vI'), vz = varyingProperty('float', 'vZ');
    m.vertexNode = Fn(() => {
      const p = this.P.element(instanceIndex), v = this.W.element(instanceIndex), c = this.Q.element(instanceIndex), r = this.R.element(instanceIndex), life = clamp(p.w.div(max(v.w, .001)), 0, 1).toVar(), age = life.oneMinus(), kind = r.w, spark = step(.5, kind).mul(step(kind, 1.5)).add(step(2.5, kind)).toVar();
      const c0 = cameraViewMatrix.mul(vec4(p.xyz, 1)).toVar(), vv = cameraViewMatrix.mul(vec4(v.xyz, 0)).xyz, sp = length(vv.xy), dir = vv.xy.div(max(sp, .001)), size = r.x.add(r.y.mul(sqrt(age))).mul(mix(float(1), life.sqrt(), spark)).mul(step(.0001, p.w)).toVar();
      const a = hash(instanceIndex).mul(6.28).add(age.mul(hash(instanceIndex.add(7)).sub(.5)).mul(2.4)), g = positionGeometry.xy, rot = vec2(g.x.mul(a.cos()).sub(g.y.mul(a.sin())), g.x.mul(a.sin()).add(g.y.mul(a.cos()))), len = min(sp.mul(r.z), 2.6), str = dir.mul(g.y.mul(size.mul(.6).add(len))).add(vec2(dir.y, dir.x.negate()).mul(g.x.mul(size).mul(.5)));
      c0.xy.addAssign(mix(rot.mul(size), str, spark)); k.assign(c); info.assign(vec4(age, kind, hash(instanceIndex.add(3)), life)); vz.assign(c0.z); return cameraProjectionMatrix.mul(c0);
    })();
    m.fragmentNode = Fn(() => {
      const u = uv().sub(.5).mul(2).toVar(), d = length(u), age = info.x, kind = info.y, smoke = step(kind, .5), fire = step(1.5, kind).mul(step(kind, 2.5)), scene = perspectiveDepthToViewZ(depth.sample(screenUV).r, cameraNear, cameraFar), soft = smoothstep(0, mix(float(.12), float(1.5), smoke.add(fire).min(1)), vz.sub(scene));
      const n = noise(vec3(u.mul(.17).add(info.z.mul(7)), info.z.add(age.mul(.22)))).toVar(), body = smoothstep(.95, .3, d.add(n.g.oneMinus().mul(.95)).sub(.28)).mul(smoothstep(1, .7, d)), glow = smoothstep(1, 0, d);
      // smoke is lit like a ball: sun on one side, sky above, nearby fire below
      const nv = vec3(u.x, u.y, sqrt(max(float(1).sub(dot(u, u)), 0))), nw = cameraViewMatrix.transpose().mul(vec4(nv, 0)).xyz, sun = clamp(dot(nw, U.sunDir).mul(.5).add(.5), 0, 1), lit = U.sunC.mul(sun.mul(sun)).mul(U.sunI.mul(.3)).add(mix(U.dark, U.lit, nw.y.mul(.5).add(.5)).mul(.7)).add(U.flash.mul(vec3(.5, .6, .9))).mul(1.7);
      const fade = smoothstep(0, .12, age).mul(smoothstep(1, .45, age)), sa = k.a.mul(body).mul(fade).mul(soft), smokeC = vec4(k.rgb.mul(info.z.mul(.6).add(.65)).mul(n.b.mul(.9).add(.55)).mul(lit).mul(sa), sa);
      const hot = mix(vec3(1, .93, .7), k.rgb, smoothstep(0, .35, age.add(d.mul(.3)))), fa = smoothstep(1, .2, d.add(n.r.oneMinus().mul(1.1)).add(age.mul(.5)).sub(.25)).mul(k.a).mul(soft).mul(smoothstep(1, .6, age)), fireC = vec4(hot.mul(fa).mul(3.2), fa.mul(.25)), sparkC = vec4(k.rgb.mul(glow.mul(glow)).mul(k.a).mul(9).mul(soft), 0), wa = glow.mul(k.a).mul(soft).mul(fade), waterC = vec4(lit.add(.12).mul(wa), wa);
      return kind.lessThan(.5).select(smokeC, kind.lessThan(1.5).select(sparkC, kind.lessThan(2.5).select(fireC, waterC)));
    })();
    const mesh = this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); mesh.count = N; mesh.frustumCulled = false; mesh.renderOrder = 5; this.a = [this.sp, this.sv, this.sc, this.sm].map(s => s.value.array);
  }
  // kind: smoke, spark, fire, water. grow is how much bigger it gets; streak stretches it along its path.
  add(kind, x, y, z, vx, vy, vz, size, grow, life, c, a = 1, streak = .05) { if (this.n >= M) return; const i = this.n++ * 4, [p, v, q, m] = this.a; p[i] = x; p[i + 1] = y; p[i + 2] = z; p[i + 3] = life; v[i] = vx; v[i + 1] = vy; v[i + 2] = vz; v[i + 3] = life; q[i] = c.r; q[i + 1] = c.g; q[i + 2] = c.b; q[i + 3] = a; m[i] = size; m[i + 1] = grow; m[i + 2] = streak; m[i + 3] = kind; }
  clear() { this.n = 0; this.gone = true; }
  step(r, dt) { if (this.gone) { this.gone = false; r.compute(this.wipe); } this.dt.value = dt; if (this.n) { this.count.value = this.n; this.headU.value = this.head; for (const s of [this.sp, this.sv, this.sc, this.sm]) s.value.needsUpdate = true; r.compute(this.spawn); this.head = (this.head + this.n) % N; this.n = 0; } if (dt > 0) r.compute(this.tick); }
}
export const RAIN = uniform(.3);
export function rain(depth, look) { // procedural streaks that fall with the storm wind around the camera's focus
  const n = 22000, m = new THREE.NodeMaterial(); m.transparent = true; m.depthWrite = m.depthTest = false; m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; const vz = varyingProperty('float', 'vRZ');
  m.vertexNode = Fn(() => { const i = instanceIndex, B = vec3(110, 60, 110), p0 = vec3(hash(i), hash(i.add(91)), hash(i.add(177))), fall = vec3(7, -46, 3), q = fract(p0.add(fall.mul(U.time).sub(look).div(B))).sub(.5).mul(B).add(look).add(vec3(0, 12, 0)), g = positionGeometry, a = cameraViewMatrix.mul(vec4(q, 1)).toVar(), d = cameraViewMatrix.mul(vec4(normalize(fall), 0)).xyz, s = normalize(vec2(d.y, d.x.negate())); a.xyz.addAssign(d.mul(g.y.mul(1.5)).add(vec3(s.mul(g.x.mul(.03)), 0))); a.xy.mulAssign(1); vz.assign(a.z); return cameraProjectionMatrix.mul(a); })();
  m.fragmentNode = Fn(() => { const scene = perspectiveDepthToViewZ(depth.sample(screenUV).r, cameraNear, cameraFar), a = step(scene, vz).mul(U.storm).mul(RAIN).mul(smoothstep(1, 0, uv().y.sub(.5).abs().mul(2))).mul(smoothstep(-9, -20, vz)); return vec4(U.lit.add(U.flash.mul(2.5)).mul(a).mul(1.4), a.mul(.4)); })();
  const o = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); o.count = n; o.frustumCulled = false; o.renderOrder = 7; return o;
}
