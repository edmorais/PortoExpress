# Porto Delivery Ace

A browser game about delivering packages by car through the real streets of Porto.
See [PLAN.md](PLAN.md) for the design and stages. In a shift of 8 minutes you choose one of two cars, collect packages, up to three at once, and deliver them to real streets before time runs out. You choose its colour in the garage. There your savings also buy an estate and two vans, and upgrades such as a GPS, a better engine or a roof rack. Each car has its own upgrades, and only the padded boxes work in all of them. From the second day on, some packages have a rule of their own, such as a francesinha that cools down or a rooster that wakes up when you stop. Your boss asks for something every day, and sixteen regular customers tell you their stories, one delivery at a time. Good deliveries also make you a name in each of eleven quarters: people wave, tips grow, and shops send their packages with you. Every day starts in another part of the city. In eight timed runs you drive across the city against the clock, for three medals, with your best try beside you as a ghost. And 24 painted tiles hang in alleys and at viewpoints, with a clue for each: they are for when you just drive around, and bring new paints for the cars. All of this is kept in the browser. You can also just drive through the whole city, including the raised VCI motorway, the tunnels and the river bridges, over gentle versions of its real hills, among traffic and parked cars. The river and the sea lie two metres below the quays.

## Run it

You need Node.js 24 or later, and Blender 5.3 to build the map.

```
npm install
npm run map     # exports blender/Porto.blend to public/city (about 25 minutes)
npm run dev     # then open http://localhost:5173
npm run itch    # packs the game for itch.io, in release/ (see release/itch-page.md)
```

`npm test` checks the rules of the game, works whole shifts, and drives across the map without graphics, along the VCI, and over and under every overpass, through every tunnel, across the river bridges, and checks that streets follow the hills, are level from side to side, stay out of the water and are not blocked by buildings, that roads and tunnels have no holes, that doors stand on the ground and addresses have one, that everything that looks like a wall stops the car, that motorways are even and have a barrier in the middle, that traffic flows, keeps to its lanes and stops for the player, that lamp posts block no street, and give way only to a fast car, that café tables and carts leave room to pass and their guests get away from the car, that some drivers make room for the horn, that no bus hides your car from the camera, that tunnels have paint, lamps and lines everywhere, that people keep to the pavements and are never hit, that every sound is clean and belongs where it is heard, that the player's cars and vans have no holes and are as big as the physics believe, that no car can fall off a quay or a raised road, that pavements are even and streets do not zigzag, and that no car can get past the edge of the map. `npm run build` makes the version to upload, in `dist/`.

If Blender is not found, set the `BLENDER` environment variable to the full path of the program.

## Controls

| | Keyboard | Gamepad |
|---|---|---|
| Steer | A / D or arrows | left stick |
| Accelerate, brake and reverse | W / S or arrows | RT, LT |
| Handbrake | Space | A |
| Horn | H | press the left stick |
| City map | M | X |
| Another package | E, or 1 to 6 | LB |
| Change camera: behind the car, further back, from above, bonnet | C | Y |
| Back to the road | R | View |
| Menu, and travel to other areas | Esc or P | Start |
| Frame-rate panel | F | |

## Testing options in the address

- `?at=foz` starts somewhere else. The names are in `src/places.ts`.
- `?at=1905,-1240,0,0` starts at a point: metres east, metres south, height above the ground, and direction in degrees.
- `?drive=foz,campanha` lets the autopilot drive between two places.
- `?lang=pt` or `?lang=en` sets the language.
- `?seed=3` always gives the same packages, and `?auto` lets the computer drive the shift.
- `?day=3` tries out the third day of work, or any other. `?savings=500` gives you money for the garage, and `?upgrades=all`, `none` or a list such as `gps,tyres1` puts upgrades (`boxes`, `gps`, `tyres`, `engine`, `rack`) into the car that you drive. `?car=city`, `hatch`, `estate`, `van` or `bigVan` drives another car or van, and `?colour=blue` paints it (the names are in `src/car/colours.ts`). `?regulars=4` starts with four parts of every customer's story told, and `?regulars=graca2,bia5` only some (the names are in `src/game/regulars.ts`). `?today=rain`, `fog`, `works` (roadworks) or `fair` makes every day like that, and free driving too. `?tiles=all`, a number, or a list such as `cat,boat` starts with some of the lost tiles found, and `?tiles=0` with none (the names are in `src/game/tiles.ts`). `?fame=5` starts with five good words in every quarter, and `?fame=bonfim9,foz2` only in some (the names are in `src/game/quarters.ts`). Nothing is saved with any of these.
- `?start=foz` starts every shift in Foz. The other places are `office`, `campanha`, `boavista`, `gaia`, `antas` and `matosinhos`.
- `?time=morning`, `noon`, `dusk`, `night` or an hour such as `18:30` stops the clock at that time. Without it, a shift goes from 8:00 to 21:00. While you just drive around, T hurries to the next time of day.
- `?traffic=0` drives without other cars, and `?traffic=100`, the most there can be, puts more of them around the player. `?auto` and `?drive` have none unless you ask.
- `?people=0` empties the pavements, and `?people=130` is the most there can be. `?auto` and `?drive` have none unless you ask.
- `?quiet` starts without sound and music.
- `?quality=0` (best) to `?quality=3` (lightest) sets the graphics level.
- `?drive=foz,campanha&bench` prepares the benchmark in `tools/bench.js`.

## Changing the game

- `src/text/en.ts` and `src/text/pt.ts` hold the words on the buttons and the display. `src/text/talk.en.ts` and `src/text/talk.pt.ts` hold everything that the boss and the customers say.
- `DEPOTS` in `src/places.ts` lists where shifts start, one after the other. `src/game/regulars.ts` sets where the regular customers live and what they order, `src/ui/faces.ts` draws them, and `src/game/boss.ts` sets what the boss asks for.
- `QUARTERS` in `src/game/quarters.ts` lists the parts of the city where you can make a name, and `NAME` how many good words each star needs, how well a package has to arrive, how many stars a day can bring and what they are worth. `src/game/shops.ts` sets where their shops are and what they send. The names of the shops are in the files with the words.
- `DARING` in `src/game/daring.ts` sets which close passes, slides and jumps earn a tip, and `worthOf` how much.
- `ROUND` in `src/game/days.ts` sets which days have rain, fog or roadworks. `WET` and `FOG` in `src/city/weather.ts` set how slippery the rain is and how high the fog reaches, and `WORKS` in `src/city/roadworks.ts` how many streets close and how long the way around may take.
- `RULE` in `src/game/special.ts` sets how strict the eight special packages are, `specialMost` in `src/game/shift.ts` how many come in a day, and `src/car/cargo.ts` draws them on the roof.
- `COURSES` in `src/game/runs.ts` lists the timed runs: where they lead, at what hour, and the times for the medals.
- `TILES` in `src/game/tiles.ts` lists where the lost tiles hang, and `HUNT` how close you have to come and what they pay. `src/ui/tilePictures.ts` draws them, and `SPECIAL` in `src/car/colours.ts` sets which paint each part of the city brings, and the one for a name in all quarters.
- `RULES` in `src/game/shift.ts` sets the times, distances, pay, damage and how many packages there are at once, `src/game/upgrades.ts` sets what upgrades cost and do, `src/game/progress.ts` keeps what is saved between visits, and `src/game/items.ts` lists the packages.
- `src/car/vehicles.ts` sets how each car and van drives, what it carries and what it costs, `src/car/shapes.ts` what it looks like, and `src/ui/pictures.ts` draws it for the menus. `src/car/colours.ts` lists the colours. `src/car/wake.ts` draws its wet tracks, spray and dust.
- `index.html` and `src/style.css` hold the menus, `src/ui/titleView.ts` the view behind the title, `src/ui/lettering.ts` the name of the game in big letters (`tools/title-city.js` draws the city inside them), `src/ui/fonts/` the fonts, and `src/ui/garage.ts` the garage. The choices in the settings come from `src/quality.ts` and `src/sound/speaker.ts`.
- `src/places.ts` lists the landmarks and where shifts start.

## Road data

`data/porto-roads.json` holds the streets from OpenStreetMap. `node tools/fetch-osm.mjs` downloads a newer copy.
`data/porto-green.json` holds the trees, parks, walls and fences, also from OpenStreetMap. `node tools/fetch-green.mjs` downloads a newer copy.
`data/porto-trees.json` holds every tree on public land in Porto, with its species and age, from the open data of the City of Porto. `node tools/fetch-trees.mjs` downloads a newer copy.
`data/porto-buildings.json` holds buildings that the Blender map lacks, also from OpenStreetMap. `node tools/fetch-buildings.mjs` downloads a newer copy, and adds buildings whose numbers you give it, such as `way/123`.
`data/porto-small.json` lists the buildings that OpenStreetMap knows to be small: bus shelters, kiosks, sheds and roofs on posts. `node tools/fetch-small.mjs` downloads a newer copy. `tools/small_buildings.py` turns those that stand alone into plain low blocks.
`data/porto-rails.json` holds the tracks and stops of the metro and the old trams, and `data/porto-buses.json` the bus stops and the streets with bus lines, also from OpenStreetMap. `node tools/fetch-rails.mjs` downloads newer copies of both.
`tools/tram_tracks.py` lays the tracks, with platforms, masts, wires, cuttings and a bridge, and `tools/bus_stops.py` puts up the bus stops. They write `tracks.json` and `buses.json` for the game. All tracks are open to the player's car, except those on the upper deck of Luís I.
`data/porto-signs.json` holds stop and give-way signs, pedestrian crossings and speed limits, also from OpenStreetMap. `node tools/fetch-signs.mjs` downloads a newer copy. `tools/crossings.ts` paints the stripes of the crossings on the finished map, and `tools/signs.ts` decides which traffic signs stand where. `APART` and `CROWD` in it say how many are too many. `src/city/signs.ts` draws them, and `src/city/signPosts.ts` makes their posts solid.
`data/porto-cafes.json` holds cafés, restaurants, bars, kiosks and terraces, also from OpenStreetMap. `node tools/fetch-cafes.mjs` downloads a newer copy. `tools/cafes.ts` takes 10 seconds and puts out the tables and the carts (`cafes.json` for the game). `LIKELY` in it says how many cafés have tables outside if nobody knows, and `APART` how far carts are from each other. `src/city/furniture.ts` draws them, and `src/people/people.ts` brings the guests.
`data/porto-parishes.json` holds the borders of the parishes, also from OpenStreetMap. `node tools/fetch-parishes.mjs` downloads a newer copy. `tools/quarters.ts` takes a second and joins them into the quarters of the game (`quarters.json`). Run it again after a change to `QUARTERS`.
`tools/busy.ts` runs after the tables and takes a second. It works out from the data in `data/` how busy every part of the city is, for `src/people/bustle.ts`, which also holds the hours.

`tools/tunnels.ts` runs before it and takes 5 seconds. It paints the insides of tunnels, hangs up their lamps, and draws the lines on their roads. `CHOSEN` in it says which design a tunnel gets, and `src/city/tunnelPaint.ts` holds the designs and colours.
`tools/mended_buildings.py` lists single buildings that are wrong in the Blender map, and what to do with them.
`tools/streets.py` exports the street names and makes up the addresses.
`tools/facades.py` decides where every building gets its doors, windows, shops, balconies and roof. The game paints them in `src/city/facades.ts`.
`tools/lodges.py` gives old Gaia its low white wine lodges with rows of tiled roofs, because the Blender map has those buildings far too high. `GAIA` and `AFURADA` in `tools/old_town.py` say how far the old houses there reach.
`tools/old_town.py` gives Ribeira and the streets around Aliados their look of around 1900: stone fronts, glazed tiles, iron balconies, and roofs with dormers and domes. Around them, fewer and fewer buildings have it.
`tools/landmarks_centre.py`, `tools/landmarks_baixa.py` (downtown), `tools/landmarks_ribeira.py` (Praça do Infante and the customs house), `tools/landmarks_west.py`, `tools/landmarks_east.py`, `tools/landmarks_north.py` (Trindade station, the barracks, the public library, Miradouro and the engineering campus), `tools/landmarks_gaia.py`, `tools/landmarks_matosinhos.py`, `tools/landmarks_town.py` (downtown, the second round, and the Palácio Atlântico), `tools/landmarks_slope.py` (the old wall and the funicular) and `tools/landmarks_further.py` (from the hospital to the Harmonia mill) hold the detailed landmarks (`tools/landmarks.py` puts them in the map), made with the small modelling kit in `tools/model_kit.py`, `tools/river_bridges.py` the bridges over the Douro for cars, and `tools/rail_bridges.py` the two for trains (both use `tools/bridge_kit.py`). `npm run map` puts them in the city, and `src/city/materials.ts` lights them at night.
`src/city/funicular.ts` moves the cabin of the funicular. Its line comes from `track` in `tools/landmarks_slope.py`.
`src/camera.ts` holds the four camera views. `FAR` and `HIGH` set how far away the two higher ones are.
`src/city/day.ts` holds the course of a day: the sun, the colours, the lamps, and how busy the city is at each hour. `src/city/light.ts` turns it into the cartoon light, and `src/ink.ts` draws the ink lines. `src/city/weather.ts` changes that light for rain and fog, `src/city/rain.ts` draws the drops, and `src/city/worksKit.ts` holds the shapes of the roadworks.
`data/map-limit.json` is the line where the player has to stop, and the places where motorways turn back. `tools/limits.py` builds the barriers, fences and walls along it, so you can move the line and run `npm run map` again. `closed` lists streets that cars cannot use, such as the upper deck of Luís I.
`tools/car_park.py` holds the Silo Auto, the round car park that cars can drive up to the roof: its floors, ramps, parked cars and the roads for the GPS. `python tools/car_park.py file.json` tries it without building the map.
`tools/terraces.py` holds the level terrace of Serra do Pilar with the ramp that climbs to it. The ground of the map is too coarse for them.
`tools/ledges.py` smooths the places where a cliff beside a street reaches into it. `STEEP` says which slopes it mends, and `python tools/road_network.py` lists none, because it runs without the ground.
`src/traffic/` holds the other cars: `lanes.ts` works out where they may drive, `traffic.ts` how they drive and stop for people at crossings (`TURN` says for how long), and `parked.ts` where they park. `kinds.ts` lists the kinds of vehicles and how common they are, and `makes.ts` what they look like. `TIGHT` in `lanes.ts` sets how much less traffic there is in narrow streets. `TRAFFIC` in `traffic.ts` sets how many there are in light, normal and heavy traffic, which is the difficulty of the game, and `BUSES` how rare buses are. `trams.ts` drives the metro and the old trams along the tracks in `src/city/tracks.ts`.
`src/people/` holds the people on the pavements: `walks.ts` works out where they can walk along the streets, `zones.ts` holds the pedestrian streets, squares and park paths that `tools/walks.py` takes from the map, `gait.ts` how they move their legs, `looks.ts` what they wear, `people.ts` what they do and how they dodge (`OVER` says how many use a crossing they come past), and `figures.ts` draws them.
`src/birds/` holds the pigeons and seagulls: `flocks.ts` says where they sit, when they fly up and where they go, and `plumage.ts` draws them.
`src/sound/` makes all the sounds: `recipes.ts` says how each is made, `music.ts` holds the music of the title screen and the garage, `gearbox.ts` what the engine does, `surroundings.ts` what there is to hear at a place, and `sound.ts` mixes them. `LOUD` in `sound.ts` sets how loud each one is.
`tools/motorways.py` straightens the motorways and shapes their slip roads, and `tools/lane_lines.py` makes their lines, the barrier in the middle and the grass beside them.
`tools/street_lines.py` straightens the lines of all other streets and rounds their bends. `MOST` says how far a point may move.
`tools/street_room.py` then makes room for streets between the houses. It moves a street that runs too close to one side, moves buildings back that stick out into it, and gives it a width: wider for three or more lanes, narrower where the houses stand close together. `tools/street_widths.py` cuts the streets at their junctions, so that wide ones keep one width and one number of lanes from each junction to the next. `tools/street_marks.py` paints the lines between the lanes. Which streets have more lanes comes from the `lanes` tags in `data/porto-roads.json`.
`tools/pavements.py` paints a strip of sidewalk wherever a building stands right beside the road, and pavement up to houses that stand a little further back.
`tools/ground-patches.ts` runs right after Blender. It looks at the painted ground of every square from above, and paints over thin strips and scraps of pavement in the asphalt, and of asphalt outside it. `node tools/ground-patches.ts --check` changes nothing and says how much is left in every fifth square.
`tools/finish-map.ts` runs next: it closes open lots with walls (`tools/lots.ts`) and puts barriers and railings wherever a car could fall (`tools/drops.ts`). `tools/tile-parts.ts` adds them to the finished tiles.
`tools/planting.ts` comes after that. It plants the trees of the city's list where they stand, adds groups on lawns and bare land that nobody has counted, and gives every tree a shape that fits its place. `SPECIES` says which species looks like what.
`src/city/treeForms.ts` is the table of trees: how high and wide each kind is, its outline and its colour. `src/city/trees.ts` draws them, and `src/city/treesInTheWay.ts` leaves out the one that hides the car.
`python tools/road_network.py` reports on road heights and crossings without running Blender.

## Height data

`data/porto-heights.npz` holds the ground heights, made from the 2 m ground model of the Direção-Geral do Território.
You only need the originals to make it again: download the MDT-2m files for the area from the DGT data centre (free account),
put them in `data/dgt/` (117 MB, not kept in Git) and run `python tools/terrain.py`.
`SCALE`, `ROUND` and `STEEPEST` in `tools/terrain.py` set how high the hills are, and how smooth and steep the streets on them.

## Licences

MIT for the code. The map and height data have their own licences: see [NOTICE.md](NOTICE.md).
