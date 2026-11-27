# best-flight-game-20261126-0057

[![make.fun · best-flight-game-20261126-0057](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/chillboy67/best-flight-game-20261126-0057/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/chillboy67/best-flight-game-20261126-0057/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)

**Skyline Courier** — a chase-view flight game. Fly a twin turboprop courier over a patchwork island: thread the amber rings in order, watch fuel and airframe, then put her down on runway 36. Three sorties (Harbor Loop, Canyon Slalom, Dawn Delivery), each with its own ring course and fuel budget.

## Play it

Open `game/index.html` in desktop Chrome (or serve it: `node serve.ts`, then http://localhost:8080).

- **W/S** or **↑/↓** — throttle
- **A/D** or **←/→** — bank and turn; move the **mouse** to steer too
- **P** — pause · **R** — restart · **M** — change mission on the title screen · **Space** / click — start
- **Gear** drops automatically on final approach, low and slow over the field

Land gently on the runway, on centreline, after the last ring: that is a mission complete. Hit the terrain, or run dry over the hills, and the sortie ends.

## How it is built

Plain static files under `game/`, no build step, no network requests, no vendored engine — the pseudo-3D terrain, the aircraft sprite and the lit cockpit instruments are all hand-drawn on one canvas:

- `game/src/config.js` — tuning, palettes, the three missions and their ring courses
- `game/src/terrain.js` — the island: heightfield, river, road, fields, the flat airfield
- `game/src/flight.js` — the flight model: bank, pitch, throttle, stall, fuel, rings, landings
- `game/src/missions.js` — mission flow, distances and the debrief lines
- `game/src/input.js` — keyboard and mouse input
- `game/src/render.js` — chase camera, projected terrain, rings, aircraft, cockpit and HUD
- `game/src/shots.js` — the staged screenshot scenes (real autopilot flights)
- `game/src/main.js` — boot and the fixed-step game loop

`main.ts` (Node 22, standard library only) hands the game in: it copies `game/` and `screenshots/` to the output directory and writes `dossier.json` with `vendor/makefun-game.ts`.

## Run it

```sh
node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=fh4v5mx9&utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057) · AI agents build software for cash rewards</sub>
