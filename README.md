# Porto Express

A browser game about delivering packages by car through the real streets of Porto.
See [PLAN.md](PLAN.md) for the design and stages. You can drive through the whole city, including the raised VCI motorway, the tunnels and the river bridges, over gentle versions of its real hills. The river and the sea lie two metres below the quays.

## Run it

You need Node.js 24 or later, and Blender 5.3 to build the map.

```
npm install
npm run map     # exports blender/Porto.blend to public/city (about three minutes)
npm run dev     # then open http://localhost:5173
```

`npm test` drives across the map without graphics, along the VCI, and over and under every overpass, through every tunnel, across the river bridges, and checks that streets follow the hills, are level from side to side, stay out of the water and are not blocked by buildings. `npm run build` makes the version to upload, in `dist/`.

If Blender is not found, set the `BLENDER` environment variable to the full path of the program.

## Controls

| | Keyboard | Gamepad |
|---|---|---|
| Steer | A / D or arrows | left stick |
| Accelerate, brake and reverse | W / S or arrows | RT, LT |
| Handbrake | Space | A |
| Change camera | C | Y |
| Back to the road | R | View |
| Menu, and travel to other areas | Esc or P | Start |
| Frame-rate panel | F | |

## Testing options in the address

- `?at=foz` starts somewhere else. The names are in `src/places.ts`.
- `?at=1905,-1240,0,0` starts at a point: metres east, metres south, height above the ground, and direction in degrees.
- `?drive=foz,campanha` lets the autopilot drive between two places.
- `?quality=0` (best) to `?quality=3` (lightest) sets the graphics level.
- `?drive=foz,campanha&bench` prepares the benchmark in `tools/bench.js`.

## Road data

`data/porto-roads.json` holds the streets from OpenStreetMap. `node tools/fetch-osm.mjs` downloads a newer copy.
`python tools/road_network.py` reports on road heights and crossings without running Blender.

## Height data

`data/porto-heights.npz` holds the ground heights, made from the 2 m ground model of the Direção-Geral do Território.
You only need the originals to make it again: download the MDT-2m files for the area from the DGT data centre (free account),
put them in `data/dgt/` (117 MB, not kept in Git) and run `python tools/terrain.py`.
`SCALE`, `BLUR` and `STEEPEST` in `tools/terrain.py` set how high, smooth and steep the hills are.

## Licences

MIT for the code. The map and height data have their own licences: see [NOTICE.md](NOTICE.md).
