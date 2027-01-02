// Signs on the round buttons, drawn by us on a field of 24 by 24.
const LINES = {
  menu: 'M4 7h16M4 12h16M4 17h16', fist: 'M6 11.5V9a1.8 1.8 0 0 1 3.5 0V7.6a1.8 1.8 0 0 1 3.5 0v.6a1.8 1.8 0 0 1 3.5.2v1a1.7 1.7 0 0 1 3 1.1V14c0 3.3-2.3 5.5-5.5 5.5h-3C8 19.5 6 17 6 14.5zM6 12.5h5.5a1.9 1.9 0 0 1 0 3.8H9.5',
  duck: 'M15.5 4.8a1.9 1.9 0 1 0 .01 0M13.5 9.5L8 11.5l-1.5 5 4.5-.5 1 4M12 10.5l3.5 3M3.5 8V4M1.8 6.300L3.5 8l1.700-1.700', jump: 'M12 16V5M7 10l5-5 5 5M6 20h12', up: 'M12 19V5M6 11l6-6 6 6', down: 'M12 5v14M6 13l6 6 6-6',
  handbrake: 'M12 8.6v4M12 15.4v.01M12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12M4.6 6.4a9.4 9.4 0 0 0 0 11.2M19.4 6.4a9.4 9.4 0 0 1 0 11.2',
  view: 'M2.5 12S6 6 12 6s9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6M12 9.4a2.6 2.6 0 1 0 0 5.2 2.6 2.6 0 0 0 0-5.2', car: 'M4 16.5V12l2.2-5h11.6l2.2 5v4.5zM4 12h16M7 16.5V19M17 16.5V19M7.5 14.2h.01M16.5 14.2h.01',
  leave: 'M13 4H6v16h7M10.5 12H21M17 8l4 4-4 4', door: 'M6.5 20V4h11v16M4 20h16M14 12v.01', box: 'M4 7h16v11H4zM4 11.5h16M10.5 11.5v2.5h3v-2.5', bag: 'M6 8h12l1 12H5zM9 8a3 3 0 0 1 6 0',
  fly: 'M3 12l18-8-6 17-4-7z', left: 'M14.5 5.5L8 12l6.5 6.5', right: 'M9.5 5.5L16 12l-6.5 6.5', gas: 'M8.5 3h7l1.5 18H7zM9.5 8h5M9.3 12h5.4M9 16h6', brake: 'M4 7.5h16v9H4zM8 10v4M12 10v4M16 10v4',
} as const;
export type Icon = keyof typeof LINES;
export const icon = (name: Icon) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${LINES[name]}"/></svg>`;
