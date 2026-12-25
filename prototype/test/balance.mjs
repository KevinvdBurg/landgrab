// Plays AI-only matches and prints each balance number against its bar.
// Matches are independent and seeded, so they are shared over a few threads with identical results.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'; import os from 'node:os';
import { Sim, C } from '../src/sim.js'; import { AI } from '../src/ai.js';
const N = +process.argv[2] || 600;
if (process.env.TUNE) Object.assign(C, JSON.parse(process.env.TUNE)); // for trying numbers; the gate runs without it
function match(seed, passive = -1) {
  const s = new Sim(seed), ai = [0, 1, 2, 3].map(p => new AI(p, seed, { passive: p === passive })); let lead = -1; const idle = [0, 0, 0, 0]; let stuck = 0, first = 0, opp = 0, all = 0; const reach = Math.min(...[0, 1, 2, 3].flatMap(p => [0, 1, 2, 3].filter(q => q !== p).map(q => s.held(q).filter(c => typeof s.canFire(p, c) !== 'string').length)));
  while (!s.over && s.t < 1500) {
    s.step(); ai.forEach(a => a.step(s)); for (const e of s.events) if (e.type === 'tear' && e.by >= 0 && e.by !== e.from) { all++; if (Math.abs(e.by - e.from) === 2) opp++; } s.events.length = 0;
    if (!first && s.players.some(p => !p.alive)) first = s.t;
    if (lead < 0 && s.t >= 240) { const z = s.islands.map(i => s.players[i.id].alive ? i.grid.size : 0), m = Math.max(...z); lead = z.filter(v => v === m).length === 1 ? z.indexOf(m) : 9; }
    if (Math.round(s.t * 30) % 15 === 0) for (const p of s.players) { idle[p.id] = p.alive && !s.canAct(p.id) ? idle[p.id] + .5 : 0; stuck = Math.max(stuck, idle[p.id]); }
  }
  return { reach, opp, all, first1: s.players.map(p => p.first || 999), lv: s.players[s.winner]?.level || 0, lvs: s.players.map(p => p.level), ups: s.players.map(p => p.ups), t: s.t, over: s.over, w: s.winner, lead, stuck, first, kept: s.players.reduce((a, p) => a + p.kept, 0), burned: s.players.reduce((a, p) => a + p.burned, 0), stolen: s.players.reduce((a, p) => a + p.stolen, 0), saved: s.players.reduce((a, p) => a + p.saved, 0), slipped: s.players.reduce((a, p) => a + p.slipped, 0) };
}
if (!isMainThread) { parentPort.postMessage(workerData.map(([seed, p]) => match(seed, p))); process.exit(0); }
const SEED = +process.argv[3] || 0, jobs = []; for (let i = 1; i <= N; i++) jobs.push([i + SEED, -1]); for (let i = 1; i <= 100; i++) jobs.push([5000 + i + SEED, i % 4]);
const T = Math.max(1, Math.min(8, os.availableParallelism() >> 1)), res = [];
await Promise.all([...Array(T).keys()].map(t => new Promise((ok, no) => {
  const mine = jobs.map((_, i) => i).filter(i => i % T === t), w = new Worker(new URL(import.meta.url), { workerData: mine.map(i => jobs[i]) });
  w.on('message', a => { a.forEach((x, k) => res[mine[k]] = x); ok(); }); w.on('error', no);
})));
const m = res.slice(0, N), pas = res.slice(N).map((r, i) => ({ s: (i + 1) % 4, r }));
const med = a => [...a].sort((x, y) => x - y)[a.length >> 1], pct = v => (v * 100).toFixed(0) + '%', mmss = t => `${t / 60 | 0}:${String(t % 60 | 0).padStart(2, '0')}`;
const done = m.filter(x => x.over).length / N, len = med(m.map(x => x.t)), seats = [0, 1, 2, 3].map(p => m.filter(x => x.w === p).length / N);
const kept = m.reduce((a, x) => a + x.kept, 0), burned = m.reduce((a, x) => a + x.burned, 0), k = kept / (kept + burned);
const led = m.filter(x => x.lead < 4 && x.lead >= 0), snow = led.filter(x => x.lead === x.w).length / led.length, tur = pas.filter(x => x.r.w === x.s).length / pas.length, stuck = Math.max(...m.map(x => x.stuck));
const opp = m.reduce((a, x) => a + x.opp, 0) / m.reduce((a, x) => a + x.all, 0), f1 = med(m.flatMap(x => x.first1)), wl = med(m.map(x => x.lv));
const rows = [['finish', pct(done), '100%', done === 1], ['length', mmss(len), '8:00-12:00', len >= 480 && len <= 720], ['seats', seats.map(pct).join(' '), '10%-45% each', seats.every(v => v >= .1 && v <= .45)], ['turtle', pct(tur), '<= 5%', tur <= .05], ['choice', `keep ${pct(k)} burn ${pct(1 - k)}`, '<= 70% each', Math.max(k, 1 - k) <= .7], ['snowball', pct(snow), '< 60%', snow < .6], ['stuck', stuck + ' s', '<= 20 s', stuck <= 20],
  ['reach', `${Math.min(...m.map(x => x.reach))} pieces, opposite ${pct(opp)}`, '>= 2 pieces, >= 20%', Math.min(...m.map(x => x.reach)) >= 2 && opp >= .2], ['growth', `first ${mmss(f1)}, winner level ${wl}`, '<= 1:30, level >= 5', f1 <= 90 && wl >= 5]];
const sv = m.reduce((a, x) => a + x.saved, 0), sl = m.reduce((a, x) => a + x.slipped, 0); rows.push(['tugs', `${((sv + sl) / N).toFixed(1)} a match, ${pct(sv / (sv + sl))} held`, '>= 3, 25%-75% held', (sv + sl) / N >= 3 && sv / (sv + sl) >= .25 && sv / (sv + sl) <= .75]);
for (const [a, b, c, ok] of rows) console.log((ok ? 'PASS' : 'FAIL').padEnd(6) + a.padEnd(10) + b.padEnd(26) + c);
console.log(`info  ${N} matches; first knockout ${mmss(med(m.map(x => x.first)))}; land torn per match ${med(m.map(x => x.stolen))}; length 10th-90th ${mmss([...m.map(x => x.t)].sort((a, b) => a - b)[N * .1 | 0])}-${mmss([...m.map(x => x.t)].sort((a, b) => a - b)[N * .9 | 0])}`);
const U = {}; for (const x of m) x.ups.forEach((u, p) => { for (const k in u) { (U[k] ??= [0, 0])[0]++; if (x.w === p) U[k][1]++; } }); console.log('info  win rate with each upgrade: ' + Object.entries(U).map(([k, [a, b]]) => `${k} ${pct(b / a)}`).join(', ') + `; median level of all players ${med(m.flatMap(x => x.lvs))}`);
process.exit(rows.every(r => r[3]) ? 0 : 1);
