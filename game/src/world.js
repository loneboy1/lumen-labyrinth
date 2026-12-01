// World: all game state and the fixed-step update. The player wisp and the four
// shadow wisps move tile-to-tile; orbs, prisms, relics, combos, waves, lives
// and the prism power-up all live here. The renderer only reads this state.

import {
  COLS, ROWS, PLAYER_SPEED, HUNTER_BASE_SPEED, HUNTER_SPEED_PER_WAVE,
  EYES_SPEED, ORB_POINTS, LUMEN_POINTS, PRISM_POINTS, HUNTER_EAT_POINTS,
  RELIC_POINTS, PRISM_SECONDS, COMBO_WINDOW, COMBO_STEP, MAX_MULTIPLIER,
  START_LIVES, RELIC_EVERY, RELIC_LIFETIME,
} from './config.js';
import { generateMaze, isWall, orbTiles, prismTiles, randomFloorTile } from './maze.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

export const EVENT_EAT = 'eat';
export const EVENT_OVER = 'over';
export const EVENT_WAVE = 'wave';
export const EVENT_PRISM = 'prism';
export const EVENT_RELIC = 'relic';
export const EVENT_HUNTER = 'hunter';
export const EVENT_DEATH = 'death';

const DIRS4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// Four hunters, four personalities. VEX chases you; MIRA cuts ahead of you;
// ORIN patrols the maze at random; NIMBLE drifts to a corner, then pounces.
const HUNTER_DEFS = [
  { name: 'VEX', color: '#ff4d6d', glow: '#ff8aa0', persona: 'chase' },
  { name: 'MIRA', color: '#b45cff', glow: '#d3a0ff', persona: 'ambush' },
  { name: 'ORIN', color: '#ff9f1c', glow: '#ffc46b', persona: 'wander' },
  { name: 'NIMBLE', color: '#3dff8e', glow: '#8affc0', persona: 'corner' },
];

function tileKey(x, y) { return y * COLS + x; }

export function createWorld(rng) {
  const state = {
    screen: SCREEN_TITLE,
    score: 0,
    best: 0,
    lives: START_LIVES,
    wave: 1,
    combo: 0,
    multiplier: 1,
    comboTimer: 0,
    prismTimer: 0,
    hunterEatStreak: 0,
    time: 0,
    waveBanner: 0,
    waveBannerText: '',
    shake: 0,
    deathTimer: 0,
    relicTimer: RELIC_EVERY,
    relic: null,
    relicKindIndex: 0,
    orbs: new Map(),      // key -> 'orb' | 'lumen'
    prisms: new Set(),    // keys of prism tiles
    player: null,
    hunters: [],
    particles: [],
    popups: [],
    trail: [],
    events: [],
    maze: null,
    seed: 0,
  };

  function emit(type, data) { state.events.push({ type, data }); }
  function takeEvents() { const e = state.events; state.events = []; return e; }

  function spawnParticles(x, y, color, n, speed = 3) {
    for (let i = 0; i < n; i++) {
      const a = rng.next() * Math.PI * 2;
      const v = (0.5 + rng.next()) * speed;
      state.particles.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
        life: 0.5 + rng.next() * 0.4, max: 0.9, color, size: 2 + rng.next() * 3,
      });
    }
  }
  function popup(x, y, text, color, big = false) {
    state.popups.push({ x, y, text, color, life: 1.1, big });
  }

  function buildWave(wave, seed) {
    state.maze = generateMaze(rng);
    state.orbs.clear();
    for (const t of orbTiles(state.maze)) {
      // Roughly one in twelve floor tiles holds a fat golden lumen orb.
      state.orbs.set(tileKey(t.x, t.y), rng.next() < 0.085 ? 'lumen' : 'orb');
    }
    state.prisms = new Set(prismTiles(state.maze).map((t) => tileKey(t.x, t.y)));
    state.relic = null;
    state.relicTimer = RELIC_EVERY;
    state.prismTimer = 0;
    state.hunterEatStreak = 0;
    state.combo = 0; state.multiplier = 1; state.comboTimer = 0;
    resetPositions();
  }

  function resetPositions() {
    const m = state.maze;
    state.player = {
      x: m.spawn.x, y: m.spawn.y, dx: 0, dy: 0,
      qx: 0, qy: 0, speed: PLAYER_SPEED + (state.wave - 1) * 0.25,
      moving: false, target: null,
    };
    state.hunters = HUNTER_DEFS.map((def, i) => ({
      ...def,
      x: m.den.x - 1 + i, y: m.den.y,
      dx: 0, dy: 0, // first move chosen at the den centre (walks to the door)
      speed: HUNTER_BASE_SPEED + (state.wave - 1) * HUNTER_SPEED_PER_WAVE,
      mode: 'hunt', // hunt | frightened | eyes
      grace: 0, // respawn protection after being eaten
      corner: [[1, 1], [COLS - 2, 1], [1, ROWS - 2], [COLS - 2, ROWS - 2]][i],
      exitTimer: 0.4 + i * 0.7, // staggered release from the den
      home: false,
    }));
    state.trail = [];
  }

  function startGame() {
    state.score = 0; state.lives = START_LIVES; state.wave = 1;
    state.time = 0; state.deathTimer = 0; state.shake = 0;
    state.particles = []; state.popups = [];
    state.seed = Math.floor(rng.next() * 4294967296);
    buildWave(1);
    state.screen = SCREEN_PLAY;
    state.waveBanner = 2.2; state.waveBannerText = 'WAVE 1 — EAT THEM ALL';
    emit(EVENT_WAVE, { wave: 1 });
  }

  function nextWave() {
    state.wave += 1;
    buildWave(state.wave);
    state.screen = SCREEN_PLAY;
    state.waveBanner = 2.2; state.waveBannerText = `WAVE ${state.wave} — FASTER SHADOWS`;
    state.score += 500; // wave-clear bonus
    popup(state.player.x, state.player.y - 1, '+500 WAVE BONUS', '#ffd94d', true);
    emit(EVENT_WAVE, { wave: state.wave });
  }

  function die() {
    state.lives -= 1;
    state.shake = 0.5;
    state.deathTimer = 1.4;
    state.combo = 0; state.multiplier = 1; state.comboTimer = 0;
    spawnParticles(state.player.x, state.player.y, '#aefcff', 40, 6);
    emit(EVENT_DEATH, {});
    if (state.lives <= 0) {
      state.screen = SCREEN_OVER;
      if (state.score > state.best) state.best = state.score;
      emit(EVENT_OVER, { score: state.score });
    }
  }

  // --- movement helpers -------------------------------------------------
  function atCenter(e) {
    return Math.abs(e.x - Math.round(e.x)) < 0.02 && Math.abs(e.y - Math.round(e.y)) < 0.02;
  }
  function snap(e) { e.x = Math.round(e.x); e.y = Math.round(e.y); }
  function openDir(x, y, dx, dy) { return !isWall(state.maze, x + dx, y + dy); }

  // The den's three tiles are the hunters' house: the player can never step
  // in, so a prism can never be farmed by camping the respawn point.
  function isDenTile(x, y) {
    return y === state.maze.den.y && Math.abs(x - state.maze.den.x) <= 1;
  }
  function openForPlayer(x, y, dx, dy) {
    return openDir(x, y, dx, dy) && !isDenTile(x + dx, y + dy);
  }

  // Nearest floor tile to (x, y) — screenshots stage entities on real floor,
  // never inside a wall, whatever maze the seed produced.
  function nearestFloor(x, y) {
    for (let r = 0; r <= 10; r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const nx = x + dx, ny = y + dy;
          if (nx > 0 && ny > 0 && nx < COLS - 1 && ny < ROWS - 1 && !isWall(state.maze, nx, ny)) {
            return { x: nx, y: ny };
          }
        }
      }
    }
    return { x, y };
  }

  // Greedy steering toward a click target, re-decided at every tile centre.
  function steerToTarget(e, tx, ty) {
    const cx = Math.round(e.x), cy = Math.round(e.y);
    let best = null; let bestD = Infinity;
    for (const [dx, dy] of DIRS4) {
      if (dx === -e.dx && dy === -e.dy) continue; // no reversing mid-run
      if (!openForPlayer(cx, cy, dx, dy)) continue;
      const d = Math.abs(cx + dx - tx) + Math.abs(cy + dy - ty);
      if (d < bestD) { bestD = d; best = [dx, dy]; }
    }
    if (best) { e.dx = best[0]; e.dy = best[1]; }
  }

  function hunterTarget(h) {
    const p = state.player;
    const px = Math.round(p.x), py = Math.round(p.y);
    if (h.mode === 'eyes') return { x: state.maze.den.x, y: state.maze.den.y };
    if (h.mode === 'frightened') return { x: px, y: py }; // fled from, not to
    switch (h.persona) {
      case 'chase': return { x: px, y: py };
      case 'ambush': return { x: px + p.dx * 4, y: py + p.dy * 4 };
      case 'wander': return h.wanderTarget ?? { x: px, y: py };
      case 'corner': return h.corner;
      default: return { x: px, y: py };
    }
  }

  function chooseHunterDir(h) {
    const cx = Math.round(h.x), cy = Math.round(h.y);
    // Leaving the den: walk sideways to the door, then step out through it.
    if (cy === state.maze.den.y && cx !== state.maze.den.x) {
      h.dx = Math.sign(state.maze.den.x - cx); h.dy = 0; return;
    }
    if (cx === state.maze.den.x && cy === state.maze.den.y) {
      h.dx = 0; h.dy = -1; return;
    }
    const target = hunterTarget(h);
    const options = DIRS4.filter(([dx, dy]) => {
      if (dx === -h.dx && dy === -h.dy) return false;
      return openDir(cx, cy, dx, dy);
    });
    if (options.length === 0) { h.dx = -h.dx; h.dy = -h.dy; return; }
    const scoreDir = ([dx, dy]) => {
      const d = Math.abs(cx + dx - target.x) + Math.abs(cy + dy - target.y);
      return h.mode === 'frightened' ? -d : d;
    };
    let best = options[0]; let bestScore = scoreDir(best);
    for (const o of options.slice(1)) {
      const s = scoreDir(o);
      if (s < bestScore || (s === bestScore && rng.next() < 0.5)) { best = o; bestScore = s; }
    }
    h.dx = best[0]; h.dy = best[1];
    if (h.mode === 'wander' && rng.next() < 0.06) {
      h.wanderTarget = randomFloorTile(state.maze, rng);
    }
  }

  function updatePlayer(dt, input) {
    const p = state.player;
    const queued = input.takeQueued();
    if (queued) { p.qx = queued[0]; p.qy = queued[1]; p.target = null; }
    const clicked = input.takeClickTarget();
    if (clicked) p.target = clicked;

    const decide = () => {
      const cx = Math.round(p.x), cy = Math.round(p.y);
      if (p.target) { steerToTarget(p, p.target.x, p.target.y); return; }
      if ((p.qx !== 0 || p.qy !== 0) && openForPlayer(cx, cy, p.qx, p.qy)) {
        p.dx = p.qx; p.dy = p.qy;
      }
      if (!openForPlayer(cx, cy, p.dx, p.dy)) { p.dx = 0; p.dy = 0; }
    };

    if (p.dx === 0 && p.dy === 0) decide();
    if (p.dx !== 0 || p.dy !== 0) {
      // Cross the next tile centre, then decide: snapping only on crossing
      // (snapping merely for being near a centre pins the wisp in place).
      const prevX = p.x, prevY = p.y;
      const step = p.speed * dt;
      p.x += p.dx * step; p.y += p.dy * step;
      let reached = false;
      if (p.dx > 0 && p.x >= Math.floor(prevX) + 1) { p.x = Math.floor(prevX) + 1; reached = true; }
      else if (p.dx < 0 && p.x <= Math.ceil(prevX) - 1) { p.x = Math.ceil(prevX) - 1; reached = true; }
      else if (p.dy > 0 && p.y >= Math.floor(prevY) + 1) { p.y = Math.floor(prevY) + 1; reached = true; }
      else if (p.dy < 0 && p.y <= Math.ceil(prevY) - 1) { p.y = Math.ceil(prevY) - 1; reached = true; }
      if (reached) { snap(p); decide(); }
    }
    p.moving = p.dx !== 0 || p.dy !== 0;

    // Light trail for the renderer's glow ribbon.
    state.trail.unshift({ x: p.x, y: p.y });
    if (state.trail.length > 14) state.trail.pop();

    // Eat whatever is on this tile.
    const key = tileKey(Math.round(p.x), Math.round(p.y));
    if (Math.abs(p.x - Math.round(p.x)) < 0.3 && Math.abs(p.y - Math.round(p.y)) < 0.3) {
      if (state.orbs.has(key)) {
        const kind = state.orbs.get(key);
        state.orbs.delete(key);
        state.combo += 1;
        state.comboTimer = COMBO_WINDOW;
        state.multiplier = Math.min(MAX_MULTIPLIER, 1 + Math.floor(state.combo / COMBO_STEP));
        const base = kind === 'lumen' ? LUMEN_POINTS : ORB_POINTS;
        const pts = base * state.multiplier;
        state.score += pts;
        spawnParticles(p.x, p.y, kind === 'lumen' ? '#ffd94d' : '#39e6ff', kind === 'lumen' ? 12 : 5, 2.5);
        if (state.combo > 0 && state.combo % 10 === 0) {
          popup(p.x, p.y - 0.8, `COMBO x${state.multiplier}`, '#ffd94d', true);
        }
        emit(EVENT_EAT, { kind, combo: state.combo, points: pts });
        if (state.orbs.size === 0) nextWave();
      }
      if (state.prisms.has(key)) {
        state.prisms.delete(key);
        state.score += PRISM_POINTS;
        state.prismTimer = PRISM_SECONDS;
        state.hunterEatStreak = 0;
        for (const h of state.hunters) if (h.mode !== 'eyes') h.mode = 'frightened';
        spawnParticles(p.x, p.y, '#ff5df2', 26, 5);
        popup(p.x, p.y - 0.8, 'PRISM! EAT THE SHADOWS', '#ff5df2', true);
        emit(EVENT_PRISM, {});
      }
      if (state.relic && state.relic.x === Math.round(p.x) && state.relic.y === Math.round(p.y)) {
        const pts = RELIC_POINTS[state.relic.kind];
        state.score += pts;
        popup(p.x, p.y - 0.8, `+${pts} ${state.relic.kind.toUpperCase()} RELIC`, '#ffe066', true);
        spawnParticles(p.x, p.y, '#ffe066', 24, 5);
        state.relic = null;
        emit(EVENT_RELIC, { points: pts });
      }
    }
  }

  function updateHunters(dt) {
    for (const h of state.hunters) {
      if (h.exitTimer > 0) {
        h.exitTimer -= dt;
        // Bob in the den until released, then step out through the door.
        h.y = state.maze.den.y + Math.sin(state.time * 6 + h.x) * 0.08;
        if (h.exitTimer <= 0) { h.y = state.maze.den.y; h.dy = -1; h.dx = 0; }
        continue;
      }
      if (h.mode === 'eyes' && Math.round(h.x) === state.maze.den.x && Math.round(h.y) === state.maze.den.y) {
        h.mode = state.prismTimer > 0 ? 'frightened' : 'hunt';
        h.speed = HUNTER_BASE_SPEED + (state.wave - 1) * HUNTER_SPEED_PER_WAVE;
        h.grace = 1.2; // respawn protection: cannot be re-eaten instantly
        continue;
      }
      if (h.grace > 0) h.grace -= dt;
      if (h.dx === 0 && h.dy === 0) chooseHunterDir(h);
      const speed = h.mode === 'eyes' ? EYES_SPEED : h.speed;
      const step = speed * dt;
      const prevX = h.x, prevY = h.y;
      h.x += h.dx * step; h.y += h.dy * step;
      let reached = false;
      if (h.dx > 0 && h.x >= Math.floor(prevX) + 1) { h.x = Math.floor(prevX) + 1; reached = true; }
      else if (h.dx < 0 && h.x <= Math.ceil(prevX) - 1) { h.x = Math.ceil(prevX) - 1; reached = true; }
      else if (h.dy > 0 && h.y >= Math.floor(prevY) + 1) { h.y = Math.floor(prevY) + 1; reached = true; }
      else if (h.dy < 0 && h.y <= Math.ceil(prevY) - 1) { h.y = Math.ceil(prevY) - 1; reached = true; }
      if (reached) {
        snap(h);
        chooseHunterDir(h);
      }
    }
  }

  function checkHunterCollisions() {
    const p = state.player;
    for (const h of state.hunters) {
      if (h.exitTimer > 0) continue;
      if (h.grace > 0) continue; // respawn protection
      const d = Math.hypot(h.x - p.x, h.y - p.y);
      if (d > 0.62) continue;
      if (h.mode === 'frightened') {
        const pts = HUNTER_EAT_POINTS[Math.min(state.hunterEatStreak, 3)];
        state.hunterEatStreak += 1;
        state.score += pts;
        popup(h.x, h.y - 0.6, `+${pts}`, '#aefcff', true);
        spawnParticles(h.x, h.y, h.color, 22, 5);
        h.mode = 'eyes';
        h.speed = EYES_SPEED;
        emit(EVENT_HUNTER, { points: pts });
      } else if (h.mode !== 'eyes') {
        die();
        return;
      }
    }
  }

  function updateRelic(dt) {
    state.relicTimer -= dt;
    if (state.relic) {
      state.relic.life -= dt;
      if (state.relic.life <= 0) { state.relic = null; state.relicTimer = RELIC_EVERY; }
      return;
    }
    if (state.relicTimer <= 0) {
      const kinds = ['star', 'gem', 'crown'];
      const kind = kinds[state.relicKindIndex % kinds.length];
      state.relicKindIndex += 1;
      const t = randomFloorTile(state.maze, rng, [state.player]);
      state.relic = { ...t, kind, life: RELIC_LIFETIME };
      state.relicTimer = RELIC_EVERY;
    }
  }

  function updateFx(dt) {
    for (const pt of state.particles) {
      pt.x += pt.vx * dt; pt.y += pt.vy * dt;
      pt.vx *= 0.96; pt.vy *= 0.96; pt.life -= dt;
    }
    state.particles = state.particles.filter((pt) => pt.life > 0);
    for (const pp of state.popups) { pp.y -= dt * 0.9; pp.life -= dt; }
    state.popups = state.popups.filter((pp) => pp.life > 0);
    if (state.shake > 0) state.shake -= dt;
    if (state.waveBanner > 0) state.waveBanner -= dt;
  }

  function update(dt, input) {
    state.time += dt;
    if (state.screen === SCREEN_TITLE) {
      // Attract mode: hunters drift around a full maze behind the title.
      if (!state.maze) { buildWave(1); state.screen = SCREEN_TITLE; }
      updateFx(dt);
      return;
    }
    if (state.screen !== SCREEN_PLAY) { updateFx(dt); return; }
    if (state.deathTimer > 0) {
      state.deathTimer -= dt;
      updateFx(dt);
      if (state.deathTimer <= 0 && state.lives > 0) resetPositions();
      return;
    }
    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) { state.combo = 0; state.multiplier = 1; }
    }
    if (state.prismTimer > 0) {
      state.prismTimer -= dt;
      if (state.prismTimer <= 0) {
        for (const h of state.hunters) if (h.mode === 'frightened') h.mode = 'hunt';
      }
    }
    updatePlayer(dt, input);
    if (state.screen !== SCREEN_PLAY) return; // nextWave or death may have changed it
    updateHunters(dt);
    checkHunterCollisions();
    updateRelic(dt);
    updateFx(dt);
  }

  // Build the first maze immediately so the title screen has a live backdrop.
  buildWave(1);
  state.screen = SCREEN_TITLE;

  return {
    state,
    startGame,
    nextWave,
    update,
    takeEvents,
    setBest(v) { state.best = v; },
    // Test/shot hooks: place the world exactly where a screenshot needs it.
    stageForShot(name) {
      if (name === 'start') {
        state.screen = SCREEN_TITLE;
        return;
      }
      startGame();
      state.waveBanner = 0; // staged shots keep the maze unobstructed
      if (name === 'play') {
        state.score = 1250; state.combo = 23; state.multiplier = 5; state.comboTimer = 1.2;
        const pp = nearestFloor(10, 11);
        state.player.x = pp.x; state.player.y = pp.y; state.player.dx = 1; state.player.dy = 0;
        const spots = [[13, 11], [7, 9], [12, 7], [5, 12]];
        state.hunters.forEach((h, i) => {
          const s = nearestFloor(spots[i][0], spots[i][1]);
          h.x = s.x; h.y = s.y; h.exitTimer = 0;
        });
        const rp = nearestFloor(15, 5);
        state.relic = { x: rp.x, y: rp.y, kind: 'gem', life: 8 };
        popup(9, 9, 'COMBO x5', '#ffd94d', true);
        popup(13, 10, '+50', '#39e6ff');
      }
      if (name === 'prism') {
        state.score = 3420; state.combo = 31; state.multiplier = 7; state.comboTimer = 1.4;
        state.prismTimer = 6.2;
        const pp = nearestFloor(10, 11);
        state.player.x = pp.x; state.player.y = pp.y; state.player.dx = -1; state.player.dy = 0;
        const spots = [[8, 11], [12, 9], [9, 13], [14, 11]];
        for (const h of state.hunters) { h.mode = 'frightened'; h.exitTimer = 0; }
        state.hunters.forEach((h, i) => {
          const s = nearestFloor(spots[i][0], spots[i][1]);
          h.x = s.x; h.y = s.y;
        });
        const rp = nearestFloor(4, 4);
        state.relic = { x: rp.x, y: rp.y, kind: 'star', life: 8 };
        popup(8, 10, '+400', '#aefcff', true);
        popup(10, 8, 'PRISM! EAT THE SHADOWS', '#ff5df2', true);
        spawnParticles(8, 11, '#ff5df2', 18, 4);
      }
      if (name === 'chase') {
        state.wave = 3;
        buildWave(3);
        state.screen = SCREEN_PLAY;
        state.score = 6840; state.lives = 1; state.combo = 12; state.multiplier = 3; state.comboTimer = 0.9;
        const pp = nearestFloor(10, 12);
        state.player.x = pp.x; state.player.y = pp.y; state.player.dx = 1; state.player.dy = 0;
        const spots = [[8, 12], [11, 10], [9, 13], [13, 12]];
        state.hunters.forEach((h, i) => {
          const s = nearestFloor(spots[i][0], spots[i][1]);
          h.x = s.x; h.y = s.y; h.exitTimer = 0;
        });
        const rp = nearestFloor(16, 3);
        state.relic = { x: rp.x, y: rp.y, kind: 'crown', life: 7 };
        state.waveBanner = 0;
        popup(9, 10, 'COMBO x3', '#ffd94d', true);
      }
      if (name === 'end') {
        state.score = 8420; state.best = 8420; state.lives = 0; state.wave = 3;
        state.screen = SCREEN_OVER;
      }
    },
  };
}
