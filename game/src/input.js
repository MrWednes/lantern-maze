// input.js — keyboard and mouse controls.
// Arrows / WASD walk one cell at a time; holding a key queues the next step.
// Clicking a corridor walks there along the shortest route (BFS).
// M toggles sound, R restarts the level, P pauses.

import { findPath } from "./maze.js";

const KEY_DIRS = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  KeyW: [0, -1],
  KeyS: [0, 1],
  KeyA: [-1, 0],
  KeyD: [1, 0],
};

// callbacks: { onStep(dx, dy), onPath(path), onToggleSound(), onRestart(),
//   onPause(), onFirstGesture() }
// getView returns the current view object: the game replaces its view on
// every level (re)start, so the handler must always read the live one — a
// captured view would path-find from a stale player position.
export function attachInput(canvas, getView, callbacks) {
  let gestureDone = false;
  function firstGesture() {
    if (!gestureDone) {
      gestureDone = true;
      callbacks.onFirstGesture();
    }
  }

  window.addEventListener("keydown", (e) => {
    firstGesture();
    if (e.code === "KeyM") {
      callbacks.onToggleSound();
      return;
    }
    if (e.code === "KeyR") {
      callbacks.onRestart();
      return;
    }
    if (e.code === "KeyP") {
      callbacks.onPause();
      return;
    }
    const dir = KEY_DIRS[e.code];
    if (!dir) return;
    e.preventDefault();
    callbacks.onStep(dir[0], dir[1]);
  });

  canvas.addEventListener("pointerdown", (e) => {
    firstGesture();
    const view = getView();
    const rect = canvas.getBoundingClientRect();
    // Canvas is drawn at 900x660 logical pixels; map the click into them.
    const cx = ((e.clientX - rect.left) / rect.width) * 900;
    const cy = ((e.clientY - rect.top) / rect.height) * 660;
    const cell = view.cell;
    const tx = Math.floor((cx - view.offsetX) / cell);
    const ty = Math.floor((cy - view.offsetY) / cell);
    if (tx < 0 || tx >= view.maze.cols || ty < 0 || ty >= view.maze.rows) return;
    if (tx === view.player.x && ty === view.player.y) return;
    const path = findPath(view.maze, view.player.x, view.player.y, tx, ty);
    if (path && path.length > 1) {
      callbacks.onPath(path.slice(1));
    }
  });
}
