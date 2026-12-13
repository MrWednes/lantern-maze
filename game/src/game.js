// game.js — the game itself: state machine, smooth movement, timer, steps,
// lantern fuel, shard collection, the sealed exit gate, levels and the win.
// Everything the player sees flows through here; render.js only draws it.

import { generateMaze, placeShards, isOpen, LEVELS, DIRS } from "./maze.js";
import { drawScene, drawMinimap } from "./render.js";
import { attachInput } from "./input.js";
import { freshSeed } from "./rng.js";

const MOVE_MS = 135; // milliseconds to glide one cell
const BASE_LIGHT = 3.1; // lantern radius in cells, before shards
const LIGHT_PER_SHARD = 0.45;
const MAX_LIGHT = 5.6;
const DIM_LIGHT = 1.7; // radius when the fuel runs out
const FUEL_PER_STEP = 0.15;
const FUEL_PER_SHARD = 28;

function fmtTime(seconds) {
  const s = Math.floor(seconds);
  return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
}

export class Game {
  constructor(els, sound) {
    this.els = els;
    this.sound = sound;
    this.canvas = els.game;
    this.ctx = this.canvas.getContext("2d");
    this.mapCtx = els.map.getContext("2d");
    this.state = "title"; // title | playing | levelClear | won
    this.paused = false;
    this.levelIndex = 0;
    this.levelSeed = LEVELS[0].seed;
    this.totalTime = 0;
    this.totalSteps = 0;
    this.totalScore = 0;
    this.totalShards = 0;
    this.toastTimer = null;
    this.shakeUntil = 0;

    this.setupLevel(0, LEVELS[0].seed);
    attachInput(this.canvas, () => this.view, {
      onStep: (dx, dy) => this.stepBy(dx, dy),
      onPath: (path) => this.followPath(path),
      onToggleSound: () => this.toggleSound(),
      onRestart: () => this.restartLevel(),
      onPause: () => this.togglePause(),
      onFirstGesture: () => this.sound.ensure(),
    });

    els.btnStart.addEventListener("click", () => {
      this.sound.ensure();
      this.startRun();
    });
    els.btnNext.addEventListener("click", () => this.nextLevel());
    els.btnAgain.addEventListener("click", () => this.startRun());
    els.btnSound.addEventListener("click", () => this.toggleSound());
    els.btnRestart.addEventListener("click", () => this.restartLevel());
    els.btnNew.addEventListener("click", () => this.newMaze());
    this.updateHud();
  }

  // --- level setup --------------------------------------------------------
  setupLevel(index, seed) {
    const def = LEVELS[index];
    this.levelIndex = index;
    this.levelSeed = seed;
    const maze = generateMaze(def.cols, def.rows, seed);
    const start = [0, 0];
    const exit = [def.cols - 1, def.rows - 1];
    const cell = Math.floor(Math.min(900 / def.cols, 660 / def.rows));
    const offsetX = Math.floor((900 - cell * def.cols) / 2);
    const offsetY = Math.floor((660 - cell * def.rows) / 2);
    this.view = {
      maze,
      cell,
      offsetX,
      offsetY,
      player: {
        x: 0,
        y: 0,
        px: offsetX + cell / 2,
        py: offsetY + cell / 2,
      },
      explored: new Set(["0,0"]),
      shards: placeShards(maze, def.shards, seed, start, exit).map(([x, y]) => ({
        x,
        y,
        taken: false,
      })),
      exit,
      gateOpen: false,
      lightRadius: BASE_LIGHT,
    };
    this.levelTime = 0;
    this.levelSteps = 0;
    this.shardsFound = 0;
    this.fuel = 100;
    this.moving = null;
    this.pendingDir = null;
    this.autoPath = [];
    this.dimWarned = false;
    this.checkpoint = {
      time: this.totalTime,
      steps: this.totalSteps,
      score: this.totalScore,
      shards: this.totalShards,
    };
    this.markExplored();
    this.els.objective.textContent =
      "Level " + (index + 1) + " — " + def.name + ": collect " + def.shards +
      " light shards to unseal the gate.";
    this.updateHud();
  }

  startRun() {
    this.totalTime = 0;
    this.totalSteps = 0;
    this.totalScore = 0;
    this.totalShards = 0;
    this.setupLevel(0, LEVELS[0].seed);
    this.state = "playing";
    this.paused = false;
    this.els.titleScreen.classList.add("hidden");
    this.els.winScreen.classList.add("hidden");
    this.els.levelScreen.classList.add("hidden");
    this.showToast("Find the shards — the gate is sealed.");
  }

  restartLevel() {
    if (this.state !== "playing" && this.state !== "levelClear") return;
    this.totalTime = this.checkpoint.time;
    this.totalSteps = this.checkpoint.steps;
    this.totalScore = this.checkpoint.score;
    this.totalShards = this.checkpoint.shards;
    this.setupLevel(this.levelIndex, this.levelSeed);
    this.state = "playing";
    this.els.levelScreen.classList.add("hidden");
    this.showToast("Level restarted.");
  }

  newMaze() {
    if (this.state === "title" || this.state === "won") return;
    this.totalTime = this.checkpoint.time;
    this.totalSteps = this.checkpoint.steps;
    this.totalScore = this.checkpoint.score;
    this.totalShards = this.checkpoint.shards;
    this.setupLevel(this.levelIndex, freshSeed());
    this.state = "playing";
    this.els.levelScreen.classList.add("hidden");
    this.showToast("A fresh maze, never seen before.");
  }

  nextLevel() {
    this.els.levelScreen.classList.add("hidden");
    if (this.levelIndex + 1 >= LEVELS.length) {
      this.finishRun();
      return;
    }
    this.setupLevel(this.levelIndex + 1, LEVELS[this.levelIndex + 1].seed);
    this.state = "playing";
    this.showToast("Level " + (this.levelIndex + 1) + " — " + LEVELS[this.levelIndex].name);
  }

  finishRun() {
    this.state = "won";
    this.sound.win();
    this.els.winTime.textContent = fmtTime(this.totalTime);
    this.els.winSteps.textContent = String(this.totalSteps);
    this.els.winShards.textContent = String(this.totalShards);
    this.els.winScore.textContent = String(this.totalScore);
    this.els.winScreen.classList.remove("hidden");
  }

  // --- movement ------------------------------------------------------------
  stepBy(dx, dy) {
    if (this.state !== "playing" || this.paused) return;
    this.autoPath = [];
    if (this.moving) {
      this.pendingDir = [dx, dy];
      return;
    }
    this.tryMove(dx, dy);
  }

  followPath(path) {
    if (this.state !== "playing" || this.paused) return;
    this.autoPath = path;
    this.pendingDir = null;
  }

  tryMove(dx, dy) {
    const p = this.view.player;
    const dir = DIRS.find((d) => d.dx === dx && d.dy === dy);
    if (!dir) return;
    if (!isOpen(this.view.maze, p.x, p.y, dir)) {
      this.sound.bump();
      this.shakeUntil = performance.now() + 120;
      return;
    }
    const cell = this.view.cell;
    this.moving = {
      fromX: p.px,
      fromY: p.py,
      toX: this.view.offsetX + (p.x + dx + 0.5) * cell,
      toY: this.view.offsetY + (p.y + dy + 0.5) * cell,
      tx: p.x + dx,
      ty: p.y + dy,
      started: performance.now(),
    };
    this.sound.step();
  }

  finishMove() {
    const m = this.moving;
    const p = this.view.player;
    p.x = m.tx;
    p.y = m.ty;
    p.px = m.toX;
    p.py = m.toY;
    this.moving = null;
    this.levelSteps++;
    this.totalSteps++;
    this.fuel = Math.max(0, this.fuel - FUEL_PER_STEP);
    this.markExplored();
    this.checkCell();
    if (this.pendingDir) {
      const d = this.pendingDir;
      this.pendingDir = null;
      this.tryMove(d[0], d[1]);
    } else if (this.autoPath.length > 0) {
      const next = this.autoPath.shift();
      this.tryMove(next[0] - p.x, next[1] - p.y);
    }
  }

  markExplored() {
    const p = this.view.player;
    const r = this.view.lightRadius;
    for (let y = 0; y < this.view.maze.rows; y++) {
      for (let x = 0; x < this.view.maze.cols; x++) {
        const dx = x - p.x;
        const dy = y - p.y;
        if (dx * dx + dy * dy <= r * r) this.view.explored.add(x + "," + y);
      }
    }
  }

  checkCell() {
    const p = this.view.player;
    for (const s of this.view.shards) {
      if (!s.taken && s.x === p.x && s.y === p.y) {
        s.taken = true;
        this.shardsFound++;
        this.totalShards++;
        this.fuel = Math.min(100, this.fuel + FUEL_PER_SHARD);
        this.view.lightRadius = Math.min(
          MAX_LIGHT,
          BASE_LIGHT + LIGHT_PER_SHARD * this.shardsFound
        );
        this.sound.shard();
        this.markExplored();
        if (this.shardsFound >= this.view.shards.length) {
          this.view.gateOpen = true;
          this.sound.gateOpen();
          this.showToast("The golden gate is open — escape!");
        } else {
          this.showToast("Light shard found! Your glow grows.");
        }
      }
    }
    if (p.x === this.view.exit[0] && p.y === this.view.exit[1]) {
      if (this.view.gateOpen) {
        this.completeLevel();
      } else {
        this.showToast("Sealed — find every shard first.");
        this.sound.bump();
      }
    }
    if (this.fuel <= 0 && !this.dimWarned) {
      this.dimWarned = true;
      this.showToast("Your lantern is dim — find a shard!");
    }
    this.updateHud();
  }

  completeLevel() {
    const def = LEVELS[this.levelIndex];
    const levelScore = Math.max(
      0,
      1000 - Math.floor(this.levelTime) * 3 - this.levelSteps * 2 +
        this.shardsFound * 150
    );
    this.totalScore += levelScore;
    this.state = "levelClear";
    this.sound.levelClear();
    this.els.levelTitle.textContent =
      "Level " + (this.levelIndex + 1) + " clear — " + def.name;
    this.els.levelDetail.textContent =
      "Time " + fmtTime(this.levelTime) + "  ·  Steps " + this.levelSteps +
      "  ·  Shards " + this.shardsFound + " / " + def.shards +
      "  ·  +" + levelScore + " points";
    this.els.levelScreen.classList.remove("hidden");
    this.updateHud();
  }

  // --- helpers ---------------------------------------------------------------
  toggleSound() {
    this.sound.ensure();
    this.sound.setMuted(!this.sound.muted);
    this.els.btnSound.textContent = this.sound.muted ? "Sound: Off" : "Sound: On";
  }

  togglePause() {
    if (this.state !== "playing") return;
    this.paused = !this.paused;
    this.showToast(this.paused ? "Paused — press P to continue." : "Back to the dark.");
  }

  showToast(text) {
    this.els.toast.textContent = text;
    this.els.toast.classList.remove("hidden");
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.els.toast.classList.add("hidden"), 2400);
  }

  updateHud() {
    const def = LEVELS[this.levelIndex];
    this.els.statLevel.textContent = this.levelIndex + 1 + " / " + LEVELS.length;
    // totalTime / totalSteps already include the current level: the frame loop
    // adds every tick to both the level and the running total, so the HUD
    // shows the totals directly and never adds the level on top again.
    this.els.statTime.textContent = fmtTime(this.totalTime);
    this.els.statSteps.textContent = String(this.totalSteps);
    this.els.statShards.textContent =
      "◆ " + this.shardsFound + " / " + def.shards;
    // The running level score counts only while playing: once a level is
    // cleared its points are banked into totalScore, so counting them again
    // here would double them.
    const running =
      this.state === "playing"
        ? Math.max(
            0,
            1000 - Math.floor(this.levelTime) * 3 - this.levelSteps * 2 +
              this.shardsFound * 150
          )
        : 0;
    this.els.statScore.textContent = String(this.totalScore + running);
    this.els.fuelFill.style.width = Math.round(this.fuel) + "%";
    this.els.fuelFill.classList.toggle("low", this.fuel < 25);
  }

  // --- main loop ---------------------------------------------------------------
  frame(now, dt) {
    // Time only runs while actually playing.
    if (this.state === "playing" && !this.paused) {
      this.levelTime += dt;
      this.totalTime += dt;
      this.fuel = Math.max(0, this.fuel - LEVELS[this.levelIndex].fuelDrain * dt);
      if (this.fuel <= 0) {
        this.view.lightRadius = DIM_LIGHT;
      } else {
        this.dimWarned = false;
        this.view.lightRadius = Math.min(
          MAX_LIGHT,
          BASE_LIGHT + LIGHT_PER_SHARD * this.shardsFound
        );
      }
    }

    if (this.moving) {
      const m = this.moving;
      const t = Math.min(1, (now - m.started) / MOVE_MS);
      const p = this.view.player;
      p.px = m.fromX + (m.toX - m.fromX) * t;
      p.py = m.fromY + (m.toY - m.fromY) * t;
      if (t >= 1) this.finishMove();
    } else if (this.state === "playing" && !this.paused && this.autoPath.length > 0) {
      const p = this.view.player;
      const next = this.autoPath.shift();
      this.tryMove(next[0] - p.x, next[1] - p.y);
    }

    const shakeX = now < this.shakeUntil ? (Math.random() - 0.5) * 5 : 0;
    const shakeY = now < this.shakeUntil ? (Math.random() - 0.5) * 5 : 0;
    this.ctx.save();
    this.ctx.translate(shakeX, shakeY);
    drawScene(this.ctx, this.view, now);
    this.ctx.restore();
    drawMinimap(this.mapCtx, this.view);
    if (Math.floor(now / 250) !== this._hudTick) {
      this._hudTick = Math.floor(now / 250);
      this.updateHud();
    }
  }

  start() {
    let last = performance.now();
    const loop = (now) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      this.frame(now, dt);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }
}
