// Lumen Labyrinth — boot and the one loop. Input is read every frame, the world
// advances in fixed 1/60 s steps (several in a slow frame, none in a fast one),
// and the renderer paints what is there. Four screens: title, play, paused,
// game over. ?shot=start|play|prism|chase|end stages a screenshot scene instead
// of running the loop; ?seed=N pins the maze.

import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_EAT, EVENT_OVER, EVENT_WAVE, EVENT_PRISM, EVENT_RELIC, EVENT_HUNTER, EVENT_DEATH, SCREEN_TITLE, SCREEN_PLAY, SCREEN_PAUSED, SCREEN_OVER } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_MUTE, ACTION_RESTART, createInput } from './input.js';
import { createRenderer } from './render.js';
import { createAudio } from './audio.js';
import { runShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();
const input = createInput(canvas, onAction);

function readBest() {
  try { return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0; } catch { return 0; }
}
function saveBest(value) {
  try { window.localStorage.setItem(BEST_KEY, String(value)); } catch { /* storage off: best lasts this visit */ }
}

world.setBest(readBest());
// Debug hook for local play-testing (read-only state inspection).
window.__world = world;

// Auto-pause when the tab is hidden, so a stray click away never costs a life.
document.addEventListener('visibilitychange', () => {
  if (document.hidden && world.state.screen === SCREEN_PLAY) {
    world.state.screen = SCREEN_PAUSED;
    announce('Paused');
  }
});

function announce(text) { status.textContent = text; }

function onAction(action) {
  audio.unlock();
  const s = world.state;
  if (action === ACTION_MUTE) {
    const muted = audio.toggleMute();
    announce(muted ? 'Sound off' : 'Sound on');
    return;
  }
  if (action === ACTION_PAUSE) {
    if (s.screen === SCREEN_PLAY) { s.screen = SCREEN_PAUSED; announce('Paused'); }
    else if (s.screen === SCREEN_PAUSED) { s.screen = SCREEN_PLAY; announce('Resumed'); }
    return;
  }
  if (action === ACTION_RESTART) {
    if (s.screen === SCREEN_OVER) { world.startGame(); audio.start(); announce('New game'); }
    return;
  }
  if (action === ACTION_CONFIRM) {
    if (s.screen === SCREEN_TITLE) { world.startGame(); audio.start(); announce('Game started'); }
    else if (s.screen === SCREEN_OVER) { world.startGame(); audio.start(); announce('New game'); }
  }
}

function handleEvents(events) {
  for (const e of events) {
    if (e.type === EVENT_EAT) {
      if (e.data.kind === 'lumen') audio.lumen();
      else audio.orb(e.data.combo);
    }
    if (e.type === EVENT_PRISM) audio.prism();
    if (e.type === EVENT_RELIC) audio.relic();
    if (e.type === EVENT_HUNTER) audio.eatHunter();
    if (e.type === EVENT_DEATH) audio.death();
    if (e.type === EVENT_WAVE) { audio.wave(); announce(`Wave ${e.data.wave}`); }
    if (e.type === EVENT_OVER) {
      saveBest(world.state.best);
      announce(`Game over. Final score ${e.data.score}`);
    }
  }
}

if (shot) {
  runShot(shot, renderer, world);
} else {
  let last = performance.now();
  let acc = 0;
  function frame(now) {
    const elapsed = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    acc += elapsed;
    while (acc >= STEP) {
      world.update(STEP, input);
      handleEvents(world.takeEvents());
      acc -= STEP;
    }
    renderer.draw(world.state);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
