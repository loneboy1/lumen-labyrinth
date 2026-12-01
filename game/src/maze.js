// Maze generation: recursive backtracker over a cell grid, carved into a tile
// grid where 1 = wall, 0 = floor. Every wave re-seeds, so no two mazes play
// alike. The hunter den sits in the middle; the player spawns below it.

import { COLS, ROWS } from './config.js';

export function generateMaze(rng) {
  // Tile grid starts solid wall.
  const grid = Array.from({ length: ROWS }, () => new Array(COLS).fill(1));
  const cellCols = (COLS - 1) / 2;
  const cellRows = (ROWS - 1) / 2;
  const visited = Array.from({ length: cellRows }, () => new Array(cellCols).fill(false));
  const stack = [[0, 0]];
  visited[0][0] = true;
  while (stack.length > 0) {
    const [cx, cy] = stack[stack.length - 1];
    const neighbours = [];
    if (cx > 0 && !visited[cy][cx - 1]) neighbours.push([cx - 1, cy, -1, 0]);
    if (cx < cellCols - 1 && !visited[cy][cx + 1]) neighbours.push([cx + 1, cy, 1, 0]);
    if (cy > 0 && !visited[cy - 1][cx]) neighbours.push([cx, cy - 1, 0, -1]);
    if (cy < cellRows - 1 && !visited[cy + 1][cx]) neighbours.push([cx, cy + 1, 0, 1]);
    if (neighbours.length === 0) { stack.pop(); continue; }
    const [nx, ny, dx, dy] = rng.pick(neighbours);
    visited[ny][nx] = true;
    grid[cy * 2 + 1 + dy][cx * 2 + 1 + dx] = 0; // knock the wall between
    grid[ny * 2 + 1][nx * 2 + 1] = 0;
    stack.push([nx, ny]);
  }

  // Punch a few loops so the maze is a labyrinth, not a single corridor:
  // hunters need alternate routes to cut the player off.
  for (let i = 0; i < 10; i++) {
    const x = 1 + rng.int(COLS - 2);
    const y = 1 + rng.int(ROWS - 2);
    if (grid[y][x] === 1) {
      const open = (grid[y - 1][x] === 0) + (grid[y + 1][x] === 0) + (grid[y][x - 1] === 0) + (grid[y][x + 1] === 0);
      if (open >= 2) grid[y][x] = 0;
    }
  }

  // Hunter den: a 3-wide pocket in the exact centre, open to the maze.
  const denY = Math.floor(ROWS / 2);
  const denX = Math.floor(COLS / 2);
  grid[denY][denX - 1] = 0; grid[denY][denX] = 0; grid[denY][denX + 1] = 0;
  grid[denY - 1][denX] = 0; // den door
  grid[denY + 1][denX] = 0;

  return {
    grid,
    den: { x: denX, y: denY },
    spawn: { x: denX, y: ROWS - 2 },
  };
}

export function isWall(maze, x, y) {
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return true;
  return maze.grid[y][x] === 1;
}

// Every floor tile that can hold an orb, except the den and the spawn pocket.
export function orbTiles(maze) {
  const out = [];
  for (let y = 1; y < ROWS - 1; y++) {
    for (let x = 1; x < COLS - 1; x++) {
      if (maze.grid[y][x] !== 0) continue;
      if (Math.abs(y - maze.den.y) <= 1 && Math.abs(x - maze.den.x) <= 1) continue;
      if (y >= ROWS - 3 && Math.abs(x - maze.spawn.x) <= 1) continue;
      out.push({ x, y });
    }
  }
  return out;
}

// Four prism spots: the floor tiles nearest the four inner corners.
export function prismTiles(maze) {
  const spots = [];
  const corners = [[1, 1], [COLS - 2, 1], [1, ROWS - 2], [COLS - 2, ROWS - 2]];
  for (const [cx, cy] of corners) {
    let best = null; let bestD = Infinity;
    for (let y = 1; y < ROWS - 1; y++) {
      for (let x = 1; x < COLS - 1; x++) {
        if (maze.grid[y][x] !== 0) continue;
        const d = Math.abs(x - cx) + Math.abs(y - cy);
        if (d < bestD) { bestD = d; best = { x, y }; }
      }
    }
    if (best) spots.push(best);
  }
  return spots;
}

export function randomFloorTile(maze, rng, avoid) {
  for (let tries = 0; tries < 200; tries++) {
    const x = 1 + rng.int(COLS - 2);
    const y = 1 + rng.int(ROWS - 2);
    if (maze.grid[y][x] !== 0) continue;
    if (avoid && avoid.some((a) => a.x === x && a.y === y)) continue;
    if (Math.abs(y - maze.den.y) <= 1 && Math.abs(x - maze.den.x) <= 1) continue;
    return { x, y };
  }
  return { x: maze.spawn.x, y: maze.spawn.y - 2 };
}
