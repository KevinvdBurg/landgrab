// Lets friends play together. Serves the game page and passes orders between players. It never works out the rules itself.
// Start: node server.mjs   Settings: PORT (default 8080), SECURE_PORT (default 8443, only when a certificate can be made; 0 turns it off)
import http from 'node:http'; import https from 'node:https'; import { readFileSync, existsSync, mkdirSync } from 'node:fs'; import { networkInterfaces } from 'node:os'; import { execFileSync } from 'node:child_process'; import { randomBytes, randomInt } from 'node:crypto'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws'; import { TURN, text, goodOrder, cleanName, cleanCode, LEVELS } from './src/protocol.js';
const here = path.dirname(fileURLToPath(import.meta.url)), PAGE = path.join(here, 'landgrab.html'), AWAY = +process.env.AWAY_MS || 6000, MAX_ROOMS = 300, MAX_TURNS = 40 * 60 * 1000 / TURN, LETTERS = 'ABCDEFGHJKLMNPRSTUVWXYZ';
const rooms = new Map(), crowd = new Map(), PER_HOME = 40, ROOMS_PER_HOME = 8, send = (ws, m) => { if (ws?.readyState === 1) ws.send(typeof m === 'string' ? m : JSON.stringify(m)); };
class Room {
  constructor(code, build, home) { this.home = home; this.code = code; this.build = build; this.seats = [null, null, null, null]; this.level = 'easy'; this.game = null; this.born = Date.now(); }
  get people() { return this.seats.filter(Boolean); } get host() { return this.people.filter(p => p.ws)[0] || this.people[0]; }
  tell(m) { const t = JSON.stringify(m); for (const p of this.people) send(p.ws, t); }
  show() { const seats = this.seats.map(p => p && { name: p.name, on: !!p.ws, host: p === this.host }); this.seats.forEach((p, i) => p && send(p.ws, { t: 'room', code: this.code, you: i, key: p.key, level: this.level, seats, playing: !!this.game, share: SHARE })); }
  begin() {
    const seats = this.seats.map(p => p && { name: p.name }); this.game = { seed: randomInt(1, 1e6), level: this.level, seats, log: [], next: [], turn: 0, t0: Date.now() + 1200, sums: new Map(), said: new Set() };
    this.seats.forEach((p, i) => { if (p) { p.robot = false; this.hello(i); if (!p.ws) this.robot(i); } }); this.show(); this.timer = setInterval(() => this.beat(), 15);
  }
  hello(i) { const g = this.game; send(this.seats[i].ws, { t: 'start', you: i, seed: g.seed, level: g.level, seats: g.seats, log: g.log, turn: g.turn }); }
  // turns follow the clock, so a slow moment on the server is caught up at once
  beat() { const g = this.game; if (!g) return; const due = Math.min(g.turn + 60, Math.floor((Date.now() - g.t0) / TURN)); while (g.turn < due) { const n = g.turn++, c = g.next; g.next = []; if (c.length) { g.log.push([n, c]); this.tell({ t: 'n', n, c }); } else this.tell({ t: 'n', n }); } if (g.turn > MAX_TURNS) this.stop(); }
  stop() { clearInterval(this.timer); this.game = null; for (const p of [...this.people]) { if (p.left || (!p.ws && p.robot)) this.seats[this.seats.indexOf(p)] = null; else if (!p.ws) this.wait(p); } this.show(); this.tidy(); }
  settle() { const g = this.game, here = this.seats.filter(p => p?.ws); if (g && here.length && here.every(p => g.said.has(this.seats.indexOf(p)))) this.stop(); }
  wait(p) { clearTimeout(p.away); p.away = setTimeout(() => { const j = this.seats.indexOf(p); if (p.ws || this.game || j < 0) return; this.seats[j] = null; this.show(); this.tidy(); }, 20000); }
  robot(i) { const p = this.seats[i]; if (!this.game || !p || p.robot) return; p.robot = true; this.game.next.push([i, 'robot', []]); this.tell({ t: 'note', k: 'gone', p: i }); }
  back(i) { const p = this.seats[i]; clearTimeout(p.away); if (!this.game || !p.robot) return; p.robot = false; this.game.next.push([i, 'human', []]); this.tell({ t: 'note', k: 'back', p: i }); }
  sum(i, n, h) { // players who disagree get the match again from the start of the log, which puts them right
    const g = this.game; if (!g || !Number.isInteger(n) || !Number.isInteger(h)) return; const m = g.sums.get(n) || new Map(); g.sums.set(n, m); m.set(i, h); if (g.sums.size > 200) g.sums.delete(g.sums.keys().next().value);
    if (m.size > 1 && new Set(m.values()).size > 1 && !m.told) { m.told = true; this.bad = (this.bad || 0) + 1; console.log(`room ${this.code}: players disagree at step ${n}`); const votes = [...m.values()], top = votes.sort((a, b) => votes.filter(v => v === b).length - votes.filter(v => v === a).length)[0], tie = votes.filter(v => v === top).length * 2 <= votes.length; for (const [j, v] of m) if (tie || v !== top) send(this.seats[j]?.ws, { t: 'desync', n }); }
  }
  gone(p, meant) {
    const i = this.seats.indexOf(p); if (i < 0) return; p.ws = null; if (!this.game) { if (meant) this.seats[i] = null; else this.wait(p); } else { if (meant) { p.left = true; this.robot(i); } else p.away = setTimeout(() => !p.ws && this.robot(this.seats.indexOf(p)), AWAY); }
    this.show(); this.settle(); this.tidy();
  }
  tidy() { if (this.people.some(p => p.ws)) return; clearTimeout(this.close); this.close = setTimeout(() => { if (this.people.some(p => p.ws)) return; clearInterval(this.timer); this.game = null; rooms.delete(this.code); }, 60000); }
}
function newCode() { for (;;) { let c = ''; for (let i = 0; i < 4; i++) c += LETTERS[randomInt(LETTERS.length)]; if (!rooms.has(c)) return c; } }
function connect(ws, req) {
  const home = (process.env.PUBLIC_URL && text(req.headers['x-forwarded-for']).split(',').pop().trim()) || req.socket.remoteAddress || '?'; crowd.set(home, (crowd.get(home) || 0) + 1); ws.on('close', () => { const n = crowd.get(home) - 1; n > 0 ? crowd.set(home, n) : crowd.delete(home); }); if (crowd.get(home) > PER_HOME) return ws.close();
  let room = null, me = null, tokens = 60, last = Date.now(); ws.alive = true; ws.on('pong', () => { ws.alive = true; }); ws.on('error', () => {}); const err = m => { send(ws, { t: 'err', m }); ws.close(); };
  ws.on('message', raw => { try { hear(raw); } catch (e) { console.log('dropped a message:', e.message); } });
  const hear = raw => {
    const now = Date.now(); tokens = Math.min(60, tokens + (now - last) * .04); last = now; if (--tokens < 0) return; let m; try { m = JSON.parse(raw); } catch { return; } if (!m || typeof m !== 'object') return;
    if (!me) {
      if (m.t === 'host') { if (rooms.size >= MAX_ROOMS) return err('The server is full. Try again later.'); if ([...rooms.values()].filter(r => r.home === home).length >= ROOMS_PER_HOME) return err('You have too many rooms open. Wait a minute.'); room = new Room(newCode(), text(m.build).slice(0, 20), home); rooms.set(room.code, room); }
      else if (m.t === 'join') { room = rooms.get(cleanCode(m.code)); if (!room) return err('No room has that code.'); if (room.build !== text(m.build).slice(0, 20)) return err('Your friend has a different version of the game.'); } else return;
      const old = m.key && room.people.find(p => p.key === m.key && !(m.soft && p.ws)); if (old) { me = old; const before = old.ws; me.ws = ws; me.left = false; if (before && before !== ws) { send(before, { t: 'err', m: 'You opened this match in another tab.' }); before.close(); } const i = room.seats.indexOf(me); clearTimeout(me.away); if (room.game) { room.back(i); room.hello(i); } room.show(); return; }
      if (room.game) { room = null; return err('That match has already started.'); } const i = room.seats.indexOf(null); if (i < 0) { room = null; return err('That room is full.'); }
      me = room.seats[i] = { name: cleanName(m.name), key: randomBytes(12).toString('hex'), ws }; room.show(); return;
    }
    if (me.ws !== ws) return; const i = room.seats.indexOf(me), g = room.game; if (i < 0) return;
    if (m.t === 'c') { if (g && !me.robot && goodOrder(m.k, m.a) && g.next.length < 200) g.next.push([i, m.k, m.a]); }
    else if (m.t === 'sum') room.sum(i, m.n, m.h); else if (m.t === 'log') { if (g && now - (me.logAt || 0) > 1000) { me.logAt = now; room.hello(i); } }
    else if (m.t === 'leave') { room.gone(me, true); me = null; room = null; ws.close(); }
    else if (m.t === 'done') { if (g) { g.said.add(i); room.settle(); } }
    else if (!g) { if (m.t === 'seat' && Number.isInteger(m.n) && m.n >= 0 && m.n < 4 && !room.seats[m.n]) { room.seats[i] = null; room.seats[m.n] = me; room.show(); } else if (m.t === 'level' && me === room.host && LEVELS.includes(m.l)) { room.level = m.l; room.show(); } else if (m.t === 'start' && me === room.host) room.begin(); }
  };
  ws.on('close', () => { if (me?.ws === ws) room.gone(me, false); });
}
const page = (req, res) => { const u = req.url.split('?')[0]; if (u === '/health') { res.writeHead(200); return res.end('ok'); } if (u !== '/') { res.writeHead(404); return res.end('Not here'); } try { const b = readFileSync(PAGE); res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' }); res.end(b); } catch { res.writeHead(500); res.end('Build the game first: npm run build'); } };
const wire = server => { const w = new WebSocketServer({ server, maxPayload: 2048 }); w.on('connection', connect); w.on('error', () => {}); setInterval(() => { for (const c of w.clients) { if (!c.alive) c.terminate(); else { c.alive = false; c.ping(); } } }, 5000).unref(); return server; };
// Browsers only allow these graphics on a secure page, so friends on the same wifi need https. This makes a certificate for this computer, kept on this computer.
function certificate() { const d = path.join(here, '.cert'), k = path.join(d, 'key.pem'), c = path.join(d, 'cert.pem'); if (!existsSync(c)) { mkdirSync(d, { recursive: true, mode: 0o700 }); execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '825', '-subj', '/CN=landgrab', '-keyout', k, '-out', c], { stdio: 'ignore' }); } return { key: readFileSync(k), cert: readFileSync(c) }; }
// The address friends use. A hosted server is told its own with PUBLIC_URL; at home it is this computer on the wifi.
const PORT = +(process.env.PORT ?? 8080), SECURE = +(process.env.SECURE_PORT ?? (process.env.PORT ? 0 : 8443)), stuck = p => e => { console.log(e.code === 'EADDRINUSE' ? `Port ${p} is in use. Is the server already running? Otherwise try PORT=9090 node server.mjs` : String(e)); process.exit(1); };
const ip = Object.values(networkInterfaces()).flat().filter(a => a.family === 'IPv4' && !a.internal).map(a => a.address).sort((a, b) => /^(192\.168|10|172)\./.test(b) - /^(192\.168|10|172)\./.test(a)); let SHARE = process.env.PUBLIC_URL?.replace(/\/+$/, '') || '';
const plain = wire(http.createServer(page)).on('error', stuck(PORT)); plain.listen(PORT, () => {
  console.log(`Landgrab is running.\n  You:                       http://localhost:${plain.address().port}`); if (!SECURE) return;
  try { wire(https.createServer(certificate(), page)).on('error', stuck(SECURE)).listen(SECURE, () => { if (ip[0]) SHARE ||= `https://${ip[0]}:${SECURE}`; for (const a of ip) console.log(`  Friends on the same wifi:  https://${a}:${SECURE}`); console.log('  Their browser warns once about the certificate, because this computer made it. Choose Advanced, then Proceed.\nKeep this window open while you play. Press Ctrl+C to stop.'); }); } catch { console.log('  No certificate could be made, so only this computer can play.'); }
});
