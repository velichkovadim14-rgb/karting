# Kart Frenzy 3D

A 3D arcade kart racer that runs in the browser. It's built with [three.js](https://threejs.org/), and every model, track, texture and sound is generated in code, so there are no asset files to download.

## Features

- **16 tracks** in 4 Grand Prix cups, each with its own theme: meadow, desert, beach, autumn valley, pine forest, neon city, red rock canyon, snowy mountain, candy land, jungle ruins, a figure-eight harbor with a bridge crossing, a volcano, a storm, crystal caverns, the moon, and a rainbow road through space.
- **24 karts** in 10 body styles: classic, formula, dune buggy, monster truck, hover sled, retro roadster, rocket, muscle car, bubble car and shark fin. Each kart has its own speed, acceleration, handling and weight stats.
- **Game modes:** Grand Prix (4 races with points and trophies), Quick Race, and Time Trial (best times are saved).
- **Drift mini-turbos:** blue, orange and purple sparks give bigger boosts. There's also a rocket start, boost pads, and slipstream-style racing against AI opponents.
- **Items:** Nitro, Triple Nitro, Oil Slick, Homing Rocket, Bomb, Shield and Lightning.
- AI rivals that take racing lines, drift, dodge hazards and use items, on 3 difficulty levels.
- Weather and atmosphere: rain with lightning, snowfall, volcanic embers, starfields and planets.
- Procedural music and sound effects, a minimap, live standings and a speedometer.
- Works with **keyboard**, **gamepad** and **touch** (on-screen buttons appear on phones and tablets).

## Running it

The game uses ES modules, so it has to be served over HTTP. Opening `index.html` directly from disk won't work. From the project folder, run:

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000>. Any static file server works, for example `npx serve`. GitHub Pages works too.

## Controls

| Action | Keyboard | Gamepad |
| --- | --- | --- |
| Accelerate | W / ↑ | A / RT |
| Brake / reverse | S / ↓ | B / LT |
| Steer | A D / ← → | Left stick / D-pad |
| Hop & drift | Space / Shift | LB / RB |
| Use item | E / X / Ctrl | X / Y |
| Look behind | C | Back |
| Pause | Esc / P | Start |

**Tips:**
- Hold drift through a corner and let go once the sparks change colour to get a boost.
- For a rocket start, press accelerate just as the "1" appears in the countdown.

## Project layout

```
index.html, style.css      page shell, HUD and menu styling
lib/                       three.js (vendored, MIT)
src/main.js                app flow, menus, Grand Prix, settings, saving
src/race.js                race simulation: kart physics, AI, items, camera
src/track.js               turns a track layout into 3D road, walls, scenery and sky
src/trackPath.js           spline sampling and track validation maths
src/props.js               procedural scenery (trees, buildings, crystals, ...)
src/kartModel.js           procedural kart models for all 10 body styles
src/data/                  kart roster, track layouts, visual themes
src/fx.js, audio.js, hud.js, input.js, garage.js
tools/validate.mjs         checks every track for overlaps and too-tight turns
```

To add a track, append an entry to `src/data/tracks.js`, either a polar shape or a list of points. Then run `node tools/validate.mjs` to check it. The validator needs a local `node_modules/three` that points at `lib/`.
