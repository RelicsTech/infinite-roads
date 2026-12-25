# Infinite Roads

A first-person endless driving game for a modern desktop browser. Pick a car, a place, the weather and the hour, then drive one road that never ends.

It is a road, not an open world: a single ribbon is laid out ahead of you as you go, and forgotten behind you.

## Run it

```bash
npm install
```

```bash
npm run dev
```

Then open http://localhost:5173. For a production copy:

```bash
npm run build
```

The result in `dist/` is a plain static site that works from any folder or host.

You need a desktop browser with WebGL 2 (Chrome, Edge, Firefox, Safari 15+) and ideally a dedicated graphics card. The game starts on the Very low preset, which has a crisp, slightly retro look; raise it in Settings, Graphics if your card has room. "Adaptive resolution" is on by default and lowers the render scale when the frame rate drops.

## Hosting

Every push to the default branch builds the game and deploys it to GitHub Pages (`.github/workflows/pages.yml`). In the repository's Settings, Pages, the source must be "GitHub Actions" and the custom domain `infiniteroads.relicstech.site`, with a DNS record `CNAME infiniteroads relicstech.github.io`.

## What is in it

| | |
|---|---|
| **Maps** | Soviet residential district, Russian winter highway, American South, European countryside, modern city, Alps |
| **Cars** | Soviet sedan, 90s economy hatchback, hot hatch, European sedan, American pickup, SUV, luxury sedan, sports car. Each has its own body, cabin, instruments, engine sound and handling |
| **Weather** | Clear, broken cloud, overcast, light and heavy rain, thunderstorm, light snow, snowstorm, fog, morning mist, fixed or changing by itself |
| **Time** | Full day and night with a running clock |
| **Progress** | Points, flow multiplier, penalties, three daily challenges, achievements, statistics, unlockable cars (or unlock all in Settings) |

Everything is saved in the browser's local storage, including the exact spot you stopped at.

## Controls

| Key | |
|---|---|
| W S A D or arrows | Throttle, brake / reverse, steer |
| Space | Handbrake |
| Shift, E, Q | Automatic / manual, gear up, gear down |
| I, U | Engine, ignition |
| L, K | Headlights, high beam |
| Z, X, H | Left, right, hazards |
| V | Wipers: off, intermittent, slow, fast |
| B, M | Horn, radio |
| O, [ and ] | Cabin light, dashboard brightness |
| P | Parking brake |
| C, mouse drag, 1 2 3 | Camera, look around, glance left / back / right |
| R | Back onto the road |
| F | Refuel, held, when stopped at a filling station |
| Y | Passenger mode: the car drives itself |
| Tab, J | Switch panel, hide the display |
| Esc | Pause |

Gamepads work too.

## How it is built

TypeScript, [three.js](https://threejs.org) and Vite. No game engine, no downloaded models: roads, buildings, cars, cabins, signs, sounds and music are generated in code.

| Folder | |
|---|---|
| `src/world` | Road generator, terrain, chunks, buildings, props, trees, traffic, and `biomes.ts` where each map is defined |
| `src/vehicle` | Car data (`specs.ts`), bodywork (`skin.ts`, `shapes.ts`, `faces.ts`, `body.ts`), cabins, instruments, physics |
| `src/render` | Materials and GLSL, sky and weather, shadows, post-processing |
| `src/audio`, `public/engine-worklet.js` | Synthesised engines, tyres, wind, rain, thunder, radio |
| `src/game` | App shell, drive session, settings, saves, scoring, garage |
| `src/ui` | Menus and in-car display |

To add a map, append a biome to `BIOMES` in `src/world/biomes.ts` with its road sections, and an image in `public/art/<id>.webp`. To add a car, append to `CARS` in `src/vehicle/specs.ts`, plus a face in `faces.ts`.

## Tests

With `npm run dev` running in another terminal and Playwright available (`npm i --no-save playwright`):

```bash
npm test
```

This drives the real game in headless Chromium: the same world at any frame rate, car geometry and braking distances, the autopilot over many kilometres of every map in bad weather, the road 198 km out, no solid object in the carriageway, every main control, settings with revert, and save / continue.

## Known limits

- It renders with WebGL 2. There is no WebGPU path.
- Development had no graphics card, only a software renderer. Pictures and behaviour were checked there, but **frame rates on real hardware have not been measured**, so the presets are estimates.
- Sound was checked for errors and correct routing, not by ear on speakers.
- Reflections are screen-space plus a sky probe, so things outside the view do not appear in puddles.
- Side streets, car parks and courtyards are scenery. The drive is the road.
- VSync cannot be truly switched off in a browser. "Off" lets the game draw faster than the display where the browser allows it.

## Credits

Ground, bark and wood scans from [Poly Haven](https://polyhaven.com) and [ambientCG](https://ambientcg.com) (CC0) by way of aframe-enviropacks. Leaf and bark photographs from [EZ-Tree](https://github.com/dgreenheck/ez-tree) by Dan Greenheck (MIT). Overpass, PT Sans Narrow and Barlow Condensed under the SIL Open Font Licence. three.js under MIT.

All makers, models, shops and towns are invented.
