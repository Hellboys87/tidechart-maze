// shots.js — deterministic screenshot scenes (?shot=title|play|map|win).
// Each scene plays the real game forward along real A* routes — walking,
// inking the chart, collecting pearls, dropping chalk — so the screenshots
// are honest renders of states a player can reach, never mock-ups.

import {
  startLevel, revealAround, dropChalk, scoreBreakdown, say, recordFootprint, tideLevel,
} from './world.js';
import { findPath } from './pathfind.js';
import { isFlooded } from './maze.js';

export function shotFromQuery(search) {
  const params = new URLSearchParams(search);
  const shot = params.get('shot');
  if (!shot) return null;
  return { name: shot, seed: params.get('seed') || 'tidechart' };
}

// Walk the cartographer tile by tile along a real path, inking the chart and
// counting steps exactly as live play does. Stops early at `fraction`.
function walkTo(world, tileX, tileY, fraction = 1) {
  const path = findPath(
    world.maze,
    Math.floor(world.player.x), Math.floor(world.player.y),
    tileX, tileY,
  );
  if (!path) return;
  const steps = Math.max(1, Math.floor(path.length * fraction));
  for (let i = 1; i <= steps && i < path.length; i++) {
    const dx = path[i].x + 0.5 - world.player.x;
    const dy = path[i].y + 0.5 - world.player.y;
    world.player.x = path[i].x + 0.5;
    world.player.y = path[i].y + 0.5;
    recordFootprint(world, dx, dy);
    world.player.walkPhase += 1;
    world.steps++;
    revealAround(world);
    collectHere(world);
  }
}

function collectHere(world) {
  for (const pearl of world.maze.pearls) {
    if (pearl.taken) continue;
    if (Math.floor(world.player.x) === pearl.x && Math.floor(world.player.y) === pearl.y) {
      pearl.taken = true;
      pearl.seen = true;
      world.pearlsTaken++;
    }
  }
}

function chalkAtPlayer(world) {
  dropChalk(world, Math.floor(world.player.x), Math.floor(world.player.y));
}

function sceneTitle(world) {
  startLevel(world, 0);
  const [first] = world.maze.pearls;
  walkTo(world, first.x, first.y, 0.55);
  world.elapsed = 38;
  world.screen = 'title';
}

function scenePlay(world) {
  startLevel(world, 0);
  const [first, second] = world.maze.pearls;
  walkTo(world, first.x, first.y, 0.45);
  chalkAtPlayer(world);
  walkTo(world, first.x, first.y, 1);
  chalkAtPlayer(world);
  walkTo(world, second.x, second.y, 0.52);
  chalkAtPlayer(world);
  world.elapsed = 76;
  world.pulsesLeft = 2;
  world.pulseUntil = world.now + 2.4;
  world.maze.exitSeen = true;
  say(world, 'Tide-pearl 1 of 3 — compass pulse shows the way!', 999);
  world.screen = 'playing';
}

function sceneMap(world) {
  startLevel(world, 1);
  const [first, second, third] = world.maze.pearls;
  walkTo(world, first.x, first.y, 0.5);
  chalkAtPlayer(world);
  walkTo(world, first.x, first.y, 1);
  walkTo(world, second.x, second.y, 0.55);
  chalkAtPlayer(world);
  walkTo(world, second.x, second.y, 1);
  walkTo(world, third.x, third.y, 0.72);
  chalkAtPlayer(world);
  world.elapsed = 178;
  world.pulsesLeft = 1;
  world.pulseUntil = world.now + 2.4;
  world.maze.exitSeen = true;
  say(world, 'Chart nearly inked — the tide is climbing!', 999);
  world.screen = 'playing';
}

function sceneWin(world) {
  startLevel(world, 0);
  for (const pearl of world.maze.pearls) {
    walkTo(world, pearl.x, pearl.y, 0.5);
    chalkAtPlayer(world);
    walkTo(world, pearl.x, pearl.y, 1);
  }
  walkTo(world, world.maze.exit.x, world.maze.exit.y, 1);
  world.elapsed = 131;
  world.pulsesLeft = 1;
  world.lastScoreBreakdown = scoreBreakdown(world);
  world.totalScore = world.lastScoreBreakdown.total;
  world.screen = 'levelComplete';
}

const SCENES = {
  title: sceneTitle,
  play: scenePlay,
  map: sceneMap,
  win: sceneWin,
};

export function applyShot(world, shot) {
  const scene = SCENES[shot.name];
  if (!scene) return false;
  world.seedBase = shot.seed;
  scene(world);
  // Age the walked trail so it fades behind the cartographer exactly as in
  // live play, and mark prints the scene's tide has already reached as wet.
  const tide = tideLevel(world);
  const prints = world.footprints;
  prints.forEach((print, i) => {
    print.wet = isFlooded(world.maze, Math.floor(print.x), Math.floor(print.y), tide);
    print.life = print.wet ? 5 : 16;
    print.born = world.now - (prints.length - 1 - i) * 0.22;
  });
  world.footprints = prints.filter((print) => world.now - print.born < print.life);
  return true;
}
