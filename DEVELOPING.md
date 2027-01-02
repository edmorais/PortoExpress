# Developing Porto Delivery Ace

How to build, test and change the game. [README.md](README.md) says what it is, and [PLAN.md](PLAN.md) how it was designed.

- [Build](#build)
- [Test](#test)
- [Options in the address](#options-in-the-address)
- [The rules and the words](#the-rules-and-the-words)
- [The game, in `src/`](#the-game-in-src)
- [The map data, in `data/`](#the-map-data-in-data)
- [The map tools, in `tools/`](#the-map-tools-in-tools)
- [Height data](#height-data)

## Build

| Command | What it does |
|---|---|
| `npm run map` | exports `blender/Porto.blend` to `public/city` (about 25 minutes) |
| `npm run dev` | starts the game at http://localhost:5173 |
| `npm test` | runs all the tests. They need the map |
| `npm run build` | makes the version to upload, in `dist/` |
| `npm run itch` | packs the game for itch.io, in `release/`. See [release/itch-page.md](release/itch-page.md) |

If Blender is not found, set the `BLENDER` environment variable to the full path of the program.

## Test

`npm test` plays and drives without graphics. It checks:

- **The rules:** it works whole shifts, and every sound is clean and belongs where it is heard.
- **Roads:** it drives along the VCI, over and under every overpass, through every tunnel and across the river bridges. Streets follow the hills, are level from side to side, do not zigzag, stay out of the water and are not blocked by buildings. Roads and tunnels have no holes. Motorways are even and have a barrier in the middle.
- **Walls and edges:** everything that looks like a wall stops the car. No car can fall off a quay or a raised road, or get past the edge of the map.
- **Buildings and pavements:** doors stand on the ground, addresses have one, and pavements are even.
- **Tunnels:** they have paint, lamps and lines everywhere.
- **Traffic:** it flows, keeps to its lanes and stops for the player. Some drivers make room for the horn, and no bus hides your car from the camera.
- **People:** they keep to the pavements and are never hit.
- **Things on the street:** lamp posts block no street, and give way only to a fast car. Café tables and carts leave room to pass, and their guests get away from the car.
- **The player's cars and vans:** they have no holes and are as big as the physics believe.

## Options in the address

Add these to the address, such as `http://localhost:5173/?at=foz&time=dusk`. Join several with `&`.

**Where you are**

| Option | What it does |
|---|---|
| `at=foz` | starts somewhere else. The names are in `src/places.ts` |
| `at=1905,-1240,0,0` | starts at a point: metres east, metres south, height above the ground, and direction in degrees |
| `start=foz` | starts every shift in Foz. The others are `office`, `campanha`, `boavista`, `gaia`, `antas` and `matosinhos` |
| `drive=foz,campanha` | lets the autopilot drive between two places |
| `drive=foz,campanha&bench` | prepares the benchmark in `tools/bench.js` |
| `auto` | lets the computer drive the shift |

**What the day is like**

| Option | What it does |
|---|---|
| `day=3` | tries out the third day of work, or any other |
| `seed=3` | always gives the same packages |
| `time=morning` | stops the clock there. Also `noon`, `dusk`, `night`, or an hour such as `18:30`. Without it, a shift goes from 8:00 to 21:00. While you just drive around, T hurries to the next time of day |
| `today=rain` | makes every day like that, and free driving too. Also `fog`, `works` (roadworks) and `fair` |
| `traffic=0` | drives without other cars. `traffic=100`, the most there can be, puts more of them around the player |
| `people=0` | empties the pavements. `people=130` is the most there can be |

`auto` and `drive` have no traffic and no people unless you ask for them.

**What you have.** Nothing is saved with any of these, or with `day` and `today`.

| Option | What it does |
|---|---|
| `car=van` | drives another car: `city`, `hatch`, `estate`, `van` or `bigVan` |
| `colour=blue` | paints it. The names are in `src/car/colours.ts` |
| `savings=500` | gives you money for the garage |
| `upgrades=all` | puts upgrades into the car that you drive: `all`, `none`, or a list such as `gps,tyres1`. They are `boxes`, `gps`, `tyres`, `engine` and `rack` |
| `regulars=4` | starts with four parts of every customer's story told. `regulars=graca2,bia5` only some: the names are in `src/game/regulars.ts` |
| `fame=5` | starts with five good words in every quarter. `fame=bonfim9,foz2` only in some: the names are in `src/game/quarters.ts` |
| `tiles=all` | starts with the lost tiles found: `all`, a number, `0` for none, or a list such as `cat,boat`. The names are in `src/game/tiles.ts` |

**How it runs**

| Option | What it does |
|---|---|
| `lang=pt` | sets the language, `pt` or `en` |
| `quality=0` | sets the graphics, from `0` (best) to `3` (lightest) |
| `quiet` | starts without sound and music |

## The rules and the words

| To change | Look in |
|---|---|
| Words on the buttons and the display | `src/text/en.ts`, `src/text/pt.ts` |
| What the boss and the customers say | `src/text/talk.en.ts`, `src/text/talk.pt.ts` |
| Times, distances, pay, damage, and how many packages there are at once | `RULES` in `src/game/shift.ts` |
| The packages | `src/game/items.ts` |
| How strict the eight special packages are | `RULE` in `src/game/special.ts` |
| How many special packages come in a day | `specialMost` in `src/game/shift.ts` |
| How packages look on the roof | `src/car/cargo.ts` |
| Where shifts start, one after the other | `DEPOTS` in `src/places.ts` |
| The landmarks you can travel to or deliver to | `src/places.ts` |
| What the boss asks for | `src/game/boss.ts` |
| The regular customers: where they live, what they order, their faces | `src/game/regulars.ts`, `src/ui/faces.ts` |
| The quarters where you can make a name | `QUARTERS` in `src/game/quarters.ts` |
| How many good words each star needs, how well a package has to arrive, how many stars a day can bring, and what they are worth | `NAME` in `src/game/quarters.ts` |
| The shops: where they are and what they send. Their names are in the files with the words | `src/game/shops.ts` |
| Which close passes, slides and jumps earn a tip, and how much | `DARING` and `worthOf` in `src/game/daring.ts` |
| Which days have rain, fog or roadworks | `ROUND` in `src/game/days.ts` |
| How slippery the rain is, and how high the fog reaches | `WET` and `FOG` in `src/city/weather.ts` |
| How many streets close for roadworks, and how long the way around may take | `WORKS` in `src/city/roadworks.ts` |
| The timed runs: where they lead, at what hour, and the times for the medals | `COURSES` in `src/game/runs.ts` |
| Where the lost tiles hang | `TILES` in `src/game/tiles.ts` |
| How close you have to come to a lost tile, and what it pays | `HUNT` in `src/game/tiles.ts` |
| The pictures on the tiles | `src/ui/tilePictures.ts` |
| What upgrades cost and do | `src/game/upgrades.ts` |
| How each car and van drives, what it carries and what it costs | `src/car/vehicles.ts` |
| Its shape, and its picture in the menus | `src/car/shapes.ts`, `src/ui/pictures.ts` |
| The colours | `src/car/colours.ts` |
| Which paint each part of the city brings, and the one for a name in all quarters | `SPECIAL` in `src/car/colours.ts` |
| What is saved between visits | `src/game/progress.ts` |

## The game, in `src/`

**Menus and camera**

| File | What it does |
|---|---|
| `index.html`, `src/style.css` | the menus |
| `src/ui/titleView.ts` | the view behind the title |
| `src/ui/lettering.ts` | the name of the game in big letters. `tools/title-city.js` draws the city inside them |
| `src/ui/garage.ts` | the garage |
| `src/ui/fonts/` | the fonts |
| `src/quality.ts`, `src/sound/speaker.ts` | the choices in the settings |
| `src/camera.ts` | the four camera views. `FAR` and `HIGH` set how far away the two higher ones are |
| `src/car/wake.ts` | wet tracks, spray and dust behind the car |

**Light and weather**

| File | What it does |
|---|---|
| `src/city/day.ts` | the course of a day: the sun, the colours, the lamps, and how busy the city is at each hour |
| `src/city/light.ts` | turns it into the cartoon light |
| `src/ink.ts` | the ink lines |
| `src/city/weather.ts`, `src/city/rain.ts` | the light for rain and fog, and the drops |

**The city**

| File | What it does |
|---|---|
| `src/city/facades.ts` | paints doors, windows, shops and balconies |
| `src/city/materials.ts` | lights the landmarks at night |
| `src/city/tunnelPaint.ts` | the designs and colours of the tunnels |
| `src/city/signs.ts`, `src/city/signPosts.ts` | the traffic signs, and what makes their posts solid |
| `src/city/furniture.ts` | café tables and carts |
| `src/city/worksKit.ts` | the shapes of the roadworks |
| `src/city/treeForms.ts` | the table of trees: how high and wide each kind is, its outline and its colour |
| `src/city/trees.ts`, `src/city/treesInTheWay.ts` | draws the trees, and leaves out the one that hides the car |
| `src/city/funicular.ts` | moves the cabin of the funicular. Its line comes from `track` in `tools/landmarks_slope.py` |

**Traffic, in `src/traffic/`**

| File | What it does |
|---|---|
| `lanes.ts` | where cars may drive. `TIGHT` sets how much less traffic there is in narrow streets |
| `traffic.ts` | how they drive, and stop for people at crossings (`TURN` says for how long). `TRAFFIC` sets how many there are in light, normal and heavy traffic, which is the difficulty of the game, and `BUSES` how rare buses are |
| `parked.ts` | where they park |
| `kinds.ts`, `makes.ts` | the kinds of vehicles and how common they are, and what they look like |
| `trams.ts` | drives the metro and the old trams along the tracks in `src/city/tracks.ts` |

**People and birds, in `src/people/` and `src/birds/`**

| File | What it does |
|---|---|
| `walks.ts` | where people can walk along the streets |
| `zones.ts` | the pedestrian streets, squares and park paths that `tools/walks.py` takes from the map |
| `bustle.ts` | how busy each part of the city is, and at what hours |
| `people.ts` | what they do and how they dodge. `OVER` says how many use a crossing they come past |
| `gait.ts`, `looks.ts`, `figures.ts` | how they move their legs, what they wear, and how they are drawn |
| `flocks.ts`, `plumage.ts` | where the pigeons and seagulls sit, when they fly up and where they go, and how they are drawn |

**Sound, in `src/sound/`**

| File | What it does |
|---|---|
| `recipes.ts` | how each sound is made |
| `music.ts` | the music of the title screen and the garage |
| `gearbox.ts`, `surroundings.ts` | what the engine does, and what there is to hear at a place |
| `sound.ts` | mixes them. `LOUD` sets how loud each one is |

## The map data, in `data/`

Most of it comes from OpenStreetMap. Each tool downloads a newer copy.

| File | What it holds | Tool |
|---|---|---|
| `porto-roads.json` | the streets. The `lanes` tags say which have more lanes | `node tools/fetch-osm.mjs` |
| `porto-green.json` | trees, parks, walls and fences | `node tools/fetch-green.mjs` |
| `porto-trees.json` | every tree on public land in Porto, with its species and age, from the open data of the City of Porto | `node tools/fetch-trees.mjs` |
| `porto-buildings.json` | buildings that the Blender map lacks. You can add others by their numbers, such as `way/123` | `node tools/fetch-buildings.mjs` |
| `porto-small.json` | small buildings: bus shelters, kiosks, sheds and roofs on posts | `node tools/fetch-small.mjs` |
| `porto-rails.json`, `porto-buses.json` | tracks and stops of the metro and the old trams, and the bus stops and streets with bus lines | `node tools/fetch-rails.mjs` |
| `porto-signs.json` | stop and give-way signs, pedestrian crossings and speed limits | `node tools/fetch-signs.mjs` |
| `porto-cafes.json` | cafés, restaurants, bars, kiosks and terraces | `node tools/fetch-cafes.mjs` |
| `porto-parishes.json` | the borders of the parishes | `node tools/fetch-parishes.mjs` |
| `porto-heights.npz` | the heights of the ground | see [Height data](#height-data) |
| `map-limit.json` | the line where the player has to stop, the places where motorways turn back, and streets that cars cannot use (`closed`), such as the upper deck of Luís I | made by hand |

## The map tools, in `tools/`

`npm run map` runs `tools/build-map.mjs`. It starts Blender with the Python tools, and then the TypeScript tools one after the other.

### In Blender

**Streets**

| File | What it does |
|---|---|
| `street_lines.py` | straightens the lines of streets and rounds their bends. `MOST` says how far a point may move |
| `street_room.py` | makes room for streets between the houses. It moves a street that runs too close to one side, moves buildings back that stick out into it, and gives it a width: wider for three or more lanes, narrower where the houses stand close together |
| `street_widths.py` | cuts the streets at their junctions, so that wide ones keep one width and one number of lanes from each junction to the next |
| `street_marks.py` | paints the lines between the lanes |
| `pavements.py` | paints a strip of sidewalk wherever a building stands right beside the road, and pavement up to houses that stand a little further back |
| `motorways.py`, `lane_lines.py` | straightens the motorways and shapes their slip roads, and makes their lines, the barrier in the middle and the grass beside them |
| `road_network.py` | the heights of roads and crossings. `python tools/road_network.py` reports on them without Blender |
| `ledges.py` | smooths the places where a cliff beside a street reaches into it. `STEEP` says which slopes it mends. The report of `road_network.py` lists none, because it runs without the ground |
| `streets.py` | exports the street names and makes up the addresses |
| `limits.py` | builds the barriers, fences and walls along the line in `data/map-limit.json`. You can move the line and run `npm run map` again |
| `tram_tracks.py` | lays the tracks, with platforms, masts, wires, cuttings and a bridge (`tracks.json` for the game). All tracks are open to the player's car, except those on the upper deck of Luís I |
| `bus_stops.py` | puts up the bus stops (`buses.json`) |

**Buildings**

| File | What it does |
|---|---|
| `facades.py` | decides where every building gets its doors, windows, shops, balconies and roof |
| `old_town.py` | gives Ribeira and the streets around Aliados their look of around 1900: stone fronts, glazed tiles, iron balconies, and roofs with dormers and domes. Around them, fewer and fewer buildings have it. `GAIA` and `AFURADA` say how far the old houses there reach |
| `lodges.py` | gives old Gaia its low white wine lodges with rows of tiled roofs, because the Blender map has those buildings far too high |
| `small_buildings.py` | turns small buildings that stand alone into plain low blocks |
| `mended_buildings.py` | lists single buildings that are wrong in the Blender map, and what to do with them |
| `car_park.py` | the Silo Auto, the round car park that cars can drive up to the roof: its floors, ramps, parked cars and the roads for the GPS. `python tools/car_park.py file.json` tries it without building the map |
| `terraces.py` | the level terrace of Serra do Pilar with the ramp that climbs to it. The ground of the map is too coarse for them |

**Landmarks.** `landmarks.py` puts them in the map. They are made with the small modelling kit in `model_kit.py`.

| File | What it holds |
|---|---|
| `landmarks_centre.py` | the historic centre: Clérigos, the City Hall, São Bento, the cathedral, Bolhão, Santo Ildefonso and the Teatro São João |
| `landmarks_baixa.py` | around them: Carmo, the fountain of the lions, Dom Pedro IV, Congregados, Trindade, Lapa, the Capela das Almas and the Coliseu |
| `landmarks_town.py` | the old prison, the rectorate, the Lello bookshop, Rivoli, Batalha, the Casa do Infante and the Palácio Atlântico |
| `landmarks_ribeira.py` | Praça do Infante and the old customs house |
| `landmarks_slope.py` | the old wall and the funicular |
| `landmarks_north.py` | Trindade station, the barracks, the public library, Miradouro and the engineering campus |
| `landmarks_further.py` | Marquês, Cedofeita, the Palace of Justice, the hospital of São João, the Burgo tower, the planetarium, the Harmonia mill and the Military Museum |
| `landmarks_palaces.py` | the bishops' palace, Cardosas, the garage of O Comércio do Porto, the museum Soares dos Reis, the Casa Andresen, the faculty of architecture and the Tram Museum |
| `landmarks_west.py` | Boavista and the west, from the Casa da Música to the sea |
| `landmarks_east.py` | the Dragão stadium, Antas, Bonfim, Campanhã and Freixo |
| `landmarks_gaia.py` | Gaia: Serra do Pilar, the churches, the market hall, the cable car and the wine boats |
| `landmarks_matosinhos.py` | Matosinhos: the cruise terminal, the crane, the bridge that opens, the market, the town hall and Bom Jesus |
| `river_bridges.py`, `rail_bridges.py` | the bridges over the Douro for cars, and the two for trains. Both use `bridge_kit.py` |

### After Blender, in this order

| File | What it does |
|---|---|
| `ground-patches.ts` | looks at the painted ground of every square from above, and paints over thin strips and scraps of pavement in the asphalt, and of asphalt outside it. `node tools/ground-patches.ts --check` changes nothing and says how much is left in every fifth square |
| `finish-map.ts` | closes open lots with walls (`lots.ts`), and puts barriers and railings wherever a car could fall (`drops.ts`). `tile-parts.ts` adds them to the finished tiles. Then `planting.ts` plants the trees of the city's list where they stand, adds groups on lawns and bare land that nobody has counted, and gives every tree a shape that fits its place. `SPECIES` says which species looks like what |
| `crossings.ts` | paints the stripes of the crossings |
| `signs.ts` | decides which traffic signs stand where. `APART` and `CROWD` say how many are too many |
| `cafes.ts` | puts out the tables and the carts (`cafes.json`), in 10 seconds. `LIKELY` says how many cafés have tables outside if nobody knows, and `APART` how far carts are from each other |
| `tunnels.ts` | paints the insides of tunnels, hangs up their lamps, and draws the lines on their roads, in 5 seconds. `CHOSEN` says which design a tunnel gets |
| `kerbs.ts` | puts kerb stones along roads that end a little above grass or bare earth, and brings the ground behind them up to the stones, in 20 seconds. Needs a map without kerbs: it stops if they are there already |
| `busy.ts` | works out from the data how busy every part of the city is, in a second |
| `quarters.ts` | joins the parishes into the quarters of the game (`quarters.json`), in a second. Run it again after a change to `QUARTERS` |

## Height data

`data/porto-heights.npz` holds the ground heights, made from the 2 m ground model of the Direção-Geral do Território.
You only need the originals to make it again: download the MDT-2m files for the area from the DGT data centre (free account),
put them in `data/dgt/` (117 MB, not kept in Git) and run `python tools/terrain.py`.
`SCALE`, `ROUND` and `STEEPEST` in `tools/terrain.py` set how high the hills are, and how smooth and steep the streets on them.
