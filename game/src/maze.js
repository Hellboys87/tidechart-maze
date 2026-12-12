// maze.js — procedural reef-maze generation: recursive backtracker, braided
// loops so wrong turns are a choice rather than a trap, then placement of the
// start, the exit gate and the tide-pearls at the far ends of the chart.

import { Rng, tileNoise } from './random.js';

export const WALL = 1;
export const FLOOR = 0;

const DIRS = [
  { dx: 1, dy: 0 },
  { dx: -1, dy: 0 },
  { dx: 0, dy: 1 },
  { dx: 0, dy: -1 },
];

export function tileIndex(maze, x, y) {
  return y * maze.tilesX + x;
}

export function isWall(maze, x, y) {
  if (x < 0 || y < 0 || x >= maze.tilesX || y >= maze.tilesY) return true;
  return maze.tiles[tileIndex(maze, x, y)] === WALL;
}

export function generateMaze(level, seed) {
  const rng = new Rng(seed);
  const cellsX = level.cellsX;
  const cellsY = level.cellsY;
  const tilesX = cellsX * 2 + 1;
  const tilesY = cellsY * 2 + 1;
  const tiles = new Uint8Array(tilesX * tilesY).fill(WALL);
  const at = (x, y) => y * tilesX + x;

  // Recursive backtracker over the cell lattice.
  const visited = new Uint8Array(cellsX * cellsY);
  const stack = [{ cx: 0, cy: 0 }];
  visited[0] = 1;
  tiles[at(1, 1)] = FLOOR;
  while (stack.length > 0) {
    const cur = stack[stack.length - 1];
    const options = [];
    for (const d of DIRS) {
      const nx = cur.cx + d.dx;
      const ny = cur.cy + d.dy;
      if (nx < 0 || ny < 0 || nx >= cellsX || ny >= cellsY) continue;
      if (visited[ny * cellsX + nx]) continue;
      options.push({ nx, ny, dx: d.dx, dy: d.dy });
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const next = rng.pick(options);
    tiles[at(cur.cx * 2 + 1 + next.dx, cur.cy * 2 + 1 + next.dy)] = FLOOR;
    tiles[at(next.nx * 2 + 1, next.ny * 2 + 1)] = FLOOR;
    visited[next.ny * cellsX + next.nx] = 1;
    stack.push({ cx: next.nx, cy: next.ny });
  }

  // Braiding: knock through some dead-end walls to make loops. A loop means a
  // wrong turn costs time against the tide instead of ending the run.
  let loops = 0;
  for (let cy = 0; cy < cellsY; cy++) {
    for (let cx = 0; cx < cellsX; cx++) {
      const tx = cx * 2 + 1;
      const ty = cy * 2 + 1;
      let openings = 0;
      for (const d of DIRS) if (tiles[at(tx + d.dx, ty + d.dy)] === FLOOR) openings++;
      if (openings !== 1 || !rng.chance(level.braid)) continue;
      const walls = DIRS.filter((d) => {
        const nx = cx + d.dx;
        const ny = cy + d.dy;
        return nx >= 0 && ny >= 0 && nx < cellsX && ny < cellsY &&
          tiles[at(tx + d.dx, ty + d.dy)] === WALL;
      });
      if (walls.length === 0) continue;
      const d = rng.pick(walls);
      tiles[at(tx + d.dx, ty + d.dy)] = FLOOR;
      loops++;
    }
  }

  const maze = { tiles, tilesX, tilesY, cellsX, cellsY, loops, seed };
  const start = { x: 1, y: 1 };
  const dist = bfsDistances(maze, start.x, start.y);

  // The exit gate sits at the farthest reachable cell from the landing.
  let exit = { x: tilesX - 2, y: tilesY - 2 };
  let best = -1;
  for (let cy = 0; cy < cellsY; cy++) {
    for (let cx = 0; cx < cellsX; cx++) {
      const tx = cx * 2 + 1;
      const ty = cy * 2 + 1;
      const d = dist[at(tx, ty)];
      if (d > best) { best = d; exit = { x: tx, y: ty }; }
    }
  }

  const pearls = placePearls(maze, dist, start, exit, level.pearls, rng);
  const flood = floodHeights(maze);
  let floorCount = 0;
  for (const t of tiles) if (t === FLOOR) floorCount++;

  return { ...maze, start, exit, pearls, flood, floorCount, solutionLength: best };
}

// Breadth-first distances over floor tiles; -1 where unreachable.
export function bfsDistances(maze, sx, sy) {
  const dist = new Int32Array(maze.tilesX * maze.tilesY).fill(-1);
  const queue = [sy * maze.tilesX + sx];
  dist[queue[0]] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    const cx = cur % maze.tilesX;
    const cy = Math.floor(cur / maze.tilesX);
    for (const d of DIRS) {
      const nx = cx + d.dx;
      const ny = cy + d.dy;
      if (isWall(maze, nx, ny)) continue;
      const ni = ny * maze.tilesX + nx;
      if (dist[ni] !== -1) continue;
      dist[ni] = dist[cur] + 1;
      queue.push(ni);
    }
  }
  return dist;
}

function placePearls(maze, dist, start, exit, count, rng) {
  // Candidates: dead ends and far cells, spread apart so each pearl is a leg
  // of the journey rather than a cluster.
  const candidates = [];
  for (let cy = 0; cy < maze.cellsY; cy++) {
    for (let cx = 0; cx < maze.cellsX; cx++) {
      const tx = cx * 2 + 1;
      const ty = cy * 2 + 1;
      if ((tx === start.x && ty === start.y) || (tx === exit.x && ty === exit.y)) continue;
      let openings = 0;
      for (const d of DIRS) if (!isWall(maze, tx + d.dx, ty + d.dy)) openings++;
      const d = dist[ty * maze.tilesX + tx];
      if (d < 8) continue;
      candidates.push({ x: tx, y: ty, deadEnd: openings === 1, dist: d, jitter: rng.next() });
    }
  }
  candidates.sort((a, b) =>
    (Number(b.deadEnd) - Number(a.deadEnd)) || (b.dist + b.jitter * 10) - (a.dist + a.jitter * 10));

  const chosen = [];
  const minGap = Math.max(6, Math.floor(Math.min(maze.tilesX, maze.tilesY) * 0.42));
  for (const c of candidates) {
    if (chosen.length >= count) break;
    if (chosen.every((p) => Math.abs(p.x - c.x) + Math.abs(p.y - c.y) >= minGap)) {
      chosen.push({ x: c.x, y: c.y, taken: false, seen: false });
    }
  }
  // Relax the spacing if the chart was too small to spread them fully.
  for (const c of candidates) {
    if (chosen.length >= count) break;
    if (!chosen.some((p) => p.x === c.x && p.y === c.y)) {
      chosen.push({ x: c.x, y: c.y, taken: false, seen: false });
    }
  }
  return chosen;
}

// Each corridor tile gets a flood height in [0,1]: the tide spills in from the
// reef edge and climbs toward the middle, so low outer corridors drown first
// and the high heart of the chart stays dry longest.
function floodHeights(maze) {
  const flood = new Float32Array(maze.tilesX * maze.tilesY).fill(2);
  const queue = [];
  for (let x = 0; x < maze.tilesX; x++) {
    for (const y of [0, maze.tilesY - 1]) {
      // Seed from floor tiles touching the border ring.
      const innerY = y === 0 ? 1 : maze.tilesY - 2;
      if (!isWall(maze, x, innerY) && flood[innerY * maze.tilesX + x] > 0) {
        flood[innerY * maze.tilesX + x] = 0;
        queue.push(innerY * maze.tilesX + x);
      }
    }
  }
  for (let y = 0; y < maze.tilesY; y++) {
    for (const x of [0, maze.tilesX - 1]) {
      const innerX = x === 0 ? 1 : maze.tilesX - 2;
      if (!isWall(maze, innerX, y) && flood[y * maze.tilesX + innerX] > 0) {
        flood[y * maze.tilesX + innerX] = 0;
        queue.push(y * maze.tilesX + innerX);
      }
    }
  }
  let maxDist = 1;
  const dist = new Int32Array(maze.tilesX * maze.tilesY).fill(-1);
  for (const i of queue) dist[i] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    const cx = cur % maze.tilesX;
    const cy = Math.floor(cur / maze.tilesX);
    for (const d of DIRS) {
      const nx = cx + d.dx;
      const ny = cy + d.dy;
      if (isWall(maze, nx, ny)) continue;
      const ni = ny * maze.tilesX + nx;
      if (dist[ni] !== -1) continue;
      dist[ni] = dist[cur] + 1;
      if (dist[ni] > maxDist) maxDist = dist[ni];
      queue.push(ni);
    }
  }
  for (let y = 0; y < maze.tilesY; y++) {
    for (let x = 0; x < maze.tilesX; x++) {
      const i = y * maze.tilesX + x;
      if (isWall(maze, x, y) || dist[i] < 0) continue;
      const climb = dist[i] / maxDist;
      flood[i] = Math.min(0.98, 0.16 + climb * 0.72 + tileNoise(x, y, 31) * 0.1);
    }
  }
  return flood;
}

export function isFlooded(maze, x, y, tide) {
  if (isWall(maze, x, y)) return false;
  return tide >= maze.flood[y * maze.tilesX + x];
}
