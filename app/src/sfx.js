// All sound and music is made in the browser. Nothing plays until the first click.
import { Music } from './music.js';
let ac, out, noise, wind, last = {}, song, band;
export const sfx = {
  muted: false, vol: .8, tune: .5,
  start() {
    if (ac) return; ac = new AudioContext(); out = ac.createGain(); out.gain.value = this.muted ? 0 : this.vol * .62; const cmp = ac.createDynamicsCompressor(); out.connect(cmp).connect(ac.destination);
    noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; s.loop = true; f.type = 'lowpass'; f.frequency.value = 320; g.gain.value = .07; s.connect(f).connect(g).connect(out); s.start(); wind = { f, g };
    song = ac.createGain(); song.gain.value = this.muted ? 0 : this.tune * .5; song.connect(cmp); band = new Music(ac, song);
  },
  volume(v, m) { this.vol = v; this.tune = m; this.mute(this.muted); },
  // heat: how tense the match is right now, 0 to 1. Called every frame.
  music(heat, dt, paused) { if (!band || ac.state !== 'running' || this.muted || !this.tune) return; band.muffle(!!paused); if (!paused || band.heat > .01) band.run(paused ? band.heat : heat, dt); },
  get heat() { return band?.heat ?? 0; },
  mute(v) { this.muted = v; if (ac) { out.gain.setTargetAtTime(v ? 0 : this.vol * .62, ac.currentTime, .05); song.gain.setTargetAtTime(v ? 0 : this.tune * .5, ac.currentTime, .05); } },
  weather(k) { if (wind) { wind.g.gain.setTargetAtTime(.07 + k * .16, ac.currentTime, 1); wind.f.frequency.setTargetAtTime(320 + k * 500, ac.currentTime, 1); } },
  hiss(vol, dur, f0, f1, type = 'lowpass', at = 0) { if (!ac) return; const t = ac.currentTime + at, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; s.loop = true; f.type = type; f.Q.value = 1.2; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); s.connect(f).connect(g).connect(out); s.start(t, Math.random()); s.stop(t + dur); },
  tone(vol, dur, f0, f1, type = 'sine', at = 0) { if (!ac) return; const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + .008); g.gain.exponentialRampToValueAtTime(.001, t + dur); o.connect(g).connect(out); o.start(t); o.stop(t + dur); },
  play(n, v = 1) {
    if (!ac || v < .04) return; const t = ac.currentTime; if (t - (last[n] || -9) < .06) return; last[n] = t;
    ({
      tap: () => { this.tone(.12, .05, 620, 480, 'triangle'); this.hiss(.08, .03, 3000, 1500, 'bandpass'); },
      fire: () => { this.hiss(.35 * v, .25, 3000, 500, 'bandpass'); this.tone(.3 * v, .18, 190, 70, 'triangle'); },
      hook: () => { this.tone(.4 * v, .12, 900, 240, 'square'); this.hiss(.5 * v, .2, 1800, 200); },
      creak: () => { this.tone(.05 * v, .3, 90 + 160 * v, 120 + 260 * v, 'sawtooth'); },
      tear: () => { this.hiss(1 * v, .12, 6000, 900, 'highpass'); this.hiss(1.1 * v, 1.6, 900, 60, 'lowpass', .04); this.tone(.9 * v, 1.3, 78, 26, 'sine', .04); for (let i = 0; i < 6; i++) this.hiss(.25 * v, .1, 2600, 500, 'bandpass', .25 + i * .13 + Math.random() * .1); },
      dock: () => { this.tone(.2 * v, .3, 392, 392); this.tone(.2 * v, .4, 587, 587, 'sine', .1); },
      keep: () => { this.hiss(.7 * v, .35, 500, 70); this.tone(.6 * v, .35, 110, 55); this.tone(.15 * v, .5, 523, 523, 'sine', .08); },
      burn: () => { this.hiss(.7 * v, 1.8, 300, 1800, 'bandpass'); this.tone(.3 * v, .7, 110, 440, 'triangle'); this.tone(.18 * v, .6, 660, 880, 'sine', .15); },
      level: () => { [392, 494, 587, 784].forEach((f, i) => this.tone(.22 * v, .7, f, f, 'triangle', i * .1)); this.tone(.4 * v, 1, 98, 98, 'sine'); }, upgrade: () => { this.tone(.2 * v, .3, 587, 587, 'triangle'); this.tone(.2 * v, .5, 880, 880, 'triangle', .09); }, earn: () => this.tone(.09 * v, .25, 1046, 1318, 'sine'),
      build: () => { this.tone(.25 * v, .09, 500, 380, 'square'); this.tone(.25 * v, .14, 700, 560, 'square', .1); },
      open: () => { for (let i = 0; i < 3; i++) this.tone(.2, .1, 988, 988, 'square', i * .13); }, hungry: () => { this.tone(.35, .7, 98, 62, 'sawtooth'); this.tone(.25, .6, 147, 82, 'sawtooth', .25); }, ready: () => { this.tone(.12, .3, 784, 784); this.tone(.12, .4, 1175, 1175, 'sine', .1); },
      snap: () => { this.tone(.4 * v, .22, 1400, 160, 'sawtooth'); this.hiss(.4 * v, .15, 5000, 900, 'bandpass'); },
      shot: () => { this.hiss(.6 * v, .3, 1200, 90); this.tone(.5 * v, .22, 130, 42); },
      boom: () => { this.hiss(.7 * v, .6, 800, 60); this.tone(.55 * v, .5, 80, 30); },
      held: () => { this.tone(.5 * v, .3, 130, 65); [523, 784].forEach((f, i) => this.tone(.22 * v, .4, f, f, 'triangle', .05 + i * .09)); }, blast: () => { this.hiss(1.2 * v, 1.8, 1400, 50); this.tone(1 * v, 1.3, 95, 24); },
      coredeath: () => { this.hiss(1.2 * v, 3, 1500, 40); this.tone(1 * v, 2.6, 110, 22); this.tone(.3 * v, 2, 880, 110, 'triangle'); },
      thunder: () => { this.hiss(.8 * v, 2.4, 400, 40); this.tone(.4 * v, 1.6, 55, 28); }, no: () => this.tone(.15, .12, 190, 140, 'square'), alarm: () => { this.tone(.2, .12, 620, 620, 'triangle'); this.tone(.2, .16, 466, 466, 'triangle', .14); },
    })[n]?.();
  },
};
