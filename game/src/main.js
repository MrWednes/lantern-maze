// main.js — entry point. Wires the page to the game and starts the loop.
// Everything else lives in its own module: maze.js generates, render.js draws,
// input.js listens, audio.js sings, game.js runs the show.

import { Game } from "./game.js";
import { SoundFX } from "./audio.js";

function $(id) {
  return document.getElementById(id);
}

const els = {
  game: $("game"),
  map: $("map"),
  statLevel: $("stat-level"),
  statTime: $("stat-time"),
  statSteps: $("stat-steps"),
  statShards: $("stat-shards"),
  statScore: $("stat-score"),
  fuelFill: $("fuel-fill"),
  btnSound: $("btn-sound"),
  btnRestart: $("btn-restart"),
  btnNew: $("btn-new"),
  btnStart: $("btn-start"),
  btnNext: $("btn-next"),
  btnAgain: $("btn-again"),
  titleScreen: $("title-screen"),
  levelScreen: $("level-screen"),
  levelTitle: $("level-title"),
  levelDetail: $("level-detail"),
  winScreen: $("win-screen"),
  winTime: $("win-time"),
  winSteps: $("win-steps"),
  winShards: $("win-shards"),
  winScore: $("win-score"),
  objective: $("objective"),
  toast: $("toast"),
};

const sound = new SoundFX();
const game = new Game(els, sound);

// Handle for play-testing and screenshots; harmless in normal play.
window.LanternMaze = { game, sound };
game.start();
