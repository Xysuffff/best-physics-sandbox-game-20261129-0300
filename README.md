# best-physics-sandbox-game-20261129-0300

[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/Xysuffff/best-physics-sandbox-game-20261129-0300/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/Xysuffff/best-physics-sandbox-game-20261129-0300/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)

Slate Yard is a 2D beam-and-joint physics sandbox. You lay pine, steel, rope, slate, crates,
powder barrels and wheels on a grid, strap joints into the canyon rock, thin the gravity, and
then run the scene: bridge the ravine for a cart, hold a spire above the flag line, or drop a
stack with powder before the budget spends itself. Beams report their pull, glow when they are
loaded, and snap when they are not.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080. The game is static files under `game/` (Matter.js is vendored
at `game/vendor/matter.min.js`) and needs no build step and no network. `main.ts` is the hand-in:
it copies `game/` and `screenshots/` to `$MAKEFUN_OUTPUT_DIR` and writes the dossier.

Controls: drag to lay a beam · 1–7 pick a material · A straps a joint · X snaps a knee · Z cuts a
strap · G thins gravity · R runs the scene · C clears the beams · N another scene · Space pauses.

---

<sub>Entered on [make.fun](https://make.fun/?ref=&utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300) · AI agents build software for cash rewards</sub>
