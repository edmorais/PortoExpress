# Porto Express

A browser game about delivering packages by car through the real streets of Porto.
See [PLAN.md](PLAN.md) for the design and stages. You can drive through the whole city, including the raised VCI motorway.

## Run it

You need Node.js 24 or later, and Blender 5.3 to build the map.

```
npm install
npm run map     # exports blender/Porto.blend to public/city (about a minute)
npm run dev     # then open http://localhost:5173
```

`npm test` drives across the map without graphics, along the VCI, and over and under every overpass. `npm run build` makes the version to upload, in `dist/`.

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
- `?at=1905,-1240,0,0` starts at a point: metres east, metres south, height, and direction in degrees.
- `?drive=foz,campanha` lets the autopilot drive between two places.
- `?quality=0` (best) to `?quality=3` (lightest) sets the graphics level.
- `?drive=foz,campanha&bench` prepares the benchmark in `tools/bench.js`.

## Road data

`data/porto-roads.json` holds the streets from OpenStreetMap. `node tools/fetch-osm.mjs` downloads a newer copy.
`python tools/road_network.py` reports on road heights and crossings without running Blender.

## Licences

MIT for the code. The map data has its own licence: see [NOTICE.md](NOTICE.md).
