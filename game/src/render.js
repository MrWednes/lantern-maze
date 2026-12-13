// render.js — all canvas drawing: the maze under lantern light, fog of war,
// the player lantern, shards, the exit gate, and the fill-in minimap.
// No images: every visual is drawn from shapes and gradients.

const FLOOR_A = "#1d2547";
const FLOOR_B = "#1a213f";
const WALL_FILL = "#46587f";
const WALL_TOP = "#6b7ea8";
const UNSEEN = "#05060d";

// A cell is lit when its centre is within the lantern's radius of the player.
function cellLit(view, x, y) {
  const cx = view.offsetX + (x + 0.5) * view.cell;
  const cy = view.offsetY + (y + 0.5) * view.cell;
  const dx = cx - view.player.px;
  const dy = cy - view.player.py;
  const r = view.lightRadius * view.cell;
  return dx * dx + dy * dy <= r * r;
}

function key(x, y) {
  return x + "," + y;
}

// Draw one wall edge as a chunky stone block with a lit top edge.
function drawWallBlock(ctx, x, y, w, h, dim) {
  ctx.save();
  if (dim) ctx.globalAlpha = 0.35;
  ctx.fillStyle = WALL_FILL;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = WALL_TOP;
  ctx.fillRect(x, y, w, Math.max(2, h * 0.18));
  ctx.restore();
}

export function drawScene(ctx, view, now) {
  const { maze, cell, offsetX, offsetY } = view;
  ctx.clearRect(0, 0, 900, 660);
  ctx.fillStyle = UNSEEN;
  ctx.fillRect(0, 0, 900, 660);

  // --- floors and walls -------------------------------------------------
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const lit = cellLit(view, x, y);
      const seen = view.explored.has(key(x, y));
      if (!lit && !seen) continue;
      const px = offsetX + x * cell;
      const py = offsetY + y * cell;
      ctx.save();
      if (!lit) ctx.globalAlpha = 0.38;
      ctx.fillStyle = (x + y) % 2 === 0 ? FLOOR_A : FLOOR_B;
      ctx.fillRect(px, py, cell, cell);
      ctx.restore();
      if (!lit) continue;
      const walls = maze.walls[y][x];
      const t = Math.max(3, cell * 0.16);
      // North edge, west edge; south/east only on the outer border.
      if ((walls & 1) === 0) drawWallBlock(ctx, px, py, cell, t, false);
      if ((walls & 8) === 0) drawWallBlock(ctx, px, py, t, cell, false);
      if (y === maze.rows - 1 && (walls & 4) === 0) drawWallBlock(ctx, px, py + cell - t, cell, t, false);
      if (x === maze.cols - 1 && (walls & 2) === 0) drawWallBlock(ctx, px + cell - t, py, t, cell, false);
    }
  }

  // --- exit gate ---------------------------------------------------------
  const ex = view.exit[0];
  const ey = view.exit[1];
  if (view.explored.has(key(ex, ey)) || cellLit(view, ex, ey)) {
    drawGate(ctx, view, now);
  }

  // --- light shards ------------------------------------------------------
  for (const s of view.shards) {
    if (s.taken) continue;
    if (!view.explored.has(key(s.x, s.y)) && !cellLit(view, s.x, s.y)) continue;
    drawShard(ctx, view, s, now);
  }

  // --- warm light wash around the player --------------------------------
  const glowR = view.lightRadius * cell * 1.35;
  const glow = ctx.createRadialGradient(
    view.player.px, view.player.py, cell * 0.4,
    view.player.px, view.player.py, glowR
  );
  glow.addColorStop(0, "rgba(255, 190, 90, 0.20)");
  glow.addColorStop(0.6, "rgba(255, 160, 60, 0.07)");
  glow.addColorStop(1, "rgba(255, 160, 60, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 900, 660);

  // --- drifting embers near the lantern ----------------------------------
  drawEmbers(ctx, view, now);

  // --- the player lantern -------------------------------------------------
  drawPlayer(ctx, view, now);

  // --- vignette: the dark closes in at the edges --------------------------
  const vg = ctx.createRadialGradient(450, 330, 260, 450, 330, 620);
  vg.addColorStop(0, "rgba(5,6,13,0)");
  vg.addColorStop(1, "rgba(5,6,13,0.55)");
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, 900, 660);
}

function drawShard(ctx, view, s, now) {
  const cx = view.offsetX + (s.x + 0.5) * view.cell;
  const bob = Math.sin(now / 450 + s.x * 1.7 + s.y) * view.cell * 0.06;
  const cy = view.offsetY + (s.y + 0.5) * view.cell + bob;
  const r = view.cell * 0.22;
  const lit = cellLit(view, s.x, s.y);
  ctx.save();
  if (!lit) ctx.globalAlpha = 0.4;
  const halo = ctx.createRadialGradient(cx, cy, 1, cx, cy, r * 2.4);
  halo.addColorStop(0, "rgba(80, 230, 255, 0.55)");
  halo.addColorStop(1, "rgba(80, 230, 255, 0)");
  ctx.fillStyle = halo;
  ctx.fillRect(cx - r * 2.4, cy - r * 2.4, r * 4.8, r * 4.8);
  ctx.translate(cx, cy);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = "#7df3ff";
  ctx.fillRect(-r, -r, r * 2, r * 2);
  ctx.fillStyle = "#e8fdff";
  ctx.fillRect(-r * 0.45, -r * 0.45, r * 0.9, r * 0.9);
  ctx.restore();
}

function drawGate(ctx, view, now) {
  const cell = view.cell;
  const cx = view.offsetX + (view.exit[0] + 0.5) * cell;
  const cy = view.offsetY + (view.exit[1] + 0.5) * cell;
  const w = cell * 0.72;
  const h = cell * 0.84;
  const lit = cellLit(view, view.exit[0], view.exit[1]);
  ctx.save();
  if (!lit) ctx.globalAlpha = 0.45;

  // Doorway glow: gold and pulsing once unsealed, dull red while sealed.
  const pulse = 0.55 + 0.25 * Math.sin(now / 300);
  const inner = ctx.createLinearGradient(cx, cy - h / 2, cx, cy + h / 2);
  if (view.gateOpen) {
    inner.addColorStop(0, "rgba(255, 214, 110, " + pulse + ")");
    inner.addColorStop(1, "rgba(255, 150, 40, " + pulse * 0.8 + ")");
  } else {
    inner.addColorStop(0, "rgba(160, 50, 50, 0.5)");
    inner.addColorStop(1, "rgba(90, 20, 20, 0.5)");
  }
  ctx.fillStyle = inner;
  ctx.fillRect(cx - w / 2, cy - h / 2, w, h);

  // Golden frame: two pillars and a lintel.
  ctx.fillStyle = "#d9a441";
  ctx.fillRect(cx - w / 2 - 4, cy - h / 2 - 4, 7, h + 8);
  ctx.fillRect(cx + w / 2 - 3, cy - h / 2 - 4, 7, h + 8);
  ctx.fillRect(cx - w / 2 - 4, cy - h / 2 - 4, w + 8, 7);

  if (!view.gateOpen) {
    // Sealed: crossed chains and a padlock.
    ctx.strokeStyle = "#ff5a4a";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - w / 2, cy - h / 2);
    ctx.lineTo(cx + w / 2, cy + h / 2);
    ctx.moveTo(cx + w / 2, cy - h / 2);
    ctx.lineTo(cx - w / 2, cy + h / 2);
    ctx.stroke();
    ctx.fillStyle = "#3a0d0d";
    ctx.beginPath();
    ctx.arc(cx, cy, cell * 0.13, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#ff8a7a";
    ctx.lineWidth = 2;
    ctx.stroke();
  } else {
    // Open: light rays spilling out.
    ctx.strokeStyle = "rgba(255, 220, 130, 0.8)";
    ctx.lineWidth = 2;
    for (let i = -2; i <= 2; i++) {
      const a = -Math.PI / 2 + i * 0.28 + Math.sin(now / 500) * 0.05;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * cell * 1.1, cy + Math.sin(a) * cell * 1.1);
      ctx.stroke();
    }
  }

  if (lit) {
    ctx.font = "bold " + Math.max(11, cell * 0.22) + "px sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = view.gateOpen ? "#ffe9a8" : "#ff9a8a";
    ctx.fillText(view.gateOpen ? "EXIT — OPEN" : "EXIT — SEALED", cx, cy - h / 2 - 8);
  }
  ctx.restore();
}

function drawPlayer(ctx, view, now) {
  const cell = view.cell;
  const px = view.player.px;
  const py = view.player.py;
  const flick = Math.sin(now / 90) * 0.06 + Math.sin(now / 47) * 0.04;

  // Halo.
  const halo = ctx.createRadialGradient(px, py, 2, px, py, cell * 1.5);
  halo.addColorStop(0, "rgba(255, 200, 100, 0.55)");
  halo.addColorStop(1, "rgba(255, 170, 60, 0)");
  ctx.fillStyle = halo;
  ctx.fillRect(px - cell * 1.5, py - cell * 1.5, cell * 3, cell * 3);

  // Lantern body.
  const w = cell * 0.44;
  const h = cell * 0.58;
  const body = ctx.createLinearGradient(px, py - h / 2, px, py + h / 2);
  body.addColorStop(0, "#ffe9a8");
  body.addColorStop(0.5, "#ffb347");
  body.addColorStop(1, "#e07b1f");
  ctx.fillStyle = "#2b2118";
  ctx.fillRect(px - w / 2 - 2, py - h / 2 - 2, w + 4, h + 4);
  ctx.fillStyle = body;
  ctx.fillRect(px - w / 2, py - h / 2, w, h);
  // Frame bars.
  ctx.fillStyle = "#2b2118";
  ctx.fillRect(px - w / 2, py - 2, w, 3);
  ctx.fillRect(px - 1.5, py - h / 2, 3, h);
  // Flame.
  ctx.fillStyle = "#fff3c4";
  ctx.beginPath();
  ctx.ellipse(px, py + Math.sin(now / 130) * 1.5, w * 0.16, h * (0.2 + flick), 0, 0, Math.PI * 2);
  ctx.fill();
  // Little feet hint: a soft shadow under the lantern.
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.beginPath();
  ctx.ellipse(px, py + h / 2 + 3, w * 0.5, 3, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawEmbers(ctx, view, now) {
  const cell = view.cell;
  ctx.save();
  for (let i = 0; i < 22; i++) {
    const seed = i * 137.5;
    const ang = seed;
    const rad = (0.6 + ((seed * 7) % 10) / 10 * 1.8) * cell;
    const drift = ((now / 2400 + i * 0.37) % 1) * cell * 1.2;
    const x = view.player.px + Math.cos(ang) * rad;
    const y = view.player.py + Math.sin(ang) * rad - drift;
    const tw = 0.25 + 0.35 * Math.abs(Math.sin(now / 300 + i * 2.1));
    ctx.fillStyle = "rgba(255, 200, 110, " + tw.toFixed(3) + ")";
    ctx.fillRect(x, y, 2.2, 2.2);
  }
  ctx.restore();
}

// --- minimap -------------------------------------------------------------
// The map fills as you explore: unseen cells stay black, explored cells
// show their walls, the exit and shards appear once you have seen them.
export function drawMinimap(ctx, view) {
  const { maze } = view;
  const W = 280;
  const H = 280;
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = "#05060d";
  ctx.fillRect(0, 0, W, H);
  const cell = Math.floor(Math.min(W / maze.cols, H / maze.rows));
  const ox = Math.floor((W - cell * maze.cols) / 2);
  const oy = Math.floor((H - cell * maze.rows) / 2);

  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (!view.explored.has(key(x, y))) continue;
      const px = ox + x * cell;
      const py = oy + y * cell;
      ctx.fillStyle = "#2c3554";
      ctx.fillRect(px, py, cell, cell);
      const walls = maze.walls[y][x];
      ctx.fillStyle = "#7d8db5";
      const t = Math.max(1, Math.floor(cell * 0.14));
      if ((walls & 1) === 0) ctx.fillRect(px, py, cell, t);
      if ((walls & 8) === 0) ctx.fillRect(px, py, t, cell);
      if (y === maze.rows - 1 && (walls & 4) === 0) ctx.fillRect(px, py + cell - t, cell, t);
      if (x === maze.cols - 1 && (walls & 2) === 0) ctx.fillRect(px + cell - t, py, t, cell);
    }
  }

  // Shards once their cell is known.
  for (const s of view.shards) {
    if (s.taken || !view.explored.has(key(s.x, s.y))) continue;
    ctx.fillStyle = "#7df3ff";
    ctx.beginPath();
    ctx.arc(ox + (s.x + 0.5) * cell, oy + (s.y + 0.5) * cell, Math.max(2, cell * 0.28), 0, Math.PI * 2);
    ctx.fill();
  }

  // Exit once its cell is known.
  if (view.explored.has(key(view.exit[0], view.exit[1]))) {
    ctx.fillStyle = view.gateOpen ? "#ffd166" : "#ff7a5a";
    ctx.fillRect(
      ox + view.exit[0] * cell + 1, oy + view.exit[1] * cell + 1,
      cell - 2, cell - 2
    );
  }

  // Player.
  const px = ox + (view.player.x + 0.5) * cell;
  const py = oy + (view.player.y + 0.5) * cell;
  ctx.fillStyle = "#ffb347";
  ctx.beginPath();
  ctx.arc(px, py, Math.max(3, cell * 0.34), 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#fff3c4";
  ctx.lineWidth = 1.5;
  ctx.stroke();
}
