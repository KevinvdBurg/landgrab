// The link to the server. The server only collects orders and hands them out in numbered turns; every computer plays the same match from them.
import { TICKS } from './protocol.js'; import { fingerprint } from './fair.js';
const KEEP = 'landgrab-seat', emit = (n, d) => dispatchEvent(new CustomEvent('net-' + n, { detail: d }));
export class Net {
  constructor(url, build) { this.url = url; this.build = build; this.room = null; this.match = null; this.open = false; this.tries = 0; this.closed = false; }
  // first = what to say once connected: { t: 'host', name } or { t: 'join', code, name }
  start(first) { this.first = first; this.dial(); }
  dial() {
    let ws; try { ws = this.ws = new WebSocket(this.url); } catch { return emit('fail', 'That address does not work.'); } const late = setTimeout(() => ws.close(), 6000);
    ws.onopen = () => { clearTimeout(late); this.open = true; const again = this.room && { t: 'join', code: this.room.code, name: this.first.name, key: this.key }; ws.send(JSON.stringify({ ...(again || this.first), build: this.build })); };
    ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch { return; } this.hear(m); };
    ws.onclose = () => { clearTimeout(late); if (this.ws !== ws || this.closed) return; const was = this.open; this.open = false; if (!this.room) { this.closed = true; return emit('fail', was ? 'The server closed the connection.' : 'No server answers at that address.'); } if (this.tries++ > 20) { this.closed = true; return emit('fail', 'The connection was lost.'); } emit('down'); setTimeout(() => !this.closed && this.dial(), Math.min(3000, 300 * this.tries)); };
  }
  hear(m) {
    if (m.t === 'room') { const back = !this.open || this.tries; this.tries = 0; this.room = m; if (m.key) { this.key = m.key; try { const v = JSON.stringify({ url: this.url, code: m.code, key: m.key, name: this.first.name, at: Date.now() }); sessionStorage.setItem(KEEP, v); localStorage.setItem(KEEP, v); } catch { /* private window: a reload cannot come back */ } } if (back) emit('up'); emit('room', m); }
    else if (m.t === 'start') { this.mine = []; this.match = { seats: m.seats, you: m.you, seed: m.seed, level: m.level, orders: new Map(), turns: m.turn, tick: 0, sums: 0 }; for (const [n, c] of m.log) this.match.orders.set(n, c); emit('start', this.match); }
    else if (m.t === 'n' && this.match) { if (m.c) this.match.orders.set(m.n, m.c); this.match.turns = m.n + 1; if (document.hidden) emit('hidden'); }
    else if (m.t === 'err') { const other = /another tab/.test(m.m); this.room = null; this.quit(other); if (other) try { sessionStorage.removeItem(KEEP); } catch { /* same */ } emit('fail', m.m); } else if (m.t === 'note') emit('note', m); else if (m.t === 'desync') { this.match && (this.match.bad = (this.match.bad || 0) + 1); this.say({ t: 'log' }); emit('desync'); }
  }
  say(m) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(m)); }
  order(k, a) { this.say({ t: 'c', k, a }); }
  // rule steps that can be played now without guessing
  get ready() { return this.match ? this.match.turns * TICKS - this.match.tick : 0; }
  // hands out the orders that belong to the next step, then counts it
  due() { const m = this.match, n = m.tick / TICKS; const c = Number.isInteger(n) ? m.orders.get(n) : null; m.tick++; return c || []; }
  check(s) { const m = this.match; if (m.tick % 60 === 0) { const h = fingerprint(s); (this.mine ??= []).push([m.tick, h]); if (this.mine.length > 400) this.mine.shift(); this.say({ t: 'sum', n: m.tick, h }); } }
  quit(other) { this.closed = true; if (!other) { this.say({ t: 'leave' }); Net.forget(); } this.ws?.close(); this.room = this.match = null; }
  static forget() { try { sessionStorage.removeItem(KEEP); localStorage.removeItem(KEEP); } catch { /* nothing kept */ } }
  static kept() { try { return JSON.parse(sessionStorage.getItem(KEEP)); } catch { return null; } }
  // the seat of a tab that was closed: asked for softly, so it never takes the place of one that is still open
  static left() { try { const v = JSON.parse(localStorage.getItem(KEEP)); return v && Date.now() - v.at < 45 * 60000 ? v : null; } catch { return null; } }
}
