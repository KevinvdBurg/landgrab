// Every screen outside the match: loading, title, friends, lobby, settings, how to play, pause and results.
import { Net } from './net.js'; import { cleanCode, cleanName } from './protocol.js'; import { ART, gem } from './art.js'; import { icon } from '../../prototype/src/icons.js';
const $ = q => document.querySelector(q), KEEP = 'landgrab-settings', esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export const set = { sound: .8, music: .5, picture: 'auto', pace: 'steady', shake: true, name: '', address: '' };
try { for (const [k, v] of Object.entries(JSON.parse(localStorage.getItem(KEEP) || '{}'))) if (typeof v === typeof set[k]) set[k] = v; } catch { /* storage is off: settings last until the page closes */ }
const web = /^http/.test(location.protocol), SCREENS = ['home', 'friends', 'lobby', 'settings', 'help', 'paused', 'end'], el = n => $(n === 'home' ? '#menu' : '#' + n);
const toWs = a => { a = a.trim().replace(/\/.*$/, m => /^\/\//.test(m) ? m : '').replace(/\/+$/, ''); const m = /^(?:(https?|wss?):\/\/)?([^/?#\s]+)/.exec(a); if (!m) return null; return (m[1] === 'https' || m[1] === 'wss' ? 'wss://' : 'ws://') + m[2]; };
const NAMES = ['Blue', 'Red', 'Green', 'Yellow'];
export class Menu {
  constructor(game) {
    this.g = game; this.now = 'home'; this.sub = ''; const on = (q, f) => $(q).addEventListener('click', f);
    addEventListener('loading', e => { $('#boot u').style.width = Math.round(e.detail * 100) + '%'; });
    for (const k of ['pointerdown', 'keydown']) addEventListener(k, () => { if (!$('#boot').classList.contains('off')) return; game.sfx.start(); }, true); // sound may only begin after a touch, and beginning takes a moment, so it happens before the match does
    addEventListener('click', e => { if (e.target.closest('.scr button')) game.sfx.play('tap'); });
    on('#levels', e => { const b = e.target.closest('button'); if (b) game.start(b.dataset.l); }); for (const b of document.querySelectorAll('[data-go]')) b.addEventListener('click', () => this.go(b.dataset.go)); for (const b of document.querySelectorAll('[data-back]')) b.addEventListener('click', () => this.back());
    on('#resume', () => game.resume()); on('#quit', () => this.quit()); on('#leaveend', () => game.leave()); on('#hintson', () => { game.hints(); $('#hintson').textContent = 'Hints will show again'; });
    on('#host', () => this.connect({ t: 'host' })); on('#joinf', e => { if (e.target.closest('button')) return; }); $('#joinf').addEventListener('submit', e => { e.preventDefault(); const code = cleanCode($('#code').value); if (code.length < 4) { this.say('A code has 4 letters.'); return $('#code').focus(); } this.connect({ t: 'join', code }); }); $('#name').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('#code').value ? $('#joinf').requestSubmit() : $('#host').focus(); } }); $('#code').addEventListener('input', e => { e.target.value = cleanCode(e.target.value); });
    on('#seats', e => { const b = e.target.closest('[data-n]'); if (b) game.net?.say({ t: 'seat', n: +b.dataset.n }); }); on('#rivals', e => { const b = e.target.closest('button'); if (b) game.net?.say({ t: 'level', l: b.dataset.v }); }); on('#go', () => game.net?.say({ t: 'start' })); on('#leave', () => game.leave());
    on('#copy', async () => { const t = this.invite(); try { await navigator.clipboard.writeText(t); $('#copy').textContent = 'Copied'; } catch { $('#copy').textContent = 'Select the link to copy it'; } setTimeout(() => { $('#copy').textContent = 'Copy invite'; }, 1800); });
    addEventListener('net-room', e => { if (this.now === 'friends' || this.now === 'lobby') this.lobby(e.detail); }); $('#addr').hidden = web; $('#name').value = set.name; $('#address').value = set.address || 'localhost:8080';
    this.controls(); this.apply(); $('#howto').innerHTML = [['tower', 'Hook', 'Click land on a rival island. Your harpoon pulls until it tears off.'], ['land', 'Keep or burn', 'Keep it to grow. Burn it for fuel to build with. Your own land never burns.'], ['core', 'Outlast', 'A core falls when it breaks or runs out of land. The last one wins.']].map(([k, a, b]) => `<li><img src="${ART[k][k === 'land' ? 1 : 0]}" alt=""><b>${a}</b><p>${b}</p></li>`).join('');
    addEventListener('keydown', e => this.keys(e));
  }
  controls() {
    const seg = (id, k) => { $(id).addEventListener('click', e => { const b = e.target.closest('button'); if (b) { set[k] = b.dataset.v; this.apply(); this.save(); } }); }; seg('#picture', 'picture'); seg('#pace', 'pace'); for (const k of ['sound', 'music']) { $('#' + k).value = set[k] * 100; $('#' + k).addEventListener('input', e => { set[k] = e.target.value / 100; this.apply(); this.save(); }); $('#sound').addEventListener('change', () => this.g.sfx.play('tap')); }
    $('#shake').addEventListener('click', () => { set.shake = !set.shake; this.apply(); this.save(); }); $('#full').addEventListener('click', () => { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.().catch(() => {}); }); addEventListener('fullscreenchange', () => $('#full').setAttribute('aria-pressed', !!document.fullscreenElement));
  }
  apply() { const press = (id, v) => { for (const b of document.querySelectorAll(id + ' button')) b.setAttribute('aria-pressed', b.dataset.v === v); }; press('#picture', set.picture); press('#pace', set.pace); $('#shake').setAttribute('aria-pressed', set.shake); for (const k of ['sound', 'music']) $('#' + k).style.setProperty('--v', set[k] * 100 + '%'); this.g.sfx.volume(set.sound, set.music); this.g.view.quality(set.picture); }
  save() { this.apply(); try { localStorage.setItem(KEEP, JSON.stringify(set)); } catch { /* same */ } }
  ready() { $('#boot').classList.add('off'); setTimeout(() => document.body.classList.remove('first'), 2600); setTimeout(() => $('#boot').hidden = true, 500); const room = new URLSearchParams(location.search).get('room'), old = Net.kept(); if (old && (!room || room === old.code)) { this.go('friends'); this.connect({ t: 'join', code: old.code, key: old.key, name: old.name }, old.url); } else { const left = Net.left(), back = () => { this.go('friends'); this.connect({ t: 'join', code: left.code, key: left.key, name: left.name, soft: true }, left.url); }; if (left && room === left.code) back(); else if (room) { this.go('friends'); $('#code').value = cleanCode(room); $('#name').focus(); } $('#backin').hidden = !left || !!room; $('#backin').onclick = () => { $('#backin').hidden = true; back(); }; } }
  go(n) {
    const deep = this.g.playing && (n === 'settings' || n === 'help'); this.sub = deep ? n : ''; for (const k of SCREENS) el(k).hidden = k !== n; this.now = n; if (n === 'end' || n === 'paused') $('#hud').classList.add('dim'); $('#quit').textContent = 'Leave the match'; this.sure = false; $('#still').hidden = !this.g.net; if (n === 'friends') this.say('');
    const f = el(n).querySelector('[data-first]') || el(n).querySelector('button'); if (n !== 'home' && n !== 'end') f?.focus({ preventScroll: true });
  }
  hide() { for (const k of SCREENS) el(k).hidden = true; this.sub = this.now = ''; $('#hud').classList.remove('dim'); }
  back() { if (this.g.playing) this.go('paused'); else { this.g.link(null); this.go('home'); } }
  quit() { if (!this.sure) { this.sure = true; $('#quit').textContent = this.g.net ? 'Sure? A rival takes your seat' : 'Sure? This match ends'; return; } this.g.leave(); }
  say(t) { $('#said').textContent = t; }
  connect(first, url) { $('#backin').hidden = true;
    const name = cleanName(first.name ?? $('#name').value); if (!first.name) { set.name = $('#name').value.trim() ? name : ''; set.address = web ? '' : $('#address').value.trim(); this.save(); } url ??= web ? location.origin.replace(/^http/, 'ws') : toWs($('#address').value); if (!url) return this.say('Fill in the address of the server.'); this.say('Connecting'); const n = new Net(url, BUILD_ID); this.g.link(n); n.start({ ...first, name });
  }
  fail(m) { Net.forget(); this.go('friends'); this.say(m); }
  // On this computer's own address a friend needs the address on the wifi, which only the server knows.
  invite() { const r = this.g.net?.room; if (!r) return ''; const local = !web || /^(localhost|127\.)/.test(location.hostname); return `${local && r.share ? r.share : location.origin}/?room=${r.code}`; }
  lobby(r) {
    if (!r) return; const was = document.activeElement?.dataset?.n; if (this.now !== 'lobby') this.go('lobby'); const host = r.seats[r.you]?.host; $('#roomcode').textContent = r.code; $('#invite').textContent = this.invite();
    $('#seats').innerHTML = r.seats.map((p, i) => p ? `<li class="c${i}${i === r.you ? ' me' : ''}">${gem(i)}<b>${esc(p.name)}</b><span>${i === r.you ? 'You' : p.on ? p.host ? 'Host' : 'Ready' : 'Reconnecting'}</span></li>` : `<li class="c${i} free"><button data-n="${i}" aria-label="Sit on the ${NAMES[i].toLowerCase()} island">${gem(i)}<b>Rival</b><span>Sit here</span></button></li>`).join('');
    if (was) document.querySelector(`#seats [data-n="${was}"]`)?.focus(); for (const b of document.querySelectorAll('#rivals button')) { b.setAttribute('aria-pressed', b.dataset.v === r.level); b.disabled = !host; } const full = r.seats.every(Boolean); $('#rivals').hidden = full; $('#go').hidden = !host || r.playing; $('#wait').hidden = !!host && !r.playing; $('#wait').textContent = r.playing ? 'A match is still running' : 'Waiting for the host to start';
  }
  keys(e) {
    if (!this.now || e.metaKey || e.ctrlKey) return; const box = el(this.now), typing = e.target.matches?.('input[type=text]'); if (e.key === 'Escape' && !this.g.playing) { if (['settings', 'help', 'friends', 'lobby'].includes(this.now)) { e.preventDefault(); this.back(); } return; }
    if (typing || e.target.type === 'range' || !['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight'].includes(e.key)) return; const all = [...box.querySelectorAll('button,input')].filter(b => !b.disabled && b.checkVisibility()), i = all.indexOf(document.activeElement), d = /Down|Right/.test(e.key) ? 1 : -1; all[i < 0 ? 0 : (i + d + all.length) % all.length]?.focus(); e.preventDefault();
  }
}
void icon;
