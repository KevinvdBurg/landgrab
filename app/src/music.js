// Music that climbs with the match. One number, heat (0 calm, 1 frantic), sets the speed, the harmony and which instruments play.
// It is written one sixteenth note at a time, a moment ahead, so it answers to what happens within a beat or two.
const hz = n => 36.71 * 2 ** (n / 12); // half steps above a low D
// four stages, brighter to darker; each chord is root, third, fifth, colour
const STAGE = [
  [[0, 4, 7, 14], [-3, 0, 4, 11], [5, 9, 12, 16], [7, 11, 14, 21]],
  [[-3, 0, 4, 7], [5, 9, 12, 16], [0, 4, 7, 14], [7, 11, 14, 17]],
  [[0, 3, 7, 10], [-4, 0, 3, 7], [3, 7, 10, 14], [-2, 2, 5, 12]],
  [[0, 3, 7, 12], [1, 5, 8, 13], [-4, 0, 3, 8], [-5, -1, 2, 5]]];
const KICK = [0, 0b1, 0b100000001, 0b1000100010001, 0b1001100110011001], SNARE = 0b1000000010000, ARP = [0, 2, 1, 3, 2, 0, 3, 1];
export const tempo = h => 74 + 82 * h;
export class Music {
  constructor(ac, out) {
    this.ac = ac; this.heat = 0; this.step = 0; this.next = ac.currentTime + .3; this.tone = ac.createBiquadFilter(); this.tone.type = 'lowpass'; this.tone.frequency.value = 16000; this.tone.connect(out); this.far = false;
    const n = this.noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  env(at, len, vol, attack = .005) { const g = this.ac.createGain(); g.gain.setValueAtTime(.0001, at); g.gain.exponentialRampToValueAtTime(Math.max(.0002, vol), at + attack); g.gain.exponentialRampToValueAtTime(.0001, at + len); return g; }
  note(at, n, len, vol, type, cut, attack, detune = 0) { const o = this.ac.createOscillator(), g = this.env(at, len, vol, attack); o.type = type; o.frequency.value = hz(n); o.detune.value = detune; if (cut) { const f = this.ac.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 3; f.frequency.setValueAtTime(cut, at); f.frequency.exponentialRampToValueAtTime(Math.max(90, cut * .3), at + len); o.connect(f).connect(g); } else o.connect(g); g.connect(this.tone); o.start(at); o.stop(at + len + .02); }
  drum(at, vol) { const o = this.ac.createOscillator(), g = this.env(at, .3, vol, .003); o.frequency.setValueAtTime(150, at); o.frequency.exponentialRampToValueAtTime(43, at + .13); o.connect(g).connect(this.tone); o.start(at); o.stop(at + .32); }
  hit(at, len, vol, freq, type) { const s = this.ac.createBufferSource(), f = this.ac.createBiquadFilter(), g = this.env(at, len, vol, .002); s.buffer = this.noise; f.type = type; f.frequency.value = freq; s.connect(f).connect(g).connect(this.tone); s.start(at, Math.random() * .5); s.stop(at + len + .02); }
  // behind the pause menu the music goes dull instead of stopping
  muffle(v) { if (v !== this.far) { this.far = v; this.tone.frequency.setTargetAtTime(v ? 380 : 16000, this.ac.currentTime, .12); } }
  run(want, dt) { // rises in seconds, cools slowly
    this.heat += (want - this.heat) * (1 - Math.exp(-dt / (want > this.heat ? 2.5 : 9))); const now = this.ac.currentTime; if (this.next < now - .5) this.next = now + .05; while (this.next < now + .2) { this.play(this.next, this.heat); this.next += 15 / tempo(this.heat); this.step++; }
  }
  play(t, h) {
    const i = this.step % 16, bar = Math.floor(this.step / 16), b = 60 / tempo(h); if (i === 0) this.stage = h < .22 ? 0 : h < .45 ? 1 : h < .72 ? 2 : 3; const S = this.stage ?? 0, up = h > .9 ? 2 : 0, C = STAGE[S][bar % 4].map(n => n + up), on = (from, to = from + .1) => Math.max(0, Math.min(1, (h - from) / (to - from)));
    if (i === 0) for (const [k, n] of C.entries()) for (const d of [-7, 7]) this.note(t, n + 24, b * 4.6, .05 + .012 * h, k ? 'triangle' : 'sawtooth', 500 + 2600 * h, b * (1.4 - h), d); // chords
    if (h < .4 && (i * 7 + bar * 5) % 16 < 5 && i % 2 === 0) this.note(t, C[ARP[(i + bar) % 8]] + 48, 1.3, .07, 'sine'); // music box
    if (h > .14) { const every = h < .32 ? 8 : h < .6 ? 4 : 2; if (i % every === 0) this.note(t, C[0] + (every === 2 && i % 4 === 2 ? 24 : 12), b * every / 4 * .95, .13 + .11 * on(.14, .7), 'sawtooth', 220 + 1100 * h); } // bass
    const kick = KICK[h < .24 ? 0 : h < .36 ? 1 : h < .5 ? 2 : h < .82 ? 3 : 4]; if (kick >> i & 1) this.drum(t, .28 + .16 * on(.24, .8)); // heartbeat, then four to the floor
    if (h > .46 && SNARE >> i & 1) { this.hit(t, .16, .14 + .3 * on(.46, .85), 2300, 'bandpass'); this.note(t, 27, .1, .1, 'triangle'); }
    if (h > .36 && (h > .66 || i % 2 === 0)) this.hit(t, i % 4 === 2 ? .07 : .03, (.035 + .13 * on(.36, .9)) * (i % 4 === 2 ? 1.5 : 1), 8000, 'highpass'); // hats
    if (h > .4 && (h > .62 || i % 2 === 0)) this.note(t, C[ARP[i % 8]] + (h > .75 && i % 8 > 3 ? 48 : 36), b * .3, .04 + .1 * on(.4, .8), 'sawtooth', 700 + 5600 * h); // running notes
    if (h > .7 && [0, 3, 6, 10, 12].includes(i)) for (const n of C.slice(0, 3)) this.note(t, n + 36, .17, .06 + .07 * on(.7, .95), 'square', 1300 + 4200 * h); // brass stabs
    if (h > .8 && i % 4 === 0) this.note(t, [C[2], C[3], C[2] + 1, C[1] + 12][(i / 4 + bar) % 4] + 48, b * .95, .09 + .09 * on(.8, .97), 'sawtooth', 6500, .02, bar % 2 ? 6 : -6); // siren line
    if (h > .5 && bar % 4 === 3 && i > 11) this.drum(t, .16 + .06 * (i - 11)); // roll into the next round of chords
  }
}
