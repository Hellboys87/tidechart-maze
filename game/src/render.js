// render.js — draws the whole scene: dusk sea, reef walls, sand corridors,
// flood water, pearls, the golden exit beacon, the cartographer, the HUD
// (timer, steps, pearls, tide gauge, score) and every overlay screen.

import { PALETTE, VIEW, formatTime } from './config.js';
import { isWall, isFlooded } from './maze.js';
import { tileNoise } from './random.js';
import { tideLevel, tideLeft, exploredPercent, gateOpen, scoreBreakdown } from './world.js';
import { drawMinimap, roundRect, star } from './minimap.js';

export function mazeGeometry(maze) {
  const cell = Math.min(VIEW.mazeW / maze.tilesX, VIEW.mazeH / maze.tilesY);
  const w = cell * maze.tilesX;
  const h = cell * maze.tilesY;
  return {
    x: VIEW.mazeX + (VIEW.mazeW - w) / 2,
    y: VIEW.mazeY + (VIEW.mazeH - h) / 2,
    cell,
    w,
    h,
  };
}

export function screenToTile(world, sx, sy) {
  const geo = mazeGeometry(world.maze);
  return {
    x: Math.floor((sx - geo.x) / geo.cell),
    y: Math.floor((sy - geo.y) / geo.cell),
    inside: sx >= geo.x && sx < geo.x + geo.w && sy >= geo.y && sy < geo.y + geo.h,
  };
}

export function drawScene(ctx, world, input) {
  drawSeaBackdrop(ctx, world);
  if (world.maze) {
    drawMaze(ctx, world);
    drawMinimap(ctx, world);
  }
  drawHud(ctx, world);
  if (world.screen === 'title') drawTitle(ctx, world);
  if (world.screen === 'levelComplete') drawLevelComplete(ctx, world);
  if (world.screen === 'victory') drawVictory(ctx, world);
  if (world.screen === 'gameOver') drawGameOver(ctx, world);
  if (input && input.mouse.inside && world.screen === 'playing') drawHoverTile(ctx, world, input.mouse);
}

function drawSeaBackdrop(ctx, world) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  grad.addColorStop(0, '#0a3542');
  grad.addColorStop(0.55, PALETTE.deepWater);
  grad.addColorStop(1, '#04161d');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  // Slow dusk swell lines behind everything.
  ctx.strokeStyle = 'rgba(53,196,181,0.10)';
  ctx.lineWidth = 2;
  for (let row = 0; row < 9; row++) {
    ctx.beginPath();
    for (let x = 0; x <= VIEW.width; x += 32) {
      const y = 90 + row * 86 + Math.sin(x / 150 + world.now * 0.5 + row * 1.7) * 7;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  // A low sun smudge top-left.
  const sun = ctx.createRadialGradient(120, 40, 4, 120, 40, 240);
  sun.addColorStop(0, 'rgba(255,160,90,0.34)');
  sun.addColorStop(1, 'rgba(255,160,90,0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, 520, 320);
}

function drawMaze(ctx, world) {
  const { maze } = world;
  const geo = mazeGeometry(maze);
  const tide = tideLevel(world);
  const cell = geo.cell;

  // Reef slab shadow + frame.
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 26;
  ctx.shadowOffsetY = 8;
  roundRect(ctx, geo.x - 10, geo.y - 10, geo.w + 20, geo.h + 20, 18);
  ctx.fillStyle = '#0d2f3a';
  ctx.fill();
  ctx.restore();
  roundRect(ctx, geo.x - 10, geo.y - 10, geo.w + 20, geo.h + 20, 18);
  ctx.strokeStyle = 'rgba(43,138,148,0.65)';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.save();
  roundRect(ctx, geo.x, geo.y, geo.w, geo.h, 8);
  ctx.clip();

  for (let y = 0; y < maze.tilesY; y++) {
    for (let x = 0; x < maze.tilesX; x++) {
      const sx = geo.x + x * cell;
      const sy = geo.y + y * cell;
      const explored = world.explored[y * maze.tilesX + x] === 1;
      if (isWall(maze, x, y)) drawWallTile(ctx, world, x, y, sx, sy, cell, explored);
      else drawFloorTile(ctx, world, x, y, sx, sy, cell, explored, tide);
    }
  }

  drawFootprints(ctx, world, geo);
  drawRoute(ctx, world, geo);
  drawChalkMarks(ctx, world, geo);
  drawLanding(ctx, world, geo);
  for (const pearl of maze.pearls) {
    if (!pearl.taken && (pearl.seen || world.explored[pearl.y * maze.tilesX + pearl.x])) {
      drawPearl(ctx, world, geo, pearl);
    }
  }
  drawExitGate(ctx, world, geo);
  drawSplashes(ctx, world, geo);
  drawPlayer(ctx, world, geo);
  drawSparkles(ctx, world, geo);
  drawPulse(ctx, world, geo);
  drawFogVignette(ctx, world, geo);
  ctx.restore();

  // The beacon column rises over the frame so the exit is findable at a glance.
  drawBeacon(ctx, world, geo);
}

function drawWallTile(ctx, world, x, y, sx, sy, cell, explored) {
  const n = tileNoise(x, y, 3);
  ctx.fillStyle = explored ? PALETTE.reefWall : '#0d303c';
  ctx.fillRect(sx, sy, cell + 0.7, cell + 0.7);
  if (!explored) return;
  // Sunlit reef top with coral flecks, offset toward the light.
  ctx.fillStyle = PALETTE.reefWallTop;
  const inset = cell * 0.14;
  roundRect(ctx, sx + inset, sy + inset * 0.7, cell - inset * 2, cell - inset * 1.5, cell * 0.22);
  ctx.fill();
  if (n > 0.72) {
    ctx.fillStyle = n > 0.9 ? PALETTE.coral : 'rgba(255,150,120,0.75)';
    ctx.beginPath();
    ctx.arc(sx + cell * (0.3 + n * 0.4), sy + cell * 0.38, Math.max(1.6, cell * 0.09), 0, Math.PI * 2);
    ctx.fill();
  }
  if (n < 0.18) {
    ctx.fillStyle = 'rgba(53,196,181,0.5)';
    ctx.beginPath();
    ctx.arc(sx + cell * 0.66, sy + cell * 0.68, Math.max(1.4, cell * 0.07), 0, Math.PI * 2);
    ctx.fill();
  }
  // Foam edge where reef meets a corridor below.
  if (!isWall(world.maze, x, y + 1)) {
    ctx.fillStyle = 'rgba(201,242,236,0.5)';
    ctx.fillRect(sx, sy + cell - Math.max(2, cell * 0.1), cell, Math.max(2, cell * 0.1));
  }
}

function drawFloorTile(ctx, world, x, y, sx, sy, cell, explored, tide) {
  const n = tileNoise(x, y, 17);
  if (!explored) {
    ctx.fillStyle = '#06181f';
    ctx.fillRect(sx, sy, cell + 0.7, cell + 0.7);
    ctx.fillStyle = 'rgba(53,196,181,0.16)';
    ctx.fillRect(sx + cell * 0.2, sy + cell * 0.45, cell * 0.6, Math.max(1.5, cell * 0.07));
    return;
  }
  ctx.fillStyle = n > 0.5 ? PALETTE.sand : PALETTE.sandDark;
  ctx.fillRect(sx, sy, cell + 0.7, cell + 0.7);
  if (n > 0.86) {
    ctx.fillStyle = 'rgba(255,250,235,0.85)';
    ctx.beginPath();
    ctx.ellipse(sx + cell * 0.5, sy + cell * 0.55, cell * 0.13, cell * 0.09, 0.6, 0, Math.PI * 2);
    ctx.fill();
  } else if (n < 0.1) {
    ctx.strokeStyle = 'rgba(150,110,60,0.55)';
    ctx.lineWidth = Math.max(1.2, cell * 0.05);
    ctx.beginPath();
    ctx.arc(sx + cell * 0.5, sy + cell * 0.5, cell * 0.16, 0.4, Math.PI * 1.5);
    ctx.stroke();
  }

  if (isFlooded(world.maze, x, y, tide)) {
    const depth = Math.min(1, (tide - world.maze.flood[y * world.maze.tilesX + x]) * 4 + 0.45);
    ctx.fillStyle = `rgba(22,132,175,${0.62 + depth * 0.36})`;
    ctx.fillRect(sx, sy, cell + 0.7, cell + 0.7);
    const waveY = sy + cell * (0.3 + 0.4 * tileNoise(x, y, 41)) +
      Math.sin(world.now * 2.4 + x * 1.3 + y) * cell * 0.05;
    ctx.strokeStyle = 'rgba(201,242,236,0.75)';
    ctx.lineWidth = Math.max(1.4, cell * 0.06);
    ctx.beginPath();
    ctx.moveTo(sx + cell * 0.12, waveY);
    ctx.quadraticCurveTo(sx + cell * 0.5, waveY - cell * 0.14, sx + cell * 0.88, waveY);
    ctx.stroke();
  }
}

function drawRoute(ctx, world, geo) {
  if (world.route.length === 0) return;
  ctx.save();
  ctx.strokeStyle = 'rgba(255,122,92,0.85)';
  ctx.lineWidth = Math.max(2.4, geo.cell * 0.12);
  ctx.setLineDash([geo.cell * 0.32, geo.cell * 0.24]);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(geo.x + world.player.x * geo.cell, geo.y + world.player.y * geo.cell);
  for (const p of world.route) ctx.lineTo(geo.x + p.x * geo.cell, geo.y + p.y * geo.cell);
  ctx.stroke();
  ctx.restore();
  if (world.waypoint) {
    const cx = geo.x + world.waypoint.x * geo.cell;
    const cy = geo.y + world.waypoint.y * geo.cell;
    const bob = Math.sin(world.now * 5) * 2;
    ctx.fillStyle = PALETTE.coral;
    ctx.beginPath();
    ctx.moveTo(cx, cy - geo.cell * 0.55 + bob);
    ctx.lineTo(cx + geo.cell * 0.5, cy - geo.cell * 0.36 + bob);
    ctx.lineTo(cx, cy - geo.cell * 0.17 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#fff3d6';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy - geo.cell * 0.55 + bob);
    ctx.lineTo(cx, cy + geo.cell * 0.2);
    ctx.stroke();
  }
}

function drawFootprints(ctx, world, geo) {
  const cell = geo.cell;
  for (const print of world.footprints) {
    const age = Math.min(1, (world.now - print.born) / print.life);
    const fade = (1 - age) * (1 - age);
    const cx = geo.x + print.x * cell;
    const cy = geo.y + print.y * cell;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(print.angle);
    if (print.wet) {
      // A foam ring where the boot broke the floodwater.
      ctx.strokeStyle = `rgba(201,242,236,${0.9 * fade})`;
      ctx.lineWidth = Math.max(1.8, cell * 0.07);
      ctx.beginPath();
      ctx.ellipse(0, 0, cell * (0.2 + age * 0.14), cell * (0.11 + age * 0.07), 0, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      // Heel-and-toe boot print pressed into dry sand.
      ctx.fillStyle = `rgba(101,64,26,${0.78 * fade})`;
      ctx.beginPath();
      ctx.ellipse(cell * 0.08, 0, cell * 0.17, cell * 0.11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(-cell * 0.14, 0, cell * 0.09, cell * 0.085, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawChalkMarks(ctx, world, geo) {
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(2.2, geo.cell * 0.11);
  ctx.lineCap = 'round';
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 3;
  for (const mark of world.chalkMarks) {
    const cx = geo.x + (mark.x + 0.5) * geo.cell;
    const cy = geo.y + (mark.y + 0.5) * geo.cell;
    const r = geo.cell * 0.3;
    ctx.beginPath();
    ctx.moveTo(cx - r, cy - r);
    ctx.lineTo(cx + r, cy + r);
    ctx.moveTo(cx + r, cy - r);
    ctx.lineTo(cx - r, cy + r);
    ctx.stroke();
  }
  ctx.restore();
}

function drawLanding(ctx, world, geo) {
  const cx = geo.x + (world.maze.start.x + 0.5) * geo.cell;
  const cy = geo.y + (world.maze.start.y + 0.5) * geo.cell;
  ctx.fillStyle = 'rgba(53,196,181,0.9)';
  ctx.beginPath();
  ctx.arc(cx, cy, geo.cell * 0.34, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#06303a';
  ctx.font = `700 ${Math.max(11, geo.cell * 0.52)}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('⚓', cx, cy + 1);
  ctx.textBaseline = 'alphabetic';
}

function drawPearl(ctx, world, geo, pearl) {
  const cx = geo.x + (pearl.x + 0.5) * geo.cell;
  const cy = geo.y + (pearl.y + 0.5) * geo.cell + Math.sin(world.now * 3 + pearl.x) * 2;
  const r = geo.cell * 0.34;
  ctx.save();
  ctx.shadowColor = PALETTE.pearlGlow;
  ctx.shadowBlur = 16;
  // Open shell.
  ctx.fillStyle = '#e7549b';
  ctx.beginPath();
  ctx.ellipse(cx, cy + r * 0.55, r * 1.15, r * 0.5, 0, 0, Math.PI);
  ctx.fill();
  ctx.fillStyle = '#f78fb8';
  ctx.beginPath();
  ctx.ellipse(cx, cy + r * 0.4, r * 1.05, r * 0.42, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  // The pearl itself.
  const grad = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.35, r * 0.1, cx, cy, r);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.6, PALETTE.pearl);
  grad.addColorStop(1, '#f3c6d8');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.78, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // Sparkle cross.
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 1.8;
  const s = r * (0.5 + 0.22 * Math.sin(world.now * 5 + pearl.y * 2));
  ctx.beginPath();
  ctx.moveTo(cx + r * 0.7 - s, cy - r * 0.8);
  ctx.lineTo(cx + r * 0.7 + s, cy - r * 0.8);
  ctx.moveTo(cx + r * 0.7, cy - r * 0.8 - s);
  ctx.lineTo(cx + r * 0.7, cy - r * 0.8 + s);
  ctx.stroke();
}

function drawExitGate(ctx, world, geo) {
  const { exit } = world.maze;
  const cx = geo.x + (exit.x + 0.5) * geo.cell;
  const cy = geo.y + (exit.y + 0.5) * geo.cell;
  const open = gateOpen(world);
  const cell = geo.cell;

  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, cell * 1.9);
  glow.addColorStop(0, open ? 'rgba(255,201,77,0.75)' : 'rgba(255,201,77,0.38)');
  glow.addColorStop(1, 'rgba(255,201,77,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(cx - cell * 2, cy - cell * 2, cell * 4, cell * 4);

  // Two coral pillars and a lintel.
  ctx.fillStyle = '#8a5a2b';
  ctx.fillRect(cx - cell * 0.46, cy - cell * 0.42, cell * 0.2, cell * 0.92);
  ctx.fillRect(cx + cell * 0.26, cy - cell * 0.42, cell * 0.2, cell * 0.92);
  ctx.fillStyle = PALETTE.coralDark;
  ctx.fillRect(cx - cell * 0.52, cy - cell * 0.56, cell * 1.04, cell * 0.2);
  ctx.fillStyle = PALETTE.coral;
  ctx.fillRect(cx - cell * 0.52, cy - cell * 0.56, cell * 1.04, cell * 0.08);

  // Doorway: bright when open, barred and dim when sealed.
  ctx.fillStyle = open ? PALETTE.goldBright : '#274b57';
  ctx.fillRect(cx - cell * 0.26, cy - cell * 0.36, cell * 0.52, cell * 0.86);
  if (open) {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + cell * 0.05, cell * 0.13, cell * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = Math.max(2, cell * 0.08);
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(cx + i * cell * 0.16, cy - cell * 0.36);
      ctx.lineTo(cx + i * cell * 0.16, cy + cell * 0.5);
      ctx.stroke();
    }
    // Padlock pearl-sockets: filled sockets show progress.
    for (let i = 0; i < world.level.pearls; i++) {
      const sx = cx + (i - (world.level.pearls - 1) / 2) * cell * 0.3;
      ctx.fillStyle = i < world.pearlsTaken ? '#ffffff' : 'rgba(255,255,255,0.25)';
      ctx.beginPath();
      ctx.arc(sx, cy - cell * 0.68, Math.max(3, cell * 0.11), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // EXIT label so the goal reads at thumbnail size.
  ctx.font = `800 ${Math.max(11, cell * 0.44)}px Verdana, sans-serif`;
  ctx.textAlign = 'center';
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(40,26,4,0.85)';
  const labelY = cy + cell * 0.95;
  ctx.strokeText('EXIT', cx, labelY);
  ctx.fillStyle = PALETTE.gold;
  ctx.fillText('EXIT', cx, labelY);
}

function drawBeacon(ctx, world, geo) {
  const { exit } = world.maze;
  const cx = geo.x + (exit.x + 0.5) * geo.cell;
  const cy = geo.y + (exit.y + 0.5) * geo.cell;
  const open = gateOpen(world);
  const top = Math.max(VIEW.hudHeight + 6, cy - 190);
  const flicker = 0.82 + Math.sin(world.now * 3.2) * 0.18;
  const grad = ctx.createLinearGradient(0, top, 0, cy);
  grad.addColorStop(0, 'rgba(255,220,120,0)');
  grad.addColorStop(1, `rgba(255,201,77,${(open ? 0.62 : 0.4) * flicker})`);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(cx - geo.cell * 0.16, cy - geo.cell * 0.4);
  ctx.lineTo(cx - geo.cell * 0.62, top);
  ctx.lineTo(cx + geo.cell * 0.62, top);
  ctx.lineTo(cx + geo.cell * 0.16, cy - geo.cell * 0.4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.shadowColor = PALETTE.gold;
  ctx.shadowBlur = 14;
  ctx.fillStyle = PALETTE.goldBright;
  star(ctx, cx, top + 4, 11, 4.6, 5);
  ctx.fill();
  ctx.restore();
}

function drawPlayer(ctx, world, geo) {
  const p = world.player;
  const cx = geo.x + p.x * geo.cell;
  const cy = geo.y + p.y * geo.cell;
  const cell = geo.cell;
  const bob = p.moving ? Math.abs(Math.sin(p.walkPhase * Math.PI)) * cell * 0.09 : Math.sin(world.now * 2) * 1.2;

  // Soft shadow + sight halo.
  ctx.fillStyle = 'rgba(30,40,30,0.35)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + cell * 0.34, cell * 0.3, cell * 0.13, 0, 0, Math.PI * 2);
  ctx.fill();
  // Pulsing locator ring at the boots, so the eye finds the cartographer
  // instantly even when compass arrows crowd around them.
  const ringPulse = 0.5 + 0.5 * Math.sin(world.now * 4);
  ctx.strokeStyle = `rgba(255,240,200,${0.45 + ringPulse * 0.35})`;
  ctx.lineWidth = Math.max(2, cell * 0.07);
  ctx.beginPath();
  ctx.ellipse(cx, cy + cell * 0.34, cell * (0.42 + ringPulse * 0.05), cell * 0.18, 0, 0, Math.PI * 2);
  ctx.stroke();
  const halo = ctx.createRadialGradient(cx, cy, 2, cx, cy, cell * 1.7);
  halo.addColorStop(0, 'rgba(255,240,200,0.30)');
  halo.addColorStop(1, 'rgba(255,240,200,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(cx - cell * 1.8, cy - cell * 1.8, cell * 3.6, cell * 3.6);

  const bodyY = cy - bob;
  // Coral coat.
  ctx.fillStyle = PALETTE.coral;
  ctx.beginPath();
  ctx.moveTo(cx - cell * 0.3, bodyY + cell * 0.38);
  ctx.quadraticCurveTo(cx - cell * 0.34, bodyY - cell * 0.05, cx - cell * 0.16, bodyY - cell * 0.2);
  ctx.lineTo(cx + cell * 0.16, bodyY - cell * 0.2);
  ctx.quadraticCurveTo(cx + cell * 0.34, bodyY - cell * 0.05, cx + cell * 0.3, bodyY + cell * 0.38);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PALETTE.coralDark;
  ctx.fillRect(cx - cell * 0.3, bodyY + cell * 0.26, cell * 0.6, cell * 0.1);
  // Satchel with the chart roll.
  ctx.fillStyle = '#8a5a2b';
  roundRect(ctx, cx + p.facing * cell * 0.14 - cell * 0.13, bodyY + cell * 0.02, cell * 0.26, cell * 0.24, 4);
  ctx.fill();
  ctx.fillStyle = PALETTE.parchment;
  ctx.fillRect(cx - cell * 0.2, bodyY - cell * 0.16, cell * 0.09, cell * 0.34);
  // Head.
  ctx.fillStyle = '#f2c49b';
  ctx.beginPath();
  ctx.arc(cx, bodyY - cell * 0.34, cell * 0.21, 0, Math.PI * 2);
  ctx.fill();
  // Wide cartographer's hat.
  ctx.fillStyle = '#e8b64c';
  ctx.beginPath();
  ctx.ellipse(cx, bodyY - cell * 0.46, cell * 0.42, cell * 0.13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#d99f35';
  ctx.beginPath();
  ctx.ellipse(cx, bodyY - cell * 0.52, cell * 0.23, cell * 0.16, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.teal;
  ctx.fillRect(cx - cell * 0.23, bodyY - cell * 0.52, cell * 0.46, cell * 0.07);
  // Face hint toward travel direction.
  ctx.fillStyle = '#43331f';
  ctx.beginPath();
  ctx.arc(cx + p.facing * cell * 0.08, bodyY - cell * 0.33, Math.max(1.4, cell * 0.035), 0, Math.PI * 2);
  ctx.fill();

  if (p.inWater) {
    ctx.strokeStyle = 'rgba(201,242,236,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(cx, cy + cell * 0.3, cell * (0.36 + 0.08 * Math.sin(world.now * 6)), cell * 0.14, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawSplashes(ctx, world, geo) {
  for (const s of world.splashes) {
    const age = (world.now - s.born) / s.life;
    ctx.strokeStyle = `rgba(201,242,236,${0.8 * (1 - age)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(
      geo.x + s.x * geo.cell, geo.y + s.y * geo.cell + geo.cell * 0.25,
      geo.cell * (0.2 + age * 0.4), geo.cell * (0.08 + age * 0.16), 0, 0, Math.PI * 2,
    );
    ctx.stroke();
  }
}

function drawSparkles(ctx, world, geo) {
  for (const s of world.sparkles) {
    const age = (world.now - s.born) / s.life;
    ctx.fillStyle = `rgba(255,233,168,${1 - age})`;
    const cx = geo.x + s.x * geo.cell;
    const cy = geo.y + s.y * geo.cell;
    star(ctx, cx, cy, 6 * (1 - age * 0.5), 2.4, 4);
    ctx.fill();
  }
}

function drawPulse(ctx, world, geo) {
  if (world.now > world.pulseUntil) return;
  const left = world.pulseUntil - world.now;
  const p = world.player;
  const cx = geo.x + p.x * geo.cell;
  const cy = geo.y + p.y * geo.cell;
  const progress = 1 - left / 3.2;
  ctx.strokeStyle = `rgba(53,196,181,${0.75 * (1 - progress)})`;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(cx, cy, geo.cell * (1 + progress * 9), 0, Math.PI * 2);
  ctx.stroke();

  // Compass arrows: pink to pearls, gold to the gate.
  const targets = [];
  for (const pearl of world.maze.pearls) {
    if (!pearl.taken) targets.push({ x: pearl.x + 0.5, y: pearl.y + 0.5, colour: '#ff8fc0', label: '●' });
  }
  targets.push({ x: world.maze.exit.x + 0.5, y: world.maze.exit.y + 0.5, colour: PALETTE.gold, label: '★' });
  for (const t of targets) {
    const angle = Math.atan2(t.y - p.y, t.x - p.x);
    const ax = cx + Math.cos(angle) * geo.cell * 1.55;
    const ay = cy + Math.sin(angle) * geo.cell * 1.55;
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(angle);
    ctx.fillStyle = t.colour;
    ctx.shadowColor = t.colour;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.moveTo(15, 0);
    ctx.lineTo(-9, -8);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-9, 8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    const dist = Math.round(Math.hypot(t.x - p.x, t.y - p.y));
    ctx.font = '700 13px Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = 'rgba(4,22,29,0.9)';
    ctx.strokeText(`${t.label}${dist}`, ax, ay - 14);
    ctx.fillStyle = t.colour;
    ctx.fillText(`${t.label}${dist}`, ax, ay - 14);
  }
}

function drawFogVignette(ctx, world, geo) {
  // Dusk closes in a little at the frame edges; the chart stays readable.
  const grad = ctx.createRadialGradient(
    geo.x + geo.w / 2, geo.y + geo.h / 2, geo.h * 0.42,
    geo.x + geo.w / 2, geo.y + geo.h / 2, geo.h * 0.95,
  );
  grad.addColorStop(0, 'rgba(4,22,29,0)');
  grad.addColorStop(1, 'rgba(4,22,29,0.34)');
  ctx.fillStyle = grad;
  ctx.fillRect(geo.x, geo.y, geo.w, geo.h);
}

function drawHoverTile(ctx, world, mouse) {
  const tile = screenToTile(world, mouse.x, mouse.y);
  if (!tile.inside || isWall(world.maze, tile.x, tile.y)) return;
  const geo = mazeGeometry(world.maze);
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 4]);
  ctx.strokeRect(geo.x + tile.x * geo.cell + 2, geo.y + tile.y * geo.cell + 2, geo.cell - 4, geo.cell - 4);
  ctx.setLineDash([]);
}

// ---------------------------------------------------------------- HUD ----

function drawHud(ctx, world) {
  ctx.fillStyle = 'rgba(4,26,34,0.92)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.hudHeight);
  ctx.fillStyle = 'rgba(53,196,181,0.5)';
  ctx.fillRect(0, VIEW.hudHeight - 2, VIEW.width, 2);

  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.goldBright;
  ctx.font = '800 27px Georgia, serif';
  ctx.fillText('🌊 TIDECHART', 20, 42);

  if (!world.level) return;
  const tide = tideLevel(world);
  const items = [
    { label: '⏱ TIME', value: formatTime(world.elapsed) },
    { label: '👣 STEPS', value: String(world.steps) },
    { label: '● PEARLS', value: `${world.pearlsTaken}/${world.level.pearls}` },
    { label: '🗺 CHART', value: `${exploredPercent(world)}%` },
    { label: '★ SCORE', value: String(world.totalScore + (world.screen === 'playing' ? scoreBreakdown(world).total : 0)) },
  ];
  let x = 252;
  for (const item of items) {
    ctx.font = '700 13px Verdana, sans-serif';
    ctx.fillStyle = PALETTE.textDim;
    ctx.fillText(item.label, x, 24);
    ctx.font = '800 26px Verdana, sans-serif';
    ctx.fillStyle = item.label.includes('PEARLS') && gateOpen(world) ? PALETTE.gold : PALETTE.text;
    ctx.fillText(item.value, x, 54);
    x += item.label.includes('SCORE') ? 132 : 118;
  }

  // Tide gauge: the run's real clock.
  const gaugeX = 872;
  const gaugeW = 238;
  ctx.font = '700 13px Verdana, sans-serif';
  ctx.fillStyle = tide > 0.78 ? PALETTE.danger : PALETTE.textDim;
  ctx.fillText(`🌊 TIDE ${tide > 0.78 ? '— RUN!' : 'RISES IN'} ${formatTime(tideLeft(world))}`, gaugeX, 24);
  roundRect(ctx, gaugeX, 32, gaugeW, 20, 10);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fill();
  if (tide > 0) {
    const grad = ctx.createLinearGradient(gaugeX, 0, gaugeX + gaugeW, 0);
    grad.addColorStop(0, PALETTE.teal);
    grad.addColorStop(0.7, '#2e9db8');
    grad.addColorStop(1, PALETTE.danger);
    roundRect(ctx, gaugeX, 32, Math.max(20, gaugeW * tide), 20, 10);
    ctx.fillStyle = grad;
    ctx.fill();
    // Foam cap on the rising edge.
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath();
    ctx.arc(gaugeX + Math.max(20, gaugeW * tide) - 4, 42, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.font = '700 13px Verdana, sans-serif';
  ctx.fillStyle = PALETTE.textDim;
  ctx.fillText('M mute · R restart', 1122, 46);

  // Toast message over the maze.
  if (world.message && world.now < world.messageUntil && world.screen === 'playing') {
    ctx.font = '700 21px Georgia, serif';
    const w = ctx.measureText(world.message).width + 44;
    const bx = VIEW.mazeX + (VIEW.mazeW - w) / 2;
    roundRect(ctx, bx, VIEW.mazeY + 12, w, 40, 20);
    ctx.fillStyle = 'rgba(4,26,34,0.86)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,201,77,0.7)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = PALETTE.goldBright;
    ctx.textAlign = 'center';
    ctx.fillText(world.message, VIEW.mazeX + VIEW.mazeW / 2, VIEW.mazeY + 39);
    ctx.textAlign = 'left';
  }
}

// ------------------------------------------------------------ overlays ----

function overlayPanel(ctx, w, h) {
  ctx.fillStyle = 'rgba(3,18,24,0.62)';
  ctx.fillRect(0, VIEW.hudHeight, VIEW.width, VIEW.height - VIEW.hudHeight);
  const x = (VIEW.width - w) / 2;
  const y = VIEW.hudHeight + (VIEW.height - VIEW.hudHeight - h) / 2;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 34;
  ctx.shadowOffsetY = 10;
  roundRect(ctx, x, y, w, h, 22);
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, '#f4e5c0');
  grad.addColorStop(1, '#e2c892');
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.setLineDash([8, 6]);
  roundRect(ctx, x + 12, y + 12, w - 24, h - 24, 16);
  ctx.strokeStyle = 'rgba(109,84,51,0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
  return { x, y, w, h, cx: x + w / 2 };
}

function drawTitle(ctx, world) {
  const p = overlayPanel(ctx, 760, 560);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.coralDark;
  ctx.font = '700 19px Georgia, serif';
  ctx.fillText('~ a maze against the rising sea ~', p.cx, p.y + 58);
  ctx.fillStyle = PALETTE.ink;
  ctx.font = '900 76px Georgia, serif';
  ctx.fillText('TIDECHART', p.cx, p.y + 132);
  ctx.font = 'italic 700 27px Georgia, serif';
  ctx.fillStyle = PALETTE.inkSoft;
  ctx.fillText('The Drowned Cartographer', p.cx, p.y + 172);

  ctx.font = '600 21px Georgia, serif';
  ctx.fillStyle = PALETTE.ink;
  const lines = [
    'Cross the tidal reef-maze at dusk. Ink the parchment',
    'chart as you walk, gather 3 tide-pearls to unseal the',
    'golden EXIT gate — and be through it before the tide',
    'floods the corridors and slows your boots.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, p.cx, p.y + 222 + i * 30));

  ctx.font = '700 20px Verdana, sans-serif';
  ctx.fillStyle = '#0d4a5a';
  const controls = [
    'WASD / Arrows — walk        Click — set waypoint (pathfinds)',
    'Right-click / C — chalk mark ✕        Space — compass pulse 🧭',
    'M — mute        R — restart chart',
  ];
  controls.forEach((line, i) => ctx.fillText(line, p.cx, p.y + 366 + i * 32));

  const pulse = 1 + Math.sin(world.now * 4) * 0.03;
  ctx.save();
  ctx.translate(p.cx, p.y + 492);
  ctx.scale(pulse, pulse);
  roundRect(ctx, -190, -30, 380, 60, 30);
  ctx.fillStyle = PALETTE.coral;
  ctx.fill();
  ctx.strokeStyle = '#fff3d6';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 26px Verdana, sans-serif';
  ctx.fillText('▶  CLICK OR PRESS ENTER', 0, 9);
  ctx.restore();
  ctx.textAlign = 'left';
}

function breakdownLines(world) {
  const b = world.lastScoreBreakdown;
  if (!b) return [];
  return [
    ['Tide-pearls', b.pearls],
    [`Chart inked (${b.exploredPercent}%)`, b.explored],
    ['Tide beaten by', b.timeBonus],
    ['Tools unspent', b.tools],
    ['Flooded steps', b.flooded],
  ];
}

function drawScoreTable(ctx, world, cx, topY) {
  ctx.font = '600 22px Georgia, serif';
  breakdownLines(world).forEach(([label, value], i) => {
    const y = topY + i * 34;
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.ink;
    ctx.fillText(label, cx - 210, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = value < 0 ? PALETTE.coralDark : '#0d4a5a';
    ctx.fillText(value >= 0 ? `+${value}` : String(value), cx + 210, y);
  });
  const totalY = topY + 5 * 34 + 14;
  ctx.strokeStyle = 'rgba(109,84,51,0.6)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - 210, totalY - 28);
  ctx.lineTo(cx + 210, totalY - 28);
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.font = '800 26px Georgia, serif';
  ctx.fillStyle = PALETTE.ink;
  ctx.fillText('Chart score', cx - 210, totalY + 8);
  ctx.textAlign = 'right';
  ctx.fillText(String(world.lastScoreBreakdown.total), cx + 210, totalY + 8);
  ctx.textAlign = 'center';
  ctx.font = '700 21px Georgia, serif';
  ctx.fillStyle = PALETTE.inkSoft;
  ctx.fillText(
    `⏱ ${formatTime(world.elapsed)}   ·   👣 ${world.steps} steps   ·   Total ★ ${world.totalScore}`,
    cx, totalY + 48,
  );
  return totalY + 48;
}

function drawLevelComplete(ctx, world) {
  const p = overlayPanel(ctx, 680, 540);
  ctx.textAlign = 'center';
  ctx.font = '900 52px Georgia, serif';
  ctx.fillStyle = PALETTE.ink;
  ctx.fillText('★ CHART COMPLETE ★', p.cx, p.y + 76);
  ctx.font = 'italic 700 23px Georgia, serif';
  ctx.fillStyle = PALETTE.inkSoft;
  ctx.fillText(`${world.level.name} inked and escaped, boots mostly dry.`, p.cx, p.y + 114);
  const endY = drawScoreTable(ctx, world, p.cx, p.y + 168);
  ctx.font = '800 24px Verdana, sans-serif';
  ctx.fillStyle = PALETTE.coralDark;
  ctx.fillText('ENTER / CLICK — next chart, bigger reef, faster tide', p.cx, endY + 58);
  ctx.textAlign = 'left';
}

function drawVictory(ctx, world) {
  const p = overlayPanel(ctx, 720, 560);
  ctx.textAlign = 'center';
  ctx.font = '900 54px Georgia, serif';
  ctx.fillStyle = PALETTE.ink;
  ctx.fillText('👑 MASTER CARTOGRAPHER', p.cx, p.y + 80);
  ctx.font = 'italic 700 23px Georgia, serif';
  ctx.fillStyle = PALETTE.inkSoft;
  ctx.fillText('Three charts inked, three tides beaten. The reef keeps your name.', p.cx, p.y + 120);
  const endY = drawScoreTable(ctx, world, p.cx, p.y + 174);
  ctx.font = '800 24px Verdana, sans-serif';
  ctx.fillStyle = PALETTE.coralDark;
  ctx.fillText('ENTER — sail on to Chart IV, or R to start over', p.cx, endY + 58);
  ctx.textAlign = 'left';
}

function drawGameOver(ctx, world) {
  const p = overlayPanel(ctx, 680, 470);
  ctx.textAlign = 'center';
  ctx.font = '900 56px Georgia, serif';
  ctx.fillStyle = '#0d4a5a';
  ctx.fillText('🌊 THE TIDE TOOK IT', p.cx, p.y + 88);
  ctx.font = '600 23px Georgia, serif';
  ctx.fillStyle = PALETTE.ink;
  const lines = [
    `The sea closed over ${world.level.name}.`,
    `You inked ${exploredPercent(world)}% of the chart, found`,
    `${world.pearlsTaken} of ${world.level.pearls} pearls in ${world.steps} steps.`,
    'Wrong turns cost tide — chalk the junctions,',
    'pulse the compass, and keep to high ground late.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, p.cx, p.y + 146 + i * 34));
  ctx.font = '800 25px Verdana, sans-serif';
  ctx.fillStyle = PALETTE.coralDark;
  ctx.fillText('ENTER / CLICK — redraw this chart', p.cx, p.y + 404);
  ctx.textAlign = 'left';
}
