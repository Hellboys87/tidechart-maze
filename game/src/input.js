// input.js — keyboard and mouse: WASD/arrows to walk, click to set a waypoint
// the cartographer pathfinds to, right-click to drop a chalk mark, Space for
// a compass pulse. Emits plain callbacks; knows nothing about game rules.

import { KEYS, VIEW } from './config.js';

export function createInput(canvas, handlers) {
  const held = new Set();
  const state = {
    axis: { x: 0, y: 0 },
    mouse: { x: 0, y: 0, inside: false },
  };

  function refreshAxis() {
    const has = (names) => names.some((n) => held.has(n));
    state.axis.x = (has(KEYS.right) ? 1 : 0) - (has(KEYS.left) ? 1 : 0);
    state.axis.y = (has(KEYS.down) ? 1 : 0) - (has(KEYS.up) ? 1 : 0);
  }

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    held.add(event.code);
    refreshAxis();
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
    handlers.onKey(event.code);
  });

  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
    refreshAxis();
  });

  window.addEventListener('blur', () => {
    held.clear();
    refreshAxis();
  });

  function toCanvas(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * VIEW.width,
      y: ((event.clientY - rect.top) / rect.height) * VIEW.height,
    };
  }

  canvas.addEventListener('mousemove', (event) => {
    const p = toCanvas(event);
    state.mouse.x = p.x;
    state.mouse.y = p.y;
    state.mouse.inside = true;
  });

  canvas.addEventListener('mouseleave', () => {
    state.mouse.inside = false;
  });

  canvas.addEventListener('mousedown', (event) => {
    const p = toCanvas(event);
    if (event.button === 0) handlers.onClick(p.x, p.y, false);
    if (event.button === 2) handlers.onClick(p.x, p.y, true);
  });

  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  // Touch: tap sets a waypoint, a long press drops chalk.
  let touchTimer = null;
  canvas.addEventListener('touchstart', (event) => {
    const touch = event.changedTouches[0];
    const p = toCanvas(touch);
    touchTimer = setTimeout(() => handlers.onClick(p.x, p.y, true), 450);
    canvas.dataset.touchX = String(p.x);
    canvas.dataset.touchY = String(p.y);
  }, { passive: true });

  canvas.addEventListener('touchend', () => {
    if (touchTimer) {
      clearTimeout(touchTimer);
      touchTimer = null;
      handlers.onClick(Number(canvas.dataset.touchX || 0), Number(canvas.dataset.touchY || 0), false);
    }
  }, { passive: true });

  return state;
}
