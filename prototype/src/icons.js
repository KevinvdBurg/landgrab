// Every picture on the screen controls, drawn as lines on a 24 by 24 grid.
const P = {
  cutter: '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8.1 15.9M14.5 14.5 20 20M8.1 8.1 12 12"/>',
  crew: '<circle cx="8.500" cy="7" r="3.500"/><path d="M2.500 21v-3a6 6 0 0 1 12 0v3M19 21V8"/><path d="M19 4c-3 0-4.500 1.500-4.500 4.500 1.500-.8 3-.8 4.500 0z" fill="currentColor"/>',
  cannon: '<circle cx="8" cy="17" r="4"/><path d="M4.500 11.500 16 4l4.500 6.500L12 16M14 21h7"/>',
  tower: '<path d="M3 21 16 8M7 12l5 5"/><path d="m21.500 2.500-9 3 6 6z" fill="currentColor"/>',
  winch: '<circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/><path d="M12 2.500V7M12 17v4.500M2.500 12H7M17 12h4.500M5.300 5.300l3.200 3.200M15.500 15.500l3.200 3.200M18.700 5.300l-3.200 3.200M8.500 15.500l-3.200 3.200"/>',
  steel: '<path d="M10 13a5 5 0 0 0 7.500.5l3-3a5 5 0 0 0-7-7l-1.700 1.700"/><path d="M14 11a5 5 0 0 0-7.500-.5l-3 3a5 5 0 0 0 7 7l1.700-1.700"/>',
  flame: '<path d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 1.500-4 2.500-6 .8 1.500 1.500 2 2 2.500C11.500 8 11 5 12 2z" fill="currentColor"/>',
  shield: '<path d="M12 2.500 20 5.500v6c0 5-3.500 8.500-8 10-4.500-1.500-8-5-8-10v-6z"/>',
  bomb: '<circle cx="10" cy="14.500" r="6.500" fill="currentColor"/><path d="m15 9.500 3-3M19.500 2v2.500M22 7.500h-2.500"/>',
  house: '<path d="m3 11 9-8 9 8M6 9v12h12V9M10 21v-6h4v6"/>',
  heart: '<path d="M12 21C5 16 2.500 12.500 2.500 8.500a5 5 0 0 1 9.500-2 5 5 0 0 1 9.500 2C21.500 12.500 19 16 12 21z" fill="currentColor"/>',
  up: '<path d="M12 21V5M5 11.500 12 4l7 7.500"/>', lock: '<rect x="5" y="11" width="14" height="10" rx="2" fill="currentColor"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  hex: '<path d="m12 2.500 8.500 4.800v9.400L12 21.500l-8.500-4.800V7.300z"/>', crown: '<path d="M4 19h16l1.500-11-5 4L12 4.500 7.500 12l-5-4z" fill="currentColor"/>',
  gold: '<path d="m12 2.500 6 7-6 12-6-12z" fill="currentColor"/><path d="M2.500 14 6 20M21.500 14 18 20"/>',
  pause: '<path d="M8 5v14M16 5v14"/>', hand: '<path d="M9 11.500V4.300a1.800 1.800 0 0 1 3.600 0V10l5.200 1.200a2.500 2.500 0 0 1 2 2.900l-.8 4.400A3 3 0 0 1 16 21h-3.600a4 4 0 0 1-3-1.300L4.600 14.300a1.700 1.700 0 0 1 2.500-2.300L9 13.800z" fill="#fff" stroke="#29231d" stroke-width="1.500"/>',
};
export const icon = n => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${P[n]}</svg>`;
// Upgrades: picture, number, one word, and which kind it is.
export const LOOK = {
  winch: ['winch', '+25%', 'Pull', 'atk'], crew: ['crew', '+50%', 'Crew', 'atk'], shells: ['bomb', '+50%', 'Cannon', 'atk'],
  steel: ['steel', '×2', 'Rope', 'def'], roots: ['shield', '+25%', 'Land', 'def'], blades: ['cutter', '×2', 'Cut', 'def'], heart: ['heart', '+25%', 'Core', 'def'],
  furnace: ['flame', '+1', 'Burn', 'fuel'], farms: ['house', '×2', 'Villages', 'fuel'],
};
