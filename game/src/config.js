// Lumen Labyrinth — tuning constants. One place for every number that shapes
// how the game feels, so balance tweaks never mean hunting through logic files.

export const TILE = 40;            // maze tile size in px
export const COLS = 21;            // maze grid (odd, so the backtracker works)
export const ROWS = 15;
export const CANVAS_W = 1280;
export const CANVAS_H = 720;
export const MAZE_X = (CANVAS_W - COLS * TILE) / 2; // 220
export const MAZE_Y = 76;

export const PLAYER_SPEED = 7.2;   // tiles per second
export const HUNTER_BASE_SPEED = 5.4;
export const HUNTER_SPEED_PER_WAVE = 0.55;
export const EYES_SPEED = 11;      // eaten hunter rushing home

export const ORB_POINTS = 10;
export const LUMEN_POINTS = 50;    // bigger glowing orbs
export const PRISM_POINTS = 100;
export const HUNTER_EAT_POINTS = [200, 400, 800, 1600];
export const RELIC_POINTS = { star: 300, gem: 500, crown: 1000 };
export const PRISM_SECONDS = 8;
export const COMBO_WINDOW = 1.6;   // seconds between orb eats to keep a chain
export const COMBO_STEP = 5;       // orbs per multiplier step
export const MAX_MULTIPLIER = 8;
export const START_LIVES = 3;
export const RELIC_EVERY = 16;     // seconds between relic spawns
export const RELIC_LIFETIME = 9;

export const BEST_KEY = 'lumen-labyrinth-best';
export const STEP = 1 / 60;

export const PALETTE = {
  bg: '#04050d',
  bgGlow: '#0a0f24',
  wall: '#2b6cff',
  wallHot: '#7db4ff',
  wallDark: '#12275e',
  orb: '#39e6ff',
  lumen: '#ffd94d',
  prism: '#ff5df2',
  player: '#aefcff',
  playerCore: '#ffffff',
  relicStar: '#ffe066',
  relicGem: '#4dffc3',
  relicCrown: '#ff8ad8',
  text: '#eaf6ff',
  dim: '#8fa8d8',
  danger: '#ff4d6d',
};
