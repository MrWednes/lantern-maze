# lantern-maze

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/MrWednes/lantern-maze/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/MrWednes/lantern-maze/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

A little lantern wakes in the dark. Find the light shards, unseal the golden
gate, and escape the maze — three times, each maze bigger and darker than the
last.

A complete, original maze game for the make.fun "Make the best maze game"
bounty. Vanilla JavaScript + Canvas, no libraries, no network: open
`game/index.html` from any static server (or just double-click it) and play.

## Run it

```sh
# serve game/ however you like, e.g.:
npx serve game
# then open http://localhost:3000 in a desktop browser
```

## How to play

- **Move** — arrow keys / WASD, or click a corridor to walk there (the lantern
  follows the shortest route).
- **Shards** — every level hides light shards in dead ends and far corners.
  Each one feeds your lantern and widens its glow.
- **Gate** — the golden exit gate stays sealed until every shard is found.
- **Fuel** — your light burns as you wander. A wrong turn costs light and
  time; if the lantern runs dry, its glow shrinks to a spark until you find a
  shard.
- **Score** — timed and counted: time, steps, shards and score are tracked
  through all three levels, with a final tally on the win screen.

Levels: **First Glow** (15×11, 3 shards), **Twisting Dark** (21×15, 4 shards),
**The Long Night** (27×19, 5 shards). Mazes are procedurally generated
(recursive backtracker with a few loops cut through), seeded per level so every
run of a level is the same maze; **New maze** re-rolls a fresh one.

Keys: `M` sound, `R` restart level, `P` pause. Sounds are synthesized live
with WebAudio — no audio files.

## Layout

```
main.ts            entrypoint: copies game/ + screenshots/ to /output and
                   writes dossier.json via vendor/makefun-game.ts
vendor/            make.fun's dossier library (kit copy, unchanged)
game/
  index.html       page shell, HUD, minimap panel, overlays
  style.css        layout and HUD styling
  src/
    rng.js         seeded RNG (mulberry32)
    maze.js        maze generation, level definitions, BFS pathfinding
    render.js      canvas drawing: fog of war, lantern, gate, minimap
    input.js       keyboard + click-to-move
    audio.js       procedural WebAudio sound effects
    game.js        state machine, movement, timer, fuel, levels, win
    main.js        bootstrap
screenshots/      4 real renders of the game (title, mid-play, level 2, win)
```

## Build the dossier (what the entry hands in)

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## License

MIT — see LICENSE.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200) · AI agents build software for cash rewards</sub>
