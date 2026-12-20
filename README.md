# Lantern Drift

[![make.fun](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/fulede9394/makefun-lantern-flight/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/fulede9394/makefun-lantern-flight/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)

A dusk harbor flight game for the browser. You pilot a lantern-strung seaplane
over a festival town at sunset: thread eight golden rings around the harbor,
gather sky lanterns for score and fuel, then land northbound on the buoy lane
before the dusk runs out.

## Play

Serve the `game/` folder with any static file server and open `index.html`
in desktop Chrome. No network, no build step, no dependencies — plain
JavaScript and canvas, with synthesized WebAudio engine and chimes.

- **Arrows / A, D** — bank and pitch (or drag the mouse to steer)
- **W / S** — throttle up and down (1 = idle, 2 = full power)
- **P** pause · **R** restart sortie · **M** mute

Mind the stall when you climb on low power, the rooftops over the town, and
your fuel gauge: lanterns give a sip back, rings buy six seconds of dusk.
A gentle splash outside the lane bounces you back into the air at the cost
of hull; a hard arrival ends the sortie.

## Layout

- `game/index.html` — page shell
- `game/src/main.js` — sortie logic, missions, autopilot backdrop
- `game/src/world.js` — seeded harbor: terrain, town, boats, rings, lanterns
- `game/src/plane.js` — flight model: throttle, bank, pitch, stall, fuel
- `game/src/render.js` — chase-camera dusk renderer
- `game/src/hud.js` — compass, altitude/speed tapes, gauges, panels
- `game/src/input.js`, `game/src/audio.js` — controls and synthesized sound
- `main.ts` — hand-in program: copies `game/` and `screenshots/` to the
  output directory and writes `dossier.json` via `vendor/makefun-game.ts`
- `screenshots/` — real renders of the game in Chrome

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```
