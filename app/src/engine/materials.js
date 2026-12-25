// Surfaces. One material draws every solid thing: grass floor, soil, rock, wood, brass and glass, from the numbers each vertex carries.
import * as THREE from 'three/webgpu'; import { Fn, uniform, attribute, vec2, vec3, vec4, float, mix, smoothstep, clamp, max, min, pow, abs, dot, normalize, length, sin, positionLocal, positionWorld, positionView, positionViewDirection, normalLocal, normalView, normalWorld, transformNormalToView, modelWorldMatrix, varyingProperty, mrt, uv, perspectiveDepthToViewZ, screenUV, cameraNear, cameraFar, step, cameraPosition } from 'three/tsl'; import { noise } from './noise.js'; import { U } from './sky.js';
const per = (k, d = 0) => uniform(d).onObjectUpdate(({ object }) => object.userData[k] ?? d);
const wind = sway => { const w = modelWorldMatrix.mul(vec4(positionLocal, 1)).xyz, g = noise(vec3(w.xz.mul(.035).sub(vec2(U.time.mul(.045), U.time.mul(.02))), .4)).b.sub(.35), q = sin(U.time.mul(2.6).add(w.x.mul(1.7)).add(w.z.mul(1.1))).mul(.03); return vec3(g.mul(.42).add(q), g.abs().mul(-.05), g.mul(.18).add(q)).mul(sway).mul(U.storm.mul(1.5).add(1)); };
export function landMat() {
  const m = new THREE.MeshStandardNodeMaterial(), fx = attribute('fx', 'vec4'), burn = per('burn'), seed = per('seed'), glow = per('glow', 1), c0 = attribute('color', 'vec3');
  const p = positionLocal.add(seed), n1 = noise(p.mul(.19)), n2 = noise(p.mul(.71)), mat = float(1).sub(fx.z), rough = smoothstep(.65, .9, fx.y).mul(mat);
  m.positionNode = positionLocal.add(wind(fx.w));
  // tiny height differences bend the light, so flat triangles read as stone, soil and bark
  m.normalNode = Fn(() => { const e = .035, h = q => noise(q.mul(.19)).g.mul(.6).add(noise(q.mul(.71)).r.mul(.4)), o = h(p), g = vec3(h(p.add(vec3(e, 0, 0))), h(p.add(vec3(0, e, 0))), h(p.add(vec3(0, 0, e)))).sub(o).div(e), t = g.sub(normalLocal.mul(dot(g, normalLocal))); return transformNormalToView(normalize(normalLocal.sub(t.mul(rough).mul(.13)))); })();
  const up = smoothstep(.35, .9, normalWorld.y), wet = U.wet.mul(mat).mul(up.mul(.75).add(.25)), puddle = smoothstep(.5, .66, n1.b).mul(up).mul(U.wet).mul(rough);
  const varied = c0.mul(mix(float(1), n1.g.mul(.75).add(n2.b.mul(.75)).add(.28), mat)).mul(mix(1, .62, wet));
  const crack = abs(n1.a.sub(.5)).mul(2.2).add(abs(n2.a.sub(.5)).mul(.55)), hot = smoothstep(burn.mul(.17).add(.012), 0, crack).mul(smoothstep(0, .16, burn)), flick = noise(vec3(p.xz.mul(.3), U.time.mul(.22))).b.mul(1.1).add(.45);
  m.colorNode = varied.mul(mix(float(1), float(.07), smoothstep(.35, 1, burn)));
  m.roughnessNode = clamp(fx.y.add(n2.g.sub(.5).mul(.22)).sub(wet.mul(.38)).sub(puddle.mul(.4)), .05, 1); m.metalnessNode = fx.z;
  m.emissiveNode = c0.mul(fx.x).mul(glow).mul(mix(.35, 2.8, U.night)).add(vec3(7, 1.5, .2).mul(hot).mul(flick)).add(vec3(1.6, .22, .02).mul(smoothstep(.45, 1, burn)).mul(flick).mul(n2.r));
  m.mrtNode = mrt({ mr: vec2(max(fx.z.mul(.75), smoothstep(.2, .8, puddle).mul(.55)), clamp(fx.y.sub(wet.mul(.35)), .03, 1)) }); return m;
}
export function grassMat() {
  const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide }), fx = attribute('fx', 'vec4'), burn = per('burn'), c = attribute('color', 'vec3'), left = smoothstep(.75, .1, burn);
  m.positionNode = positionLocal.add(wind(fx.w)).sub(vec3(0, positionLocal.y.mul(fx.w).mul(left.oneMinus()), 0)); m.normalNode = transformNormalToView(normalize(normalLocal)); m.roughnessNode = mix(float(.8), float(.62), U.wet);
  const back = pow(clamp(dot(normalize(positionWorld.sub(cameraPosition)), U.sunDir), 0, 1), 3); m.colorNode = c.mul(mix(float(.05), float(1), left)).mul(mix(1, .75, U.wet)); m.emissiveNode = c.mul(U.sunC).mul(back).mul(fx.w).mul(.55).add(vec3(3, .7, .08).mul(smoothstep(.12, .4, burn)).mul(smoothstep(.75, .4, burn)).mul(fx.w)); m.mrtNode = mrt({ mr: vec2(0, .9) }); return m;
}
export function waterMat() {
  const m = new THREE.MeshStandardNodeMaterial(), w = positionWorld, t = U.time, d = length(uv().sub(.5)).mul(2);
  m.normalNode = Fn(() => { const h = q => noise(vec3(q.mul(.12).add(vec2(t.mul(.012), t.mul(.008))), t.mul(.03))).b.add(noise(vec3(q.mul(.42).sub(vec2(t.mul(.02), 0)), t.mul(.06))).b.mul(.3)).add(noise(vec3(q.mul(1.1), t.mul(.5))).r.mul(U.storm).mul(.3)), e = .05, o = h(w.xz), g = vec2(h(w.xz.add(vec2(e, 0))), h(w.xz.add(vec2(0, e)))).sub(o).div(e); return transformNormalToView(normalize(vec3(g.x.mul(-.13), 1, g.y.mul(-.13)))); })();
  const foam = smoothstep(.88, .99, d.add(noise(vec3(w.xz.mul(.4), t.mul(.04))).b.sub(.5).mul(.16))); m.colorNode = mix(mix(vec3(.01, .06, .075), vec3(.05, .17, .15), smoothstep(.3, .95, d)), vec3(.55, .6, .58), foam.mul(.5)); m.roughnessNode = mix(float(.04), float(.6), foam); m.metalnessNode = float(0);
  const f = pow(clamp(dot(normalView, positionViewDirection), 0, 1).oneMinus(), 4); m.mrtNode = mrt({ mr: vec2(f.mul(.75).add(.22), .03) }); return m;
}
export function crystalMat(c) { // glows from inside, brighter at the rim
  const m = new THREE.MeshStandardNodeMaterial({ roughness: .1, metalness: .15 }), k = uniform(new THREE.Color(c)), power = uniform(1), f = pow(clamp(dot(normalView, positionViewDirection), 0, 1).oneMinus(), 2.2), v = noise(positionLocal.mul(.35).add(vec3(0, U.time.mul(.03), 0))).b; m.colorNode = k.mul(.5); m.emissiveNode = k.mul(power).mul(f.mul(2.2).add(smoothstep(.42, .7, v).mul(1.5)).add(.45)); m.mrtNode = mrt({ mr: vec2(.55, .06) }); m.power = power; return m;
}
export function ropeMat() { // instance colours above 1 glow
  const m = new THREE.MeshStandardNodeMaterial({ roughness: .55, metalness: .25 }), k = varyingProperty('vec3', 'vInstanceColor'), u = uv(), twist = sin(u.x.mul(18.85).add(u.y.mul(14))).mul(.5).add(.5); m.colorNode = mix(float(.45), float(1.1), twist).mul(vec3(1)); m.emissiveNode = max(k.sub(.95), 0).mul(1.5).add(k.mul(mix(.16, .5, U.night))); m.mrtNode = mrt({ mr: vec2(0, .5) }); return m;
}
export const hidden = (depth, m, bias = .25) => { const z = perspectiveDepthToViewZ(depth.sample(screenUV).r, cameraNear, cameraFar); m.opacityNode = float(m.opacity).mul(smoothstep(-bias, 0, positionView.z.sub(z))); m.depthTest = false; return m; };
export { per };
