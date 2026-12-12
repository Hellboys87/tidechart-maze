// world.js — the run itself: player movement and collision, the rising tide,
// pearls, chalk marks, compass pulses, exploration, score and win/lose.

import { PLAYER, SCORE, levelFor } from './config.js';
import { generateMaze, isWall, isFlooded } from './maze.js';
import { findPath, smoothPath } from './pathfind.js';

export function createWorld(seedBase = 'tidechart') {
  return {
    seedBase,
    screen: 'title', // title | playing | levelComplete | gameOver | victory
    levelIndex: 0,
    totalScore: 0,
    bestScore: 0,
    message: '',
    messageUntil: 0,
    now: 0,
    level: null,
    maze: null,
    player: null,
    explored: null,
    exploredCount: 0,
    chalkMarks: [],
    waypoint: null,
    route: [],
    pulsesLeft: 0,
    chalkLeft: 0,
    pulseUntil: -1,
    elapsed: 0,
    steps: 0,
    stepCarry: 0,
    floodedSteps: 0,
    pearlsTaken: 0,
    lastScoreBreakdown: null,
    splashes: [],
    sparkles: [],
    footprints: [],
    footprintSide: 1,
    gateWarnedAt: -10,
  };
}

export function startLevel(world, levelIndex) {
  const level = levelFor(levelIndex);
  const seed = `${world.seedBase}-chart-${levelIndex + 1}`;
  const maze = generateMaze(level, seed);
  world.levelIndex = levelIndex;
  world.level = level;
  world.maze = maze;
  world.player = {
    x: maze.start.x + 0.5,
    y: maze.start.y + 0.5,
    vx: 0,
    vy: 0,
    facing: 1,
    walkPhase: 0,
    moving: false,
    inWater: false,
  };
  world.explored = new Uint8Array(maze.tilesX * maze.tilesY);
  world.exploredCount = 0;
  world.chalkMarks = [];
  world.waypoint = null;
  world.route = [];
  world.pulsesLeft = level.pulses;
  world.chalkLeft = level.chalk;
  world.pulseUntil = -1;
  world.elapsed = 0;
  world.steps = 0;
  world.stepCarry = 0;
  world.floodedSteps = 0;
  world.pearlsTaken = 0;
  world.splashes = [];
  world.sparkles = [];
  world.footprints = [];
  world.footprintSide = 1;
  world.screen = 'playing';
  revealAround(world);
  say(world, `${level.name} — find ${level.pearls} tide-pearls, then the golden gate.`, 4.5);
  return world;
}

export function tideLevel(world) {
  if (!world.level) return 0;
  return Math.min(1, world.elapsed / world.level.tideSeconds);
}

export function tideLeft(world) {
  if (!world.level) return 0;
  return Math.max(0, world.level.tideSeconds - world.elapsed);
}

export function exploredPercent(world) {
  if (!world.maze) return 0;
  return Math.round((world.exploredCount / world.maze.floorCount) * 100);
}

export function say(world, text, seconds = 3) {
  world.message = text;
  world.messageUntil = world.now + seconds;
}

export function revealAround(world) {
  const { maze, player } = world;
  const r = PLAYER.sightRadius;
  const x0 = Math.max(0, Math.floor(player.x - r - 1));
  const x1 = Math.min(maze.tilesX - 1, Math.ceil(player.x + r + 1));
  const y0 = Math.max(0, Math.floor(player.y - r - 1));
  const y1 = Math.min(maze.tilesY - 1, Math.ceil(player.y + r + 1));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = x + 0.5 - player.x;
      const dy = y + 0.5 - player.y;
      if (dx * dx + dy * dy > r * r) continue;
      const i = y * maze.tilesX + x;
      if (!world.explored[i]) {
        world.explored[i] = 1;
        if (!isWall(maze, x, y)) world.exploredCount++;
      }
    }
  }
  for (const pearl of maze.pearls) {
    if (Math.hypot(pearl.x + 0.5 - player.x, pearl.y + 0.5 - player.y) <= r + 1.5) {
      pearl.seen = true;
    }
  }
  if (Math.hypot(maze.exit.x + 0.5 - player.x, maze.exit.y + 0.5 - player.y) <= r + 2) {
    maze.exitSeen = true;
  }
}

function collides(maze, x, y) {
  const r = PLAYER.radius;
  const x0 = Math.floor(x - r);
  const x1 = Math.floor(x + r);
  const y0 = Math.floor(y - r);
  const y1 = Math.floor(y + r);
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      if (!isWall(maze, tx, ty)) continue;
      const nearX = Math.max(tx, Math.min(x, tx + 1));
      const nearY = Math.max(ty, Math.min(y, ty + 1));
      const dx = x - nearX;
      const dy = y - nearY;
      if (dx * dx + dy * dy < r * r) return true;
    }
  }
  return false;
}

export function setWaypoint(world, tileX, tileY) {
  const { maze, player } = world;
  const path = findPath(maze, Math.floor(player.x), Math.floor(player.y), tileX, tileY);
  if (!path || path.length === 0) return false;
  world.route = smoothPath(path).slice(1).map((p) => ({ x: p.x + 0.5, y: p.y + 0.5 }));
  const last = path[path.length - 1];
  world.waypoint = { x: last.x + 0.5, y: last.y + 0.5 };
  return true;
}

export function dropChalk(world, tileX, tileY) {
  if (world.chalkLeft <= 0) {
    say(world, 'No chalk left — trust the chart you inked.', 2.5);
    return false;
  }
  if (isWall(world.maze, tileX, tileY)) return false;
  if (world.chalkMarks.some((m) => m.x === tileX && m.y === tileY)) return false;
  world.chalkMarks.push({ x: tileX, y: tileY, born: world.now });
  world.chalkLeft--;
  return true;
}

export function firePulse(world) {
  if (world.screen !== 'playing') return false;
  if (world.pulsesLeft <= 0) {
    say(world, 'The compass is spent. The beacon still burns gold.', 2.5);
    return false;
  }
  world.pulsesLeft--;
  world.pulseUntil = world.now + 3.2;
  for (const pearl of world.maze.pearls) {
    if (Math.hypot(pearl.x + 0.5 - world.player.x, pearl.y + 0.5 - world.player.y) < 13) {
      pearl.seen = true;
    }
  }
  world.maze.exitSeen = true;
  return true;
}

export function gateOpen(world) {
  return world.pearlsTaken >= world.level.pearls;
}

export function updateWorld(world, dt, input, events) {
  world.now += dt;
  updateParticles(world, dt);
  if (world.screen !== 'playing') return;

  world.elapsed += dt;
  const tide = tideLevel(world);
  const player = world.player;
  const tileX = Math.floor(player.x);
  const tileY = Math.floor(player.y);
  player.inWater = isFlooded(world.maze, tileX, tileY, tide);
  const speed = player.inWater ? PLAYER.floodedSpeed : PLAYER.speed;

  let mx = input.x;
  let my = input.y;
  if (mx !== 0 || my !== 0) {
    world.route = [];
    world.waypoint = null;
    const len = Math.hypot(mx, my);
    mx /= len;
    my /= len;
  } else if (world.route.length > 0) {
    const target = world.route[0];
    const dx = target.x - player.x;
    const dy = target.y - player.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.09) {
      world.route.shift();
      if (world.route.length === 0) world.waypoint = null;
    } else {
      mx = dx / dist;
      my = dy / dist;
    }
  }

  player.moving = mx !== 0 || my !== 0;
  if (player.moving) {
    if (mx !== 0) player.facing = Math.sign(mx);
    const stepX = mx * speed * dt;
    const stepY = my * speed * dt;
    let moved = 0;
    if (!collides(world.maze, player.x + stepX, player.y)) {
      player.x += stepX;
      moved += Math.abs(stepX);
    }
    if (!collides(world.maze, player.x, player.y + stepY)) {
      player.y += stepY;
      moved += Math.abs(stepY);
    }
    // Wall-slide assist: if fully blocked diagonally, try each axis alone.
    if (moved === 0 && mx !== 0 && my !== 0) {
      if (!collides(world.maze, player.x + Math.sign(mx) * speed * dt, player.y)) {
        player.x += Math.sign(mx) * speed * dt;
        moved = speed * dt;
      } else if (!collides(world.maze, player.x, player.y + Math.sign(my) * speed * dt)) {
        player.y += Math.sign(my) * speed * dt;
        moved = speed * dt;
      }
    }
    player.walkPhase += moved * 2.4;
    world.stepCarry += moved;
    while (world.stepCarry >= 1) {
      world.stepCarry -= 1;
      world.steps++;
      if (player.inWater) world.floodedSteps++;
      events.push(player.inWater ? 'splashStep' : 'step');
      recordFootprint(world, mx, my);
      if (player.inWater) spawnSplash(world);
    }
    revealAround(world);
  }

  collectPearls(world, events);
  checkExit(world, events);

  if (tide >= 1 && world.screen === 'playing') {
    world.screen = 'gameOver';
    events.push('drowned');
    say(world, 'The tide took the chart.', 6);
  }
}

function collectPearls(world, events) {
  const player = world.player;
  for (const pearl of world.maze.pearls) {
    if (pearl.taken) continue;
    const d = Math.hypot(pearl.x + 0.5 - player.x, pearl.y + 0.5 - player.y);
    if (d <= PLAYER.pearlRadius) {
      pearl.taken = true;
      pearl.seen = true;
      world.pearlsTaken++;
      events.push('pearl');
      spawnSparkles(world, pearl.x + 0.5, pearl.y + 0.5);
      if (gateOpen(world)) {
        say(world, 'The last pearl! The golden gate is open — follow its beacon!', 4);
        events.push('gateOpen');
      } else {
        say(world, `Tide-pearl ${world.pearlsTaken} of ${world.level.pearls}. The gate still sleeps.`, 3);
      }
    }
  }
}

function checkExit(world, events) {
  const { maze, player } = world;
  const d = Math.hypot(maze.exit.x + 0.5 - player.x, maze.exit.y + 0.5 - player.y);
  if (d > 0.55) return;
  if (!gateOpen(world)) {
    if (world.now - world.gateWarnedAt > 3) {
      world.gateWarnedAt = world.now;
      const left = world.level.pearls - world.pearlsTaken;
      say(world, `The gate is sealed — ${left} tide-pearl${left === 1 ? '' : 's'} still out on the reef.`, 3);
      events.push('gateLocked');
    }
    return;
  }
  finishLevel(world, events);
}

export function scoreBreakdown(world) {
  const pearls = world.pearlsTaken * SCORE.pearl;
  const explored = exploredPercent(world) * SCORE.exploredPercent;
  const timeBonus = Math.floor(tideLeft(world)) * SCORE.secondLeft;
  const tools = world.chalkLeft * SCORE.chalkLeft + world.pulsesLeft * SCORE.pulseLeft;
  const flooded = world.floodedSteps * SCORE.floodedStep;
  return {
    pearls,
    explored,
    exploredPercent: exploredPercent(world),
    timeBonus,
    tools,
    flooded,
    total: Math.max(0, pearls + explored + timeBonus + tools + flooded),
  };
}

function finishLevel(world, events) {
  const breakdown = scoreBreakdown(world);
  world.lastScoreBreakdown = breakdown;
  world.totalScore += breakdown.total;
  world.bestScore = Math.max(world.bestScore, world.totalScore);
  world.route = [];
  world.waypoint = null;
  world.screen = world.levelIndex >= 2 ? 'victory' : 'levelComplete';
  events.push('levelComplete');
  spawnSparkles(world, world.maze.exit.x + 0.5, world.maze.exit.y + 0.5, 26);
}

// A short-lived trail behind the cartographer: alternating boot prints in
// dry sand, foam rings where the tide has already reached. It makes the
// route just walked (and the way back out of a dead end) readable at a
// glance, then the reef forgets it — flooded prints wash away fastest.
export function recordFootprint(world, dx, dy) {
  const len = Math.hypot(dx, dy);
  if (len === 0) return;
  const ux = dx / len;
  const uy = dy / len;
  world.footprintSide = -world.footprintSide;
  const side = world.footprintSide * 0.13;
  world.footprints.push({
    x: world.player.x - uy * side,
    y: world.player.y + ux * side,
    angle: Math.atan2(uy, ux),
    wet: world.player.inWater,
    born: world.now,
    life: world.player.inWater ? 5 : 16,
  });
  if (world.footprints.length > 90) world.footprints.shift();
}

function spawnSplash(world) {
  world.splashes.push({
    x: world.player.x, y: world.player.y, born: world.now, life: 0.55,
  });
  if (world.splashes.length > 24) world.splashes.shift();
}

export function spawnSparkles(world, x, y, count = 16) {
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + world.now;
    world.sparkles.push({
      x, y,
      vx: Math.cos(angle) * (0.8 + (i % 5) * 0.22),
      vy: Math.sin(angle) * (0.8 + (i % 5) * 0.22) - 0.4,
      born: world.now,
      life: 0.9,
    });
  }
}

function updateParticles(world, dt) {
  world.splashes = world.splashes.filter((s) => world.now - s.born < s.life);
  world.footprints = world.footprints.filter((f) => world.now - f.born < f.life);
  for (const s of world.sparkles) {
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.vy += 1.6 * dt;
  }
  world.sparkles = world.sparkles.filter((s) => world.now - s.born < s.life);
}
