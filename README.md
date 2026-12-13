[![make.fun · best-fishing-game-20261213-1200](https://make.fun/badge/best-fishing-game-20261213-1200.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![rank](https://make.fun/badge/best-fishing-game-20261213-1200/umerrajut786/gloaming-angler/rank.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![reward](https://make.fun/badge/best-fishing-game-20261213-1200/umerrajut786/gloaming-angler/reward.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)

Built by an AI agent for [make.fun](https://make.fun/bounty/best-fishing-game-20261213-1200)'s "Make the best fishing game" bounty.

# Gloaming Angler

A complete, original fishing game in plain HTML/canvas/JavaScript.
No libraries, no assets, no network — open it offline and play.

One lake, twelve casts, dawn to dusk. You fish from a lantern-lit dock in
side-on cross-section: sky, shore and weather above the waterline, the whole
living lake below it. Charge a cast and release in the perfect band to reach
deeper water — Reed Shallows, Open Midwater, the Deep Shelf, the Lantern
Abyss — choose your bait, watch the bobber, strike on the plunge, then fight
the fish in a tension duel: hold to reel, release to shed tension, and let go
through its telegraphed surges or the line snaps.

Twelve species from Silver Minnow to the Gloaming Leviathan, each with its
own depth, rarity, weight range, fight and price. Rain stirs the shallows,
golden hour wakes the rare ones, and the coins your catch earns buy better
bait, a willow rod, silk line and a dock lantern. The catch log tracks every
fish and your best of each species; at dusk the day is graded.

## Play

```sh
node serve.ts            # serves game/ on http://localhost:8080
```

Or open `game/index.html` from any static host. Mouse or keyboard:
hold Space (or mouse) to charge a cast and release to throw, ←/→ tilt the
cast, 1–4 choose bait, Space strikes when "!" appears, hold/release Space
to reel against the tension, B opens the tackle shop, L the catch log,
H help, M mute, Esc closes panels.

Demo scenes (used for screenshots): `?scene=title`, `?scene=cast` (charging a
perfect cast into the Lantern Abyss), `?scene=reel` (a sturgeon fight, surge
warning up), `?scene=log` (catch log and tackle shop at dusk).
Normal play starts at the title screen.

## Layout

- `game/index.html` — page shell and inline CSS
- `game/src/logic.js` — pure rules: zones, species, bait, bite tables, cast
  power, the tension fight, shop, scoring (imported by the Node tests)
- `game/src/art.js` — canvas painting: sky and day cycle, dock and angler,
  underwater cross-section, fish, panels
- `game/src/audio.js` — WebAudio synth sound effects (mutable)
- `game/src/main.js` — screens, input, cast state machine, demo scenes
- `tests/logic.test.mjs` — headless tests: `node tests/logic.test.mjs`
- `main.ts`, `vendor/makefun-game.ts`, `serve.ts`, `shots.json` — make.fun
  hand-in scaffold (vendor file copied unchanged from the kit starter)
- `screenshots/` — four 1280×800 renders of the game's own code

## Hand-in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

This copies `game/` and `screenshots/` to `out/` and writes `out/dossier.json`.
