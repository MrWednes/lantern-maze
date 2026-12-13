// maze.js — maze generation, level definitions and pathfinding.
// A maze is a grid of cells; each cell stores which of its four walls are open.
// Generation is the recursive backtracker: it carves a perfect maze, so there
// is exactly one route between any two cells — every wrong turn is real.

import { makeRng, randInt, shuffle } from "./rng.js";

export const DIRS = [
  { dx: 0, dy: -1, wall: 0, opposite: 2 }, // north
  { dx: 1, dy: 0, wall: 1, opposite: 3 },  // east
  { dx: 0, dy: 1, wall: 2, opposite: 0 },  // south
  { dx: -1, dy: 0, wall: 3, opposite: 1 }, // west
];

// Level list: bigger mazes, more shards, faster fuel burn as you go.
export const LEVELS = [
  {
    name: "First Glow",
    cols: 15,
    rows: 11,
    shards: 3,
    fuelDrain: 0.30,
    seed: 20261212,
  },
  {
    name: "Twisting Dark",
    cols: 21,
    rows: 15,
    shards: 4,
    fuelDrain: 0.38,
    seed: 20261213,
  },
  {
    name: "The Long Night",
    cols: 27,
    rows: 19,
    shards: 5,
    fuelDrain: 0.46,
    seed: 20261214,
  },
];

// Generate a perfect maze. Returns { cols, rows, walls } where walls[y][x] is a
// 4-bit mask of OPEN sides (bit 0 north, 1 east, 2 south, 3 west).
export function generateMaze(cols, rows, seed) {
  const rng = makeRng(seed);
  // walls start closed (mask 0); visited tracks the carve.
  const walls = [];
  const visited = [];
  for (let y = 0; y < rows; y++) {
    walls.push(new Array(cols).fill(0));
    visited.push(new Array(cols).fill(false));
  }

  // Iterative backtracker with an explicit stack (no recursion limits).
  const stack = [[0, 0]];
  visited[0][0] = true;
  while (stack.length > 0) {
    const top = stack[stack.length - 1];
    const cx = top[0];
    const cy = top[1];
    const options = [];
    for (const d of DIRS) {
      const nx = cx + d.dx;
      const ny = cy + d.dy;
      if (nx >= 0 && nx < cols && ny >= 0 && ny < rows && !visited[ny][nx]) {
        options.push(d);
      }
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const pick = shuffle(rng, options)[0];
    const nx = cx + pick.dx;
    const ny = cy + pick.dy;
    walls[cy][cx] |= 1 << pick.wall;
    walls[ny][nx] |= 1 << pick.opposite;
    visited[ny][nx] = true;
    stack.push([nx, ny]);
  }

  // Knock a few extra doors through walls to make loops: a perfect maze has
  // only one route, loops give the player a second chance after a wrong turn.
  const loops = Math.floor((cols * rows) / 45);
  for (let i = 0; i < loops; i++) {
    const x = randInt(rng, 0, cols - 1);
    const y = randInt(rng, 0, rows - 1);
    const d = DIRS[randInt(rng, 0, 4)];
    const nx = x + d.dx;
    const ny = y + d.dy;
    if (nx < 0 || nx >= cols || ny < 0 || ny >= rows) continue;
    walls[y][x] |= 1 << d.wall;
    walls[ny][nx] |= 1 << d.opposite;
  }

  return { cols, rows, walls };
}

// Is the side of cell (x, y) open in direction d?
export function isOpen(maze, x, y, d) {
  return (maze.walls[y][x] & (1 << d.wall)) !== 0;
}

// Breadth-first shortest path from (sx, sy) to (tx, ty), avoiding walls.
// Returns an array of [x, y] cells including the start, or null if unreachable.
export function findPath(maze, sx, sy, tx, ty) {
  const key = (x, y) => y * maze.cols + x;
  const prev = new Map();
  const seen = new Set([key(sx, sy)]);
  const queue = [[sx, sy]];
  while (queue.length > 0) {
    const cur = queue.shift();
    const cx = cur[0];
    const cy = cur[1];
    if (cx === tx && cy === ty) {
      const path = [[cx, cy]];
      let k = key(cx, cy);
      while (prev.has(k)) {
        const p = prev.get(k);
        path.unshift(p);
        k = key(p[0], p[1]);
      }
      return path;
    }
    for (const d of DIRS) {
      if (!isOpen(maze, cx, cy, d)) continue;
      const nx = cx + d.dx;
      const ny = cy + d.dy;
      if (nx < 0 || nx >= maze.cols || ny < 0 || ny >= maze.rows) continue;
      const nk = key(nx, ny);
      if (seen.has(nk)) continue;
      seen.add(nk);
      prev.set(nk, [cx, cy]);
      queue.push([nx, ny]);
    }
  }
  return null;
}

// Pick shard cells: spread out, far from the start, never on the exit.
// Shards sit in dead ends and far corners so the player must explore.
export function placeShards(maze, count, seed, start, exit) {
  const rng = makeRng(seed ^ 0x9e3779b9);
  const dist = mazeDistance(maze, start[0], start[1]);
  const candidates = [];
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if ((x === start[0] && y === start[1]) || (x === exit[0] && y === exit[1])) continue;
      candidates.push({ x, y, d: dist[y][x] });
    }
  }
  // Prefer far cells, but keep a little randomness so the layout varies.
  candidates.sort((a, b) => b.d - a.d + (rng() - 0.5) * 6);
  const picked = [];
  for (const c of candidates) {
    if (picked.length >= count) break;
    // Keep shards apart so one trip cannot grab two.
    if (picked.some((p) => Math.abs(p[0] - c.x) + Math.abs(p[1] - c.y) < 4)) continue;
    picked.push([c.x, c.y]);
  }
  return picked;
}

// BFS distance (in steps) from (sx, sy) to every cell.
export function mazeDistance(maze, sx, sy) {
  const dist = [];
  for (let y = 0; y < maze.rows; y++) dist.push(new Array(maze.cols).fill(-1));
  dist[sy][sx] = 0;
  const queue = [[sx, sy]];
  while (queue.length > 0) {
    const cur = queue.shift();
    const cx = cur[0];
    const cy = cur[1];
    for (const d of DIRS) {
      if (!isOpen(maze, cx, cy, d)) continue;
      const nx = cx + d.dx;
      const ny = cy + d.dy;
      if (nx < 0 || nx >= maze.cols || ny < 0 || ny >= maze.rows) continue;
      if (dist[ny][nx] !== -1) continue;
      dist[ny][nx] = dist[cy][cx] + 1;
      queue.push([nx, ny]);
    }
  }
  return dist;
}
