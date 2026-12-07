// Every tuning number, colour and size for Pocket Striker Cup in one place.
// The game simulates on a fixed 1280x720 logical pitch; the renderer scales it to
// the window, so no rule here depends on the screen size.

export const STEP = 1 / 60;

/** Match length in real seconds; the clock shows it counting down. */
export const MATCH_SECONDS = 120;

export const PITCH = {
  // Outer edge of the playing surface (the crowd stands sit outside it).
  x: 84,
  y: 86,
  width: 1112,
  height: 548,
  goalWidth: 132,
  goalDepth: 30,
  // Centre circle and spot radii, penalty-box depth/width, corner arc radius.
  centreR: 74,
  boxDepth: 132,
  boxWidth: 300,
  sixDepth: 56,
  sixWidth: 168,
  cornerR: 16,
};

export const PLAYER = {
  radius: 13,
  accel: 1500,
  maxSpeed: 265,
  sprintSpeed: 345,
  friction: 6.5,
  // Seconds an opponent must stay glued to the carrier before the ball pops loose.
  tackleTime: 0.28,
  tackleCooldown: 0.9,
  // Seconds after a kick during which nobody may pick the ball back up.
  kickGrace: 0.12,
};

export const BALL = {
  radius: 8,
  friction: 1.15,
  // Height (z) physics: a shot climbs, then gravity pulls it back down.
  gravity: 620,
  maxZ: 96,
  passSpeed: 620,
  shootSpeed: 820,
  shootChargeMax: 0.8,
};

export const STAMINA = {
  max: 100,
  sprintDrain: 24,
  regen: 13,
  regenMoving: 7,
  // Below this the player is gassed: slower and shoots weaker.
  gassedBelow: 25,
  gassedSpeedFactor: 0.78,
  gassedShotFactor: 0.8,
};

export const TEAM = {
  home: { name: 'Azure', short: 'AZU', kit: '#2f7fe0', trim: '#ffffff', keeper: '#f2c94c' },
  away: { name: 'Crimson', short: 'CRI', kit: '#e04a3a', trim: '#ffffff', keeper: '#37b24d' },
};

export const PALETTE = {
  backdrop: '#0d1a12',
  stand: '#16241b',
  grassA: '#3da35d',
  grassB: '#359452',
  line: 'rgba(255,255,255,0.92)',
  net: 'rgba(255,255,255,0.55)',
  post: '#f5f5f5',
  text: '#f4f7f2',
  muted: '#b9c8bd',
  panel: 'rgba(10, 22, 15, 0.82)',
  accent: '#ffd23f',
  ball: '#f8f8f8',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best result (biggest win margin) is kept between visits, this browser only. */
export const BEST_KEY = 'pocket-striker-cup.best';
