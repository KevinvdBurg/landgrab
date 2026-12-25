// Draws the match. Reads the rules' state and never changes it.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { C, DIRS, hexPos, key } from './sim.js';
import { COL, landGeo, towerGeo, cannonGeo, unitGeo, plinthGeo, ringGeo, hexGeo } from './geo.js';
import { sfx } from './sfx.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), K = h => new THREE.Color(h), rand = (a = 1) => (Math.random() - .5) * 2 * a;
const NOISE = `
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n3(p);p=p*2.03+7.1;a*=.5;}return s;}`;
// The sky is the match clock: each row is a moment, blended with the next.
const SKY = [
  { t: 0, top: 0x2f74c4, hor: 0xffcf94, sun: 0xffc87c, si: 10, el: .56, az: -1.7, hs: 0x9cc0f0, hg: 0x7a5a48, hi: .95, lit: 0xffe9c8, dark: 0x5f80b8, star: 0 },
  { t: 120, top: 0x44609f, hor: 0xffab62, sun: 0xff9a45, si: 11, el: .4, az: -1.55, hs: 0x8f9ce0, hg: 0x7a4c44, hi: .9, lit: 0xffc48c, dark: 0x5a62a0, star: 0 },
  { t: 270, top: 0x2e3a78, hor: 0xff7048, sun: 0xff6430, si: 11, el: .27, az: -1.4, hs: 0x8284cc, hg: 0x78465a, hi: .95, lit: 0xff9a78, dark: 0x54497e, star: .15 },
  { t: 350, top: 0x141d4a, hor: 0x9a4a6e, sun: 0xd05a60, si: 3, el: .24, az: -1.3, hs: 0x6674c4, hg: 0x3e3558, hi: 1.05, lit: 0x9c6a90, dark: 0x2c2c58, star: .6 },
  { t: 390, top: 0x0a1230, hor: 0x2b4276, sun: 0x9dbcff, si: 1.9, el: .62, az: 1.6, hs: 0x5a78c8, hg: 0x26304e, hi: 1.05, lit: 0x6480bc, dark: 0x151d3e, star: 1 },
  { t: 520, top: 0x0a1230, hor: 0x2b4276, sun: 0x9dbcff, si: 1.9, el: .7, az: 1.9, hs: 0x5a78c8, hg: 0x26304e, hi: 1.05, lit: 0x5f7ab2, dark: 0x141b3a, star: 1 },
  { t: 560, top: 0x10161f, hor: 0x3e5560, sun: 0xa9c8d2, si: 1.5, el: .75, az: 2, hs: 0x7296a4, hg: 0x2c3a40, hi: 1.05, lit: 0x6e8c96, dark: 0x161f28, star: 0 },
  { t: 9999, top: 0x10161f, hor: 0x3e5560, sun: 0xa9c8d2, si: 1.5, el: .75, az: 2, hs: 0x7296a4, hg: 0x2c3a40, hi: 1.05, lit: 0x6e8c96, dark: 0x161f28, star: 0 }];

export class View {
  constructor(canvas) {
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = .95;
    this.scene = new THREE.Scene(); this.scene.fog = new THREE.FogExp2(0xffffff, .0026); this.cam = new THREE.PerspectiveCamera(38, 1, 1, 900);
    this.look = V(0, 0, 0); this.dist = 78; this.want = { x: 0, z: 0, dist: 78 }; this.yaw = Math.PI * .75; this.shake = 0; this.shakeOn = true; this.menu = true; this.clock = 0; this.flash = 0;
    this.night = { value: 0 }; this.land = this.mat({ value: 0 });
    this.sun = new THREE.DirectionalLight(0xffffff, 3); this.sun.castShadow = true; this.sun.shadow.mapSize.set(4096, 4096); const sc = this.sun.shadow.camera; sc.left = sc.bottom = -52; sc.right = sc.top = 52; sc.near = 10; sc.far = 260; this.sun.shadow.bias = -.0004; this.sun.shadow.normalBias = .06; this.sun.shadow.radius = 3;
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1); this.scene.add(this.sun, this.sun.target, this.hemi);
    this.fires = [...Array(5)].map(() => { const l = new THREE.PointLight(0xff7a26, 0, 34, 1.6); l.life = 0; this.scene.add(l); return l; });
    this.u = { time: { value: 0 }, sunDir: { value: V(0, 1, 0) }, top: { value: K(0) }, hor: { value: K(0) }, sunC: { value: K(0) }, lit: { value: K(0) }, dark: { value: K(0) }, star: { value: 0 }, flash: { value: 0 }, isl: { value: [...Array(4)].map(() => V()) }, fire: { value: this.fires.map(() => V(0, 0, 0)) }, storm: { value: 0 }, uNight: this.night };
    this.sky(); this.clouds(); this.pools();
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }); this.comp = new EffectComposer(r, rt); this.comp.addPass(new RenderPass(this.scene, this.cam));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .42, .7, .92); this.comp.addPass(this.bloom); this.comp.addPass(new OutputPass());
    this.grade = new ShaderPass({ uniforms: { tDiffuse: { value: null }, time: { value: 0 }, hurt: { value: 0 } }, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: `uniform sampler2D tDiffuse;uniform float time,hurt;varying vec2 v;void main(){vec3 c=texture2D(tDiffuse,v).rgb;float l=dot(c,vec3(.3,.59,.11));c=mix(vec3(l),c,1.1);c+=(vec3(.02,.0,-.02)*smoothstep(.4,1.,l)+vec3(-.012,.0,.02)*(1.-smoothstep(0.,.5,l)));vec2 d=v-.5;float q=dot(d,d);c*=1.-q*.62;c=mix(c,vec3(.8,.08,.03),hurt*smoothstep(.12,.5,q)*.55);c+=(fract(sin(dot(v+fract(time),vec2(12.9,78.2)))*43758.5)-.5)*.022;gl_FragColor=vec4(c,1.);}` });
    this.comp.addPass(this.grade); this.ratio = Math.min(devicePixelRatio, 1.5); this.size(); this.reset();
  }
  size() { const w = innerWidth, h = innerHeight; this.r.setPixelRatio(this.ratio); this.r.setSize(w, h, false); this.comp.setPixelRatio(this.ratio); this.comp.setSize(w, h); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
  mat(burn) {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: .9, metalness: 0 });
    m.onBeforeCompile = s => {
      s.uniforms.uNight = this.night; s.uniforms.uBurn = burn; s.uniforms.uTime = this.u.time;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float glow;varying float vGlow;varying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow=glow;vP=position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGlow;varying vec3 vP;uniform float uNight,uBurn,uTime;' + NOISE)
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb*=mix(1.,.16,smoothstep(.35,1.,uBurn));')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance+=vColor.rgb*vGlow*mix(.18,2.6,uNight);
        if(uBurn>.001){float q=abs(n3(vP*1.3+3.)-.5)+.35*abs(n3(vP*3.1)-.5);float w=.02+.2*uBurn;float c=smoothstep(w,0.,q);float f=.75+.25*n3(vec3(vP.xz*2.,uTime*5.));totalEmissiveRadiance+=vec3(5.,1.35,.22)*c*f*smoothstep(0.,.25,uBurn)+vec3(1.4,.22,.03)*smoothstep(.5,1.,uBurn)*f;}`);
    };
    m.customProgramCacheKey = () => 'land'; return m;
  }
  sky() {
    const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.u, vertexShader: 'varying vec3 d;void main(){d=normalize(position);vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position=p.xyww;}', fragmentShader: `varying vec3 d;uniform vec3 sunDir,top,hor,sunC;uniform float star,time,flash;${NOISE}
      void main(){vec3 v=normalize(d);float y=max(v.y,0.);vec3 c=mix(hor,top,pow(smoothstep(0.,.62,y),.62));float s=max(dot(v,sunDir),0.);c+=sunC*(pow(s,900.)*14.+pow(s,60.)*.55+pow(s,7.)*.28);
      vec2 q=v.xz/(y+.12);float cl=smoothstep(.5,.82,fbm(vec3(q*1.3+time*.004,1.)));c=mix(c,mix(hor*1.08,sunC,pow(s,3.)*.7),cl*.55*smoothstep(.02,.2,y));
      vec3 g=floor(v*210.);float st=step(.9972,h31(g))*(.5+.5*sin(time*2.+h31(g+9.)*40.));c+=st*star*smoothstep(.05,.3,y)*(1.-cl)*1.5;c+=flash*vec3(.5,.6,.8);gl_FragColor=vec4(c,1.);}` });
    const s = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 20), m); s.frustumCulled = false; s.renderOrder = -10; this.scene.add(s);
  }
  clouds() {
    const make = (y, dens, op, sc, sp, order) => {
      const m = new THREE.ShaderMaterial({ transparent: op < 1, depthWrite: op >= 1, uniforms: { ...this.u, dens: { value: dens }, op: { value: op }, sc: { value: sc }, sp: { value: sp } }, vertexShader: 'varying vec3 w;void main(){vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}', fragmentShader: `varying vec3 w;uniform vec3 sunDir,hor,sunC,lit,dark;uniform float time,dens,op,sc,sp,flash;uniform vec3 isl[4];uniform vec3 fire[5];uniform float uNight;${NOISE}
        float den(vec2 p){vec3 q=vec3(p*sc,time*.018);float a=fbm(q*.7+vec3(time*sp,0.,0.));return fbm(q+vec3(a*1.7,a*1.1,0.)+vec3(time*sp,0.,0.));}
        void main(){vec2 p=w.xz;float d=den(p);vec2 s=normalize(sunDir.xz+.001);float d2=den(p+s*3.2);float sh=clamp(.5+(d-d2)*3.4,0.,1.);float body=smoothstep(.34,.66,d);
        vec3 c=mix(dark,lit,clamp(body*.62+sh*.5-.12,0.,1.));c+=sunC*pow(clamp((d-d2)*3.,0.,1.),1.6)*.65*body;
        for(int i=0;i<4;i++){vec2 o=isl[i].xy-s*(16.*.9);float e=length(p-o)/max(isl[i].z,.1);c*=1.-.42*smoothstep(1.35,.45,e)*step(.2,isl[i].z);}
        for(int i=0;i<5;i++){float e=length(p-fire[i].xy);c+=vec3(1.5,.46,.1)*min(fire[i].z,1.6)*uNight*exp(-e*e/190.)*(.35+body);}
        c+=flash*vec3(.55,.68,.9)*(.4+body);float r=length(p);c=mix(c,hor,smoothstep(70.,330.,r));float a=op<1.?op*smoothstep(dens,dens+.26,d)*(1.-smoothstep(60.,150.,r)):1.;gl_FragColor=vec4(c,a);}` });
      const g = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400).rotateX(-Math.PI / 2), m); g.position.y = y; g.renderOrder = order; this.scene.add(g);
    };
    make(-19, 0, 1, .03, .012, -5); make(-13.5, .5, .62, .042, .02, -4); make(-9.5, .58, .42, .06, .034, -3);
  }
  pools() {
    const S = this.scene, dyn = m => { m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; S.add(m); return m; };
    this.SEG = 20; this.MAXR = 60; this.ropeMesh = dyn(new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 5, 1, true).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff }), this.SEG * this.MAXR)); this.ropeMesh.setColorAt(0, K(0xffffff)); this.ropeMesh.castShadow = true;
    this.heads = dyn(new THREE.InstancedMesh(new THREE.ConeGeometry(.28, 1, 5).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xdfe6ec, metalness: .5, roughness: .35 }), 40));
    this.NR = 700; this.rocks = dyn(new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.3, 0), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true }), this.NR)); this.rocks.castShadow = true; this.rock = [...Array(this.NR)].map((_, i) => { this.rocks.setColorAt(i, K(0x7a5a42)); return { life: 0 }; }); this.ri = 0;
    this.balls = dyn(new THREE.InstancedMesh(new THREE.SphereGeometry(.3, 8, 6), new THREE.MeshBasicMaterial({ color: K(0xffa04a).multiplyScalar(2.2) }), 30));
    const pts = (n, add) => { const g = new THREE.BufferGeometry(), o = { n, i: 0, p: new Float32Array(n * 3), v: new Float32Array(n * 3), c: new Float32Array(n * 4), s: new Float32Array(n), life: new Float32Array(n), max: new Float32Array(n), s0: new Float32Array(n), a0: new Float32Array(n), add }; g.setAttribute('position', new THREE.BufferAttribute(o.p, 3)); g.setAttribute('c', new THREE.BufferAttribute(o.c, 4)); g.setAttribute('s', new THREE.BufferAttribute(o.s, 1)); o.u = { h: { value: 900 } };
      o.m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: o.u, vertexShader: 'attribute vec4 c;attribute float s;varying vec4 k;uniform float h;void main(){k=c;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=min(s*h/-p.z,220.);}', fragmentShader: 'varying vec4 k;void main(){float d=length(gl_PointCoord-.5)*2.;float a=smoothstep(1.,.0,d);gl_FragColor=vec4(k.rgb,k.a*a*a);}' })); o.m.frustumCulled = false; o.m.renderOrder = 5; S.add(o.m); return o; };
    this.dust = pts(1600, false); this.ember = pts(1600, true);
    this.ghost = dyn(new THREE.InstancedMesh(hexGeo(), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .2, depthWrite: false }), 80)); this.ghostRing = dyn(new THREE.InstancedMesh(ringGeo(.8, .88), new THREE.MeshBasicMaterial({ color: K(0xfff2cf).multiplyScalar(1.3), transparent: true, opacity: .8, depthWrite: false }), 80));
    this.ghostHot = new THREE.Mesh(hexGeo(), new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: .55, depthWrite: false })); this.hover = new THREE.Mesh(ringGeo(.84, 1.02), new THREE.MeshBasicMaterial({ color: K(0xffffff).multiplyScalar(1.8), transparent: true, opacity: .95, depthTest: false })); this.hover.renderOrder = 6; S.add(this.ghostHot, this.hover);
    this.rim = COL.map(c => new THREE.MeshBasicMaterial({ color: K(c).multiplyScalar(1.15), transparent: true, opacity: .75, depthWrite: false })); this.rimG = ringGeo(.915, .985); this.coreMat = COL.map(c => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.5, roughness: .15, metalness: .1, flatShading: true }));
    this.gB = COL.map((_, p) => ({ tower: towerGeo(p), cannon: cannonGeo(p) })); this.gU = COL.map((_, p) => ({ cutter: unitGeo('cutter', p), crew: unitGeo('crew', p) }));
    this.bars = dyn(new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true, toneMapped: false }), 160)); this.bars.setColorAt(0, K(0)); this.bars.renderOrder = 8;
    this.range = new THREE.Mesh(new THREE.RingGeometry(C.CANNON_RANGE - .35, C.CANNON_RANGE, 120).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: K(0xffd27a).multiplyScalar(1.4), transparent: true, opacity: .8, depthTest: false })); this.range.renderOrder = 6; S.add(this.range);
    this.mark = dyn(new THREE.InstancedMesh(hexGeo(), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .55, depthWrite: false }), 90)); this.mark.setColorAt(0, K(0xffffff)); this.mark.renderOrder = 4; // coloured hexes: danger, building spots, cannon targets
    this.rootG = ringGeo(.84, .985);
    this.m4 = new THREE.Matrix4(); this.hid = new THREE.Matrix4().makeScale(0, 0, 0);
  }
  reset() {
    for (const v of this.cv?.values() || []) this.drop(v); for (const v of this.uv?.values() || []) this.scene.remove(v.m); for (const v of this.dying || []) this.drop(v); for (const c of this.cores || []) this.scene.remove(c.g);
    this.cv = new Map(); this.uv = new Map(); this.dying = []; this.strands = []; this.hurt = 0; this.tilt = [0, 1, 2, 3].map(() => ({ x: 0, z: 0 }));
    this.cores = COL.map((_, p) => { const g = new THREE.Group(), base = new THREE.Mesh(landGeo(p, 900 + p, true), this.land), pl = new THREE.Mesh(plinthGeo(p), this.land), cr = new THREE.Mesh(new THREE.OctahedronGeometry(.85, 0), this.coreMat[p]); cr.scale.y = 1.7; cr.position.y = 2.5; for (const m of [base, pl]) { m.castShadow = m.receiveShadow = true; } const l = new THREE.PointLight(COL[p], 6, 13, 1.7); l.position.y = 2.6; const sh = [...Array(5)].map(() => { const m = new THREE.Mesh(new THREE.OctahedronGeometry(.3, 0), this.coreMat[p]); m.visible = false; g.add(m); return m; }), beam = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.5, 60, 20, 1, true), new THREE.MeshBasicMaterial({ color: K(COL[p]).multiplyScalar(1.6), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); beam.position.y = 30; g.add(base, pl, cr, l, beam); this.scene.add(g); return { g, cr, l, sh, beam, glow: 0, size: 1, fall: 0 }; });
  }
  drop(v) { this.scene.remove(v.g); v.m.geometry.dispose(); if (v.own) v.own.m.dispose(); }
  // Where a spot on an island is in the world, including its bob and tilt.
  ground(i, dx, dz) { const t = this.tilt[i]; return Math.sin(this.clock * .5 + i * 1.7) * .22 + dx * t.x + dz * t.z; }
  heightAt(s, x, z) { for (const i of s.islands) if (s.players[i.id].alive && Math.hypot(x - i.x, z - i.z) < i.ext) return this.ground(i.id, x - i.x, z - i.z); return null; }
  puff(sys, x, y, z, vx, vy, vz, size, life, col, a) { const i = sys.i = (sys.i + 1) % sys.n; sys.p.set([x, y, z], i * 3); sys.v.set([vx, vy, vz], i * 3); sys.c.set([col.r, col.g, col.b, a], i * 4); sys.s0[i] = size; sys.life[i] = sys.max[i] = life; sys.a0[i] = a; }
  stone(x, y, z, vx, vy, vz, size, life, col) { const i = this.ri = (this.ri + 1) % this.NR; Object.assign(this.rock[i], { x, y, z, vx, vy, vz, size, life, a: Math.random() * 6, w: rand(6) }); this.rocks.setColorAt(i, col); this.rocks.instanceColor.needsUpdate = true; }
  burst(x, y, z, n, pow, col, dx = 0, dz = 0) {
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, s = Math.random() * pow; this.stone(x + Math.cos(a) * 1.6, y - Math.random() * 2, z + Math.sin(a) * 1.6, Math.cos(a) * s + dx, 1 + Math.random() * pow * .9, Math.sin(a) * s + dz, .25 + Math.random() * .9, 2.8, col.clone().multiplyScalar(.7 + Math.random() * .5)); }
    for (let i = 0; i < n * .7; i++) { const a = Math.random() * 6.28, s = Math.random() * pow * .5; this.puff(this.dust, x + Math.cos(a) * 1.6, y - Math.random() * 3, z + Math.sin(a) * 1.6, Math.cos(a) * s + dx * .4, rand(1.2), Math.sin(a) * s + dz * .4, 2.6 + Math.random() * 3.4, 1.6 + Math.random() * 1.8, col.clone().lerp(this.u.hor.value, .45), .34); }
  }
  fire(x, y, z, i, life) { const l = this.fires.reduce((a, b) => a.life < b.life ? a : b); l.position.set(x, y, z); l.life = l.max = life; l.pow = i; }
  vol(x, z) { return Math.max(.12, 1 - Math.hypot(x - this.look.x, z - this.look.z) / 75) * Math.min(1, 60 / this.dist); }
  handle(s, e) {
    const soil = K(0x7a5a42), { x, z } = e, y = this.heightAt(s, x, z) ?? 0; const v = this.vol(x, z); if (!['build', 'land', 'die', 'spawn', 'level', 'upgrade', 'earn', 'fall', 'held'].includes(e.type) || e.p === 0) sfx.play(e.type === 'storm' || e.type === 'crumble' || e.type === 'wreck' ? 'boom' : e.type === 'shed' ? 'tear' : e.type, v * (e.type === 'shed' || e.type === 'crumble' ? .5 : 1));
    if (e.type === 'tear' || e.type === 'shed') {
      const c = e.type === 'tear', l = Math.hypot(x - (e.cx ?? 0), z - (e.cz ?? 0)) || 1, dx = c ? (x - e.cx) / l : 0, dz = c ? (z - e.cz) / l : 0; this.burst(x - dx * 1.7, y, z - dz * 1.7, c ? 54 : 16, 5, soil, dx * 1.5, dz * 1.5); if (!c) return;
      this.fire(x - dx * 2, y - .5, z - dz * 2, 260, .9); for (let i = 0; i < 26; i++) this.puff(this.ember, x - dx * 2 + rand(1.6), y - Math.random() * 2, z - dz * 2 + rand(1.6), rand(3) + dx * 2, 1 + Math.random() * 4, rand(3) + dz * 2, .5, 1.2, K(0xffb060), .9); this.puff(this.ember, x - dx * 1.9, y - .6, z - dz * 1.9, 0, 0, 0, 9, .5, K(0xffb668), .8);
      for (let i = 0; i < 9; i++) { const o = rand(1.6), h = -.3 - Math.random() * 1.6; this.strands.push({ chunk: e.chunk, a: V(x - dx * 2.2 - dz * o, y + h, z - dz * 2.2 + dx * o), off: V(-dx * 1.7 - dz * o, h, -dz * 1.7 + dx * o), max: 2.2 + Math.random() * 3.6, t: 0 }); }
      this.shake = Math.max(this.shake, .75 * v);
    } else if (e.type === 'hook') { this.burst(x, y, z, 10, 3, soil); this.shake = Math.max(this.shake, .12 * v); }
    else if (e.type === 'keep') { this.burst(x, y - .4, z, 20, 2.4, soil); this.shake = Math.max(this.shake, .22 * v); }
    else if (e.type === 'boom') { this.burst(x, y + .3, z, 16, 5, soil); this.fire(x, y + 1.2, z, 110, .5); this.puff(this.ember, x, y + .8, z, 0, 0, 0, 7, .3, K(0xffa04a), .9); this.shake = Math.max(this.shake, .3 * v); }
    else if (e.type === 'blast') { this.flash = .35; this.burst(x, y + .4, z, 70, 9, soil); this.fire(x, y + 2, z, 700, 1.4); this.puff(this.ember, x, y + 1, z, 0, 0, 0, 24, .7, K(0xff8a35), 1); for (let i = 0; i < 90; i++) this.puff(this.ember, x, y + 1, z, rand(11), Math.random() * 10, rand(11), .8, 1 + Math.random(), K(0xffa04a), 1); this.shake = Math.max(this.shake, .9 * v); }
    else if (e.type === 'held') { this.shake = Math.max(this.shake, .3 * v); for (let i = 0; i < 40; i++) { const a = i / 40 * 6.283; this.puff(this.ember, x + Math.cos(a) * 1.8, y + .6, z + Math.sin(a) * 1.8, Math.cos(a) * 6, 1.5, Math.sin(a) * 6, .7, .9, K(COL[e.p]).lerp(K(0xffffff), .35), 1); } }
    else if (e.type === 'shot') { this.fire(x, y + 1.6, z, 90, .25); for (let i = 0; i < 8; i++) this.puff(this.dust, x, y + 1.3, z, rand(1.5), .6 + Math.random(), rand(1.5), 1.6, 1.2, K(0xcfc6bb), .4); }
    else if (e.type === 'level') { const c = this.cores[e.p]; c.glow = 1; this.fire(x, 3, z, e.p ? 120 : 320, 1.4); for (let i = 0; i < (e.p ? 20 : 70); i++) { const a = Math.random() * 6.28; this.puff(this.ember, x + Math.cos(a) * 1.6, 1, z + Math.sin(a) * 1.6, Math.cos(a) * 2, 4 + Math.random() * 9, Math.sin(a) * 2, .5, 1.4 + Math.random(), K(COL[e.p]).lerp(K(0xffffff), .3), 1); } }
    else if (e.type === 'upgrade') { const c = this.cores[e.p]; c.glow = Math.max(c.glow, .7); for (let i = 0; i < 40; i++) { const a = i / 40 * 6.283; this.puff(this.ember, x + Math.cos(a) * 2, 1, z + Math.sin(a) * 2, Math.cos(a) * 9, .6, Math.sin(a) * 9, .7, 1, K(COL[e.p]).lerp(K(0xffffff), .4), 1); } }
    else if (e.type === 'earn') { const o = s.islands[e.p]; for (let i = 0; i < 7; i++) this.puff(this.ember, x, y + 1 + i * .12, z, (o.x - x) * 1.15 + rand(.4), 1.2, (o.z - z) * 1.15 + rand(.4), .55, 1.1, K(0xffc860), 1); }
    else if (e.type === 'wreck') { this.burst(x, y + .8, z, 22, 4, K(0x9a8f80)); this.fire(x, y + 1, z, 120, .6); }
    else if (e.type === 'build') this.burst(x, y, z, 7, 1.5, K(0xb9ab95)); else if (e.type === 'die') this.burst(x, y + .4, z, 5, 2, K(COL[e.p]));
    else if (e.type === 'snap') for (let i = 0; i < 16; i++) this.puff(this.ember, x, 1.6, z, rand(5), rand(4), rand(5), .4, .6, K(0xffe0a0), 1);
    else if (e.type === 'storm') { this.flash = 1; this.bolt = { x, z, t: .28 }; this.burst(x, y, z, 26, 6, soil); this.shake = Math.max(this.shake, .4 * v); sfx.play('thunder', .5 * v); }
    else if (e.type === 'crumble') this.burst(x, y, z, 20, 2.5, soil);
    else if (e.type === 'coredeath') { this.flash = .8; this.shake = 1.3; this.cores[e.p].fall = .01; this.fire(x, 3, z, 900, 2.2); this.puff(this.ember, x, 2.5, z, 0, 0, 0, 34, 1.1, K(COL[e.p]), 1); for (let i = 0; i < 120; i++) this.puff(this.ember, x, 2.5, z, rand(13), rand(9) + 3, rand(13), .7, 1 + Math.random() * 1.8, K(COL[e.p]), 1); this.burst(x, 1, z, 60, 9, K(0xb0a898)); }
    if (['burn', 'storm', 'crumble'].includes(e.type)) { const w = this.cv.get(e.chunk); if (w) { this.cv.delete(e.chunk); this.setB(w, null); w.rim.visible = false; Object.assign(w, { die: e.type, dt: 0, vy: 0, wx: rand(.7), wz: rand(.7) }); this.dying.push(w); if (e.type === 'burn') { this.own(w); this.fire(x, 2.5, z, 330, 3.4); } } }
  }
  own(v) { if (!v.own) { const b = { value: 0 }; v.own = { b, m: this.mat(b) }; v.m.material = v.own.m; } }
  setB(v, b, p) { const k = b ? b.type + p : ''; if (v.bk === k) return; v.bk = k; if (v.bm) v.g.remove(v.bm); v.bm = null; if (b) { v.bm = new THREE.Mesh(this.gB[p][b.type], this.land); v.bm.castShadow = v.bm.receiveShadow = true; v.bm.position.y = .1; v.bs = 0; v.g.add(v.bm); } }
  env(s) {
    const t = s.t; let i = 0; while (SKY[i + 1].t <= t) i++; const a = SKY[i], b = SKY[i + 1], k = (t - a.t) / (b.t - a.t), m = (n, o) => o.copy(K(a[n])).lerp(K(b[n]), k), f = n => a[n] + (b[n] - a[n]) * k, u = this.u;
    m('top', u.top.value); m('hor', u.hor.value); m('sun', u.sunC.value); m('lit', u.lit.value); m('dark', u.dark.value); u.star.value = f('star'); const el = f('el'), az = this.yaw + Math.PI + .9 + f('az');
    u.sunDir.value.set(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)); const fl = this.flash;
    this.sun.position.copy(u.sunDir.value).multiplyScalar(120); this.sun.color.copy(u.sunC.value); this.sun.intensity = f('si') + fl * 5; m('hs', this.hemi.color); m('hg', this.hemi.groundColor); this.hemi.intensity = f('hi') * 1.25 + fl * 1.5; this.scene.fog.color.copy(u.hor.value);
    this.night.value = Math.min(1, Math.max(0, (t - 230) / 140)); u.flash.value = fl; u.storm.value = Math.min(1, Math.max(0, (t - C.STORM + 20) / 30)); sfx.weather(u.storm.value);
    s.islands.forEach((o, j) => u.isl.value[j].set(o.x, o.z, s.players[j].alive ? o.ext : 0)); this.fires.forEach((l, j) => u.fire.value[j].set(l.position.x, l.position.z, l.intensity / 330));
  }
  update(s, dt, ui) {
    this.clock += dt; this.u.time.value = this.clock; const H = this.hid, M = this.m4, q = new THREE.Quaternion(), v3 = V(), sc = V();
    for (const e of s.events) this.handle(s, e); s.events.length = 0;
    if (s.t > C.STORM && Math.random() < dt * .22) { this.flash = .5 + Math.random() * .4; sfx.play('thunder', .35); } this.flash *= Math.exp(-dt * 7);
    for (const l of this.fires) { l.life = Math.max(0, l.life - dt); const k = l.life / (l.max || 1); l.intensity = l.life > 0 ? l.pow * Math.sqrt(k) * (l.max > 2 ? .85 + .15 * Math.sin(this.clock * 23) : 1) : 0; }
    this.env(s);
    // islands lean towards whoever is pulling on them
    for (const i of s.islands) { let tx = 0, tz = 0; for (const r of s.ropes) if (r.st === 'hook') { const c = s.chunks.get(r.target); if (c?.isl === i.id && r.p !== i.id) { const a = s.pos(s.chunks.get(r.from)), d = Math.hypot(a.x - i.x, a.z - i.z); tx -= (a.x - i.x) / d * .028; tz -= (a.z - i.z) / d * .028; } } const t = this.tilt[i.id]; t.x += (tx - t.x) * dt * 1.5; t.z += (tz - t.z) * dt * 1.5; }
    for (const c of this.cores) { const p = this.cores.indexOf(c), i = s.islands[p]; if (!s.players[p].alive && !c.fall) c.fall = .01; if (c.fall) { c.fall += dt; c.g.position.y -= c.fall * 9 * dt; c.g.rotation.z += dt * .25; c.g.visible = c.g.position.y > -60; c.l.intensity = 0; c.cr.visible = false; continue; } const t = this.tilt[p]; c.g.position.set(i.x, this.ground(p, 0, 0), i.z); c.g.rotation.set(t.z, 0, -t.x); c.cr.rotation.y += dt * .7; const lv = s.players[p].level; if (s.has(p, 'furnace') && Math.random() < dt * 26) this.puff(this.ember, i.x + rand(.9), 1.4, i.z + rand(.9), rand(.4), 2.5 + Math.random() * 2.5, rand(.4), .5, .9, K(0xff8a35), 1); c.size += (1 + Math.min(7, lv - 1) * .15 + .22 * s.has(p, 'heart') - c.size) * Math.min(1, dt * 3); c.glow = Math.max(0, c.glow - dt * .6); c.beam.material.opacity = c.glow * .55; c.sh.forEach((m, j) => { m.visible = j < lv - 1; const a = this.clock * .9 + j * 6.283 / Math.max(1, lv - 1); m.position.set(Math.cos(a) * 1.75, 2.6 + Math.sin(this.clock * 1.3 + j) * .25, Math.sin(a) * 1.75); m.rotation.y = a * 2; }); const hit = s.t - (i.hit ?? -9) < .25; c.cr.position.y = 2.5 + Math.sin(this.clock * 1.4 + p) * .12; c.cr.scale.set(1, 1.7, 1).multiplyScalar((hit ? 1.18 : 1) * c.size); c.l.intensity = 6 + lv * 1.5 + this.night.value * 22 + (hit ? 60 : 0); this.coreMat[p].emissiveIntensity = (1.1 + this.night.value * .9) * (hit ? 3 : 1) * (i.hp < i.max * .3 || (p === 0 && s.exposed(0)) ? .9 + .8 * Math.sin(this.clock * 9) : 1); }
    // land
    const starving = s.players[0].alive && !s.over && s.hunger(0) < 15 ? s.outer(0)?.id : 0; const pulled = new Map(); for (const r of s.ropes) if (r.st === 'hook' && s.chunks.get(r.target)?.isl !== r.p) pulled.set(r.target, r);
    for (const c of s.chunks.values()) {
      let v = this.cv.get(c.id);
      if (!v) { const m = new THREE.Mesh(landGeo(c.origin, c.id, false, c.kind), this.land), g = new THREE.Group(), rim = new THREE.Mesh(this.rimG, this.rim[0]); rim.position.y = .1; m.castShadow = m.receiveShadow = true; m.userData.chunk = c.id; g.add(m, rim); this.scene.add(g); v = { g, m, rim, bk: '', off: V(), ry: 0, state: '', born: c.isl < 0 && s.t > .1 ? 0 : 1, id: c.id }; this.cv.set(c.id, v); }
      const p = s.pos(c), st = c.isl >= 0 ? 'a' + c.isl + c.q + ',' + c.r : c.state, r = pulled.get(c.id); let y, rx = 0, rz = 0, spin = 0, X = p.x, Z = p.z;
      if (c.isl >= 0) { const i = s.islands[c.isl], t = this.tilt[c.isl]; y = this.ground(c.isl, X - i.x, Z - i.z); rx = t.z; rz = -t.x; if (c.id === starving) { X += rand(.09); Z += rand(.09); if (Math.random() < dt * 14) this.stone(X + rand(1.8), y - 1, Z + rand(1.8), rand(1), 0, rand(1), .2 + Math.random() * .35, 2, K(0x6a4a35)); } if (r) { const k = (100 - c.hp) / 100, d = Math.hypot(X - i.x, Z - i.z) || 1; X += (X - i.x) / d * k * .75 + rand(.05) * k; Z += (Z - i.z) / d * k * .75 + rand(.05) * k; y += k * .3 + rand(.05) * k; rz += rand(.012) * k; } }
      else if (c.state === 'docked') y = .55 + Math.sin(this.clock * 1.6 + c.id) * .18; else { y = (r ? 1.3 : -1.6) + Math.sin(this.clock * .6 + c.id) * .5; spin = r ? .25 : .1; rx = Math.sin(this.clock * .5 + c.id) * .1; rz = Math.cos(this.clock * .4 + c.id) * .1; }
      if (v.state !== st) { if (v.state) v.off.set(v.g.position.x - X, v.g.position.y - y, v.g.position.z - Z); v.state = st; }
      v.off.multiplyScalar(Math.exp(-dt * (c.isl >= 0 ? 7 : 2.5))); v.ry = spin ? v.ry + spin * dt : v.ry + (Math.round(v.ry / 1.0472) * 1.0472 - v.ry) * Math.min(1, dt * 6);
      v.g.position.set(X + v.off.x, y + v.off.y, Z + v.off.z); v.g.rotation.set(rx, v.ry, rz); v.born = Math.min(1, v.born + dt * .8); v.g.scale.setScalar(v.born);
      const h = c.isl >= 0 ? c.isl : c.state === 'docked' ? c.dockP : -1; v.rim.visible = h >= 0; if (h >= 0) { v.rim.material = this.rim[h]; v.rim.geometry = s.has(h, 'roots') ? this.rootG : this.rimG; } if (c.isl >= 0 && c.origin >= 0 && c.origin !== c.isl && s.has(c.isl, 'farms') && Math.random() < dt * 1.6) this.puff(this.ember, X + rand(1.6), y + .7, Z + rand(1.6), 0, 1.5, 0, .45, 1.2, K(0xffc860), 1);
      const str = Math.max(c.isl >= 0 && c.hp < 99 ? (100 - c.hp) / 100 * .3 : 0, c.id === starving ? .2 + .1 * Math.sin(this.clock * 7) : 0); if (str) this.own(v); if (v.own) v.own.b.value += (str - v.own.b.value) * Math.min(1, dt * 8);
      if (r && c.isl >= 0 && Math.random() < dt * (8 + (100 - c.hp) * .3)) { const a = Math.random() * 6.28; this.stone(X + Math.cos(a) * 2, y - 1, Z + Math.sin(a) * 2, rand(1), 0, rand(1), .2 + Math.random() * .4, 2, K(0x6a4a35)); this.puff(this.dust, X + Math.cos(a) * 2, y - 1, Z + Math.sin(a) * 2, rand(.6), -.5, rand(.6), 2, 1.4, K(0xa58a70), .28); }
      this.setB(v, c.b, c.isl); if (v.bm) { v.bs = Math.min(1, v.bs + dt * 4); v.bm.scale.setScalar((1.25 + (c.b.type === 'tower' ? .22 * s.has(c.isl, 'winch') : .35 * s.has(c.isl, 'shells'))) * (1 - Math.pow(1 - v.bs, 3))); let a = null; if (c.b.type === 'cannon') a = c.b.ang; else { const o = s.ropes.find(o => o.from === c.id); if (o) a = Math.atan2(o.x - p.x, o.z - p.z); } if (a !== null) { let d = a - v.ry - v.bm.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); v.bm.rotation.y += d * Math.min(1, dt * 6); } }
    }
    for (const [id, v] of this.cv) if (!s.chunks.has(id)) { this.cv.delete(id); Object.assign(v, { die: 'crumble', dt: 0, vy: 0, wx: 0, wz: 0 }); this.dying.push(v); }
    for (const v of this.dying) {
      v.dt += dt; const g = v.g, P = g.position; if (v.die === 'burn') { v.own.b.value = Math.min(1, v.dt * .75); P.y += dt * .5 * Math.max(0, 1 - v.dt); if (v.dt < 3.2) for (let k = 0; k < 3; k++) if (Math.random() < dt * 55) this.puff(this.ember, P.x + rand(1.8), P.y + rand(.6), P.z + rand(1.8), rand(1), 2 + Math.random() * 4, rand(1), .35 + Math.random() * .4, 1.3 + Math.random(), K(0xff8a35), 1); if (Math.random() < dt * 16) this.puff(this.dust, P.x + rand(1), P.y + 1, P.z + rand(1), rand(.5), 2.4, rand(.5), 3.5, 2.4, K(0x4a3a35), .26); if (v.dt > 1.9 && !v.br) { v.br = 1; this.burst(P.x, P.y, P.z, 30, 5, K(0x5a2a18)); } if (v.dt > 1.9) { g.scale.setScalar(Math.max(.01, 1 - (v.dt - 1.9) * .7)); v.vy -= 5 * dt; } }
      else v.vy -= 9 * dt;
      P.y += v.vy * dt; g.rotation.x += v.wx * dt; g.rotation.z += v.wz * dt; if (P.y < -17 && !v.sp) { v.sp = 1; for (let k = 0; k < 9; k++) this.puff(this.dust, P.x + rand(3), -15, P.z + rand(3), rand(2.5), 1 + Math.random() * 2, rand(2.5), 7, 2.6, this.u.lit.value, .4); } v.end = P.y < -34 || g.scale.x < .02;
    }
    this.dying = this.dying.filter(v => { if (v.end) this.drop(v); return !v.end; });
    // units
    const seen = new Set(); for (const u of s.units) { seen.add(u.id); let v = this.uv.get(u.id); if (!v) { const m = new THREE.Mesh(this.gU[u.p][u.type], this.land); m.castShadow = true; this.scene.add(m); v = { m, x: u.x, z: u.z, y: 0, a: 0 }; if (u.type === 'crew') { v.w = new THREE.Mesh(this.gU[u.p].cutter, this.land); v.w.position.y = 1.7; v.w.scale.setScalar(.75); v.w.visible = false; m.add(v.w); } this.uv.set(u.id, v); } const dx = u.x - v.x, dz = u.z - v.z; if (Math.hypot(dx, dz) > .004) { const a = Math.atan2(dx, dz); v.a += Math.atan2(Math.sin(a - v.a), Math.cos(a - v.a)) * Math.min(1, dt * 9); } v.x = u.x; v.z = u.z; let y = this.heightAt(s, u.x, u.z) ?? .4, mv = Math.hypot(dx, dz) > .004; if (u.type === 'cutter') y = 4.2 + Math.sin(this.clock * 2 + u.id) * .3 - (u.st === 'cut' ? Math.min(2, u.work * 2) : 0); else if (u.st === 'glide') y = 3.6; else if (u.st === 'cross' && u.s > 0) y = this.ropeY(s, s.ropes.find(r => r.id === u.rope), u.back ? 1 - u.s : u.s) + .05; v.y += (y - v.y) * Math.min(1, dt * 8); v.m.position.set(u.x, v.y + (u.type !== 'cutter' && mv && u.st !== 'glide' ? Math.abs(Math.sin(this.clock * 11 + u.id)) * .16 : .1), u.z); if (v.w) v.w.visible = u.st === 'glide'; const act = u.act; v.sw = act ? (v.sw || 0) + dt * (act === 'fight' ? 13 : 9) : 0; if (act && Math.sin(v.sw) > .6 && !v.hitS) { v.hitS = 1; const hx = u.x + Math.sin(v.a) * .9, hz = u.z + Math.cos(v.a) * .9; for (let k = 0; k < 5; k++) act === 'fight' ? this.puff(this.ember, hx, v.y + .9, hz, rand(3), rand(2) + 1, rand(3), .32, .35, K(0xfff0c0), 1) : this.stone(hx, v.y + .3, hz, rand(2.5), 2 + Math.random() * 2, rand(2.5), .22 + Math.random() * .25, 1.1, K(0x8a6242)); } else if (Math.sin(v.sw) < 0) v.hitS = 0; if (act === 'hack') v.a += Math.sin(this.clock + u.id) * dt * .5;
      v.m.rotation.order = 'YXZ'; v.m.rotation.set(act ? Math.sin(v.sw) * .55 : 0, v.a, u.type === 'cutter' ? Math.sin(this.clock * 2 + u.id) * .15 : 0); v.m.scale.setScalar(u.type === 'cutter' ? 1.2 + .45 * s.has(u.p, 'blades') : 1.75 + .45 * s.has(u.p, 'crew')); if (u.st === 'cut' && u.work > 0 && Math.random() < dt * 40) this.puff(this.ember, u.x, v.y - .4, u.z, rand(4), rand(3), rand(4), .35, .4, K(0xfff0b0), 1); }
    for (const [id, v] of this.uv) if (!seen.has(id)) { this.scene.remove(v.m); this.uv.delete(id); }
    // ropes and snapping roots
    let n = 0, h = 0; const kc = K(0); const line = (A, B, sag, w, col, dash) => { if (n >= this.MAXR * this.SEG - this.SEG) return; let px = A.x, py = A.y, pz = A.z; for (let i = 1; i <= this.SEG; i++) { const t = i / this.SEG, x = A.x + (B.x - A.x) * t, y = A.y + (B.y - A.y) * t - sag * 4 * t * (1 - t), z = A.z + (B.z - A.z) * t; v3.set((px + x) / 2, (py + y) / 2, (pz + z) / 2); const d = V(x - px, y - py, z - pz), l = d.length() || .01; q.setFromUnitVectors(V(0, 0, 1), d.divideScalar(l)); if (dash && (i + (this.clock * 5 | 0)) % 2) { px = x; py = y; pz = z; continue; } this.ropeMesh.setMatrixAt(n, M.compose(v3, q, sc.set(w, w, l * (dash ? .7 : 1.04)))); this.ropeMesh.setColorAt(n++, col); px = x; py = y; pz = z; } };
    for (const r of s.ropes) { const e = this.ends(s, r); if (!e) continue; const k = r.st === 'hook' ? r.strain : 0, hot = ui.rope === r.id; kc.set(COL[r.p]).lerp(K(0xffffff), .25).multiplyScalar(.8 + (hot ? 1 : 0)); const st = s.has(r.p, 'steel'); if (st) kc.lerp(K(0xdfeaf5).multiplyScalar(1.5), .65); if (k > .3) kc.lerp(K(0xff7a20).multiplyScalar(2.6), Math.min(1, (k - .3) * 1.5) * (.8 + .2 * Math.sin(this.clock * 30))); e.B.y += rand(.05) * k; line(e.A, e.B, e.sag, (hot ? .17 : .1) * (st ? 1.8 : 1), kc); if (h < 40) { q.setFromUnitVectors(V(0, 0, 1), V().subVectors(e.B, e.A).normalize()); this.heads.setMatrixAt(h++, M.compose(e.B, q, sc.set(1, 1, 1))); } if (r.st === 'hook' && k > .45 && Math.random() < dt * 1.6) sfx.play('creak', k * this.vol(r.x, r.z)); }
    // your cannons always show what they are aiming at
    for (const c of s.held(0)) if (c.b?.type === 'cannon' && c.b.tgt && s.players[0].alive) { const t = s.chunks.get(c.b.tgt.chunk); if (!t) continue; const a = s.pos(c), b = s.pos(t), hot = ui.gun === c.id || ui.hover === c.id; line(V(a.x, 2.4, a.z), V(b.x, .6, b.z), -5, hot ? .17 : .12, K(hot ? 0xffe2a0 : 0xffb84d).multiplyScalar(hot ? 2.4 : 1.3), true); }
    const gun = s.chunks.get(ui.gun || (ui.place === 'cannon' && ui.ok ? ui.hover : 0) || (s.chunks.get(ui.hover)?.isl === 0 && s.chunks.get(ui.hover)?.b?.type === 'cannon' ? ui.hover : 0)); this.range.visible = !!gun; if (gun) { const a = s.pos(gun); this.range.position.set(a.x, .5, a.z); }
    let nb = 0; const bar = (x, y, z, w, k, c) => { if (nb > 156) return; const R = V(1, 0, 0).applyQuaternion(this.cam.quaternion); this.bars.setMatrixAt(nb, M.compose(v3.set(x, y, z), this.cam.quaternion, sc.set(w + .12, .34, 1))); this.bars.setColorAt(nb++, K(0x120e16)); this.bars.setMatrixAt(nb, M.compose(v3.set(x, y, z).addScaledVector(R, -w * (1 - k) / 2), this.cam.quaternion, sc.set(Math.max(.01, w * k), .2, 1))); this.bars.setColorAt(nb++, c); };
    for (const u of s.units) { const v = this.uv.get(u.id), m = s.maxHp(u); if (v && u.hp < m - .5) bar(u.x, v.y + (u.type === 'cutter' ? 1 : 2.7), u.z, 1.7, Math.max(0, u.hp / m), K(COL[u.p])); }
    this.bars.count = nb; this.bars.instanceMatrix.needsUpdate = true; this.bars.instanceColor.needsUpdate = true;
    this.strands = this.strands.filter(o => { o.t += dt; const v = this.cv.get(o.chunk); if (!v || o.t > 2.5) return false; const B = v.g.position.clone().add(o.off), l = B.distanceTo(o.a); if (l > o.max) { this.puff(this.dust, B.x, B.y, B.z, rand(1), rand(1), rand(1), .8, .6, K(0x9a7a5a), .5); return false; } line(o.a, B, .35 * (1 - l / o.max), .055, K(0x6b4526)); return true; });
    if (this.bolt) { this.bolt.t -= dt; let A = V(this.bolt.x + rand(6), 60, this.bolt.z - 8); for (let i = 1; i <= 6; i++) { const k = i / 6, B = V(this.bolt.x + rand(4) * (1 - k), 60 * (1 - k), this.bolt.z - 8 * (1 - k)); line(A, B, 0, .16, K(0xbfe0ff).multiplyScalar(6)); A = B; } if (this.bolt.t <= 0) this.bolt = null; }
    this.ropeMesh.count = n; this.ropeMesh.instanceMatrix.needsUpdate = true; if (this.ropeMesh.instanceColor) this.ropeMesh.instanceColor.needsUpdate = true; this.heads.count = h; this.heads.instanceMatrix.needsUpdate = true;
    s.shots.slice(0, 30).forEach((o, i) => { const k = o.t / o.dur; M.makeScale(1, 1, 1).scale(sc.setScalar(o.blast ? 3.2 : 1 + .8 * s.has(o.p, 'shells'))).setPosition(o.x0 + (o.x - o.x0) * k, 1.6 + Math.sin(k * Math.PI) * (o.blast ? 15 : 6) * Math.min(1, o.dur), o.z0 + (o.z - o.z0) * k); this.balls.setMatrixAt(i, M); }); this.balls.count = Math.min(30, s.shots.length); this.balls.instanceMatrix.needsUpdate = true;
    this.rock.forEach((o, i) => { if (o.life > 0) { o.life -= dt; o.vy -= 11 * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; o.a += o.w * dt; q.setFromAxisAngle(sc.set(.6, .7, .4).normalize(), o.a); this.rocks.setMatrixAt(i, M.compose(v3.set(o.x, o.y, o.z), q, sc.setScalar(o.size * Math.min(1, o.life * 2)))); o.off = 0; } else if (!o.off) { this.rocks.setMatrixAt(i, H); o.off = 1; } }); this.rocks.instanceMatrix.needsUpdate = true;
    for (const y of [this.dust, this.ember]) { for (let i = 0; i < y.n; i++) { if (y.life[i] <= 0) { y.s[i] = 0; continue; } y.life[i] -= dt; const k = Math.max(0, y.life[i] / y.max[i]), d = Math.exp(-dt * (y.add ? 1.1 : 1.6)); for (let j = 0; j < 3; j++) { y.v[i * 3 + j] *= d; y.p[i * 3 + j] += y.v[i * 3 + j] * dt; } y.s[i] = y.add ? y.s0[i] * (.4 + .6 * k) : y.s0[i] * (1.5 - .8 * k); y.c[i * 4 + 3] = y.a0[i] * k * (y.add ? 1 : Math.min(1, (1 - k) * 6)); } const a = y.m.geometry.attributes; a.position.needsUpdate = a.c.needsUpdate = a.s.needsUpdate = true; y.u.h.value = this.r.domElement.height / (2 * Math.tan(this.cam.fov * Math.PI / 360)); }
    // where a caught piece can go, and what the mouse is on
    const isl = s.islands[0]; let g = 0; this.ghostHot.visible = false; for (const o of ui.slots) { if (g >= 80) break; const p = hexPos(o.q, o.r); v3.set(isl.x + p.x, this.ground(0, p.x, p.z) + .05 + Math.sin(this.clock * 3) * .04, isl.z + p.z); M.makeTranslation(v3); this.ghost.setMatrixAt(g, M); this.ghostRing.setMatrixAt(g++, M); if (ui.slot && ui.slot.q === o.q && ui.slot.r === o.r) { this.ghostHot.visible = true; this.ghostHot.position.copy(v3).y += .06; } } this.ghost.count = this.ghostRing.count = g; this.ghost.instanceMatrix.needsUpdate = this.ghostRing.instanceMatrix.needsUpdate = true;
    let mk = 0; const beat = .5 + .5 * Math.sin(this.clock * 8), mark = (x, y, z, col, k) => { if (mk >= 90) return; this.mark.setMatrixAt(mk, M.makeTranslation(x, y, z)); this.mark.setColorAt(mk++, K(col).multiplyScalar(k)); }, on = (c, col, k) => { const v = this.cv.get(c.id); if (v) mark(v.g.position.x, v.g.position.y + .16, v.g.position.z, col, k); };
    if (s.players[0].alive && !s.over) {
      if (ui.place) for (const c of s.held(0)) if (!c.b && !c.kind) on(c, 0xbfe6ff, .75 + .3 * beat);
      const G = ui.gun && s.chunks.get(ui.gun); if (G) for (const o of s.sight(0, G)) on(s.chunks.get(o.chunk), 0xffc24d, .8 + .5 * beat);
      for (const r of pulled.values()) { const c = s.chunks.get(r.target); if (r.p && c?.isl === 0) on(c, 0xff2a12, .5 + 1.3 * beat); }
      for (const [a, b] of DIRS) if (!isl.grid.has(key(a, b))) { const p = hexPos(a, b); mark(isl.x + p.x, this.ground(0, p.x, p.z) - .1, isl.z + p.z, 0xff2a12, .4 + 1.2 * beat); }
    } this.mark.count = mk; this.mark.instanceMatrix.needsUpdate = this.mark.instanceColor.needsUpdate = true;
    const hv = ui.hover && this.cv.get(ui.hover); this.hover.visible = !!hv; if (hv) { this.hover.position.copy(hv.g.position).y += .3; this.hover.rotation.y = hv.v?.ry || hv.g.rotation.y; this.hover.material.color.set(ui.ok ? 0xffffff : 0x8a8f98).multiplyScalar(ui.ok ? 1.8 : 1); }
    this.camera(ui.raw ?? dt); this.grade.uniforms.time.value = this.clock % 10; this.hurt = Math.max(0, this.hurt - dt * .8); this.grade.uniforms.hurt.value = this.hurt; this.comp.render(dt);
  }
  ends(s, r) { const f = s.chunks.get(r.from), t = s.chunks.get(r.target); if (!f) return null; const a = s.pos(f), v = t && this.cv.get(t.id); const A = V(a.x, (f.isl >= 0 ? this.ground(f.isl, a.x - s.islands[f.isl].x, a.z - s.islands[f.isl].z) : 0) + 2.75, a.z), B = r.st === 'hook' && v ? v.g.position.clone().add(V(0, .35, 0)) : V(r.x, 1.4, r.z); return { A, B, sag: r.st === 'hook' ? Math.max(.1, 1.7 - r.strain * 2.2) : .5 }; }
  ropeY(s, r, t) { const e = r && this.ends(s, r); return e ? e.A.y + (e.B.y - e.A.y) * t - e.sag * 4 * t * (1 - t) : 1; }
  ropePoint(s, r, t) { const e = this.ends(s, r); return e && V(e.A.x + (e.B.x - e.A.x) * t, e.A.y + (e.B.y - e.A.y) * t - e.sag * 4 * t * (1 - t), e.A.z + (e.B.z - e.A.z) * t); }
  camera(dt) {
    const k = 1 - Math.exp(-dt * 6), w = this.want; if (this.menu) { this.my = (this.my ?? this.yaw) + dt * .045; const a = this.my, d = 74; this.cam.position.set(Math.cos(a) * d, 15, Math.sin(a) * d); this.cam.lookAt(0, 3, 0); this.look.set(0, 0, 0); this.dist = 78; return; }
    this.look.x += (w.x - this.look.x) * k; this.look.z += (w.z - this.look.z) * k; this.dist += (w.dist - this.dist) * k; const p = .5 + (this.dist - 18) / 90 * .42, d = this.dist, c = Math.cos(p) * d; const pos = V(this.look.x + Math.cos(this.yaw) * c, Math.sin(p) * d, this.look.z + Math.sin(this.yaw) * c);
    if (this.fly === undefined) this.fly = 0; this.fly = Math.min(1, this.fly + dt * .55); const e = 1 - Math.pow(1 - this.fly, 3); if (e < 1 && this.from) pos.lerpVectors(this.from, pos.clone(), e); this.cam.position.copy(pos); if (this.shakeOn) { const s = this.shake * this.shake * 1.1; this.cam.position.x += rand(s); this.cam.position.y += rand(s); this.cam.position.z += rand(s); } this.shake = Math.max(0, this.shake - dt * 1.3); this.cam.lookAt(this.look.x, 0, this.look.z);
  }
  begin(isl) { this.menu = false; this.from = this.cam.position.clone(); this.fly = 0; this.want = { x: isl.x * .56, z: isl.z * .56, dist: 80 }; }
  project(p) { const v = p.clone().project(this.cam); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight, ok: v.z < 1 }; }
  ray(mx, my) { this.rc ??= new THREE.Raycaster(); this.rc.setFromCamera(new THREE.Vector2(mx / innerWidth * 2 - 1, 1 - my / innerHeight * 2), this.cam); return this.rc; }
  pick(mx, my) { const o = this.ray(mx, my).intersectObjects([...this.cv.values()].map(v => v.m), false)[0]; return o ? o.object.userData.chunk : 0; }
  floor(mx, my) { const r = this.ray(mx, my).ray, t = -r.origin.y / r.direction.y; return { x: r.origin.x + r.direction.x * t, z: r.origin.z + r.direction.z * t }; }
}
