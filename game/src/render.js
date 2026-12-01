// Renderer: everything the player sees. The maze walls are pre-rendered once
// per wave to an offscreen canvas (neon glow is expensive); orbs, wisps,
// particles, popups and the HUD paint fresh every frame. Dense + bright is
// the point: every frame should read as a packed neon labyrinth.

import {
  TILE, COLS, ROWS, CANVAS_W, CANVAS_H, MAZE_X, MAZE_Y, PRISM_SECONDS,
  PALETTE, COMBO_WINDOW,
} from './config.js';
import { isWall } from './maze.js';
import { SCREEN_TITLE, SCREEN_PLAY, SCREEN_PAUSED, SCREEN_OVER } from './world.js';

function tileCenterX(tx) { return MAZE_X + (tx + 0.5) * TILE; }
function tileCenterY(ty) { return MAZE_Y + (ty + 0.5) * TILE; }

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = CANVAS_W;
  canvas.height = CANVAS_H;
  let mazeLayer = null;
  let mazeRef = null;

  function buildMazeLayer(maze) {
    const off = document.createElement('canvas');
    off.width = CANVAS_W; off.height = CANVAS_H;
    const c = off.getContext('2d');
    // Floor: deep blue-black with a faint checker so corridors read as space.
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if (maze.grid[y][x] === 0) {
          c.fillStyle = (x + y) % 2 === 0 ? '#070b1d' : '#080d22';
          c.fillRect(MAZE_X + x * TILE, MAZE_Y + y * TILE, TILE, TILE);
        }
      }
    }
    // Walls: solid neon blocks with a hot core line on every floor-facing edge.
    c.shadowColor = PALETTE.wall;
    c.shadowBlur = 18;
    c.fillStyle = PALETTE.wallDark;
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if (maze.grid[y][x] === 1) {
          c.fillRect(MAZE_X + x * TILE + 1, MAZE_Y + y * TILE + 1, TILE - 2, TILE - 2);
        }
      }
    }
    c.shadowBlur = 0;
    c.strokeStyle = PALETTE.wall;
    c.lineWidth = 3;
    c.lineCap = 'round';
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if (maze.grid[y][x] !== 1) continue;
        const px = MAZE_X + x * TILE, py = MAZE_Y + y * TILE;
        if (!isWall(maze, x, y - 1)) { c.beginPath(); c.moveTo(px + 2, py + 2); c.lineTo(px + TILE - 2, py + 2); c.stroke(); }
        if (!isWall(maze, x, y + 1)) { c.beginPath(); c.moveTo(px + 2, py + TILE - 2); c.lineTo(px + TILE - 2, py + TILE - 2); c.stroke(); }
        if (!isWall(maze, x - 1, y)) { c.beginPath(); c.moveTo(px + 2, py + 2); c.lineTo(px + 2, py + TILE - 2); c.stroke(); }
        if (!isWall(maze, x + 1, y)) { c.beginPath(); c.moveTo(px + TILE - 2, py + 2); c.lineTo(px + TILE - 2, py + TILE - 2); c.stroke(); }
      }
    }
    // Hot corner dots where wall edges meet, for a circuit-board feel.
    c.fillStyle = PALETTE.wallHot;
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if (maze.grid[y][x] !== 1) continue;
        if (!isWall(maze, x, y - 1) && !isWall(maze, x - 1, y)) {
          c.beginPath(); c.arc(MAZE_X + x * TILE + 2, MAZE_Y + y * TILE + 2, 2.5, 0, Math.PI * 2); c.fill();
        }
      }
    }
    return off;
  }

  function drawBackground(t) {
    const g = ctx.createRadialGradient(CANVAS_W / 2, CANVAS_H / 2, 80, CANVAS_W / 2, CANVAS_H / 2, 760);
    g.addColorStop(0, '#0a1030');
    g.addColorStop(1, PALETTE.bg);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    // Drifting star dust.
    ctx.fillStyle = 'rgba(160, 200, 255, 0.35)';
    for (let i = 0; i < 40; i++) {
      const sx = (i * 173.3 + t * 6) % CANVAS_W;
      const sy = (i * 97.7 + t * 3) % CANVAS_H;
      ctx.fillRect(sx, sy, 2, 2);
    }
  }

  function drawOrbs(s) {
    const pulse = 0.75 + Math.sin(s.time * 5) * 0.25;
    for (const [key, kind] of s.orbs) {
      const x = key % COLS, y = Math.floor(key / COLS);
      const cx = tileCenterX(x), cy = tileCenterY(y);
      if (kind === 'lumen') {
        ctx.save();
        ctx.shadowColor = PALETTE.lumen; ctx.shadowBlur = 16;
        ctx.fillStyle = PALETTE.lumen;
        ctx.beginPath(); ctx.arc(cx, cy, 7 + pulse * 1.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff7cc';
        ctx.beginPath(); ctx.arc(cx, cy, 3.5, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      } else {
        ctx.save();
        ctx.shadowColor = PALETTE.orb; ctx.shadowBlur = 8;
        ctx.fillStyle = PALETTE.orb;
        ctx.globalAlpha = 0.65 + pulse * 0.35;
        ctx.beginPath(); ctx.arc(cx, cy, 3.2, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    }
    // Prisms: spinning magenta diamonds at the corners.
    for (const key of s.prisms) {
      const x = key % COLS, y = Math.floor(key / COLS);
      const cx = tileCenterX(x), cy = tileCenterY(y);
      const r = 13 + Math.sin(s.time * 4) * 2;
      ctx.save();
      ctx.translate(cx, cy); ctx.rotate(s.time * 1.5);
      ctx.shadowColor = PALETTE.prism; ctx.shadowBlur = 20;
      ctx.fillStyle = PALETTE.prism;
      ctx.beginPath();
      ctx.moveTo(0, -r); ctx.lineTo(r * 0.7, 0); ctx.lineTo(0, r); ctx.lineTo(-r * 0.7, 0);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.45); ctx.lineTo(r * 0.3, 0); ctx.lineTo(0, r * 0.45); ctx.lineTo(-r * 0.3, 0);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }

  function drawRelic(s) {
    if (!s.relic) return;
    const r = s.relic;
    const cx = tileCenterX(r.x), cy = tileCenterY(r.y);
    const blink = r.life < 3 ? (Math.sin(s.time * 12) > 0 ? 1 : 0.25) : 1;
    const color = r.kind === 'star' ? PALETTE.relicStar : r.kind === 'gem' ? PALETTE.relicGem : PALETTE.relicCrown;
    ctx.save();
    ctx.globalAlpha = blink;
    ctx.translate(cx, cy);
    ctx.shadowColor = color; ctx.shadowBlur = 22;
    ctx.fillStyle = color;
    ctx.strokeStyle = color; ctx.lineWidth = 2.5;
    if (r.kind === 'star') {
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const rad = i % 2 === 0 ? 13 : 5.5;
        ctx[i === 0 ? 'moveTo' : 'lineTo'](Math.cos(a) * rad, Math.sin(a) * rad);
      }
      ctx.closePath(); ctx.fill();
    } else if (r.kind === 'gem') {
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-8, -8, 16, 16);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-3, -3, 6, 6);
    } else {
      ctx.beginPath();
      ctx.moveTo(-12, 8); ctx.lineTo(-12, -4); ctx.lineTo(-6, 3); ctx.lineTo(0, -9);
      ctx.lineTo(6, 3); ctx.lineTo(12, -4); ctx.lineTo(12, 8); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    // Label under the relic so its value is obvious.
    ctx.save();
    ctx.font = 'bold 11px "Trebuchet MS", Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = color;
    ctx.fillText(r.kind.toUpperCase(), cx, cy + 28);
    ctx.restore();
  }

  function drawWisp(x, y, radius, body, glow, eyes, lookX, lookY, scared) {
    const cx = tileCenterX(x), cy = tileCenterY(y);
    ctx.save();
    // Outer glow halo.
    const halo = ctx.createRadialGradient(cx, cy, 2, cx, cy, radius * 2.4);
    halo.addColorStop(0, glow);
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(cx, cy, radius * 2.4, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    // Body: a soft blob with a wavy skirt.
    ctx.shadowColor = glow; ctx.shadowBlur = 18;
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(cx, cy - 2, radius, Math.PI, 0);
    const waves = 3;
    for (let i = 0; i <= waves * 2; i++) {
      const wx = cx + radius - (i * 2 * radius) / (waves * 2);
      const wy = cy + radius - 2 + (i % 2 === 0 ? 0 : 5);
      ctx.lineTo(wx, wy);
    }
    ctx.closePath(); ctx.fill();
    ctx.shadowBlur = 0;
    // Eyes.
    const ex = lookX * 3, ey = lookY * 3;
    const eyeY = cy - 4;
    for (const side of [-1, 1]) {
      const exx = cx + side * 6 + ex;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(exx, eyeY, scared ? 5 : 4.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#101830';
      ctx.beginPath(); ctx.arc(exx + ex * 0.5, eyeY + ey * 0.5, 2.2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function drawPlayer(s) {
    const p = s.player;
    if (!p) return;
    // Trail ribbon: fading light behind the wisp.
    for (let i = s.trail.length - 1; i >= 0; i--) {
      const t = s.trail[i];
      const a = (1 - i / s.trail.length) * 0.35;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = PALETTE.player;
      ctx.beginPath(); ctx.arc(tileCenterX(t.x), tileCenterY(t.y), 12 - i * 0.5, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    const bob = Math.sin(s.time * 8) * 1.5;
    drawWisp(p.x, p.y + bob / TILE, 15, '#d9fbff', PALETTE.player,
      true, p.dx || 0, p.dy || 0, false);
    // Bright core.
    ctx.save();
    ctx.shadowColor = '#ffffff'; ctx.shadowBlur = 22;
    ctx.fillStyle = PALETTE.playerCore;
    ctx.beginPath(); ctx.arc(tileCenterX(p.x), tileCenterY(p.y) + bob, 5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawHunters(s) {
    for (const h of s.hunters) {
      if (h.exitTimer > 0 && h.y === s.maze.den.y) {
        // Still inside the den: draw it peeking out, dimmed.
        ctx.save(); ctx.globalAlpha = 0.85;
      }
      const frightened = h.mode === 'frightened';
      const flashing = frightened && s.prismTimer < 2 && Math.sin(s.time * 16) > 0;
      if (h.mode === 'eyes') {
        // Just the eyes, rushing home.
        const cx = tileCenterX(h.x), cy = tileCenterY(h.y);
        ctx.save();
        ctx.fillStyle = '#ffffff';
        for (const side of [-1, 1]) {
          ctx.beginPath(); ctx.arc(cx + side * 6, cy - 4, 4, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = h.color;
        for (const side of [-1, 1]) {
          ctx.beginPath(); ctx.arc(cx + side * 6, cy - 4, 2, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
        continue;
      }
      const body = frightened ? (flashing ? '#ffffff' : '#bfe9ff') : h.color;
      const glow = frightened ? '#9fdcff' : h.glow;
      drawWisp(h.x, h.y, 15, body, glow, true, h.dx || 0, h.dy || 0, frightened);
      // Name tag under each hunter so the four personalities read on screen.
      ctx.save();
      ctx.font = 'bold 10px "Trebuchet MS", Verdana, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = frightened ? '#dff6ff' : h.glow;
      ctx.fillText(frightened ? 'YUM!' : h.name, tileCenterX(h.x), tileCenterY(h.y) + 30);
      ctx.restore();
      if (h.exitTimer > 0 && h.y === s.maze.den.y) ctx.restore();
    }
  }

  function drawParticles(s) {
    for (const pt of s.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, pt.life / pt.max);
      ctx.fillStyle = pt.color;
      ctx.shadowColor = pt.color; ctx.shadowBlur = 8;
      ctx.beginPath(); ctx.arc(tileCenterX(pt.x), tileCenterY(pt.y), pt.size, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }

  function drawPopups(s) {
    for (const pp of s.popups) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, pp.life * 2);
      ctx.font = pp.big ? 'bold 24px "Trebuchet MS", Verdana, sans-serif' : 'bold 17px "Trebuchet MS", Verdana, sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(2,4,16,0.9)';
      const cx = tileCenterX(pp.x), cy = tileCenterY(pp.y);
      ctx.strokeText(pp.text, cx, cy);
      ctx.fillStyle = pp.color;
      ctx.fillText(pp.text, cx, cy);
      ctx.restore();
    }
  }

  function drawHeart(x, y, size, filled) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size / 16, size / 16);
    ctx.beginPath();
    ctx.moveTo(0, 5);
    ctx.bezierCurveTo(-9, -3, -5, -10, 0, -4);
    ctx.bezierCurveTo(5, -10, 9, -3, 0, 5);
    ctx.closePath();
    ctx.fillStyle = filled ? '#ff4d6d' : 'rgba(255,77,109,0.25)';
    ctx.shadowColor = '#ff4d6d'; ctx.shadowBlur = filled ? 10 : 0;
    ctx.fill();
    ctx.restore();
  }

  function drawHUD(s) {
    // Top bar: lives left, score centre, wave right. Always legible.
    ctx.save();
    ctx.textBaseline = 'middle';
    // Lives.
    ctx.font = 'bold 15px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillStyle = PALETTE.dim;
    ctx.textAlign = 'left';
    ctx.fillText('LIVES', 24, 26);
    for (let i = 0; i < 3; i++) drawHeart(84 + i * 26, 26, 15, i < s.lives);
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(`x${s.lives}`, 168, 26);
    // Best, under the lives so it never collides with the combo meter.
    ctx.fillStyle = PALETTE.dim;
    ctx.font = 'bold 13px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillText(`BEST ${String(Math.max(s.best, s.score)).padStart(6, '0')}`, 24, 50);
    // Score, centre, biggest text on the HUD.
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.dim;
    ctx.font = 'bold 14px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillText('SCORE', CANVAS_W / 2, 16);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px "Courier New", monospace';
    ctx.shadowColor = PALETTE.orb; ctx.shadowBlur = 14;
    ctx.fillText(String(s.score).padStart(6, '0'), CANVAS_W / 2, 42);
    ctx.shadowBlur = 0;
    // Wave, right.
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.dim;
    ctx.font = 'bold 15px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillText('WAVE', CANVAS_W - 24, 18);
    ctx.fillStyle = '#ffd94d';
    ctx.font = 'bold 30px "Courier New", monospace';
    ctx.fillText(String(s.wave), CANVAS_W - 24, 44);
    // Combo meter under the score (bar y=54, label y=70 — clear of the maze).
    if (s.combo > 1) {
      const bw = 180, bx = CANVAS_W / 2 - bw / 2, by = 54;
      ctx.fillStyle = 'rgba(255,217,77,0.18)';
      ctx.fillRect(bx, by, bw, 7);
      ctx.fillStyle = '#ffd94d';
      ctx.shadowColor = '#ffd94d'; ctx.shadowBlur = 8;
      ctx.fillRect(bx, by, bw * (s.comboTimer / COMBO_WINDOW), 7);
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#ffd94d';
      ctx.font = 'bold 13px "Trebuchet MS", Verdana, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`COMBO x${s.multiplier}  (${s.combo} CHAIN)`, CANVAS_W / 2, by + 16);
    }
    // Prism countdown.
    if (s.prismTimer > 0) {
      const bw = 220, bx = CANVAS_W / 2 - bw / 2, by = CANVAS_H - 26;
      ctx.fillStyle = 'rgba(255,93,242,0.25)';
      ctx.fillRect(bx, by, bw, 8);
      ctx.fillStyle = PALETTE.prism;
      ctx.shadowColor = PALETTE.prism; ctx.shadowBlur = 10;
      ctx.fillRect(bx, by, bw * (s.prismTimer / PRISM_SECONDS), 8);
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#ff9df7';
      ctx.font = 'bold 13px "Trebuchet MS", Verdana, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('PRISM POWER — EAT THE SHADOWS!', CANVAS_W / 2, by - 10);
    }
    ctx.restore();
  }

  function drawWaveBanner(s) {
    if (s.waveBanner <= 0 || !s.waveBannerText) return;
    ctx.save();
    ctx.globalAlpha = Math.min(1, s.waveBanner);
    ctx.textAlign = 'center';
    ctx.font = 'bold 44px "Trebuchet MS", Verdana, sans-serif';
    ctx.lineWidth = 7; ctx.strokeStyle = 'rgba(2,4,16,0.95)';
    ctx.strokeText(s.waveBannerText, CANVAS_W / 2, CANVAS_H / 2 - 40);
    ctx.fillStyle = '#ffd94d';
    ctx.shadowColor = '#ffd94d'; ctx.shadowBlur = 24;
    ctx.fillText(s.waveBannerText, CANVAS_W / 2, CANVAS_H / 2 - 40);
    ctx.restore();
  }

  function drawTitle(s) {
    // Dim the live maze behind the title, then the title itself.
    ctx.save();
    ctx.fillStyle = 'rgba(3,5,14,0.72)';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    // Decorative drifting wisps across the title screen.
    for (let i = 0; i < 5; i++) {
      const wx = ((s.time * 30 * (i % 2 === 0 ? 1 : -1) + i * 260) % (CANVAS_W + 200) + CANVAS_W + 200) % (CANVAS_W + 200) - 100;
      const wy = 150 + i * 90 + Math.sin(s.time * 2 + i * 2) * 14;
      const cols = ['#39e6ff', '#ff5df2', '#ffd94d', '#b45cff', '#3dff8e'];
      ctx.save();
      ctx.globalAlpha = 0.8;
      ctx.shadowColor = cols[i]; ctx.shadowBlur = 24;
      ctx.fillStyle = cols[i];
      ctx.beginPath(); ctx.arc(wx, wy, 10, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    ctx.textAlign = 'center';
    ctx.font = 'bold 88px "Trebuchet MS", Verdana, sans-serif';
    ctx.lineWidth = 10; ctx.strokeStyle = 'rgba(2,4,16,0.95)';
    ctx.strokeText('LUMEN', CANVAS_W / 2, 250);
    ctx.fillStyle = '#aefcff';
    ctx.shadowColor = '#39e6ff'; ctx.shadowBlur = 34;
    ctx.fillText('LUMEN', CANVAS_W / 2, 250);
    ctx.strokeText('LABYRINTH', CANVAS_W / 2, 340);
    ctx.fillStyle = '#ff5df2';
    ctx.shadowColor = '#ff5df2'; ctx.shadowBlur = 34;
    ctx.fillText('LABYRINTH', CANVAS_W / 2, 340);
    ctx.shadowBlur = 0;
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 21px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillText('Guide the light-wisp. Eat every lumen orb. Chain combos. Dodge the shadows.', CANVAS_W / 2, 400);
    ctx.fillStyle = '#ffd94d';
    ctx.font = 'bold 18px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillText('Grab a PRISM to turn the tables — then eat the hunters for 200 / 400 / 800 / 1600!', CANVAS_W / 2, 432);
    ctx.fillStyle = PALETTE.dim;
    ctx.font = '16px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillText('ARROWS / WASD to move  •  CLICK a tile to steer  •  P pause  •  M mute', CANVAS_W / 2, 480);
    const blink = Math.sin(s.time * 4) > -0.2;
    if (blink) {
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 30px "Trebuchet MS", Verdana, sans-serif';
      ctx.shadowColor = '#ffffff'; ctx.shadowBlur = 16;
      ctx.fillText('— PRESS ENTER TO PLAY —', CANVAS_W / 2, 545);
      ctx.shadowBlur = 0;
    }
    if (s.best > 0) {
      ctx.fillStyle = PALETTE.dim;
      ctx.font = 'bold 16px "Trebuchet MS", Verdana, sans-serif';
      ctx.fillText(`BEST SCORE  ${s.best}`, CANVAS_W / 2, 600);
    }
    ctx.restore();
  }

  function drawPaused(s) {
    ctx.save();
    ctx.fillStyle = 'rgba(3,5,14,0.66)';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.textAlign = 'center';
    ctx.font = 'bold 64px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = '#39e6ff'; ctx.shadowBlur = 26;
    ctx.fillText('PAUSED', CANVAS_W / 2, CANVAS_H / 2 - 10);
    ctx.shadowBlur = 0;
    ctx.font = 'bold 20px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillStyle = PALETTE.dim;
    ctx.fillText('Press P to resume', CANVAS_W / 2, CANVAS_H / 2 + 40);
    ctx.restore();
  }

  function drawGameOver(s) {
    ctx.save();
    ctx.fillStyle = 'rgba(3,5,14,0.78)';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.textAlign = 'center';
    ctx.font = 'bold 84px "Trebuchet MS", Verdana, sans-serif';
    ctx.lineWidth = 10; ctx.strokeStyle = 'rgba(2,4,16,0.95)';
    ctx.strokeText('GAME OVER', CANVAS_W / 2, 230);
    ctx.fillStyle = '#ff4d6d';
    ctx.shadowColor = '#ff4d6d'; ctx.shadowBlur = 34;
    ctx.fillText('GAME OVER', CANVAS_W / 2, 230);
    ctx.shadowBlur = 0;
    ctx.fillStyle = PALETTE.dim;
    ctx.font = 'bold 20px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillText('FINAL SCORE', CANVAS_W / 2, 320);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 96px "Courier New", monospace';
    ctx.shadowColor = '#ffd94d'; ctx.shadowBlur = 30;
    ctx.fillText(String(s.score), CANVAS_W / 2, 420);
    ctx.shadowBlur = 0;
    ctx.fillStyle = s.score >= s.best && s.score > 0 ? '#ffd94d' : PALETTE.dim;
    ctx.font = 'bold 22px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillText(
      s.score >= s.best && s.score > 0 ? `★ NEW BEST!  BEST ${s.best} ★` : `BEST  ${s.best}`,
      CANVAS_W / 2, 480,
    );
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 19px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillText(`You reached WAVE ${s.wave} — the labyrinth re-seeds every wave.`, CANVAS_W / 2, 530);
    const blink = Math.sin(s.time * 4) > -0.2;
    if (blink) {
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 26px "Trebuchet MS", Verdana, sans-serif';
      ctx.fillText('— PRESS R OR ENTER TO PLAY AGAIN —', CANVAS_W / 2, 600);
    }
    ctx.restore();
  }

  function draw(state) {
    const s = state;
    ctx.save();
    if (s.shake > 0) {
      const mag = s.shake * 14;
      ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
    }
    drawBackground(s.time);
    if (s.maze) {
      if (mazeRef !== s.maze) { mazeLayer = buildMazeLayer(s.maze); mazeRef = s.maze; }
      ctx.drawImage(mazeLayer, 0, 0);
      drawOrbs(s);
      drawRelic(s);
      if (s.screen !== SCREEN_TITLE) drawPlayer(s);
      drawHunters(s);
      drawParticles(s);
      drawPopups(s);
    }
    if (s.screen === SCREEN_PLAY || s.screen === SCREEN_PAUSED) drawHUD(s);
    if (s.screen === SCREEN_PLAY) drawWaveBanner(s);
    if (s.screen === SCREEN_TITLE) drawTitle(s);
    if (s.screen === SCREEN_PAUSED) drawPaused(s);
    if (s.screen === SCREEN_OVER) drawGameOver(s);
    ctx.restore();
  }

  return { draw };
}
