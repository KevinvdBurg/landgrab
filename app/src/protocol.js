// What players may say to the server, shared by the game and the server. Anything that does not fit is dropped.
export const TICKS = 2, TURN = TICKS * 1000 / 30; // rule steps per turn, and how long a turn lasts in ms
const id = v => Number.isInteger(v) && v >= 0 && v < 1e7, spot = v => v === undefined || v === null || (Number.isInteger(v) && Math.abs(v) < 60), one = (...o) => v => o.includes(v);
const ORDERS = { fire: [id], keep: [id, spot, spot], burn: [id], build: [one('cutter', 'crew', 'cannon', 'tower'), v => v === undefined || v === null || id(v)], useRope: [id], pick: [one('winch', 'steel', 'furnace', 'crew', 'roots', 'shells', 'blades', 'farms', 'heart')], stance: [one('raid', 'home')], aim: [id, id] };
export const text = v => typeof v === 'string' ? v : ''; // never String(v): an object can carry its own toString
export const goodOrder = (k, a) => typeof k === 'string' && Object.hasOwn(ORDERS, k) && Array.isArray(a) && a.length <= ORDERS[k].length && ORDERS[k].every((f, i) => f(a[i]));
export const cleanName = v => text(v).slice(0, 200).replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 14).trim() || 'Player';
export const LEVELS = ['easy', 'normal', 'hard'], cleanCode = v => text(v).slice(0, 40).toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
