// A deep sea of volumetric cloud under the islands. It takes light from the sun, burning land and lightning, takes the islands' shadows, and opens up where debris falls in.
import * as THREE from 'three/webgpu'; import { Fn, Loop, If, Break, uniform, vec2, vec3, vec4, float, int, mix, smoothstep, clamp, dot, max, min, exp, pow, length, texture, interleavedGradientNoise, screenCoordinate, fract, normalize } from 'three/tsl'; import { noise } from './noise.js'; import { U } from './sky.js';
export const Y1 = -8, Y0 = -30, SPAN = 180, H = 128;
export class Holes { // a height map the falling debris presses into; it heals slowly
  constructor() { this.a = new Float32Array(H * H); this.d = new Uint8Array(H * H * 4); this.t = new THREE.DataTexture(this.d, H, H, THREE.RGBAFormat); this.t.minFilter = this.t.magFilter = THREE.LinearFilter; this.t.needsUpdate = true; this.live = 0; }
  hit(x, z, r, k) { const s = H / SPAN, cx = (x / SPAN + .5) * H, cy = (z / SPAN + .5) * H, R = r * s * 2; for (let j = Math.max(0, cy - R | 0); j < Math.min(H, cy + R); j++) for (let i = Math.max(0, cx - R | 0); i < Math.min(H, cx + R); i++) { const d = Math.hypot(i - cx, j - cy) / (r * s), v = d < 1 ? (1 - d * d) * k : d < 2 ? -k * .3 * Math.sin((d - 1) * Math.PI) : 0, q = i + j * H; this.a[q] = Math.max(-.35, Math.min(1, this.a[q] + v)); } this.live = 14; }
  step(dt) { if (this.live <= 0) return; this.live -= dt; const k = Math.exp(-dt * .3), a = this.a, d = this.d; for (let i = 0; i < a.length; i++) { a[i] *= k; d[i * 4] = 90 + a[i] * 165; } this.t.needsUpdate = true; }
}
export function cloudNode(depthDist, rayDir, holes, steps, frame) { // gives colour in rgb and how much of the scene shows through in a
  const holeT = texture(holes.t), wind = vec3(U.time.mul(.0016), 0, U.time.mul(.0009));
  const density = Fn(([p, fine]) => {
    const h = p.y.sub(Y0).div(Y1 - Y0), q = p.mul(.0125).add(wind), n = noise(q), big = noise(q.mul(.31).add(.37)).b, hole = holeT.sample(p.xz.div(SPAN).add(.5)).level(0).r.sub(90 / 255).mul(255 / 165);
    const top = n.r.mul(.62).add(big.mul(.95)).sub(.08).add(U.storm.mul(.08)).sub(hole.mul(.85)), d = top.sub(h).toVar(); d.subAssign(noise(p.mul(.058).add(wind.mul(5))).g.oneMinus().mul(fine).mul(.3).mul(smoothstep(.45, 0, d)));
    return smoothstep(0, .22, d).mul(h.oneMinus().mul(.7).add(.5));
  });
  return Fn(() => {
    const ro = U.camPos, rd = rayDir.toVar(), out = vec4(0, 0, 0, 1).toVar();
    If(rd.y.lessThan(-.012), () => {
      const t0 = float(Y1).sub(ro.y).div(rd.y).toVar(), t1 = min(float(Y0).sub(ro.y).div(rd.y), min(depthDist, t0.add(120))).toVar();
      If(t1.greaterThan(t0), () => {
        const dt = t1.sub(t0).div(steps).toVar(), j = fract(interleavedGradientNoise(screenCoordinate.xy).add(frame.mul(.61803))), t = t0.add(dt.mul(j)).toVar(), T = float(1).toVar(), col = vec3(0).toVar(), mu = dot(rd, U.sunDir);
        const phase = mix(pow(mu.mul(.5).add(.5), 5).mul(1.9).add(.42), float(.8), U.storm).toVar();
        Loop(steps, () => {
          const p = ro.add(rd.mul(t)).toVar(), d = density(p, float(1)).toVar();
          If(d.greaterThan(.01), () => {
            const L = U.sunDir, tau = density(p.add(L.mul(1.6)), float(1)).mul(1.8).add(density(p.add(L.mul(5)), float(0)).mul(4.2)).toVar(), h = clamp(p.y.sub(Y0).div(Y1 - Y0), 0, 1);
            const sh = float(1).toVar(); Loop({ start: int(0), end: int(4), type: 'int', condition: '<', name: 'i' }, ({ i }) => { const o = U.isl.element(i), s = p.xz.add(L.xz.div(max(L.y, .15)).mul(p.y.negate())).sub(o.xy); sh.mulAssign(float(1).sub(smoothstep(1.12, .55, length(s).div(max(o.z, .1))).mul(.72).mul(o.w))); });
            const sun = U.sunC.mul(exp(tau.negate().mul(.62)).mul(.82).add(exp(tau.negate().mul(.16)).mul(.2))).mul(phase).mul(sh).mul(U.sunI.mul(.29)), amb = mix(U.dark.mul(.42), U.lit.mul(.62), h.mul(h).mul(smoothstep(0, 1.2, tau).mul(-.45).add(1))), c = sun.add(amb).toVar();
            Loop({ start: int(0), end: int(6), type: 'int', condition: '<', name: 'k' }, ({ k }) => { const f = U.fire.element(k), e = p.sub(f.xyz); c.addAssign(vec3(1, .36, .09).mul(f.w).mul(exp(dot(e, e).mul(-.0052)))); });
            c.addAssign(U.flash.mul(vec3(.55, .68, 1)).mul(h.mul(1.4).add(.2)));
            const a = exp(d.mul(dt).mul(-.42)); col.addAssign(c.mul(T).mul(a.oneMinus())); T.mulAssign(a);
          });
          If(T.lessThan(.02), () => { Break(); }); t.addAssign(dt);
        });
        const open = smoothstep(t1.sub(.5), t1.add(.5), depthDist); col.addAssign(U.dark.mul(.4).mul(T).mul(open)); T.mulAssign(open.oneMinus());
        const far = smoothstep(60, 300, t0), sg = max(dot(rd, U.sunDir), 0), haze = U.hor.add(U.sunC.mul(pow(sg, 9)).mul(.4).mul(U.storm.mul(-.85).add(1))); col.assign(mix(col, haze.mul(T.oneMinus()), far.mul(.85))); const gone = smoothstep(180, 620, t0); out.assign(vec4(col.mul(gone.oneMinus()), mix(T, float(1), gone)));
      });
    });
    return out;
  })();
}
