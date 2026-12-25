// The sky is the match clock. Every row is a moment, blended with the next.
import * as THREE from 'three/webgpu'; import { Fn, uniform, uniformArray, vec2, vec3, float, mix, smoothstep, normalize, dot, max, pow, floor, step, sin, fract } from 'three/tsl'; import { noise } from './noise.js';
export const K = h => new THREE.Color(h), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const SKY = [
  { t: 0, top: 0x1558c0, hor: 0x9fd0f2, sun: 0xffe0b4, si: 6.4, el: .62, az: -1.7, hs: 0xa8ccff, hg: 0xa89878, hi: .8, lit: 0xf6fbff, dark: 0x3a78d8, star: 0, exp: .9 },
  { t: 120, top: 0x2a5cb4, hor: 0xffc58a, sun: 0xffb468, si: 6.6, el: .42, az: -1.6, hs: 0x9fb4f4, hg: 0xb08a72, hi: .8, lit: 0xffdcb4, dark: 0x4c6ac8, star: 0, exp: .95 },
  { t: 270, top: 0x27356f, hor: 0xff6a3a, sun: 0xff7434, si: 6.2, el: .2, az: -1.45, hs: 0x8c98f0, hg: 0xb0686a, hi: 1.05, lit: 0xffa070, dark: 0x4c4680, star: .12, exp: 1.05 },
  { t: 350, top: 0x111a45, hor: 0x9a4268, sun: 0xd05a60, si: 1.6, el: .16, az: -1.35, hs: 0x6a7ae0, hg: 0x5a4a78, hi: 1.1, lit: 0x90587c, dark: 0x24264f, star: .6, exp: 1.2 },
  { t: 390, top: 0x060c22, hor: 0x22386a, sun: 0x9dbcff, si: 1.5, el: .55, az: 1.6, hs: 0x5c80e0, hg: 0x26345c, hi: 1.1, lit: 0x5c78b4, dark: 0x0e1530, star: 1, exp: 1.3 },
  { t: 520, top: 0x060c22, hor: 0x22386a, sun: 0x9dbcff, si: 1.5, el: .62, az: 1.9, hs: 0x5c80e0, hg: 0x26345c, hi: 1.1, lit: 0x587298, dark: 0x0d142c, star: 1, exp: 1.3 },
  { t: 560, top: 0x0a1018, hor: 0x2c4450, sun: 0xa0c4d4, si: 1.15, el: .66, az: 2, hs: 0x7ca4ba, hg: 0x2a3a44, hi: 1.15, lit: 0x54707c, dark: 0x0e161e, star: 0, exp: 1.2 },
  { t: 1e9, top: 0x0a1018, hor: 0x2c4450, sun: 0xa0c4d4, si: 1.15, el: .66, az: 2, hs: 0x7ca4ba, hg: 0x2a3a44, hi: 1.15, lit: 0x54707c, dark: 0x0e161e, star: 0, exp: 1.2 }];
const v4 = () => new THREE.Vector4();
export const U = { time: uniform(0), sunDir: uniform(V(0, 1, 0)), top: uniform(K(0)), hor: uniform(K(0)), sunC: uniform(K(0)), lit: uniform(K(0)), dark: uniform(K(0)), star: uniform(0), flash: uniform(0), storm: uniform(0), wet: uniform(0), night: uniform(0), sunI: uniform(1), isl: uniformArray([v4(), v4(), v4(), v4()]), fire: uniformArray([v4(), v4(), v4(), v4(), v4(), v4()]), camPos: uniform(V()) };
export function setSky(t, yaw, flash) {
  let i = 0; while (SKY[i + 1].t <= t) i++; const a = SKY[i], b = SKY[i + 1], k = (t - a.t) / (b.t - a.t), m = (n, o) => o.copy(K(a[n])).lerp(K(b[n]), k), f = n => a[n] + (b[n] - a[n]) * k;
  m('top', U.top.value); m('hor', U.hor.value); m('sun', U.sunC.value); m('lit', U.lit.value); m('dark', U.dark.value); U.star.value = f('star'); U.flash.value = flash; U.sunI.value = f('si'); const el = f('el'), az = yaw + Math.PI + .9 + f('az');
  U.sunDir.value.set(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)); U.night.value = Math.min(1, Math.max(0, (t - 230) / 140)); U.storm.value = Math.min(1, Math.max(0, (t - 520) / 40));
  return { si: f('si'), hi: f('hi'), hs: K(a.hs).lerp(K(b.hs), k), hg: K(a.hg).lerp(K(b.hg), k), exp: f('exp') };
}
const h31 = p => { const q = fract(p.mul(.1031)).toVar(); q.addAssign(dot(q, q.zyx.add(31.32))); return fract(q.x.add(q.y).mul(q.z)); };
export const skyColor = Fn(([d, disc]) => {
  const v = normalize(d).toVar(), y = max(v.y, 0).toVar(), s = max(dot(v, U.sunDir), 0).toVar(), calm = float(1).sub(U.storm.mul(.85));
  const c = mix(U.hor, U.top, pow(smoothstep(0, .5, y), .75)).toVar(); c.addAssign(U.sunC.mul(calm).mul(pow(s, 1400).mul(disc.mul(26)).add(pow(s, 90).mul(.9)).add(pow(s, 9).mul(.4))));
  const q = v.xz.div(y.add(.16)), n = noise(vec3(q.mul(.11).add(U.time.mul(.0012)), .3)), n2 = noise(vec3(q.x.mul(.32), q.y.mul(.9), .7)).b, cl = smoothstep(.5, .78, n.b.mul(.75).add(n2.mul(.32))).mul(smoothstep(.02, .22, y)).toVar();
  c.assign(mix(c, mix(U.hor.mul(1.1), U.sunC.mul(1.5), pow(s, 3).mul(.7)).mul(mix(float(1), float(.35), U.storm)), cl.mul(mix(float(.6), float(.95), U.storm))));
  const st = step(.9972, h31(floor(v.mul(230)))); c.addAssign(st.mul(U.star).mul(smoothstep(.03, .3, y)).mul(cl.oneMinus()).mul(sin(U.time.mul(2).add(v.x.mul(900))).mul(.4).add(1)).mul(1.6));
  return c.add(U.flash.mul(vec3(.6, .72, 1)).mul(cl.mul(2.2).add(.5)));
});
