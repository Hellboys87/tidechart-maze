// minimap.js — the parchment chart in the side panel. Corridors are inked in
// only where the cartographer has actually walked; pearls and the gate are
// marked once seen, chalk crosses where they were dropped, and the tide
// stains the ink blue as it climbs. This is the map that fills as you go.

import { PALETTE, VIEW } from './config.js';
import { isWall, isFlooded } from './maze.js';
import { tileNoise } from './random.js';
import { tideLevel, exploredPercent, gateOpen } from './world.js';

export function minimapGeometry(maze) {
  const pad = 22;
  const titleH = 44;
  const availW = VIEW.panelW - pad * 2;
  const availH = 430;
  const cell = Math.min(availW / maze.tilesX, availH / maze.tilesY);
  const w = cell * maze.tilesX;
  const h = cell * maze.tilesY;
  return {
    x: VIEW.panelX + (VIEW.panelW - w) / 2,
    y: VIEW.panelY + titleH + (availH - h) / 2,
    cell,
    w,
    h,
  };
}

export function drawMinimap(ctx, world) {
  const { maze } = world;
  const px = VIEW.panelX;
  const py = VIEW.panelY;

  // Parchment panel with a stitched border.
  roundRect(ctx, px, py, VIEW.panelW, VIEW.panelH, 16);
  const grad = ctx.createLinearGradient(px, py, px, py + VIEW.panelH);
  grad.addColorStop(0, PALETTE.parchment);
  grad.addColorStop(1, PALETTE.parchmentDark);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(109,84,51,0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.save();
  ctx.setLineDash([7, 6]);
  roundRect(ctx, px + 9, py + 9, VIEW.panelW - 18, VIEW.panelH - 18, 12);
  ctx.strokeStyle = 'rgba(109,84,51,0.45)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.restore();
  speckleParchment(ctx, px, py);

  ctx.fillStyle = PALETTE.ink;
  ctx.textAlign = 'center';
  ctx.font = '700 25px Georgia, "Times New Roman", serif';
  ctx.fillText('✦ THE CHART ✦', px + VIEW.panelW / 2, py + 40);

  const geo = minimapGeometry(maze);
  const tide = tideLevel(world);

  // Unexplored parchment inside the chart frame.
  ctx.fillStyle = 'rgba(190,160,105,0.35)';
  ctx.fillRect(geo.x - 4, geo.y - 4, geo.w + 8, geo.h + 8);
  ctx.strokeStyle = 'rgba(109,84,51,0.7)';
  ctx.lineWidth = 2;
  ctx.strokeRect(geo.x - 4, geo.y - 4, geo.w + 8, geo.h + 8);

  // Inked corridors and reef where explored.
  for (let y = 0; y < maze.tilesY; y++) {
    for (let x = 0; x < maze.tilesX; x++) {
      const i = y * maze.tilesX + x;
      if (!world.explored[i]) continue;
      const sx = geo.x + x * geo.cell;
      const sy = geo.y + y * geo.cell;
      if (isWall(maze, x, y)) {
        ctx.fillStyle = 'rgba(67,51,31,0.78)';
        ctx.fillRect(sx, sy, geo.cell + 0.6, geo.cell + 0.6);
      } else if (isFlooded(maze, x, y, tide)) {
        ctx.fillStyle = '#2e7f96';
        ctx.fillRect(sx, sy, geo.cell + 0.6, geo.cell + 0.6);
      } else {
        ctx.fillStyle = '#fff3d6';
        ctx.fillRect(sx, sy, geo.cell + 0.6, geo.cell + 0.6);
      }
    }
  }

  // Start landing.
  markDot(ctx, geo, maze.start.x, maze.start.y, PALETTE.teal, '⚓');

  // Pearls once seen; taken pearls become a small ink ring.
  for (const pearl of maze.pearls) {
    if (!pearl.seen && !pearl.taken) continue;
    const cx = geo.x + (pearl.x + 0.5) * geo.cell;
    const cy = geo.y + (pearl.y + 0.5) * geo.cell;
    if (pearl.taken) {
      ctx.strokeStyle = 'rgba(109,84,51,0.8)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(3, geo.cell * 0.34), 0, Math.PI * 2);
      ctx.stroke();
    } else {
      const pulse = 1 + Math.sin(world.now * 4) * 0.18;
      ctx.fillStyle = '#e7549b';
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(3.4, geo.cell * 0.38) * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(cx - 1.2, cy - 1.2, Math.max(1.2, geo.cell * 0.14), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // The exit gate, once seen (or once the pulse has found it).
  if (maze.exitSeen || gateOpen(world)) {
    const cx = geo.x + (maze.exit.x + 0.5) * geo.cell;
    const cy = geo.y + (maze.exit.y + 0.5) * geo.cell;
    const r = Math.max(6, geo.cell * 0.72);
    ctx.save();
    ctx.shadowColor = PALETTE.gold;
    ctx.shadowBlur = 12;
    ctx.fillStyle = PALETTE.gold;
    star(ctx, cx, cy, r, r * 0.45, 5);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = '#9a6b12';
    ctx.lineWidth = 1.4;
    star(ctx, cx, cy, r, r * 0.45, 5);
    ctx.stroke();
  }

  // Chalk crosses.
  ctx.strokeStyle = PALETTE.coralDark;
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  for (const mark of world.chalkMarks) {
    const cx = geo.x + (mark.x + 0.5) * geo.cell;
    const cy = geo.y + (mark.y + 0.5) * geo.cell;
    const r = Math.max(3, geo.cell * 0.32);
    ctx.beginPath();
    ctx.moveTo(cx - r, cy - r);
    ctx.lineTo(cx + r, cy + r);
    ctx.moveTo(cx + r, cy - r);
    ctx.lineTo(cx - r, cy + r);
    ctx.stroke();
  }

  // Waypoint flag.
  if (world.waypoint) {
    const cx = geo.x + world.waypoint.x * geo.cell;
    const cy = geo.y + world.waypoint.y * geo.cell;
    ctx.fillStyle = PALETTE.coral;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 8);
    ctx.lineTo(cx + 9, cy - 4.5);
    ctx.lineTo(cx, cy - 1);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 8);
    ctx.lineTo(cx, cy + 4);
    ctx.stroke();
  }

  // The cartographer: a coral arrowhead with a white core.
  const pxp = geo.x + world.player.x * geo.cell;
  const pyp = geo.y + world.player.y * geo.cell;
  ctx.save();
  ctx.shadowColor = 'rgba(217,79,61,0.8)';
  ctx.shadowBlur = 8;
  ctx.fillStyle = PALETTE.coral;
  ctx.beginPath();
  ctx.arc(pxp, pyp, Math.max(4.5, geo.cell * 0.46), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(pxp, pyp, Math.max(1.8, geo.cell * 0.18), 0, Math.PI * 2);
  ctx.fill();

  drawLegend(ctx, geo);
  drawChartFooter(ctx, world, py);
}

function drawLegend(ctx, geo) {
  const top = geo.y + geo.h + 30;
  const left = VIEW.panelX + 42;
  const right = VIEW.panelX + 196;
  ctx.font = '600 16.5px Georgia, serif';
  ctx.fillStyle = PALETTE.inkSoft;
  ctx.textAlign = 'left';
  const rows = [
    ['#e7549b', '● tide-pearl', PALETTE.gold, '★ EXIT gate'],
    [PALETTE.coral, '● you', PALETTE.coralDark, '✕ chalk mark'],
    ['#2e7f96', '▦ flooded', '#fff3d6', '▦ dry sand'],
  ];
  rows.forEach(([c1, t1, c2, t2], i) => {
    const y = top + i * 27;
    ctx.fillStyle = c1;
    ctx.fillText(t1.split(' ')[0], left, y);
    ctx.fillStyle = PALETTE.inkSoft;
    ctx.fillText(t1.split(' ').slice(1).join(' '), left + 22, y);
    ctx.fillStyle = c2;
    ctx.fillText(t2.split(' ')[0], right, y);
    ctx.fillStyle = PALETTE.inkSoft;
    ctx.fillText(t2.split(' ').slice(1).join(' '), right + 22, y);
  });
}

function drawChartFooter(ctx, world, py) {
  const cx = VIEW.panelX + VIEW.panelW / 2;
  const baseY = py + 512;
  ctx.fillStyle = PALETTE.ink;
  ctx.textAlign = 'center';
  ctx.font = '700 21px Georgia, serif';
  ctx.fillText(world.level.name, cx, baseY);

  ctx.font = '600 19px Georgia, serif';
  ctx.fillStyle = PALETTE.inkSoft;
  const pct = exploredPercent(world);
  ctx.fillText(`Chart inked: ${pct}%   ·   Pearls ${world.pearlsTaken}/${world.level.pearls}`, cx, baseY + 30);

  // Inked-progress bar.
  const barW = VIEW.panelW - 70;
  const barX = VIEW.panelX + 35;
  const barY = baseY + 44;
  roundRect(ctx, barX, barY, barW, 14, 7);
  ctx.fillStyle = 'rgba(109,84,51,0.28)';
  ctx.fill();
  if (pct > 0) {
    roundRect(ctx, barX, barY, Math.max(14, (barW * pct) / 100), 14, 7);
    ctx.fillStyle = '#8a6a35';
    ctx.fill();
  }

  ctx.font = '600 18px Georgia, serif';
  ctx.fillStyle = PALETTE.inkSoft;
  ctx.fillText(`🧭 Pulse ×${world.pulsesLeft}    ✕ Chalk ×${world.chalkLeft}`, cx, barY + 44);
  ctx.font = 'italic 16px Georgia, serif';
  ctx.fillText(gateOpen(world) ? 'The gate stands open — run for the gold!' : 'Ink the reef. Find the pearls. Beat the tide.', cx, barY + 72);
}

function markDot(ctx, geo, tx, ty, colour, glyph) {
  const cx = geo.x + (tx + 0.5) * geo.cell;
  const cy = geo.y + (ty + 0.5) * geo.cell;
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.arc(cx, cy, Math.max(3.4, geo.cell * 0.36), 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = `${Math.max(8, geo.cell * 0.8)}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(glyph, cx, cy + 0.5);
  ctx.textBaseline = 'alphabetic';
}

function speckleParchment(ctx, px, py) {
  ctx.fillStyle = 'rgba(150,116,64,0.16)';
  for (let i = 0; i < 90; i++) {
    const x = px + 14 + tileNoise(i, 3, 91) * (VIEW.panelW - 28);
    const y = py + 14 + tileNoise(i, 8, 57) * (VIEW.panelH - 28);
    ctx.beginPath();
    ctx.arc(x, y, 1 + tileNoise(i, 5, 13) * 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function star(ctx, cx, cy, outer, inner, points) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

export function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}
