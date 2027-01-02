# Porto Delivery Ace: game plan

Status, 1 January 2027: stages 1 and 2 are done. Eduardo judged the delivery shift of stage 3 good enough to go on. Stage 4 has all its parts: traffic, parked cars, solid lamp posts, sound, people on the pavements, and a day that goes from morning to night. Its speed target is not met yet on built-in Intel graphics. Stage 5 has all its parts in a first version: several packages at once, saved progress, a workshop with upgrades, a boss and regular customers, in both languages. Eduardo has not judged them yet. Stage 6 has begun: Eduardo approved the historic centre with the Dom Luís I bridge, moved on from Boavista and the west after asking for plain small buildings, and approved the stadium and the east. Eduardo also approved Gaia and Matosinhos, with older buildings along the river. The bridges over the Douro are approved too. The final hatchback is built. After seeing it, Eduardo asked for two more cars to choose from and for vans to buy. Those are built too, and Eduardo moved on after seeing them. They were the last part of stage 6. Eduardo chose the final title, Porto Delivery Ace, and asked for a title screen, a garage and a credits page. All of them are built, with the lettering that Eduardo chose. Since then the map gets finer: streets fit between the houses, wide ones have all their lanes, and the trees of Porto stand where they really do. The last rounds opened the streets up to Serra do Pilar, added six landmarks, and gave wide streets one width from junction to junction. Barriers along the metro were tried and taken away again, because they made driving annoying. What comes next is under “Next: a livelier game”. These are for Eduardo to judge. The title screen and the garage have music, made from a theme by Eduardo, who approved both pieces. Stage 7 has begun: the package and the page texts for itch.io are ready, and Eduardo publishes them.

## The game

You drive a small 1990s-style car, and later perhaps a van, around the real street plan of Porto and deliver packages against the clock. The skill is knowing the city: you choose the route, learn the shortcuts and, later, plan the order of several deliveries.

## Decisions

| Topic | Decision |
|---|---|
| Platform | Browser game. Computers first, phones later |
| Controls | Keyboard and gamepad |
| Purpose | Public or commercial release |
| Hosting | itch.io |
| Map | The whole map (about 12 × 6 km) |
| Terrain | Real elevation, softened into gentle hills |
| Bridges | Every bridge over the Douro gets a detailed model, including both decks of Dom Luís I |
| Landmarks | Historic centre, Boavista and west, stadium and east, Gaia and Matosinhos |
| Branding | None anywhere: no clubs, wine houses, shops or car makers |
| Streets | Real names and one-way directions from OpenStreetMap |
| Driving | Arcade, with weight. The car handles more heavily when loaded |
| Vehicles | Two original cars in a 1990s style to choose from at the start, and an estate and two vans to buy. None copies a real model |
| Camera | Four views on one button: behind the car, further back, from above the houses, and from the bonnet |
| Street life | Moving traffic and pedestrians. Pedestrians always dodge the car |
| Traffic rules | None enforced. Oncoming traffic is the only risk |
| Crashes | You lose speed, and the package is damaged, which lowers your pay |
| Challenge | Time and route choice |
| Packages | One at a time at first, then several |
| Destinations | Landmarks and ordinary addresses |
| Navigation | Minimap and arrow. A GPS that suggests a decent route is a paid upgrade |
| Structure | Shifts of 5 to 10 minutes, plus a free-roam mode |
| Story | Recurring characters: a boss and regular customers |
| Look | Cartoon, low-poly, like a comic book: three flat tones, strong colours and thin ink lines. The light changes from morning to night |
| Sound | Mostly city sounds, with little music while driving. Music on the title screen and in the garage |
| Languages | European Portuguese and English |
| Deadline | None. Each stage ends in something playable |
| Roles | Eduardo directs and reviews. Claude makes first versions of everything |
| License | MIT, except for map and elevation data (see "Licences") |

## What the map gives us

Checked in `blender/Porto.blend`:

- About 58,000 building shapes (413,000 faces), with plain colours and no image textures.
- About 980 km of drivable road, sorted by type. About 98% of its points are connected to each other.
- Everything is flat, including the bridges and the VCI motorway, which in reality runs above the local roads for much of its length.
- There are no street names or one-way directions, and the original map has no open sea.
- A 1 km² test export of the centre made a 5.7 MB GLB file, before optimisation.

## Technical approach

- **Game:** TypeScript, Three.js and Vite, built to plain static files.
- **Map pipeline:** scripts run Blender in the background and never change the original file. They cut the city into 500 m tiles: 369 files, about 460 MB in total, including raised roads, tunnels, hills, the coast, walls and trees. Open sea needs no files. Each tile has its ground twice: in detail, and in larger pieces for when it is far away.
- **Loading:** tiles load around the car, up to 2.2 km away, or 850 m on the weakest computers. Simple shapes for distant tiles turned out not to be needed. Each tile is sorted into 16 squares, and only the squares in view are drawn (`src/city/pieces.ts`).
- **Roads:** the network comes from a fresh OpenStreetMap extract, which includes names, directions, bridges and tunnels. It is aligned to the Blender map using the coordinates stored in the file.
- **Terrain:** roads and buildings are placed on a softened height map: real heights, lowered to 60%. Streets are smoothed along their length and kept to slopes of about 13%, so that they are not bumpy. Cliffs without streets stay steep. Bridges and tunnels keep their own heights.
- **Raised roads:** OpenStreetMap's bridge, tunnel and layer data decides which roads go over others. The VCI and its slip roads get ramps, decks, pillars and side barriers, and local roads pass underneath. The game must know which level the car is on, for collisions, navigation and traffic.
- **Physics:** a custom arcade car model with its own collisions against building walls. No physics library was needed for stage 1.
- **Traffic and pedestrians:** they exist only near the player and follow the road network. The road file says for every street how wide it is, which way traffic goes, how many lanes it has, and on which sides cars park.
- **Text:** all wording is kept in one file per language.

## Limits to design around

- **itch.io uploads:** at most 1,000 files, 500 MB in total and 200 MB per file. This is why the tiles are 500 m: 250 m tiles alone could pass 1,000 files.
- **itch.io payments:** browser games can only take donations. Charging for access needs a downloadable version or another host.
- **Speed target:** 60 frames per second on an ordinary laptop. Stage 1 needs about 2 ms of work per frame at 1080p on an RTX 3060 laptop, but reaches only 30 to 35 frames per second on the built-in Intel UHD graphics of the same computer, at the lightest graphics level.

## Stages

### 1. Drive through the city
Whole-map export in tiles, loading as you drive, a placeholder car, chase and bonnet cameras, keyboard and gamepad.
**Done when:** you can drive from Foz to Campanhã without loading pauses, at the target speed.

### 2. Hills, bridges and overpasses
Elevation tested on Ribeira first, then applied to the whole map. The VCI and other overpasses are raised above the local roads. Simple raised decks for every bridge. The sea is added.
**Done when:** every road bridge can be crossed, you can drive both along the VCI and underneath it, you can join and leave it only by its slip roads, and steep streets have no floating or buried roads.

**Done so far**

- **Raised roads:** all the places where a bridge passes over another road are raised from OpenStreetMap data, with ramps, decks, pillars, banks and barriers. Overpasses are 5 m high where they cross another road. A bridge that is long enough comes down to the ground at both ends with a slope of at most 7%, so the streets there stay level, as at the Viaduto de Gonçalo Cristóvão and Praça da República. Before, bridges kept their 5 m from end to end and lifted 53.6 km of streets around them by more than 40 cm. Now it is 35.3 km, around short bridges. At the foot of a ramp, the pavement ends where the asphalt of a lane beside it begins. Where a street passes below a bridge and also leads up to it, the street stays level too, as at Rua de Pedro Hispano and Avenida de Sidónio Pais. The autopilot drives the whole VCI both ways, and passes over and under all 444 crossings. Where the outlines of two roads nearly meet, the slit between them is closed, because it would get a barrier on both sides in the middle of the road. Where the map puts a building in the way of cars, the building gives way: its corners move to the side of the road, it is made lower if a high road passes over it, or it gets an opening if the road goes through it. Driveways stop short of the garage.
- **Hills:** the whole map, from the DGT ground model, up to 96 m above the river. Streets, houses and bridges follow them. At first the slopes were limited everywhere, which pulled down the streets above the river cliffs: Rua de Alexandre Herculano was up to 24 m too low, and 73 km of streets were more than 5 m too low. Now only streets are limited, and about 8 km are, mostly steep lanes on the cliffs themselves.
- **Smooth roads:** streets are level from side to side: the sideways slope is under 0.6% on 95% of them. Before, it was under 6.7%. The ground has a point every 10 m where that matters, and every 20 m elsewhere, so a street beside a cliff or the river can be level while the ground next to it is steep. The survey had caught parts of bridge decks, so streets climbed under the Arrábida: the ground under bridges is now as high as beside them. The ground has no hard creases, ramps are rounded where they meet bridges and the ground, and the car has suspension. On the drive from Ribeira to Antas the strongest jolt fell from 13.2 to 2.6 m/s².
- **Tunnels:** 46 tunnels and underpasses are underground, 3.8 km in total, the deepest about 18 m below the hill above it. They have open ramps cut into the ground, portals, walls, ceilings and lamps. The autopilot drives all of them both ways. A tunnel goes underground if a street passes over it at ground level, or if it is longer than 60 m. Túnel da Ribeira and Túnel Goelas de Pau go through a hill, so they run straight from the street at one end to the street at the other, and need no ramps down. The rest stay at ground level: nothing passes over them, the road above is already raised, or they are tiny or right at the edge of the map.
- **No railways:** the tracks are left out, and so are 42 bridges and short underpasses that only crossed tracks, paths or streams. They are ordinary streets now. The upper deck of Luís I stays, with its metro rails. The two railway bridges over the Douro came back in stage 6 as something to look at, and the metro and the old trams came back after it: see “Buses and trams”.
- **One closed surface:** all raised roads, ramps, cuttings and tunnels that touch are now cut into one mesh (`tools/road_sheets.py`). Before, every road was built separately, so there were holes and overlaps where they joined, for example at the Túnel dos Almadas. Each edge now either joins its neighbour or gets a barrier, a retaining wall or a tunnel wall. Where two roads run side by side at different heights, each keeps to its own half.
- **What you see is what you hit:** the car drives on the drawn surface (`src/city/ground.ts`), and the walls that stop it come from the drawn faces of roads and buildings. Only fences, garden walls and trees have their own, simpler walls. The car climbs kerbs up to 45 cm.
- **Passages under buildings:** ceilings at different heights are joined by a step, and the walls carry on across the narrow slit between two neighbouring buildings. Parts of buildings that hang over a street have an underside.
- **No flicker:** most of it came from the windows, which the graphics card paints: on walls at exactly 45 degrees, and on single windows, neighbouring pixels disagreed about what to draw. Buildings that overlap also had walls in the same plane. The smaller one now stands 8 cm further back. Where two tunnels touch, each wall is only drawn on the side of its own tunnel.
- **River bridges:** Arrábida and Infante are about 42 to 46 m above the quays, and Freixo 20 m, and the water is 2 m lower still. This is about 60% of the real height, like the hills, so the high bridges meet the streets on top of the cliffs. Luís I has both its decks on an iron arch, the lower one at 5 m and the upper one at 37 m. Cars use the lower one. The upper one belongs to the metro and to people, as in reality. Arrábida has a tall concrete arch, and Infante a thin, flat one between the cliffs. Since stage 6 all of them are detailed models.
- **Buildings:** where a road goes through a building, about 1,200 buildings have a real passage with inner walls, a ceiling and a stone frame. About 330 that are too low for that have an open gap. Holes in roofs are mended, walls on slopes reach the ground on every side, and roofs that hung in the air stand on the building below or on posts.
- **Sidewalks:** there is always a strip of sidewalk between a building and the road, up to 1 m wide and at least 35 cm in the tightest lanes (`tools/pavements.py`). It is painted over the asphalt, so nothing moves and cars can drive on it. Before, 23% of the places along the walls were right beside asphalt; now 0.14% are.
- **The old centre:** Ribeira and the streets around Aliados, from Miragaia to Santa Catarina, look as they did around 1900 (`tools/old_town.py`). About 4,300 buildings changed, 490 of them large ones. Narrow houses have tall windows in granite frames, iron balconies, and plaster or glazed tiles in three patterns. The large buildings are of stone, with arches on the ground floor, long balconies, cornices, slate roofs with dormers, and a few domes on street corners. Shops have wooden fronts. Around this area the old style thins out: about 28% of the walls 1.2 km away, 8% at 2.5 km, and almost none beyond 4 km.
- **Missing buildings:** where OpenStreetMap also describes parts of a building, such as a tower on its roof, the Blender map often had only those parts. 234 buildings were missing for this reason or because they are newer, among them the Palácio do Comércio, NorteShopping, Banco de Portugal and Alameda Shop & Spot. Their outlines, courtyards and heights now come from OpenStreetMap (`tools/more_buildings.py`). 60 of them have no height there, so theirs is a guess from the kind of building. Lanes of car parks inside these buildings are left out.
- **Doors, windows and roofs:** they are made by rule (`tools/facades.py`), and nearly all of them are painted on the walls by the graphics card. Each wall has its own plan, so windows are evenly spaced and never cut by a corner, walls against a neighbour stay blank, and doors stand on the pavement, facing the street. Old houses in a row have tall windows with stone frames and iron balconies. Blocks of flats have wide windows, blinds, garages and balconies. Shops are mostly on the busier streets, with signs and awnings but no names. Most houses that had a flat roof now have a tiled one, some with a chimney. Large halls and some side walls have few windows or none. In all: about 67,000 doors, 82,600 balconies, 31,800 iron balconies and 15,500 tiled roofs. 99% of the addresses have a door within 8 m.
- **Water:** the river, the docks and the sea lie 2 m below the quays, with stone quay walls and sloping beaches. Where the survey is lower than 4 m, water belongs to the river or the sea. Higher water is a pond or a stream, which is painted on the ground.
- **Sea:** it reaches the horizon, with the beaches, the breakwaters and the sand spit at the river mouth. The coastline comes from the DGT ground model: low ground connected to the western edge of the map is sea. The survey also caught waves, so low patches far from higher ground count as water.
- **Trees, parks and fences:** about 294,000 trees and bushes, 9,500 parks, gardens and sports pitches, and 360 km of garden walls, retaining walls, railings and hedges, from OpenStreetMap. Single trees and rows stand where the map has them. Woods and parks are filled at random. In Porto, the trees on public land come from the city's own list (see "The real trees of Porto"). They leave the roads free, walls open where a path crosses, and trunks, walls and railings stop the car, but bushes do not. Trees shrink away in the distance, 700 m from the camera, or 260 m on weak computers.
- **Motorways:** motorways and their slip roads are straightened and evened out before the map is built (`tools/motorways.py`). Both directions run side by side at the same height, with an even number of lanes, and roads only get wider or narrower slowly. Slip roads leave along the side of the motorway in a smooth curve. There is a barrier between the two directions everywhere: a concrete one where there is less than about 1.2 m of room, or else a strip of grass with a railing on both sides. It is only open at the turns at the edge of the map and where a motorway ends on a street. The lines are the same on the ground and on bridges, and motorways have grass beside them (`tools/lane_lines.py`). Routes to a delivery follow the direction of traffic.
- **The edge of the map:** the player stops a little before the city ends, along a line of about 30 km (`data/map-limit.json`, built by `tools/limits.py`). Seven motorways turn back into the city there: A28, A4, N14, A3, A43, A44 and A1. Every other road ends at red and white blocks with a no-entry sign. In Gaia the line now runs past the roundabout at the top of Rua General Torres, so Rua Luís de Camões and Alameda da Serra do Pilar are open. The Blender map had no houses there: 510 were added from OpenStreetMap, and nobody has recorded how many storeys they have, so their heights follow their neighbours. Between the roads there is a wall near houses and a fence on open ground, with trees behind it. Leça is outside: the drawbridge of Leixões is closed. One street was added, from the A44 to the riverside of Oliveira do Douro, which would otherwise be cut off. Roads behind the line are only scenery, so no route, address or delivery uses them, and both maps show that area darker. If a car still gets out, it goes back to the nearest road.
- **Speed:** 4 to 5 ms of work per frame on an RTX 3060 laptop, trees and painted buildings included. Weak computers get a simpler version of the painted walls. The speed on built-in Intel graphics is under stage 4.

### 3. The delivery game
Street names, minimap, arrow, single deliveries, timer, package damage, pay and one complete shift.
**Done when:** a new player can finish a shift without help and wants to try another. **This is the point to judge whether the game is fun before going further.**

**First version**

- **The shift:** 8 minutes, starting with a package already in the car: on Rua do Almada on the first day, and somewhere else every day after that (see “More customers” below). Then you collect the next one nearby (80 to 330 m away in a straight line) and deliver it 400 m to 1.6 km further on. The clock of a package starts when it is on board. If the shift ends with a package in the car, you can still deliver it. Opening the menu or the map stops the clock.
- **Finding the way:** an arrow, the distance, a round map that turns with the car, the name of the street you are on, and a large map (M) with street names. Neither map shows a route. A ring and a beam of light mark where to stop.
- **Pay:** a fixed part, a part for the distance, and a tip of up to half for speed. Damage lowers the pay in proportion. Being late lowers it gradually, never below 30%.
- **Packages:** 13 kinds. They differ in how easily they break, how urgent they are, what they pay and how heavy they make the car.
- **Addresses:** about 10,200 on real streets, beside real buildings, plus 15 landmarks. OpenStreetMap has few house numbers here, so ours are invented: they grow along the street, even on one side and odd on the other.
- **Languages:** everything on the screen is in European Portuguese and English. The game starts in the browser's language, and the menu switches it.
- **Checks:** the computer works six whole shifts in the real city. At 40 to 70 km/h, on the best route, it delivers 2 to 4 packages and earns about €30 to €70.
- **Still open:** the numbers in `src/game/shift.ts` are first guesses, to be tuned after people have played. Eduardo said yes to going on after trying it. Time limits follow the one-way streets, because the best route does.

### 4. A living city
Traffic, pedestrians, parked cars, city sounds, and light from morning to night.
**Done when:** the streets feel busy and the speed target still holds.

**Cartoon shader (made):** the whole game has one comic-book look, which Eduardo chose from three samples. The other two and the old light are gone. It came first because traffic, people and the final car should be made for it.

- **One look for everything:** ground, buildings, trees, water and cars share the same light (`src/city/light.ts`), so nothing seems to come from another game.
- **Light in steps:** three flat bands instead of soft shading, with coloured shadows that are never black. The bands come from one small picture, looked up once per pixel.
- **Day and night:** a small table of colours for the sun, the sky, the shadows and the haze at nine hours of the day (`src/city/day.ts`). Everything between them is blended.
- **Night:** some windows and shops light up. Street lamps and headlights are pools of light painted on the ground, not real lights. Lamps stand on the sidewalk or hang on a wall, never on the asphalt or on the strip between the two directions of a road (`src/city/lampPosts.ts`).
- **Ink lines:** drawn along the edges of everything within about 170 m (`src/ink.ts`). In the narrow streets of the centre they add very little flicker. Roads and pavements get lines at real steps only, not at the seams of a few centimetres between their pieces. Cracks of one pixel, for example on the river, get none. Weak computers do without them, because there they cost 3 to 6 ms.
- **Speed:** weak computers redraw the picture of the lamplight only every second frame.
- **Lamp posts are solid:** about 27,100 of them stop the car like a wall does, and damage the package. The narrowest street beside a post is 3.2 m wide, and none stands in the way of traffic or a delivery stop. The 1,250 lamps that hang on walls are in nobody's way. Bumping into a post does not bend it or put it out. Since 29 December 2026 a car that is fast enough knocks it over, see "Things that break".

**The moving day (made, `src/city/day.ts`; Eduardo finds it great)**

- **A shift:** starts at 8:00 and ends at 21:00, so 8 minutes go from morning through noon and dusk to night. In overtime, the evening goes on. A small clock beside the shift time shows the hour, in steps of five minutes.
- **Driving around:** the hours pass at the same speed, starting at 10:00 or where the last shift ended. Nights pass faster. T hurries to the next time of day. During a shift it does nothing.
- **What changes:** the path of the sun and the moon, shadows, sky, clouds, haze and stars. Street lamps come on from about 18:15, windows one by one, and then headlights. There are fewer people and cars at night, and birds, gulls and crickets come and go.
- **No jumps:** the sun and the moon change places at a moment without shadows, when neither can be seen. Shadows move on in small steps, about one a second, because they shimmer if they move in every frame. The game prepares the night version of its drawing while it loads, so it does not stop when the lamps come on.
- **Checks:** every number of the light through a whole day in small steps, the picture of two streets at 18 hours, and whole shifts at two quality levels, without one slow frame.
- **Speed:** the passing hours cost nothing that can be measured on the built-in Intel graphics. The night does: with the lamps on, a frame takes about 4 ms longer than by day.

**Traffic (first version, `src/traffic/`)**

- **Streets:** cars use 908 of the 931 km of streets. About 700 km are one-way, from OpenStreetMap. They keep right, use every lane, and stay out of dead ends, small service roads and the edge of the map.
- **Drivers:** they keep their distance, slow down for corners, give way at crossings and roundabouts, change lanes and queue. There are no traffic lights. A driver who has waited too long goes first, so nothing stays blocked. They brake for the player and wait behind a car that stands in the way.
- **How many:** at most 30, 70 or 90 around the player. This is the difficulty of the game, and the player chooses it in the settings: light, normal or heavy traffic. It has nothing to do with the graphics. They appear and disappear out of sight, about 200 m away, or further when the player drives fast.
- **Parked cars:** about 19,000 places in the whole city, always the same ones, half on the pavement where there is one. Those within 220 m are there, at most 200, or within 110 m on the weakest computers. They leave a lane free, and stay clear of crossings, lamps and walls.
- **Cars:** 16 designs, from small city cars to vans, and black taxis with a green roof, in 18 colours (see “Smoother streets, trails and new cars”). Parts that lie on each other are at least 12 mm apart, because the graphics card mixes them up when they are closer, and they flicker (`tests/cars.test.ts`). Lights and brake lights work, and headlights light the road at night.
- **Crashes:** all of them are solid. Moving cars are pushed aside and stop for a moment, parked ones stay where they are, and the package suffers.
- **The player's rules:** driving the wrong way is allowed, as planned. The shift starts in the right-hand lane.
- **How much harder:** the computer worked the same six shifts with a driver who never overtakes. In light traffic it delivered 29 packages, 5 of them late, and earned €328. In normal traffic it was 17, 2 late, €167, and in heavy traffic 17, 7 late, €128. With 100 cars the junctions of the motorways jam, so 90 is the most.
- **Checks:** 90 cars at eleven places for a minute each, 36 places with the player standing in the road, crashes from five sides, every parked car in the city, and whole shifts through traffic. A driver who always waits and never overtakes delivers 9 packages in four shifts, 7 of them in time, against 15 on empty streets.
- **Speed:** on built-in Intel graphics at the lightest level, a frame on the same stretch by the river took 41.5 ms before this work and takes 27.8 ms now, without traffic. Traffic adds 1 to 3 ms. With it, three fixed places take 29 to 34 ms, which is about 30 frames per second. **The target of 60 is still not met there.** On the laptop's own graphics card the best level keeps 60, with 99% of frames under 17.4 ms.
- **Still to do:** some queues at busy crossings, for example in Ribeira and Matosinhos, last longer than 15 seconds.

**Sound (made, `src/sound/`; Eduardo listened to a recording and found it good)**

- **Made by the game:** every sound is worked out from waves and noise while the city loads, about a second's work beside the game. There are no recordings, so nothing to download or to license.
- **The car:** an engine with five gears that change by themselves, earlier with a gentle driver. Tyres, wind, squealing, rough ground, scraping, and different crashes for walls, posts and cars. The bonnet view sounds more muffled. H blows the horn.
- **Other cars:** the six nearest have an engine, from the side where they are, higher as they come and lower as they leave. Drivers blow the horn when the player blocks the road for some seconds, or hits them hard.
- **The city:** the hum of the streets, the sea along the west coast, the river, gulls, birds where there are trees, crickets at night, and four churches and towers whose bells ring now and then. Tunnels echo.
- **Music while driving:** only a few notes on a Portuguese guitar when a shift starts or ends, and when a package is collected, delivered, late or ruined.
- **Music of the title screen and the garage (`src/sound/music.ts`):** two pieces made from “Life is Change”, a theme of sixteen bars by Eduardo, who gave it as a MIDI file. Both have 120 beats a minute, last 72 seconds, and fade out over the last eight before they start again. They stop as soon as a drive begins.
- **The garage piece (approved by Eduardo):** the theme is pushed off the beat, with bass, drums, electric piano, concertina and a spanner.
- **The title piece (second version, approved by Eduardo):** the theme as it is in the file, on a Portuguese guitar over a light beat, with a second guitar between the beats, bass and soft strings. Then a new melody dances over it. The first version was slower and without a beat, which Eduardo found a bit moody.
- **Credit:** the credits page says “Claude, after a theme by Eduardo Morais”, in both languages.
- **How the music is made:** by the game itself, like the other sounds, so there is nothing to download. It takes 3 to 6 seconds of work beside the game, after the other sounds are ready, and about 37 MB of memory. Jingles that sound together with it are played in its key.
- **Volume:** off, low, medium or loud, in the settings. The music and the player's own engine have a volume of their own there: off, quiet or normal. All choices are remembered. Most browsers allow sound only after the first key or click, so the title screen can be silent until then. Menus silence the city.
- **Checks:** loops without clicks, the engine at the right pitch, every note of the theme in the first bars of both pieces, in tune and at its time, music that fades down to nothing at the end, no distortion in recordings of the real game, the sea and river where they belong, and no "off the road" sound for a car in its lane anywhere in the city. It makes no measurable difference to the speed on the built-in Intel graphics.
- **Still to do:** Eduardo has not judged the voices and steps of people by ear yet. They came later than the recording.

**People (made, `src/people/`; Eduardo likes how they look)**

- **Where they walk:** along both sides of the streets, between the kerb and the houses, around corners and across streets. The game works out these places from the roads and the walls when somebody first comes by. Inside the edge of the map, 98% of the streets have room. In old streets without a pavement, people keep close to the wall. Pedestrian streets, squares and park paths come from the map itself (`tools/walks.py`, `src/people/zones.ts`). There people use the whole width, and there are more of them, for example in Rua de Cedofeita, Rua de Santa Catarina and Rua das Flores. When there are not enough people for everything, at least about 40% of them come to the streets with cars, so that squares do not empty the pavements.
- **What they do:** walk alone or in pairs, stop, chat in small groups, wait at the kerb, and cross on the stripes where there are some (see Pedestrian crossings). Elsewhere they cross when no car is near, and after six seconds of waiting they step out if the cars have room to stop, and the cars brake. There are more people around the sights and the centre, and fewer in the morning and at night.
- **They always dodge:** they see where the player's car will be in the next 1.3 seconds, or 2.3 if it blows its horn, and jump aside. If a house is in the way, they jump through its door and come out later. As a last resort they leap over the car, so nobody is ever hit. There is no penalty.
- **Look:** one low-poly body in the comic look. Height, clothes, hair, skirts, bags, hats and backpacks come from one number, for about 4,000 different people. The graphics card moves the arms and legs.
- **How they walk (`src/people/gait.ts`):** a foot on the ground stays where it is while the body passes over it. Then the knee bends, and the foot swings forward and lands on its heel. The steps follow the distance that somebody really covers, and small people take shorter ones. In four crowds of 80 people, the foot on the ground slid about 160 cm for every metre walked before this work, because it was lifted on its way back, and slides about 5 cm now. Under everybody there is a soft dark patch, because real shadows begin a little away from the feet.
- **Voices:** a murmur near groups, steps on the stone, and short cries of those who jump. All are made by the game, like the other sounds.
- **Checks:** 40 seconds of life with traffic at the seven main places, where no car touches anybody, and a car that chases people along the pavements at 11 to 130 km/h without touching one.
- **Speed:** at most 110, 80, 65 or 50 people, by quality, and up to about twice as many in busy places (see Busy places). On the built-in Intel graphics 110 cost about 1 ms of 31 ms per frame, and another 130 about 0.6 ms.

### 5. Progression and characters
Several packages at once, upgrades including the GPS, saved progress, free roam, the boss and regular customers, in both languages.
**Done when:** there is a reason to keep playing across many shifts.

**Several packages at once (first version, `src/game/shift.ts`)**

- **A round:** one address gives you one to three packages, each for another address. You deliver them in any order, and then collect the next ones. A new round is chosen on the way to the last address, so the picture never stops for it.
- **More with every day:** the first day has one package and then two at a time. The second day starts with two. From the third day on there are rounds of three. Near the end of a shift the rounds get smaller.
- **Choosing:** every address has its own ring, and stopping in any of them counts. The arrow points to one, and E, the keys 1 to 4, LB or a click on the large map choose another. Both maps show the numbers of the packages. The clock stops while the large map is open.
- **Clocks and crashes:** each package has its own time, enough for the quickest order with something to spare. A crash is felt by everything in the car, and heavy things add up.
- **Does the order matter?** In a model of 24 shifts on the third day, at typical speeds, the best order earns about €69, always going to the nearest one €61, and the worst order €41. The worst way around is about 1.4 times as long as the best.
- **Checks:** 120 rounds of three from all over the city, where the best order is always in time, and whole shifts by the computer, with and without traffic.

**Saved progress (first version, `src/game/progress.ts`)**

- **What is kept:** finished days, savings, the best shift, and how many packages arrived, in this browser only. The colour of each car and van is kept too. The title screen shows the day and the savings, and has a button to start again from the first day.
- **When:** at the end of a shift. If the page is closed in the middle of one, that shift is lost.

**Upgrades (first version, `src/game/upgrades.ts` and `src/game/gps.ts`)**

- **Where:** in the garage (see "Title screen, garage and credits"), on the same screen as the cars. The button in the menu says so when there is enough money for something.
- **What there is:**

| Upgrade | Price | What it does |
|---|---|---|
| Padded boxes, for every car | €60, then €180 | A crash does 35% less damage, then 60% less |
| GPS | €50 | Draws a route to the chosen package on both maps, and a new one after a wrong turn |
| Better tyres and brakes | €70, then €200 | At the second level the car stops from 50 km/h in 5.8 m, not 7.1, and turns tighter |
| Tuned engine | €80, then €240 | At the second level it reaches 50 km/h in 1.5 s, not 2.1. The top speed goes from 146 to 156 km/h |
| Roof rack | €220 | One more package in every round, 75 to 240 m from another one. The boxes can be seen on the roof |

The figures are for the hatchback.

- **Every car and van has its own upgrades,** as Eduardo asked. Only the padded boxes work in all of them, and they come first on the list. The larger the car, the more its parts cost: €685 for everything in the city car, €860 in the hatchback, €945 in the estate, €1,035 in the small van and €1,205 in the large one.
- **In the garage** the list belongs to the car on the turntable. For one that is still for sale the prices can be seen, but only the boxes can be bought. “Upgrade ready” in the menu counts what the player's current car can get, and cars that the savings are enough for.
- **Games saved before this change go on:** what was bought stays in the car that the player drove last, and the boxes work everywhere. Whoever drove the estate when it was free keeps it.

- **How long it takes (estimate):** everything for the hatchback costs €1,100 with the boxes, about two weeks of work. A large van with everything in it is another €2,105, about three weeks. All five cars with everything cost €6,600, which is more than two months of work, for those who want it all. The first upgrade is possible after one or two days.
- **What the rack is worth:** in the model of the third day, at typical speeds, the best order earns about €91 with it and €69 without. With a package as far away as the others it was worth almost nothing, because the drive took too long.
- **The GPS chooses streets, not the order.** Which package comes next is still up to the player.
- **Checks:** buying, saving and old saves, how the car drives, the GPS on 35 trips with wrong turns, and that the fastest car cannot break out at any of the 162 road ends. The computer also played whole days with everything fitted, with and without traffic. On built-in Intel graphics the route costs less than 1 ms per frame.

**The boss and the regular customers (first version, `src/game/boss.ts` and `src/game/regulars.ts`)**

- **Dona Odete, the boss:** she runs the company from an office with a cat, and talks to the player over the radio. She introduces the first three days, comments on new upgrades, ruined packages and cars in the river, and sums up every day.
- **Her request:** from the second day on she asks for one thing a day and pays €12 extra for it. It is packages on time, a number of packages, packages without a scratch, or an amount of money, in turns. With a roof rack or a van she asks for more. The display shows how far it is.
- **Six regular customers:** Dona Graça (Rua de São João), Baltasar (Rua de Fernandes Tomás), Tomé (Rua da Torrinha), Professora Helena (Rua da Constituição), Senhor Quintela (Rua de General Torres, in Gaia) and Bia (Rua do Bonfim). All are invented. Baltasar is in a hurry and tips well, Dona Graça has time, and Senhor Quintela notices every scratch.
- **Their stories:** each has five parts. A part is told when a package arrives in time and in good condition, and its contents belong to the story. Every part adds 6% to the tip, and the last one comes with a present of €25. After that they still order, and have a few more things to say.
- **On the street:** they wait at their door, turn towards the car, talk with their hands when it is close, and jump aside like everybody else. They look like their portraits.
- **The list of customers** shows who the player knows, how much of each story, and the last thing they said. Those not met yet are only a street.
- **How often:** in a model of four careers of 24 days, one or two of the four to six packages a day are for a regular customer. The stories end between day 9 and day 24, and slow drivers have some left. Typical and fast drivers manage about 20 of 23 requests, slow ones about 8.
- **The words** are in `src/text/talk.pt.ts` and `src/text/talk.en.ts`: 109 lines each, none longer than 140 letters.
- **Checks:** stories, tips, presents and saving, both languages line by line, who says what and when, and that all six wait at their door, are never hit and come back. The computer also played three different days with traffic, and earned €32, €60 and €99. On the poorest one it got stuck for two minutes while turning round in a narrow street, because it does not know about parked cars.
- **Next:** Eduardo plays some days and judges the prices, the pace and the words. Then stage 6.

**More customers, and shifts that start all over the city (27 December, asked for by Eduardo)**

- **Seven starting points:** the office on Rua do Almada, Campanhã, Boavista, Gaia, Antas, Foz and Matosinhos (`DEPOTS` in `src/places.ts`). The first day starts at the office. After that they take turns, so each comes up once every seven days. Eduardo chose this over picking a place in the garage. Dona Odete says where the firm has borrowed a corner this time, with other words the second time. The button in the garage and the end of each day say where the next day starts.
- **Eight more regular customers, fourteen in all:** Comandante Salgado (Rua de Gondarém, in Foz) builds a boat in his living room, Dona Zulmira (Rua Heróis de França, in Matosinhos) sells fish so loudly that the opera hears it, Leonor (Rua do Campo Alegre) is an architect who only likes white, Senhor Fonseca (Rua da Vigorosa) referees children's football, Ingrid (Rua de Costa Cabral) came from Norway for six months three years ago, O Grande Valdemar (Rua do Heroísmo) has lost his rabbit, Rosário (Rua Rei Ramiro, in Gaia) tastes Port wine with a cold, and Martim (Rua de Brito Capelo, by the beach) teaches surfing and cannot swim. All are invented. Leonor notices small scratches, and Dona Zulmira and Senhor Fonseca are in a hurry.
- **Near every start** lives at least one of them. They come up more often than before: there is one in 95% of the rounds, if one lives near enough, instead of 75%.
- **How it plays:** in a model of six careers of 45 days, 1.6 to 1.8 packages a day are for a regular customer. By day 45 all fourteen have been met, and 6 to 11 of the stories have ended, the first between day 9 and day 25. The seven starts earn about the same, €84 to €97 a day.
- **The list of customers** begins with those the player knows, opens at the top, and keeps its Back button in sight.
- **Checks:** a road to start on, packages and customers near every start, the words in both languages (213 lines each, none longer than 140 letters), and that all fourteen wait at their door, are never hit and come back. The computer also works shifts from all seven places, with and without traffic.
- **Since then** there are nine starting points and sixteen regular customers, see “A name in every quarter”.
- **Next:** Eduardo judges the new customers and their words.

### 6. Landmarks and finish
The final cars and vans, detailed bridges and landmarks, added one area at a time.
**Done when:** each area has been reviewed and approved.

| Area | State |
|---|---|
| Historic centre, with Dom Luís I | Approved |
| Boavista and west | Reviewed. The small buildings Eduardo asked for are changed |
| Stadium and east | Approved |
| Gaia and Matosinhos | Approved. The riverside looks older now, as Eduardo asked |
| The other bridges over the Douro | Approved |
| The cars and vans | Built. Eduardo moved on after seeing them |
| More landmarks: downtown, Praça do Infante, Bom Sucesso and Foz | Built. Eduardo moved on after seeing them |
| Six more: Trindade station, the barracks, the public library, Edifício Miradouro, the engineering campus and the wall of Serra do Pilar | Built, waiting for Eduardo's review |

**Historic centre**

- **Seven buildings:** the church and tower of Clérigos, City Hall, São Bento station with its hall over the platforms, the cathedral, the Bolhão market with its courtyards, Santo Ildefonso with its blue tiles, and the Teatro São João (`tools/landmarks_centre.py`). They are simplified to what one notices from a passing car, in the same flat colours and ink lines as the rest. There are no names, coats of arms or signs on them.
- **Shapes:** outlines and most heights come from OpenStreetMap. Everything in between follows what the buildings look like in photographs on Wikimedia Commons, which were only looked at: nothing from them is in the project. Some proportions are therefore estimates.
- **Dom Luís I:** a lattice arch that gets deeper towards its feet, the upper deck on a long iron girder with towers, the lower one hanging from the arch, and stone gates at both ends of the lower road (`tools/river_bridges.py`). The deck is at 37 m, like the streets it meets, so the arch is flatter than the real one, which rises 44.6 m.
- **At night:** stone and iron are lit by floodlights, the clocks shine, and the windows light up one by one.
- **In the city:** the shapes of the Blender map make room where a landmark stands. Each landmark is solid along its whole outline, keeps its sidewalk, and packages can go there.
- **Cost:** about 118,000 triangles together, 2 MB more to download, and at most 2.5 ms more per frame on built-in Intel graphics, seen from right in front of City Hall. Balusters, window bars and thin iron are only drawn nearby.
- **Checks:** height, place, solid outline and no street inside for every landmark, both towers of the bridge, and all the earlier checks of roads, walls, traffic and shifts.

**Boavista and the west**

- **Boavista:** Casa da Música with its slanting walls and large windows, the monument with the lion and the eagle in the middle of the Rotunda, and the Bessa stadium with its four stands, chequered seats and floodlights (`tools/landmarks_west.py`).
- **On the way to the sea:** the pavilion of the Palácio de Cristal with its copper dome, the old building of the Santo António hospital, and the villa and museum of Serralves.
- **By the sea:** the Edifício Transparente, the Castelo do Queijo, the fort of São João Baptista, the pergola and the lighthouse of Felgueiras.
- **Statue at City Hall:** the last plain block in front of it is now a statue on a pedestal.
- **Made the same way** as the historic centre: outlines from OpenStreetMap, looks from photographs that were only looked at, no names, logos or coats of arms. I found no photograph of the old front of Santo António, so that one follows written descriptions and the usual pattern of such buildings, and needs the closest look.
- **Solid:** the outlines stop the car, also the masts of the stadium. Under the slanting walls of Casa da Música one can drive up to its foot.
- **The stadium's grass** lies higher than in reality, because the ground model rises inside the stadium.
- **Cost:** about 48,000 triangles together, less than 1 MB more to download, and 0.3 to 2.2 ms more per frame on built-in Intel graphics. The hospital costs the most.
- **Checks:** the same as for the historic centre, for all thirteen.
- **Not done:** the modern part of the hospital still has the plain shape of the map.

**The stadium and the east**

- **Around the stadium:** the Dragão stadium with its open corners, roof and blue seats, the arena beside it, the church of Antas with its bell tower, and the tall Antas tower (`tools/landmarks_east.py`). There are no club signs, and the artwork in front of the arena is left out on purpose.
- **Bonfim and Campanhã:** the church of Bonfim on its terrace, Campanhã station with its platforms, roofs and footbridge, and the bus terminal with its planted roof.
- **By the river:** the Freixo palace with its four towers and double stairs.
- **Made the same way** as the other areas. The west front of the Antas church and the details of the station, terminal and arena are partly guessed.
- **Cost:** about 57,000 triangles together, and no difference in speed that could be measured on built-in Intel graphics.
- **Fine gaps closed:** hairline gaps around windows showed as rows of dark dots nearby. The modelling kit now covers them, also on the landmarks of the centre and the west.
- **Checks:** the same as for the other areas, for all nine.
- **Not done:** the old mill beside the palace and the Military Museum keep the plain shapes of the map. The station has no tracks or trains, because the railways were taken out in stage 2.

**Gaia and Matosinhos**

- **Gaia:** the round church, cloister and barracks of Serra do Pilar above the bridge, the churches of Santa Marinha and Corpus Christi, the Beira-Rio market, the cable car with its two stations, masts and cabins, and six wine boats with barrels on the river (`tools/landmarks_gaia.py`).
- **Wine lodges:** the Blender map had most of old Gaia as high as blocks of flats, because OpenStreetMap has no heights there and the map filled them in by chance. The 90 or so largest buildings are now long, low and white, with wide gates and rows of tiled roofs, and the houses between them have two to four floors (`tools/lodges.py`). Their exact heights and gates are made up. Buildings with a height in OpenStreetMap keep it.
- **Matosinhos:** the cruise terminal with its curved ribbons, the old harbour crane, the frames of the bridge that opens for ships, the market with its vault, the town hall, and the church of Bom Jesus with the six chapels and the bandstand in its garden (`tools/landmarks_matosinhos.py`).
- **Places:** Gaia is a new place to start in, and packages can go to the monastery, the Beira-Rio market, the town hall of Matosinhos and Bom Jesus.
- **Made the same way** as the other areas. The boats have no flags or names, and no lodge has a name on it. The net sculpture on the roundabout in Matosinhos and the reliefs on the market are works of art, so they are left out on purpose.
- **Partly guessed:** the back of the monastery and of the town hall, the inside of the cruise terminal's hollow, the works of the harbour crane, and the chapels.
- **Standing still:** the cabins of the cable car do not move, and the bridge at the harbour never opens. The player's limit is in the middle of it.
- **Holes in hillsides, all over the city:** at the top edge of steep ground, seen from below, you could look straight through the hill. The colours of the ground were pushed too far back there and disappeared behind its shape. In 22 of 332 views of steep ground from the driver's seat something was missing. Now it is none, and none in 800 random views either.
- **Cost:** about 65,000 triangles together, less than 2 MB more to download. On built-in Intel graphics a frame takes about 6 ms longer on the riverside of Gaia, a tenth more, and the same as before in three other places. That riverside belongs to the slow places to work on before the release.
- **Checks:** the same as for the other areas, for all twelve. New ones: old Gaia is low with tiled roofs, the boats float, the cable car hangs above everything, and the channel in the harbour is free of pillars.
- **Not done:** the wall with arches below the monastery, the cranes and ships in the harbour, and the library beside the town hall. The big hotel below the monastery is in the map with its real height, and keeps its plain shape.

**The riverside of Gaia looks older**

- **What changed:** old Gaia now reaches along the whole bank, from below the Infante bridge to opposite Massarelos, with houses of two to four floors, old fronts and tiled roofs. The houses in the fishing village of Afurada got old fronts too. Until now, blocks of flats kept a modern front everywhere, and about 250 buildings on the western bank kept heights that the Blender map had made up.
- **What stays modern:** buildings of six floors or more, which are the big hotel below the monastery and one block behind the hill.

**The other bridges over the Douro**

- **Arrábida:** two ribs of concrete, 268 m long, that carry the road on slender columns, with a pair of towers at each end. **Infante:** a deep box on a very flat arch made of straight pieces, which gets wider towards the cliffs. **Freixo:** two boxes side by side, deepest above their round pillars (`tools/river_bridges.py`).
- **The two bridges for trains** were missing, because the game has no railways. Now both are there to look at (`tools/rail_bridges.py`): **Maria Pia** from 1877, an iron arch like a crescent moon, and **São João** from 1991, a long box of light concrete on two tall pillars in the river. Their tracks end where the hills begin, behind walls that are always higher than the hill beside them, so nobody can drive onto them.
- **Where they stand:** the lines and most pillars come from OpenStreetMap, the shapes from photographs that were only looked at. A few pillars moved a little, to leave streets and houses free. The arch of Maria Pia is 148 m wide instead of 160 m for the same reason, and São João is about 3 m higher than it should be next to the lowered hills, so that cars fit under its southern end.
- **At night:** the arches of Arrábida, Infante and Maria Pia are lit, like Dom Luís I. Freixo and São João are not.
- **Cost:** about 19,000 triangles together, less than 1 MB more to download, and no difference in speed that could be measured on built-in Intel graphics in five places by the river.
- **Checks:** `tests/river.test.ts` makes sure that every bridge is there, that no house sticks into one, that the river stays free below them, and that a car cannot get onto the two for trains, from hill to hill. A car driven at every foot of every bridge from all sides was stopped each time.
- **Not done:** the new metro bridge beside Arrábida, which was still being built when the map data was made.

**The cars and vans (`src/car/vehicles.ts`, `shapes.ts` and `shell.ts`)**

- **Two cars to choose from,** both free. The player chooses in the garage and can change between shifts. The estate and the two vans are sold there too.

| | Price | Packages per round | 0 to 50 km/h | Top speed | Turning circle | What it is like |
|---|---|---|---|---|---|---|
| City car | free | up to 3 | 2.0 s | 129 km/h | 5.2 m | Short and nimble. Packages feel every bump |
| Hatchback | free | up to 3 | 2.1 s | 146 km/h | 6.7 m | A bit of everything. The game starts with it |
| Estate | €280 | up to 3 | 2.3 s | 150 km/h | 7.4 m | Long and calm. Packages suffer less |
| Small van | €450 | up to 4 | 2.5 s | 134 km/h | 7.0 m | One more package, and weight matters less |
| Large van | €900 | up to 5 | 2.8 s | 124 km/h | 7.9 m | Two more packages. Wide in the old streets |

- **With the roof rack** each takes one more, so the large van can carry six. The extra packages go to places near the others. Keys 5 and 6 choose them.
- **What they earn:** the computer worked nine shifts of the third day with each, without traffic and without other upgrades. The hatchback made about €96 a shift, the small van €119 and the large van €131. The city car and the estate make about as much as the hatchback, so the choice between the cars is one of taste.
- **The shapes:** all five are one family, with grey plastic bumpers, round wheel arches and an aerial. None is a copy of a real one. The city car has round headlights, the others square ones with orange corners. Both vans have two back doors and a big parcel on the side. The hatchback is as big as the old placeholder.
- **The colour** is the player's choice, one for each car and van. Red is what they start with (`src/car/colours.ts`).
- **No brand:** where a badge would be there is nothing. The doors carry a small parcel, the mark of the player's little firm, and the number plates go from P0-RT-01 (the city car) to P0-RT-05 (the large van), so that they read "Porto". The firm is called Porto Express, which was the first title of the game.
- **Lights:** tail lights glow at night and get brighter when braking, and white lights come on in reverse.
- **The upgrades can be seen on all of them:** the second level of tyres brings alloy wheels, the first engine a wider exhaust, and the second a double exhaust and a spoiler on the roof. The rack and its packages were there before, and now sit on the new roof.
- **Made in code,** so there is nothing more to download. The hatchback has about 4,000 triangles in some 30 pieces. The drawings in the menus are made from the same measurements.
- **Sound and view:** each engine has its own pitch, and vans rattle like a diesel and have a deeper horn. The camera stands further back behind the vans, and the driver's view is higher.
- **Speed:** on built-in Intel graphics a frame takes as long with the hatchback or the large van as without it, in three places.
- **Checks:** `tests/vehicles.test.ts` shoots rays at all five from all sides to find holes, compares their size with the one the physics use, and tries every upgrade. The computer worked shifts with each of them. The estate and the large van also drove through every tunnel, over every bridge and under every overpass. The fastest, the smallest and the largest tried to get out at all 162 road ends.
- **Narrow streets:** the vans get through wherever the hatchback does. The computer drove 67 tight places to find out.
- **A fault this showed:** on steep roads the nose of a long car could hit a kerb it was already level with. Each part of the car now has its own height.
- **Not done:** no driver can be seen, because the windows are dark, and damage does not show on the car.

**Small buildings that stand alone**

- **What changed:** buildings of one storey with nothing at their sides are plain blocks, white or in the colour of stone, without windows. The metrobus stops in Avenida da Boavista are among them (`tools/small_buildings.py`).
- **The rule:** at most 200 m², or up to 700 m² where OpenStreetMap says it is something simple such as a shed. Where packages are delivered, the block keeps a door.
- **Roofs on posts,** such as those of petrol stations, are low blocks too. The Blender map had many of them as high as houses.

**Title screen, garage and credits**

- **The way through:** title screen, garage, then a shift, a timed run or a free drive. The album of lost tiles and the customers open from the title screen too. After a shift, the results lead back to the garage. Before the very first shift the game explains how to play.
- **Title screen (`src/ui/titleView.ts`):** the player's own car stands on the riverside of Gaia at dusk, with the Dom Luís I bridge and Ribeira behind it. It is the real city of the game, with people walking by. The credit for the map and the heights is here.
- **Garage (`src/ui/garage.ts`):** the car or van stands on a turntable and can be turned with the mouse or the right stick. Here the player chooses it, paints it in one of ten colours or in a pattern earned with lost tiles or with a name in the whole city, buys cars, vans and upgrades, and starts the day.
- **Credits:** a page of its own, with the full notice for the map and the heights.
- **Settings:** from the title screen and the pause menu. The difficulty, which is how much traffic there is, the volume, the player's own engine, and the graphics: automatic, or one of four levels that then stays. The picture behind the panel shows the change at once. The graphics do not change the traffic, only how many people walk around.
- **Keys and gamepad:** all menus work without a mouse. The arrows go to the nearest button in that direction (`src/ui/steps.ts`), and going back returns to the button you came from.
- **Slow computers:** the title screen lowers the graphics level by itself, as the game does.
- **Lettering (`src/ui/lettering.ts`):** Eduardo chose it from samples: big slanted letters with the game's own city inside "PORTO", as dark red silhouettes in front of a sunset. `tools/title-city.js` draws that picture from the game. The letters come in once, after the loading screen, which shows them too.
- **Style of all screens:** Kanit for titles, large numbers and main buttons, and Barlow Condensed for everything else, also on the maps. Signs are slanted and red, with a white and a dark edge. The button that the mouse, the keys or the gamepad are on looks like such a sign. All texts grow a little on large screens.

**Closed lots, barriers and straighter streets**

- **Empty lots:** where a street front was open, there is now a garden wall or a low wall with railings, from house to house (`tools/lots.ts`). Long ones have gates, and bushes and trees grow behind the walls of deep lots. Within 2.7 km of Aliados every open lot is closed, and further out those in rows of houses.
- **Nowhere to fall:** the build looks along every edge that a car can reach, on quays, raised roads, cuttings and steep banks (`tools/drops.ts`). Where the ground drops by more than half a metre there is a concrete barrier, or an iron railing at the water, and narrow cracks are covered.
- **How it is built:** `tools/finish-map.ts` adds all this to the finished tiles after Blender, near the end of `npm run map`. It looks again until nothing is left to close. Everything it adds takes about 13 MB.
- **Straighter streets:** the lines of OpenStreetMap were drawn by hand, so many streets had small zigzags. Their points now move sideways by up to 80 cm until a street only bends where it really does, and bends are round (`tools/street_lines.py`). Real corners stay, and near bridges, tunnels and motorways points hardly move, because roads and walls share the room there.
- **Even sides:** the ground is now level with the road up to about 3 m outside the asphalt, not only between the kerbs, except where a cliff or a road at another height begins. Pavements reach the houses where the gap is less than about 2 m, or 5 m in the inner city, so no ragged strip of bare ground is left.
- **Room between the houses:** in OpenStreetMap a street is only a line, and all streets of a class used to have the same width, so houses stood in the asphalt along 65 km of streets. Now each street gets its place and its width from the houses beside it (`tools/street_room.py`). A street that runs too close to one side moves over by up to 3.6 m, slowly along its length. About 8,000 buildings that stuck out moved back to the line of their neighbours, by up to 4 m. Where houses really stand close together the asphalt gets narrower, down to 3.2 m, so there is always some pavement. Now about 1.3 km are left, nearly all in back lanes.
- **Wide streets:** streets with three or more lanes in OpenStreetMap have them in the game too, where the houses leave room: about 34 km, among them Damião de Góis, João Pedro Ribeiro and Fernão de Magalhães. Lines are painted between the lanes (`tools/street_marks.py`). A two-way street with four lanes has a double line in the middle and traffic in all four. With three or five, the lane in the middle stays empty.
- **One width from junction to junction (`tools/street_widths.py`):** OpenStreetMap notes the lanes of every short piece, with each lane for turning and each bus stop, so wide avenues kept getting wider and narrower. Eduardo saw it on Fernão de Magalhães. Now streets are cut at their junctions. Lanes only change there, and only where they stay changed for about 300 m. Main streets and all streets with three or more lanes keep one width along each stretch. Where an avenue splits into two carriageways, the asphalt widens towards the split. A one-way street with one lane in some places and two in others gets two, because it holds up the traffic otherwise. Roundabouts have lanes of their own, also where they carry the name of an avenue: with one lane fewer, a roundabout in Matosinhos blocked the metro for two minutes. On Fernão de Magalhães that makes 3 lanes, then 4, then 2 + 2, then 4.
- **What still varies:** back streets, because their houses stand closer together in some places. Wide streets get narrower beside a single house that is deep in their way, and at the ends of tunnels.
- **Checked by tests:** `tests/widths.test.ts` looks for houses in the asphalt everywhere, for the lanes of those three streets, for wide streets that change between two junctions, and for sudden changes of width. `tests/drops.test.ts` looks for places to fall, and `tests/kerbs.test.ts` for uneven sides, zigzags and slivers of ground hanging over a road, both over the whole city.

**The real trees of Porto**

- **Where:** the City of Porto publishes a list of all trees on public land, with the place, species and age of each: 71,634 of them (CC0, `data/porto-trees.json`). The game plants every one where it stands (`tools/planting.ts`). About 19,800 of them are in streets and 47,500 in parks and squares. For 4,300 there is no place, mostly because a house of the game is wider than the real one.
- **Streets:** about 610 streets have five trees or more, and all others have none or a few. Avenida dos Combatentes has them on the lawn in its middle, Fernão de Magalhães along its pavements, and Santa Catarina and Cedofeita have none. An earlier version guessed which streets have trees and planted 73,000. Eduardo found that far too many.
- **Gaia and Matosinhos** are not in the list. There, streets only have the trees that OpenStreetMap knows.
- **Fitting in:** streets of the game are a little wider or further to the side than the real ones, so trees may move up to 5 m, or straight to the kerb. They stand 60 cm from it or more, leave at least 95 cm for people to pass, and keep away from lamp posts.
- **Elsewhere:** lawns and woods that nobody has counted, and bare land behind houses, have groups of trees and bushes at random, at least 7 m from a street or behind a wall. That made 287,000 trees and bushes in all, against 121,000 before.
- **Shapes:** 19 kinds instead of 4, such as limes, planes, poplars, jacarandas, orange trees, dark red plums, cedars and pines bent by the wind (`src/city/treeForms.ts`). Each of the 343 species of the list gets the one that is most like it, and old trees are larger. Palms look like stone pines for now. No two crowns are quite the same, and none is wider than its place: leaves stay out of houses, and off the middle of the lanes, where the camera follows the car.
- **Solid:** trunks stop the car like lamp posts do. People walk around them.
- **Speed:** trees are drawn in quarters of a tile, so that most of those behind the camera cost nothing. On the RTX 3060 laptop card all trees together take at most 0.4 ms per frame. On built-in Intel graphics they take 1 to 2 ms, about 1 ms more than before.
- **Checked by tests:** `tests/greenery.test.ts` compares every tree beside a street with the two lists, measures its room, counts the shapes, and drives into 400 of them.

**Small flaws, everywhere**

- **How they were found:** several hundred pictures from all over the city, at street level and from above, and measurements of every square: the ground seen from above in pixels of 10 cm, everything built that touches nothing else, pictures of what lies behind holes, and pixels that change when nothing moves.
- **Scraps in the asphalt:** streets are painted one over the other, so thin strips and specks of pavement, cycle path or bare land were left between them, about 21 km in all. `tools/ground-patches.ts` paints over them after Blender. It also removes thin strips of asphalt in pavements. Even strips of 30 cm or more that divide a road stay, and so do small islands with a tree.
- **Lines on raised roads:** here and there the asphalt covered its own painted lines, which then had notches. The same tool lays those lines on the asphalt.
- **Bridges and overpasses:** their roads were drawn a touch nearer than they are, so the edge showed through the wall beside it as a broken black line. They now lie a touch behind it (`structure` in `src/city/materials.ts`).
- **Tunnels:** the walls now reach a little above the ceiling. There was a line of daylight between them. Ceilings no longer get specks of ink where their pieces meet.
- **Motorways:** where lines met at a junction, some were moved to different places. On the VCI a line folded back over itself, with a stub of barrier in the lane. Now every line ends exactly on the road it belongs to (`meet` in `tools/motorways.py`).
- **Garden walls:** the pieces of a wall share their corners, so no daylight shows between them. What a road leaves of a wall is only kept if it is at least 4 m long or joined to something.
- **Walls beside houses:** a garden wall that runs along the front of a house stops there, instead of sticking out of it by a hand's breadth, and one that ends at a house now touches it. This also holds for walls that make way for a road (`Fronts` in `tools/greenery.py`).
- **Shadows:** in shaded streets a thin line of sunlight ran along the foot of every house. The ground now has a margin of its own (`margin` in `src/city/light.ts`), and the line is gone, except for a few dots on the lowest graphics level.
- **Trees and boards:** trees that stood deep in the bank of a raised road are gone, and the notice boards at Campanhã station hang from the roof instead of floating. No trees grow on the tracks between the platforms any more.
- **Left as it is:** a few walls of houses in the asphalt of back lanes, and small steps between two carriageways of different heights.
- **Checked by a test:** `tests/flaws.test.ts` looks for all of these over the whole city.

**Buses and trams**

- **Where trams run:** the metro wherever it is above the ground, and the three lines of old trams: 1 by the river to Foz, 18 up to Carmo and 22 around the centre to Batalha. That is about 43 km of track, counted in both directions, from OpenStreetMap (`data/porto-rails.json`).
- **What was built (`tools/tram_tracks.py`):** rails in grass, stone, gravel or cobbles, platforms with shelters, masts and wires. The metro has its own bridge over the ring road, an underpass, and cuttings where its long tunnels begin. Tracks move along with the streets that were straightened before. Two station halls and a kiosk of the map stood right across the tracks. They are gone, and the stations have platforms with shelters instead.
- **Left out:** the metro below the ground. North of the upper deck of Luís I the trams turn back, because the street above their tunnel has to stay open for cars. Short tunnels below a single street are left out too, so there the trams cross the street.
- **Open to the car:** the player may drive on all tracks, of the metro and of the old trams, also where they have a strip of their own. For a while kerbs and bars kept cars off the metro, but Eduardo found them annoying, so they are gone. The other cars still keep off the metro: they follow the streets, and only cross its rails where a street does. Only the upper deck of Luís I is closed to cars, as it is in reality, with bollards and no-entry signs at both ends (`closed` in `data/map-limit.json`).
- **How trams drive (`src/traffic/trams.ts`):** 39 of them are always on their way, also where nobody looks. They stop at every stop, change cabs at the end of a line, and wait for each other where there is only one track. In an hour the longest of these waits is about three minutes, on line 1.
- **Who goes first:** trams do. Cars wait in front of the tracks, and only cross when there is room behind them. A tram brakes and rings its bell for a car on the rails. If it is stuck for some seconds, it lets the cars out first. If it stands nose to nose with a car that cannot get out, it backs up 2.5 m, as long as nobody is behind it. If that was not enough, it backs up further the next time, up to 10 m. Trams cannot be pushed away, so hitting one hurts the package.
- **Buses:** one in about 14 vehicles on the streets that have bus lines in reality (`data/porto-buses.json`). They stay on those streets, but keep out of one-way streets with a single lane, as Eduardo asked. They stop at the bus stops on their way and wait for people to get on. That is 977 of the 1,626 stops on the map. They are also the longest thing in the traffic, so they need wide bends.
- **People** wait at the stops, and keep off the tracks when a tram comes.
- **Own designs:** the vehicles are invented and carry no names, numbers or signs of a real company. Some have colours like those seen in Porto.
- **Traffic jams:** buses and trams made some old jams worse, because cars at a crossing could wait for each other in a ring. Now the game looks for such rings, and one of the cars goes first (`rings` in `src/traffic/traffic.ts`). Cars that try to pass each other in a tight place first check that there is room beyond.
- **Jams that never cleared:** with the most cars, traffic by the river in Massarelos could lock up for good. Three things were wrong. Cars followed a rolling queue onto a junction, and then stood there when the queue stopped. In a ring, nobody got another turn after a car whose turn it was could not move. And rings of more than 14 cars, for example all around a roundabout, were not found. Now a car only enters a junction if it still fits in behind it when everybody ahead has stopped at the next stop line (`room`), unless it has waited for 15 seconds, and rings of any length get their turns.
- **What that changed:** in 16 fresh trials of four minutes in Massarelos, 1.5% of the cars stood still for 25 seconds or more, instead of 6.2%, and 5.5% in the worst trial, instead of 19.4%. No tram waited for a minute. Brito Capelo flows better too. On the avenue in Gaia a few more cars wait at junctions: 59% move, instead of 63%. By the river in Massarelos, heavy traffic is still slow, and now and then a tram waits longer than a minute.
- **Checked by a test:** `tests/traffic.test.ts` puts cars in rings of 5 and 18, and looks whether somebody gets out.
- **Left as it is:** in a few places a tram climbs more steeply than a real one could, because its track lies on the ground beside a steep street.
- **Checked by a test:** `tests/trams.test.ts` looks at every metre of the tracks, lets all trams run for an hour, mixes them with heavy traffic at seven places, and drives the player's car into them from all sides. `tests/openTracks.test.ts` drives the car onto the tracks everywhere, tries to get onto the upper deck of Luís I from all streets and tracks near its ends, and watches the other cars all along the metro.

**Traffic signs**

- **Which ones (`tools/signs.ts`):** stop, give way, no entry, one-way street, pedestrian crossing, roundabout and speed limit, drawn like the Portuguese ones. Stop and give-way signs come from OpenStreetMap (`data/porto-signs.json`), and those of crossings stand beside the stripes. The others follow from the one-way streets, roundabouts and speed limits.
- **Not too many:** about 2,300 in the whole city. Signs of the same kind keep far apart, and never more than a few stand in one place.
- **Where they stand:** on the pavement at the right-hand side, facing the drivers, away from doors, lamp posts, bus stops and tracks. They are solid, like the lamp posts, and fall over at a lower speed.
- **Checked by a test:** `tests/signs.test.ts` looks at every sign: on the ground, beside its street, turned the right way, and saying what is true for that street.
- **Left out:** signs with words or numbers of roads.

**More landmarks**

- **Downtown (`tools/landmarks_baixa.py`):** the churches of Carmo and Carmelitas with the narrow house between them, the fountain of the lions, the statue of Dom Pedro IV, Congregados, Trindade, Lapa, the Capela das Almas with its blue tiles, and the Coliseu with its tall lit tower.
- **Praça do Infante and the river (`tools/landmarks_ribeira.py`):** the Palácio da Bolsa with its glass-roofed courtyard, the church of São Francisco, the red iron market of Ferreira Borges with its double stairs, the monument to Infante Dom Henrique, and the long Alfândega.
- **Further west (`tools/landmarks_west.py`):** the Bom Sucesso market with its curved glass front, and the church of Foz.
- **Made the same way** as the other areas: outlines from OpenStreetMap, looks from photographs that were only looked at, no names or coats of arms. The pictures on the tiles are free inventions in the same blue. The backs of most of these buildings, the roofs of the Alfândega and many heights are estimates.
- **Places:** packages can go to nine of them, so there are now 28 well-known places.
- **Rows of dark dots** above square windows, seen from the street, are gone. The modelling kit now closes the gap there, for all landmarks.
- **Cost:** about 82,000 triangles together, and about 1 ms more per frame on built-in Intel graphics, where the readings themselves vary by 2 to 3 ms. On a strong graphics card there is no difference.
- **Checks:** the same as for the other areas, for all sixteen. The rest of the city was compared with the map before, and stayed as it was.
- **Two faults in `npm run map`:** on a fresh map the steps after Blender stopped, because they expected the list of crossings that is only written later. And a game server that was sending a file kept the new map from being put in place. Both are mended.
- **Still plain:** the modern part of the Santo António hospital, the mill and the Military Museum in Campanhã, the cranes at Leixões, the library in Matosinhos, and the church of Cedofeita.

**Six more landmarks**

- **In the north and east (`tools/landmarks_north.py`):** the metro station of Trindade as a long white box with grass on its roof, the barracks on Praça da República, the public library beside São Lázaro with its cloister, the tall Edifício Miradouro, and the campus of the Faculty of Engineering in five parts, with its galleries, bridges and library tower.
- **The wall of Serra do Pilar (`tools/terraces.py`, `tools/landmarks_gaia.py`):** the survey has the terrace of the monastery 22 m above the avenue, but the smoothing of the ground had made a slope of it. Now the terrace is level, with the granite wall and its rows of deep niches around it, and the round church stands about 10 m higher than before. Rampa do Infante Santo climbs along the wall, and the player can drive up to the view.
- **Made the same way** as the others. Works of art, logos, signs and coats of arms are left out. The backs, the courtyards and some heights are estimates.
- **Places:** packages can go to four of them, so there are now 32 well-known places.
- **Cost:** about 46,000 triangles together. The whole round, with its trees, houses and kerbs, makes the map 3 MB larger. The speed has not been measured yet.
- **Older neighbours (`touching` in `tools/old_town.py`):** a house that touches an old landmark now looks old as well, with lime-washed walls, granite window frames and a clay roof, or a stone front if it has five storeys or more. `tests/facades.test.ts` checks it.
- **Trees in the gardens (`tools/planting.ts`):** a mistake in the code took ten whole squares of the map for houses, so none of the trees that the city has counted there were planted. The garden of São Lázaro lost all of its 75 that way. That is mended, and gardens and parks where nobody has counted any trees get some too. `tests/greenery.test.ts` checks every larger garden.

**Pedestrian crossings**

- **Where they are:** about 4,200 crossings with white stripes, at the places OpenStreetMap has them. Where it does not say whether a crossing has stripes, only the larger streets get them, which is a guess.
- **How they fit (`tools/crossings.ts`):** the streets of the game were straightened, so each crossing moves along its street, 60 cm on average, until there is pavement at both ends. The stripes reach from kerb to kerb, and the other lines of the road stop before them.
- **Nobody parks there:** almost 600 parked cars would have stood on the stripes or right beside them.
- **People use them (`src/people/walks.ts`):** about 88% of the crossings can be used, because there is room to stand at both ends. About half of the people who come past one go over. Where there are stripes within 40 m, nobody crosses the same street anywhere else. In streets without stripes, people cross at the corners as before.
- **Cars let them (`src/traffic/traffic.ts`):** drivers and buses stop just before the stripes for somebody who waits or is on the way over, and brake gently for it. After 8 seconds it is the turn of the car, so streets with many people do not jam. Trams do not stop.
- **The stripes stay free:** cars almost always stay in front of them if there is no room behind, or if they have to wait at the junction after them.
- **The player:** nobody steps out in front of the player's car. Whoever stops before a crossing lets people go over, but does not have to.
- **Left out:** crossings on bridges, in sharp bends and in the middle of junctions.
- **Checked by a test:** `tests/crossings.test.ts` looks at every crossing, and watches people and cars at six busy places.

**Birds**

- **Pigeons** sit in small flocks in squares, pedestrian streets and beside quiet streets. They walk about, peck and coo. **Seagulls** stand near the river and the sea, and more of them circle in the air there. A few also fly over the rest of the city, and over the river behind the title.
- **They get out of the way:** a car that comes close, or a horn, makes them fly up with a clatter of wings, over the roofs, and land somewhere else. No bird is ever hit: one that is still too close jumps over the car.
- **At night** nearly all of them are gone. With simple graphics there are fewer.
- **Checked by a test:** `tests/birds.test.ts` scares 84 flocks at seven places by car and by horn. Birds land again on free ground, not in the water, on the tracks or in walls, and cost less than a tenth of a millisecond per frame.

**The Gaia end of Luís I**

- The Blender map had one block, 34 m high, drawn around all the houses of the hotel on the slope there, so it stood over the tracks. It is gone, and the houses inside it stay (`tools/mended_buildings.py`). The two uppermost ones were too high as well, because their twelve floors go down the slope and not up. How far they look over the deck is an estimate.
- `tests/flaws.test.ts` now checks that no house stands over a bridge or the tracks anywhere in the city.

**Four cameras**

- **The views** (`src/camera.ts`): behind the car, more than twice as far back, from about 37 m above looking steeply down, and from the bonnet. One key goes through them, and the game remembers the last one.
- **Below a roof:** in tunnels and under bridges the two higher views come down behind the car in time, and go up again when the whole way is open.
- **Between houses:** the view from above moves further over the car when a house is in the way, and the others come closer.
- **Checked by a test:** `tests/camera.test.ts` drives six routes with each view and looks at about 1,200 places in the old town. A wall or a ceiling never hides the car on the routes, and in 4 places at most in the old town.

### Next: a livelier game
Asked for by Eduardo on 29 December 2026.

**Things that break: built**

- **How it works** (`src/city/breakable.ts`): lamp posts, traffic signs, café tables and carts give way when the car is fast enough. Below that speed they stop it. Trees and walls never give way. Each kind of thing has one number for how sturdy it is.
- **Speeds needed,** in km/h. The same energy breaks a thing, so a heavier car needs less speed:

| | City car | Hatchback | Estate | Small van | Large van |
|---|---|---|---|---|---|
| Lamp post | 40 | 36 | 33 | 31 | 26 |
| Cart | 26 | 23 | 21 | 20 | 17 |
| Traffic sign | 22 | 20 | 18 | 17 | 14 |
| Café table, parasol | 11 | 10 | 9 | 9 | 7 |
| Chair | 5 | 5 | 4 | 4 | 3 |

- **How they fall** (`src/city/wrecks.ts`): below about 47 km/h they topple forwards. Above it they are torn off and fly over the car. They roll down slopes, bounce off walls, and then lie in the street without being in the way. A broken lamp gives no light. Tables and chairs are light and fly earlier, carts only topple. At most 70 things lie around.
- **Standing again:** after 45 seconds, when the player is 60 m away and does not see it. It happens at once beyond 430 m.
- **Look and sound** (`src/city/debris.ts`): a yellow star like in a comic book, some sparks, and the clang of a hollow post, or the clatter of chairs and cups.
- **What it costs:** the car loses a third of the speed that was needed. A lamp post also costs the packages up to 3% of their condition, and nearly nothing in the large van. A sign does them no harm. At the end of the shift there is a bill for the damage: €1 for a lamp post, €0.50 for a sign, a table or a parasol, and €3 for a cart. Chairs come free with the table. It is never more than €10 or a quarter of the day's money. Claude chose these numbers. Dona Odete has something to say about the first post or sign of the day, and about the first table or cart.
- **Checked by a test:** `tests/breaking.test.ts` hits about 1,400 lamp posts and signs all over the city, from both sides, at 60 and at 13.5 km/h, and follows 812 of them until they lie still. None goes through a wall or ends up more than 24 m away. It also drives into 228 tables and carts at 45 km/h: all fall, and all 64 carts that it tries at 8 km/h stop the car.

**Carts and café tables: built**

- **Real cafés:** `data/porto-cafes.json` has 3,056 cafés, restaurants, bars and kiosks from OpenStreetMap, 380 of them with tables outside and 65 terraces. 1,650 tables stand at 710 of them: at the terraces, at the ones with tables outside, and at some of those where nobody has said. 319 got none, because there is no room. The names are not in the game.
- **Carts are invented,** because the data has none: 93 with chestnuts, ice cream or flowers, on squares, in streets without cars and in parks near well-known places, and along the sea. They are at least 260 m apart.
- **Enough space** (`tools/cafes.ts`): everything stands on nearly level ground, clear of doors, trees, posts, crossings and bus stops. At least 1.3 m of pavement stays free beside the asphalt, and nobody has to walk through a table.
- **Guests:** somebody sits at more than half of the tables around the player, fewer at night. Each cart has somebody who sells, and often customers. Up to 50 guests come on top of the people who walk, fewer at the lighter graphics levels.
- **They run away:** when the car comes for a table, everybody there gets up, half a second earlier than people on foot. The car never touches them. They come back if their table still stands. Otherwise they walk away.
- **Checked by a test:** `tests/cafes.test.ts` checks the room around every table and cart, watches people walk among them, and drives at 121 of them at 7 to 120 km/h. 581 guests got up, and none was touched.

**The horn: built**

- **Cars in front** hear it up to 34 m away. About seven in ten make room: they move to the right as far as the kerb or the parked cars allow, slow down until the player has passed, and move back. Where a street has no room they drive faster instead. At bends and junctions they stay in their lane. Some of the others blow their horn back. Buses take no notice.
- **Checked by a test:** `tests/horn.test.ts` follows cars at busy places all over the city. More than half moved over, by 1.8 m on average, without touching posts, walls or parked cars.

**Nicer tunnels: built**

- **Paint:** the walls of all 46 tunnels have pale tiles with a design in two colours: stripes, waves, zigzags, or blue and white azulejos. There are five pairs of colours, so tunnels near each other look different, and both tubes of one tunnel look the same. The Ribeira tunnel has the azulejos, Almadas blue waves, Antas blue and yellow zigzags, and Goelas de Pau teal waves. A beam in the colour of the tunnel lies over all 86 entrances.
- **Lines:** a white line at both edges of the road, which goes on up the ramps, and one in the middle where traffic goes both ways. Motorways had their lines already.
- **Lamps:** long lamps every 14 m, 438 in total, in two rows where the road is wide. Each throws a warm cone on the walls, the ceiling and the road. The player's car and the traffic get brighter as they pass below one.
- **How it works:** `tools/tunnels.ts` runs near the end when the map is built and takes 5 seconds. It gives every point of a tunnel two numbers, how far along and how high above the road it is, and the game paints the designs from those (`src/city/tunnelPaint.ts`). So it needs no pictures, makes the map only 1.2 MB larger, and a view inside a tunnel takes less than 5 ms to draw.
- **Metro tunnels** stay plain.
- **Checked by a test:** `tests/tunnelPaint.test.ts` checks the 16,416 pieces of wall, the light at 1,369 places, the lines at both sides of the road, and the beam over every entrance.

**Upgrades for each car, and the estate for sale: built**

- The rules and prices are under “Upgrades” above. The estate costs €280. The boss has something to say about it, and new lines for the second and third car that gets the same upgrade.
- **To judge while playing:** the prices, and whether the estate is worth its own. The computer earns about as much with it as with the hatchback. What the player pays for is that packages suffer a quarter less, and that weight matters less.
- **A fault seen on the way:** a bus that stopped right behind the player hid the car, because the camera was then inside the bus or behind its roof. Fixed, see below.

**Nothing hides the player's car: built**

- **The rule (`src/traffic/inTheWay.ts`):** a bus, tram or van between the camera and the player's car is not drawn, and only its shadow stays on the road. It is still there: the car can hit it, and looking to the side shows it. It comes back when it is well out of the way, so that it does not flicker. This does not apply to the driver's view and the title screen.
- **Ordinary cars** always stay, because the camera looks over them.
- **The tree in the way is not drawn** (`src/city/treesInTheWay.ts`): only a tree that hides at least a fifth of the car goes, at once and as a whole. All the others keep their size. It comes back when its place is out of the picture, so nobody sees it return. Its shadow stays. In the first version, trees got smaller as they came near the line of sight, and Eduardo did not like to see them move (1 January 2027). `tests/treesInTheWay.test.ts` compares the rule with the real shapes of 27,000 trees, and drives along real streets close to the kerb and through the city park. There, 4 to 13 trees go in each kilometre. Without the rule, more than half of the car was hidden in 139 of 6,132 pictures, and now it is in none.
- **Checked by a test:** `tests/inTheWay.test.ts` puts every kind of vehicle around each of the five cars, in three views, and measures on the real shapes how much of the player's car can be seen. It was also tried with real buses in the traffic.

**The Silo Auto, with a ramp up to the roof: built**

- **Outside (`tools/car_park.py`):** the round car park on Rua das Carvalheiras, as photographs show it: bands of concrete around seven open storeys, a green strip under the edge of the roof, the stair tower, the petrol station in front of the doors, and the ramp on pillars with a yellow rail that comes in from the street above.
- **Inside:** two floors wind around each other like the threads of a double screw. One begins at the doors in the south, the other opposite, and both end on the roof. All of it can be driven, with parked cars, painted lines, floor numbers, arrows to the way out, and lamps that shine on the car like in the tunnels. The drive from the doors to the roof takes a little under a minute.
- **Packages:** some go to “Silo Auto, on the roof”. A package counts as delivered only on the right floor. The GPS, the small map and the street name know which floor the car is on. Other cars, people and birds stay outside.
- **Two things differ from the real building:** its roof covers everything, but in the game it only covers the middle, so that there is a view over the city. No plan of the inside was found, so the ramps and the parking places are made for the game.
- **Checked by a test:** in `tests/silo.test.ts` all five cars drive up and down through every entrance without touching a wall, and 224 cars are thrown against the parapets of every floor.

**Fifteen more landmarks: built**

- **Downtown (`tools/landmarks_town.py`):** the Lello bookshop, the old prison (Cadeia da Relação), the university rectorate, Cinema Batalha, Rivoli and Casa do Infante.
- **On the slope to the river (`tools/landmarks_slope.py`):** the longest piece of the Fernandina wall that still stands, with its three towers on the rock, and beside it the funicular of Guindais. Its cabin really goes up and down, about once a minute, and stays level on the way (`src/city/funicular.ts`). The upper station at Batalha is left out: in the game the line ends where it goes into the hill.
- **Further out (`tools/landmarks_further.py`):** the church on Praça do Marquês, the church of Cedofeita, the Palace of Justice, the São João hospital, the Burgo tower, the planetarium, the Harmonia mill and the Military Museum.
- **How exact they are:** outlines and places come from OpenStreetMap, the look from photographs on Wikimedia Commons, and most heights are estimates from those photographs. Where the real buildings have works of art on their fronts, such as the relief on the Palace of Justice, there is a plain field of stone blocks.
- **Packages** also go to thirteen of them. The cinema and the church at Marquês are left out, because packages already go to their squares.
- **Out of reach:** the cranes at Leixões and the wine quarter above Gaia lie behind the edge of the map, so they are not built.
- **Checked by a test:** `tests/landmarks.test.ts` like all others, and `tests/funicular.test.ts` for the cabin.

**Palácio Atlântico: built (`tools/landmarks_town.py`)**

- **What was wrong:** the building on the south side of Praça de Dom João I looked broken, because the Blender map has only its columns, its top floor and its back walls. Its whole front was missing.
- **Now:** a model of its own, with the tall front of seven bays standing on eight columns and the open gallery behind them. The columns are solid, and a car that drives straight fits through the gallery from end to end. The paintings on the ceiling of the gallery are works of art, so they are left out.

**Seven more landmarks: built (`tools/landmarks_palaces.py`)**

- **Downtown:** the Paço Episcopal beside the cathedral, with its granite doorway and the dome over its stairs; the Palácio das Cardosas at the foot of the Aliados, 29 windows wide, with the house behind it on Largo dos Lóios; and the garage of O Comércio do Porto, with its round tower above the way in.
- **Further west:** the museum Soares dos Reis with its red upper floor and stone vases, the dark pink Casa Andresen in the botanical garden, the faculty of architecture with its four white towers, its long wing and the round library, and the Tram Museum in the old power station by the river, with the wooden sheds where the trams go in.
- **How exact they are:** outlines and places come from OpenStreetMap, the look from photographs on Wikimedia Commons, and most heights are estimates from those photographs. Coats of arms, the relief on the gable of the museum and the letters on the garage and the Tram Museum are left out.
- **Packages** go to all seven. The yard in front of the Tram Museum is paved and open, so a car can drive up to its doors. The two houses beside the museum Soares dos Reis look old now as well.
- **Checked by a test:** `tests/landmarks.test.ts` like all others.

**Busy places: built**

- **What it is:** more people in the parts of the city that are busy in reality, such as Ribeira, Rua de Santa Catarina and the Pólo Universitário. Around the player there are up to about 220 instead of 110 there, at the best level of the graphics. They also stay closer to the player, within 85 to 100 m instead of 120, so that one sees them.
- **Where (`tools/busy.ts`, `src/people/bustle.ts`):** worked out from the files of OpenStreetMap that were here already, not guessed. There are three kinds of places: 3,045 cafés, restaurants and bars; 102 faculties, schools and hospitals, most of them known from the names of the stops in front of them; and stations and bus stops by the number of their lines. The tool runs last when the map is built and takes a second.
- **When:** cafés fill up for lunch and in the evening, and stay busy until late. Campuses and hospitals are full during the day and empty at night. Stations are fullest at rush hour.
- **Service roads:** the small roads of a campus or a hospital have no pavement, so nobody walked there before. Now people walk beside them where the ground is free and level.
- **Traffic:** where it is busy, a smaller share of the people goes over the stripes. At six busy places the cars are about as fast as before.
- **Quiet landmarks:** few people come to the Harmonia mill, the Military Museum, the planetarium, the Burgo tower, the Palace of Justice and the barracks.
- **Checked by a test:** `tests/bustle.test.ts` for where and when, for the room to draw everybody, and that nobody vanishes before the eyes of the player. The older tests of people, crossings and pedestrian streets run with these crowds too.

**Tips for daring driving: built (first version, `src/game/daring.ts`)**

- **What earns a tip:** with packages on board, passing a moving car or a tram with less than 70 cm between them, sliding for more than 10 m, and jumping more than 5 m. Close passes pay €0.30 to €0.90, slides €0.30 to €1, and jumps €0.60 to €2.
- **When it is paid:** the tip grows on the card of the package, up to €5, and the next customer pays it. A crash, something knocked over or a bath in the river loses all of it. A gentle touch does not, and neither does the landing after a jump, unless it is very hard.
- **No tricks:** cars that keep to their lanes pass each other at 90 cm or more, so ordinary driving earns nothing. The same car counts again only after 15 seconds, and slides and jumps in the same place only after 45. Being close to people never earns anything.
- **Jumps are new:** cars used to stick to the road over every hilltop. Now they take off when they are fast enough, over hilltops and down stairs. In the air they can hardly be steered. The packages feel a hard landing.
- **Jumps are rare:** the roads are smooth, so there are only a few dozen places for them on the main roads. At about 100 km/h, a test driver found a jump every 20 km. Ramps could make them a bigger part of the game.
- **On the screen:** what was done and what it earned, in yellow under the messages, with a sound of its own. The day ends with a line for these tips. Dona Odete comments on the first one of each day. While just driving around, slides and jumps are measured too, but nobody pays.
- **Checked by a test:** `tests/daring.test.ts`.
- **Still open:** the amounts are first guesses, to be tuned after Eduardo has played.
- **Ledges in the roads: mended (`tools/ledges.py`).** There were 12 places in 931 km of street where the road rose or fell 0.5 to 1.2 m within a car's length, so the car bumped or hopped. Most were at the end of a street below a cliff, because the ground has one height every ten metres and the cliff's slope reached into the street.
  - Dead ends now stop 0.5 to 3 m sooner, before the slope begins.
  - Elsewhere, only the few points of the ground around the place move, so that the street keeps an even slope. Other streets keep their height: only 53 of 306,000 road points changed by more than 30 cm, all of them at the mended places.
  - Where that is not enough, the street moves up to half a metre away from the cliff beside it (Calçada da Serra). Junctions never move.
  - One corner of Rua de Cabo Simão is placed by hand (`CORNERS`), because only one place there is clear of both the cliff and a house.
  - At the mouth of the tunnel at Goelas de Pau the ground rises evenly, and so does the floor of the tunnel below it.
  - Old streets that really are steep, such as Calçada da Serra, stay steep, but evenly so.
  - Light lines across the road where a ramp begins or ends: gone (`recolour` in `tools/road_sheets.py`). 46 of the 104 were a rounding error. Of the other 58, six were pale patches in the lanes, where two ramps begin side by side. A few kerbs across the mouth of a street, which that count had missed, are gone too. The other 52 stay. The larger ones belong there: pavement where a road gets narrower or where a street ends, and kerbs between a street and the ramp beside it. The rest are small, at the edge of a lane.
  - A slit in the ground beside the tunnel mouth at Rua de Camilo Castelo Branco is closed by hand with pavement (`FILL`).
  - `tests/flaws.test.ts` looks for light lines near the middle of every road.
  - `tests/ledges.test.ts` looks along every street of the city.

**Special packages: built (first version, `src/game/special.ts`)**

- **Francesinha:** stays hot for the first 40% of its time and then cools down, to 55% when the time is up. The time for the other packages allows for taking it first.
- **Wedding cake:** loses some of its condition in hard corners. Up to about 16 km/h even the tightest corner is safe.
- **Sleeping rooster:** wakes up when the car stands still for more than 3.2 seconds, and loses 5% for every second until it drives on. A warning comes after 1.4 seconds.
- **Piano:** needs a van, weighs a lot, breaks easily and pays best. It has no other rule.
- **Late wedding guest (1 January 2027):** the opposite of careful. Her mood begins at 70%. It drops by 1.8% a second when the car is slower than 22 km/h for more than 3.5 seconds, rises slowly above 47 km/h, and rises by 8% with every close pass, slide or jump. Short stops cost nothing. She goes straight to her address, and her time is a little tight.
- **Old port (1 January 2027):** loses up to 5% for every second off the road, and some with every jump and every hilltop that is taken too fast. Below about 15 km/h it does not mind. Most streets have no kerbs in the game, so leaving the road counts instead.
- **Grandfather clock (1 January 2027):** wants gentle starts and gentle brakes. With the clock on board, full power from a standstill costs about 4%, and full brakes from 45 km/h about 6%. Half as much on a gamepad, or short taps on the keys, cost nothing.
- **Beehive (1 January 2027):** the horn, a knock or something that is run over brings the bees out for 5 seconds, which costs 2.5% a second. Everybody within 15 metres runs away.
- **When they come:** from day 2, one in every round that is collected, if it fits, up to two a day in a car and three in a van (Eduardo's limit, `specialMost`). It is never among the packages that are in the car in the morning, nor among those of a shop. The ones that are new to the player come first, and none comes twice on a day. The arrow points to it first, but the player can choose another.
- **What breaking a rule costs:** condition, and so pay. A rule never takes a package below 20%. Only a crash can ruin one.
- **On the screen:** each has a model on the roof that shows how it is doing: steam, a leaning cake, a rooster that sleeps or crows, a barrel that rocks and drips, a clock that shows the time in the city until it goes wrong, and bees around their hive. The wedding guest leans out of the window and waves, and only her luggage is on the roof. The card shows the rule and names what the bar measures. Dona Odete explains each one the first time. On day 4 she mentions the pianos to those who have no van.
- **Sounds:** a crow, a cluck, a squelch for the cake and jangling strings when the piano is knocked. For the new ones: wine that runs up and down, a clock that strikes wrong, a cloud of bees, a grumble and a cheer.
- **Checked by a test:** `tests/special.test.ts`.
- **Measured with the computer driving, without traffic:** a day earns the same as before, give or take €6. Most special packages arrive at 80 to 100%. In traffic, a francesinha that takes nearly all of its time arrives at about 56%. With all eight kinds, a day still earns about the same (€106 instead of €112 in the hatchback, €127 both ways in the van), so prices stay as they are. Of the new ones, the port and the bees always arrived at 100%, the clock at 60 to 96% and the guest at 62 to 100%, except one clock that the computer drove into a wall and a lamp post.
- **Still open:** pay and strictness are first guesses, to be tuned after Eduardo has played. Nobody has listened to the sounds yet.

**Different days: built (first version, `src/game/days.ts`)**

- **What Eduardo chose:** rain, river fog and roadworks. A match at the stadium and the night of São João were offered and not wanted.
- **When they come:** the days follow a round of 27, three for each starting place, and about half of them are ordinary. Days 1 and 2 always are. Rain comes first on day 3, roadworks on day 5 and fog on day 7. The same kind never comes twice in a row. Fog only comes when the day starts by the river or the sea.
- **How the player knows:** the results of the day before and the garage say what is coming. Dona Odete talks about it in the morning, and explains each kind the first time.
- **Rain** (`src/city/weather.ts`, `src/city/rain.ts`): tyres hold 30% less and the brakes are 30% weaker. From 54 km/h the car needs 11.7 m to stop instead of 8.3 m. Streets are dark and shiny with puddles, lamps are on, drops run down the picture, and most people carry umbrellas. Nobody sits at the café tables, and there are fewer birds. It is dry in tunnels.
- **River fog:** thick at the height of the river, thin at the Aliados, and gone in Boavista and Antas. From the hills one looks down on it. A foghorn sounds now and then.
- **Roadworks** (`src/city/roadworks.ts`, `src/city/worksKit.ts`): 14 to 24 streets are closed, on the ways that packages would take that day. The same day always has the same ones. Barriers with signs and blinking lamps stand at both ends, with a small digger, a trench, sand, pipes and people in helmets between them. Both maps show the closed streets.
- **Never annoying:** a street only closes if there is a way around it that takes about two minutes at most. Main roads, bridges, tunnels, streets with buses or trams, depots, landmarks, shops and the streets of regular customers always stay open. Packages never go to a closed street, and the GPS knows the way around.
- **Going through anyway:** barriers give way like café tables, from about 17 km/h in the city car and 11 km/h in the large van. Each costs €1, and Dona Odete has something to say about it. The digger, the sand and the pipes don't give way.
- **Checked by a test:** `tests/days.test.ts`.
- **Measured with the computer driving, without traffic:** a day earns the same on each kind of day, give or take €2, and no package came late. About one route in six meets a closed street. The way around then takes 10 seconds longer in the middle, and 101 seconds at most.
- **Still open:** how slippery and how thick is right, to be tuned after Eduardo has played. Nobody has listened to the rain and the foghorn yet.

**Timed runs: built (first version, `src/game/runs.ts`)**

- **What they are:** from one place to another against the clock, by any way the player likes. Some have places to drive through on the way, in a fixed order. Nothing has to be delivered, and nobody has to stop.
- **The eight runs:**

  | Run | From, through, to | Length | Gold, silver, bronze |
  |---|---|---|---|
  | Up to the roof | Batalha, Silo Auto (top floor) | 1.8 km | 2:10, 2:25, 2:55 |
  | The old streets | Cathedral, Palácio da Bolsa, Clérigos, City Hall | 2.7 km | 2:45, 3:10, 4:00 |
  | Late for class | São Bento, Faculty of Engineering | 4.6 km | 4:05, 4:50, 6:20 |
  | Two bridges | Beira-Rio market, Luís I bridge (below), Infante bridge, Serra do Pilar | 4.4 km | 4:00, 4:45, 6:10 |
  | Catch the train | Casa da Música, Campanhã station | 5.4 km | 4:40, 5:35, 7:20 |
  | Along the sea | Matosinhos market, Castelo do Queijo, Foz church | 6.2 km | 5:35, 6:35, 8:40 |
  | The ring road | Arrábida bridge, Freixo bridge | 11.0 km | 5:30, 6:40, 9:00 |
  | Right across town | Foz church, Campanhã station | 8.2 km | 6:30, 7:55, 10:50 |

- **Always the same:** each run has its own hour of the day, fair weather and light traffic, whatever the setting says. So one try can be compared with another. The clock stands still while the game is paused or the map is open.
- **The ghost** (`src/game/ghost.ts`, `src/car/ghostCar.ts`): the best try drives along as a pale blue car, in whatever it was driven with. Nothing can touch it, and it fades when it is close to the player.
- **On the screen:** a card with the arrow, the clock, the best medal that can still be had and the best time. At each checkpoint it says how far ahead or behind the best try the player is. The results show the medal, the times and a word from Dona Odete.
- **Where to find them:** on the title screen, in the garage and in the pause menu while driving around. All cars and their upgrades count, and all runs are open from the start.
- **What is kept:** the best time of each run, with the car and the ghost. Starting again from day 1 leaves them alone. Medals bring no money.
- **Checked by a test:** `tests/runs.test.ts`. In `tests/runsDrive.test.ts` the computer drives all of them with the hatchback as it leaves the garage. It gets gold when it drives fast and bronze when it drives calmly.
- **Measured:** the choice of car changes the time of the computer by a few percent only. The ghost costs about half a millisecond per frame.
- **Still open:** the medal times come from the computer, in empty streets. They are to be tuned after Eduardo has played. Nobody has listened to the countdown yet.

**Things to find: built (first version, `src/game/tiles.ts`)**

- **What they are:** 24 painted tiles hang in the city, six in each of four parts: the old town, the north and the east, the way down to the sea, and Gaia. Dona Odete's grandfather painted them and hung them up, so that her grandmother would go for walks with him.
- **Where they hang:** in alleys, at the end of small streets, at viewpoints and on the top floor of Silo Auto, between 1 and 11 km from Aliados. Each picture goes with its place: a cat by the Codeçal stairs, a boat at Areinho, washing in Afurada. All streets are real ones, and all clues fit their names or what is there.
- **Finding one:** each turns slowly above the road and can be seen at night too. Driving up to it is enough, also during a shift. It pays €5 into the savings. During timed runs there are none.
- **The album:** on the title screen and in the pause menu. It shows the tiles that were found, and a clue for each of the others from the grandfather's notebook.
- **For those who don't know Porto:** a button in the album marks a part of the city on both maps, about 500 m across, with the tile somewhere in it. When a tile is closer than 130 m, the small map shows it. The large map shows all those that were found.
- **What they are for:** all six of one part bring a paint with a pattern for every car and van: tiles, the waves of Portuguese pavements, the stripes of a beach tent, or grapes. The pattern is only on the roof, and the rest is painted in the plain colour below it (Eduardo's wish). The filigree of the next section works the same way. In the garage the camera goes up for these paints, so that the roof can be seen. The patterns are worked out for every pixel (`src/car/patterns.ts`), so they need no pictures.
- **Dona Odete** tells the story after the first tile, and says something after each complete part and after the last one.
- **What is kept:** the tiles that were found. Starting again from day 1 leaves them alone.
- **Checked by a test:** in `tests/tiles.test.ts` the computer drives up to every tile, with the hatchback or the large van.
- **Still open:** whether the clues are too easy or too hard, to be seen after Eduardo has played. Some clues mention local history, such as the cannons at Vitória or the old lighthouse at Monte da Luz. They were written from general knowledge, and Eduardo should say if one is wrong. Nobody has listened to the sound of a found tile yet.

**A name in every quarter: built (first version, `src/game/quarters.ts`)**

- **Eleven quarters:** Ribeira, Baixa, Cedofeita, Bonfim, Campanhã, Paranhos, Ramalde, Lordelo, Foz, Matosinhos and Gaia. Their borders are the real ones of the parishes, from OpenStreetMap: in Porto those from before 2013, which people still use. Small parishes are joined, such as Sé, São Nicolau and Miragaia in Ribeira. Rio Tinto, Pedrouços and Valbom, at the edge of the map, belong to none. That is 865 of 12,019 addresses.
- **Good words:** a package that arrives in time and in a condition over 98% brings one, and two if it is for a regular customer. What counts is the number on the screen, so it has to show 99% or 100%. They are never lost. The stars come at 1, 3 and 7 good words.
- **One new star a day**, in the whole city. After that, the next star of every quarter stays one good word away until the next day. Eduardo asked for both rules, because the stars came too fast.
- **What stars bring:** each adds 7% of the pay to the tip in that quarter. With two, a shop there sends its packages with the player, once a day at most, and pays a quarter more. The third brings a present of €25. Three stars in all eleven bring a paint for the cars: golden filigree hearts on the roof of a black car.
- **Eleven shops**, all invented: a guitar maker, a stationer, a gallery, a pottery, a bakery, a pharmacy, a repair shop, a florist, a pastry shop, a cannery and a port cellar. Six of the names were looked up on the web, and no real shop turned up. Port wine and tinned sardines are new packages.
- **On the street:** people on the pavements wave when the player is known in their quarter: 8% of those who see the car with one star, 16% with two and 24% with three.
- **On the screen:** the quarter and its stars stand beside the name of the street. A new star brings a card, a jingle and a line from Dona Odete. The results of the day say where people are talking. “Customers” has a second page with a map of the city, coloured by stars, and what is missing for the next one.
- **Work everywhere:** before, packages hardly ever went to Ramalde, Campanhã, Paranhos or Cedofeita. Now half of the ordinary ones go to the quarter around where the player is least known. There are two more places to start, Paranhos and Ramalde, which makes nine. And there are two more regular customers, sixteen in all: Lurdes runs the lost property office at the station with a parrot, and Nelo is a night watchman with a fox.
- **How long it takes:** in a model of careers of 120 days with the hatchback, somebody who brings 80% of the packages over 98% gets the first shop on day 5 to 14, the first third star on day 17 or 18 and the whole city on day 50 to 85. With 40% of them, the first shop comes on day 10 to 25, and the whole city takes more than 120 days. Before the two rules it took 25 to 46 days for both.
- **Higher prices, asked for by Eduardo:** in a model of 30 days a day now brings about €77 with the hatchback, up from €55, and about €99 with the large van, up from €82. With the slower stars it is about €70 for careful drivers and €57 for others in the first 30 days, where the same drivers had about €75 before. Tips for daring driving and the €5 for each lost tile come on top. So the estate went from €180 to €280, the small van from €280 to €450 and the large van from €560 to €900. The roof rack and the second level of boxes, tyres and engine cost more too. The GPS and all first levels cost the same, so that there is something to buy after a day or two.
- **What is kept:** the good words, with the savings. Starting again from day 1 deletes them, and the button says so.
- **Checked by a test:** `tests/quarters.test.ts` looks at known places in all quarters, the rules for stars, shops, tips and presents, and 27 days of packages, which reach every quarter.
- **Still open:** the prices, the pace and the words, to be seen after Eduardo has played. Nobody has listened to the jingle for a star yet.

Eduardo decided against a rival courier.

**Smoother streets, trails and new cars: built (1 January 2027)**

- **Narrow streets have little traffic** (`TIGHT` in `src/traffic/lanes.ts`): the narrower a street, the fewer drivers choose it. In Gaia, two-way streets narrower than 4.7 m had a car every 84 m. Now it is one in two kilometres or more. Wide streets are as busy as before. Where there are only few and small streets, there are fewer cars altogether (`ROOM` in `src/traffic/traffic.ts`).
- **Buses** never turn into a one-way street with a single lane. Before, they spent 11% of their way in such streets. Less than 1% is left: a few metres at junctions.
- **The GPS follows the direction of the traffic** (`plan` in `src/city/roads.ts`). A metre against the traffic counts as much as 100 m the right way. So it only happens where there is no other way, or only a very long one: in 12 of 900 trips, instead of more than a third. If the door is further back in the same one-way street, the GPS goes around the block. Trips are about 11% longer, and the time limits of the packages grow with them, because they follow the same route. The addresses of a round are a little closer together than before, so that as many packages fit in a shift. The computer worked the same 16 shifts before and after: 4.8 and 5.1 packages each, €52 and €54. Players may still drive the wrong way, and can save time by it.
- **Trails** (`src/car/wake.ts`): in the rain the rear wheels leave wet tracks, a faint darker shade that is gone after 3 seconds, and throw up a little spray. The first version was nearly black with white edges, which was too strong for Eduardo (1 January 2027). On wet grass the tracks are brown. In dry weather, grass, earth and sand give off a cloud of dust in the colour of the ground. There is none on streets, in tunnels, while the car jumps, or at walking pace.
- **New models for the other cars** (`src/traffic/makes.ts`): three city cars (one tall, one round), four hatchbacks (one old with sharp edges, one smooth with a spoiler, one large), three saloons (one old with chrome, one large), an estate, an SUV, a coupé, a pickup, a small van and a large one. The taxi is one of the saloons. They are made with the same tool as the player's cars, and have bumpers, lights, mirrors, door lines and number plates. All of them are invented. How common each is stands in `src/traffic/kinds.ts`.
- **What they cost:** each has 1,000 to 1,500 triangles instead of about 370. In a street downtown with 25 moving and 50 parked cars that makes 6% more to draw, and no measurable difference in time on the laptop's graphics card.
- **Timed runs:** four of them have new medal times, because the way without wrong turns is longer. “The old streets” now starts at the Cathedral. In the old order, one-way streets would have made it 60% longer.
- **Checked by tests:** `tests/narrow.test.ts`, `tests/wake.test.ts`, `tests/cars.test.ts` and `tests/trams.test.ts`.

**Kerbs along raised roads: built (2 January 2027, `tools/kerbs.ts`)**

- **Why:** along about 40 km of road edges the road ended 5 to 70 cm above the grass or the bare earth beside it, with a bare side like a slab. Lowering or raising the roads had looked much worse, so their heights stay as they are.
- **What there is now:** 33 km of kerb stones, 30 cm wide, or 16 cm where there is little room. They stand outside the edge of the road, a little higher than it. Behind them the grass or the earth comes up to the stones with a gentle slope. Eduardo chose this over the stones alone.
- **Where there is none:** 5 km with a wall, a fence, a café table or another road too close. They also stop at 58 small stubs of road or pavement that stick out of the edge, as at a drive.
- **The roads are the same:** of 2.6 million points on all roads, about 2,700 have another height, all at the outermost edge, where the kerb begins.
- **Driving:** a car gets over a kerb as well as over the bare edge before, and easier where the edge was highest. Where there is no room for a slope behind it, the kerb stays low enough to climb, 45 cm. The first version did not do that, and a test found 21 places where a car could not get back on the road. The ground behind a kerb is soft, so it gives off dust and mud like the rest of the grass.
- **Checked by tests:** `tests/kerbStones.test.ts`.

### 7. Release
Testing on several computers and browsers, the itch.io page and an early public version. Phones come after this.

**Ready for itch.io (31 December 2026)**

- **What to upload:** `npm run itch` makes `release/porto-delivery-ace-itch.zip` (`tools/pack-itch.mjs`): 393 files, 292.7 MB. The files of the city are packed with gzip, for unpacked they are 479 MB, close to the limit of 500 MB. The game unpacks them itself if the server does not say that they are packed (`src/city/load.ts`). The tool stops if the package breaks a rule of itch.io.
- **The page:** `release/itch-page.md` has the steps, the values for the form and the texts in both languages. The cover, a banner and five screenshots are beside it.
- **Saved games** now have names that begin with `porto-delivery-ace.`, because many games on itch.io share one address.
- **Tested:** the unzipped package in a subfolder and inside a frame, with and without the header for packed files, in Edge and in Firefox 162. The first start loads about 75 MB.
- **Still open:** Safari, a Mac, slow computers and itch.io itself. Eduardo uploads and publishes it.

## Main risks

| Risk | What we do about it |
|---|---|
| The whole city is too heavy for a browser | Prove it in stage 1, before building anything else |
| Hills break roads and buildings | Test one steep area first. Soften further if needed |
| Roads on two levels confuse collisions, routes or the camera | Build and test one VCI junction before raising the rest |
| Narrow streets are frustrating to drive | Tune the car, camera and road widths in stage 1 |
| Every bridge and landmark in detail is a lot of modelling | Simple versions first. Detail comes last, so it never blocks the game |
| Pedestrians and traffic slow the game down | Limit how many exist at once: 30 to 90 moving cars and buses, at most 200 parked ones, and 50 to 110 people, or about twice as many in busy places. Only trams nearby are drawn |

## Licences

This is a summary, not legal advice. Check it with a specialist before a paid release.

- **OpenStreetMap:** the data is under the Open Database License (ODbL). The game must visibly credit "© OpenStreetMap contributors", for example on the title screen and in the credits.
- **Road network:** the processed road data shipped with the game probably has to be offered under ODbL as well, so MIT can't cover it.
- **Buildings:** the exact position of the 3D building shapes under ODbL is less clear.
- **Elevation:** the Portuguese mapping agency's (DGT) 2 m ground model, published under CC BY 4.0, which requires credit. It covers the map except the sea and part of the south-west corner. The credit is in the game and in `NOTICE.md`.
- **Trees:** the inventory of the City of Porto is CC0, so nothing is required. The credits page names the city all the same.
- **MIT:** covers our code and original work. Anyone may reuse or sell those parts.
- **To do before the map is published:** add a notice file that separates MIT work from map data.

## Open questions

1. How will the game make money, given that itch.io only allows donations for browser games?
2. Are OpenStreetMap and photographs on Wikimedia Commons good enough to check the landmarks, or are there drawings or photographs of your own to use?
3. Who will check the final Portuguese dialogue and humour? There is a first version of all of it now, in `src/text/talk.pt.ts`.

## Sources

- [itch.io: HTML5 games](https://itch.io/docs/creators/html5)
- [OpenStreetMap: copyright and licence](https://www.openstreetmap.org/copyright)
- [OSMF: attribution guidelines](https://osmfoundation.org/wiki/Licence/Attribution_Guidelines)
- [OSMF: produced work guideline](https://osmfoundation.org/wiki/Licence/Community_Guidelines/Produced_Work_-_Guideline)
- [DGT: LiDAR webinar, July 2025](https://www.dgterritorio.gov.pt/sites/default/files/ficheiros-artigos/Apresentacoes/2025/5-Webinar_LiDAR_15jul2025.pdf)
- [City of Porto: inventory of trees on public land](https://dadosabertos.cm-porto.pt/dataset/identificacao-e-caracterizacao-do-arvoredo-do-municipio-do-porto)
- [Structurae: Dom Luís I Bridge](https://structurae.net/en/structures/dom-luis-i-bridge)
- [FEUP: the bridges of Porto](https://paginas.fe.up.pt/~azr/pontes/techdata.htm)
- [Infopédia: Igreja dos Clérigos](https://www.infopedia.pt/$igreja-dos-clerigos)
- [Infopédia: Sé Catedral do Porto](https://www.infopedia.pt/$se-catedral-do-porto)
- [GMT: downloading Portugal's LiDAR data](https://www.generic-mapping-tools.org/GMTjl_doc/tutorials/dgt_lidar/dgt_lidar.html)
