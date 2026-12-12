// main.js — boots Tidechart: wires input, audio and the world together,
// runs the fixed-step game loop, and routes clicks/keys by screen.

import { createWorld, startLevel, updateWorld, setWaypoint, dropChalk, firePulse, say } from './world.js';
import { drawScene, screenToTile } from './render.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { shotFromQuery, applyShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const audio = createAudio();
const shot = shotFromQuery(window.location.search);

const world = createWorld(shot ? shot.seed : 'tidechart');
startLevel(world, 0);
world.screen = 'title';
if (shot) applyShot(world, shot);

function announce(text) {
  if (status) status.textContent = text;
}

function beginRun() {
  audio.unlock();
  audio.uiClick();
  world.totalScore = 0;
  startLevel(world, 0);
  announce('Chart I. Find three tide-pearls, then reach the golden exit gate before the tide floods the reef.');
}

function advance() {
  audio.unlock();
  audio.uiClick();
  if (world.screen === 'title') {
    beginRun();
  } else if (world.screen === 'levelComplete' || world.screen === 'victory') {
    startLevel(world, world.levelIndex + 1);
    announce(`${world.level.name}. A bigger reef and a faster tide.`);
  } else if (world.screen === 'gameOver') {
    startLevel(world, world.levelIndex);
    announce('The chart is redrawn. Beat the tide this time.');
  }
}

function handleKey(code) {
  audio.unlock();
  if (code === 'Enter' || code === 'NumpadEnter') {
    if (world.screen !== 'playing') advance();
    return;
  }
  if (code === 'KeyM') {
    const muted = audio.toggleMute();
    say(world, muted ? 'Sound off.' : 'Sound on.', 1.6);
    return;
  }
  if (world.screen !== 'playing') return;
  if (code === 'Space') {
    if (firePulse(world)) audio.pulse();
  } else if (code === 'KeyC') {
    if (dropChalk(world, Math.floor(world.player.x), Math.floor(world.player.y))) audio.chalk();
  } else if (code === 'KeyR') {
    startLevel(world, world.levelIndex);
    say(world, 'Chart redrawn — the tide resets with it.', 2.5);
  }
}

function handleClick(x, y, isRightClick) {
  audio.unlock();
  if (world.screen !== 'playing') {
    advance();
    return;
  }
  const tile = screenToTile(world, x, y);
  if (!tile.inside) return;
  if (isRightClick) {
    if (dropChalk(world, tile.x, tile.y)) audio.chalk();
    return;
  }
  if (setWaypoint(world, tile.x, tile.y)) {
    audio.waypoint();
  } else {
    say(world, 'No dry route to that spot.', 2);
  }
}

const input = createInput(canvas, { onKey: handleKey, onClick: handleClick });

const EVENT_SOUNDS = {
  step: () => audio.step(),
  splashStep: () => audio.splashStep(),
  pearl: () => audio.pearl(),
  gateLocked: () => audio.gateLocked(),
  gateOpen: () => audio.gateOpen(),
  levelComplete: () => audio.levelComplete(),
  drowned: () => audio.drowned(),
};

let lastTime = performance.now();
let accumulator = 0;
const STEP = 1 / 120;

function frame(nowMs) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.1, (nowMs - lastTime) / 1000);
  lastTime = nowMs;

  if (shot) {
    // Screenshot scenes hold their state; only the water and sparkles move.
    world.now += dt;
    if (world.screen === 'playing') world.pulseUntil = world.now + 2.4;
    drawScene(ctx, world, null);
    return;
  }

  accumulator += dt;
  const events = [];
  while (accumulator >= STEP) {
    updateWorld(world, STEP, input.axis, events);
    accumulator -= STEP;
  }
  for (const event of events) {
    const play = EVENT_SOUNDS[event];
    if (play) play();
  }
  drawScene(ctx, world, input);
}

drawScene(ctx, world, null);
requestAnimationFrame(frame);
