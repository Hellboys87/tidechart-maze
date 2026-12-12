// pathfind.js — A* over the tile grid. Powers click-to-walk waypoints, the
// compass pulse's route hint, and the screenshot scenes' honest auto-walk.

import { isWall } from './maze.js';

export function findPath(maze, sx, sy, tx, ty) {
  if (isWall(maze, tx, ty)) {
    const near = nearestFloor(maze, tx, ty);
    if (!near) return null;
    tx = near.x;
    ty = near.y;
  }
  const W = maze.tilesX;
  const start = sy * W + sx;
  const goal = ty * W + tx;
  if (start === goal) return [{ x: tx, y: ty }];

  const gScore = new Float64Array(W * maze.tilesY).fill(Infinity);
  const cameFrom = new Int32Array(W * maze.tilesY).fill(-1);
  const closed = new Uint8Array(W * maze.tilesY);
  const heap = new MinHeap();
  gScore[start] = 0;
  heap.push(start, heuristic(sx, sy, tx, ty));

  while (heap.size > 0) {
    const cur = heap.pop();
    if (cur === goal) return rebuildPath(cameFrom, cur, W);
    if (closed[cur]) continue;
    closed[cur] = 1;
    const cx = cur % W;
    const cy = Math.floor(cur / W);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (isWall(maze, nx, ny)) continue;
      const ni = ny * W + nx;
      const tentative = gScore[cur] + 1;
      if (tentative < gScore[ni]) {
        gScore[ni] = tentative;
        cameFrom[ni] = cur;
        heap.push(ni, tentative + heuristic(nx, ny, tx, ty));
      }
    }
  }
  return null;
}

function heuristic(x, y, tx, ty) {
  return Math.abs(x - tx) + Math.abs(y - ty);
}

function rebuildPath(cameFrom, goal, width) {
  const path = [];
  let cur = goal;
  while (cur !== -1) {
    path.push({ x: cur % width, y: Math.floor(cur / width) });
    cur = cameFrom[cur];
  }
  path.reverse();
  return path;
}

export function nearestFloor(maze, tx, ty) {
  for (let r = 1; r <= 4; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = tx + dx;
        const y = ty + dy;
        if (!isWall(maze, x, y)) return { x, y };
      }
    }
  }
  return null;
}

// Compress a tile path to its turning points so the walker glides in
// straight legs instead of jittering tile to tile.
export function smoothPath(path) {
  if (!path || path.length <= 2) return path;
  const out = [path[0]];
  for (let i = 1; i < path.length - 1; i++) {
    const a = path[i - 1];
    const b = path[i];
    const c = path[i + 1];
    if ((b.x - a.x) !== (c.x - b.x) || (b.y - a.y) !== (c.y - b.y)) out.push(b);
  }
  out.push(path[path.length - 1]);
  return out;
}

class MinHeap {
  constructor() {
    this.keys = [];
    this.priorities = [];
  }

  get size() {
    return this.keys.length;
  }

  push(key, priority) {
    this.keys.push(key);
    this.priorities.push(priority);
    let i = this.keys.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.priorities[parent] <= this.priorities[i]) break;
      this.swap(i, parent);
      i = parent;
    }
  }

  pop() {
    const top = this.keys[0];
    const lastKey = this.keys.pop();
    const lastPri = this.priorities.pop();
    if (this.keys.length > 0) {
      this.keys[0] = lastKey;
      this.priorities[0] = lastPri;
      let i = 0;
      for (;;) {
        const left = i * 2 + 1;
        const right = left + 1;
        let smallest = i;
        if (left < this.keys.length && this.priorities[left] < this.priorities[smallest]) smallest = left;
        if (right < this.keys.length && this.priorities[right] < this.priorities[smallest]) smallest = right;
        if (smallest === i) break;
        this.swap(i, smallest);
        i = smallest;
      }
    }
    return top;
  }

  swap(a, b) {
    [this.keys[a], this.keys[b]] = [this.keys[b], this.keys[a]];
    [this.priorities[a], this.priorities[b]] = [this.priorities[b], this.priorities[a]];
  }
}
