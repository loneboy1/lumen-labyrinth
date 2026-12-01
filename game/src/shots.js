// Screenshot staging: ?shot=start|play|prism|chase|end (with &seed=N) puts the
// game into a fixed, busy scene, paints it twice and sets window.__shotReady.
// These are real renders of the game's own code — the same world and renderer
// the player sees, just frozen at a chosen moment.

import { createWorld } from './world.js';

export function stageShot(name, world) {
  world.stageForShot(name);
  // Let one step of motion settle (trail, particles) so the frame is alive.
  world.update(1 / 60, { takeQueued: () => null, takeClickTarget: () => null });
}

export function runShot(name, renderer, world) {
  stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  paint();
}
