// Keyboard + mouse steering. Arrows/WASD queue a direction; clicking a maze
// tile steers the wisp toward it (greedy, re-decided at every tile centre).
// Enter starts, P pauses, M mutes, R restarts from game over.

import { MAZE_X, MAZE_Y, TILE, COLS, ROWS } from './config.js';

export const ACTION_CONFIRM = 'confirm';
export const ACTION_PAUSE = 'pause';
export const ACTION_MUTE = 'mute';
export const ACTION_RESTART = 'restart';

const DIRS = {
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
};

export function createInput(canvas, onAction) {
  let queued = null;       // [dx, dy] from keys, consumed by the world
  let clickTarget = null;  // {x, y} tile from a mouse click
  const keyHandler = (e) => {
    if (DIRS[e.code]) { queued = DIRS[e.code]; clickTarget = null; e.preventDefault(); return; }
    if (e.code === 'Enter' || e.code === 'Space') { onAction(ACTION_CONFIRM); e.preventDefault(); }
    if (e.code === 'KeyP') onAction(ACTION_PAUSE);
    if (e.code === 'KeyM') onAction(ACTION_MUTE);
    if (e.code === 'KeyR') onAction(ACTION_RESTART);
  };
  window.addEventListener('keydown', keyHandler);

  canvas.addEventListener('pointerdown', (e) => {
    const rect = canvas.getBoundingClientRect();
    const px = (e.clientX - rect.left) * (canvas.width / rect.width);
    const py = (e.clientY - rect.top) * (canvas.height / rect.height);
    // Convert to maze tile coordinates; clicks outside the maze are ignored.
    const tx = Math.floor((px - MAZE_X) / TILE);
    const ty = Math.floor((py - MAZE_Y) / TILE);
    if (tx >= 0 && tx < COLS && ty >= 0 && ty < ROWS) clickTarget = { x: tx, y: ty };
  });

  return {
    takeQueued() { const d = queued; queued = null; return d; },
    peekQueued() { return queued; },
    takeClickTarget() { const t = clickTarget; clickTarget = null; return t; },
    destroy() { window.removeEventListener('keydown', keyHandler); },
  };
}
