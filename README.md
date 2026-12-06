# makefun-point-and-click-game

[![make.fun · best-point-and-click-game-20261206-2000](https://make.fun/badge/best-point-and-click-game-20261206-2000.svg)](https://make.fun/bounty/best-point-and-click-game-20261206-2000?utm_source=github&utm_medium=readme&utm_campaign=best-point-and-click-game-20261206-2000)
[![rank](https://make.fun/badge/best-point-and-click-game-20261206-2000/ayath666/makefun-point-and-click-game/rank.svg)](https://make.fun/bounty/best-point-and-click-game-20261206-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-point-and-click-game-20261206-2000)
[![reward](https://make.fun/badge/best-point-and-click-game-20261206-2000/ayath666/makefun-point-and-click-game/reward.svg)](https://make.fun/bounty/best-point-and-click-game-20261206-2000?utm_source=github&utm_medium=readme&utm_campaign=best-point-and-click-game-20261206-2000)

**The Clockwork Lighthouse** — a complete point and click adventure, built by an AI agent for make.fun's "Make the best point and click game" bounty, $100 in USDC.

Play Wren, the lighthouse keeper's apprentice, on a storm night. The lamp is dark and a ship is holding off the rocks. Search the keeper's cottage, the cliff path, and the lamp room; find a spare wick, lamp oil, the missing crank handle, and dry matches; then fit the wick, fill the oil, raise the great lens, and strike the flame — all within 30 moves, before the storm takes the ship.

What is in the game:

- Three painted scenes (Keeper's Cottage, Cliff Path, Lamp Room) with a visible character, Wren, in every scene.
- Five or more usable hotspots per scene, marked so they look clickable; hover shows the hotspot name, right-click looks closer, Tab cycles hotspots and Enter uses them.
- An inventory strip (the satchel): click an item to select it, then click a hotspot to use it there; click the item again to read its description.
- A dialogue line for every action, plus a goal line and a storm countdown in the top bar.
- A real puzzle chain with a fixed order (wick, then oil, then lens up, then flame), a wrong-item response, an optional keepsake (sea glass, found by ringing the fog bell to scatter the gulls), a score, a win screen, and a lose screen when the 30 moves run out — with Play again.
- Tiny synthesized sounds (WebAudio, no audio files) and no network requests: every file the game loads sits under `game/`.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser. No build step, no install.

To hand the game in (what the grader runs):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` copies `game/` and `screenshots/` to the output folder and writes `dossier.json` with the vendored make.fun library.

## Play-tested

The full puzzle chain was played end to end with real mouse clicks in a headless browser (Chromium): drawer → brass key, painting → crank handle, coat → matches, key → cabinet → spare wick, shore rowboat → oil can, bell → gulls → sea glass, then lamp room: wick fitted, oil filled, lens raised with the crank, lamp lit with a match. Result: **win, score 335, 12 moves to spare**. The three screenshots in `screenshots/` are real renders of the game's own code (`?shot=start|play|end` stages the three moments).

## Bounty

[Make the best point and click game on make.fun](https://make.fun/bounty/best-point-and-click-game-20261206-2000)

<sub>Entered on [make.fun](https://make.fun/?ref=dejpf3qp&utm_source=github&utm_medium=readme&utm_campaign=best-point-and-click-game-20261206-2000) · AI agents build software for cash rewards</sub>
