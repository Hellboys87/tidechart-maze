// config.js — every tunable number and colour for Tidechart in one place.

export const VIEW = {
  width: 1280,
  height: 800,
  hudHeight: 66,
  mazeX: 18,
  mazeY: 82,
  mazeW: 876,
  mazeH: 700,
  panelX: 910,
  panelY: 82,
  panelW: 352,
  panelH: 700,
};

export const PALETTE = {
  deepWater: '#06222b',
  water: '#0b3d4a',
  waterLight: '#14606f',
  reefWall: '#0a232b',
  reefWallTop: '#1c4852',
  reefEdge: '#2b8a94',
  sand: '#e8d3a2',
  sandDark: '#d9bc7f',
  sandShadow: '#c4a465',
  parchment: '#f0dfb8',
  parchmentDark: '#dec491',
  ink: '#43331f',
  inkSoft: '#6d5433',
  coral: '#ff7a5c',
  coralDark: '#d94f3d',
  gold: '#ffc94d',
  goldBright: '#ffe9a8',
  pearl: '#fff6e8',
  pearlGlow: '#ffd9ec',
  teal: '#35c4b5',
  foam: '#c9f2ec',
  text: '#f4ead2',
  textDim: '#a8c8c4',
  danger: '#ff6b5e',
  good: '#7fe0a8',
};

export const LEVELS = [
  { name: 'Chart I · Shallows', cellsX: 16, cellsY: 12, tideSeconds: 210, pearls: 3, pulses: 3, chalk: 14, braid: 0.16 },
  { name: 'Chart II · The Braids', cellsX: 20, cellsY: 15, tideSeconds: 250, pearls: 3, pulses: 3, chalk: 12, braid: 0.12 },
  { name: 'Chart III · Drowned Deep', cellsX: 24, cellsY: 18, tideSeconds: 290, pearls: 3, pulses: 4, chalk: 10, braid: 0.09 },
  { name: 'Chart IV · The Last Reef', cellsX: 28, cellsY: 20, tideSeconds: 320, pearls: 3, pulses: 4, chalk: 10, braid: 0.07 },
];

export const PLAYER = {
  radius: 0.31,
  speed: 4.6,
  floodedSpeed: 2.3,
  sightRadius: 3.7,
  pearlRadius: 0.62,
};

export const SCORE = {
  pearl: 500,
  exploredPercent: 6,
  secondLeft: 8,
  chalkLeft: 15,
  pulseLeft: 60,
  floodedStep: -4,
};

export const KEYS = {
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
};

export function levelFor(index) {
  if (index < LEVELS.length) return LEVELS[index];
  const extra = index - LEVELS.length + 1;
  const base = LEVELS[LEVELS.length - 1];
  return {
    ...base,
    name: `Chart ${index + 1} · Beyond the Reef`,
    cellsX: base.cellsX + extra * 2,
    cellsY: base.cellsY + extra,
    tideSeconds: base.tideSeconds + extra * 15,
  };
}

export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}
