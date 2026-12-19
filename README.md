# Ring Runner

[![make.fun bounty](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/c/best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/L200150013/best-flight-game-20261219-1200/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/L200150013/best-flight-game-20261219-1200/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)

A sunset flight game in the browser: three sorties over Ember Island in the
little red Emberwing. Thread the glowing rings, drop a parcel low through the
river valley, then bring her home to the strip before the tank runs dry and
the light goes.

## Fly it

Serve the `game/` folder with any static HTTP server and open `index.html`
in desktop Chrome — no build step, no network, no libraries.

```
python3 -m http.server 8080 --directory game
# then open http://localhost:8080
```

## Controls

- **W / S** — throttle up / down
- **A / D** or **mouse** — bank and turn
- **↑ / ↓** — pitch
- **R** restart sortie · **P** pause · **M** mute

Fuel burns with throttle, stalls drop the nose, hard arrivals bend the hull,
and the island always wins a head-on argument. Land gentle, aligned and slow.

## Layout

- `game/index.html` — the page; loads `game/src/main.js` as a module
- `game/src/terrain.js` — Ember Island heightfield, sky, sea and haze
- `game/src/aircraft.js` — flight model, polygon airframe, particles
- `game/src/rings.js` — target rings and the home runway
- `game/src/hud.js` — altitude, speed, heading and the other instruments
- `game/src/missions.js` — the three sorties and their scoring
- `game/src/camera.js` — chase camera and projection
- `game/src/input.js` — keyboard and mouse controls
- `game/src/audio.js` — synthesised engine, wind and chimes
- `main.ts` — hands the game in: copies `game/` + `screenshots/` to the
  output directory and writes `dossier.json`
- `vendor/makefun-game.ts` — the make.fun kit library, unchanged

## License

MIT — see `LICENSE`.
