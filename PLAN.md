# Porto Express: game plan

Status, 25 December 2026: stages 1 and 2 are done. Eduardo judged the delivery shift of stage 3 good enough to go on. Stage 4 has all its parts: traffic, parked cars, solid lamp posts, sound, people on the pavements, and a day that goes from morning to night. Its speed target is not met yet on built-in Intel graphics. Stage 5 has all its parts in a first version: several packages at once, saved progress, a workshop with upgrades, a boss and regular customers, in both languages. Eduardo has not judged them yet.

## The game

You drive a small 1990s-style hatchback around the real street plan of Porto and deliver packages against the clock. The skill is knowing the city: you choose the route, learn the shortcuts and, later, plan the order of several deliveries.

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
| Vehicle | An original small hatchback in a 1990s style, without copying a real model |
| Camera | Chase view, with a button for the bonnet view |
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
| Sound | Mostly city sounds, with little music |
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
- **Map pipeline:** scripts run Blender in the background and never change the original file. They cut the city into 500 m tiles: 369 files, about 415 MB in total, including raised roads, tunnels, hills, the coast, walls and trees. Open sea needs no files. Each tile has its ground twice: in detail, and in larger pieces for when it is far away.
- **Loading:** tiles load around the car, up to 2.2 km away, or 850 m on the weakest computers. Simple shapes for distant tiles turned out not to be needed. Each tile is sorted into 16 squares, and only the squares in view are drawn (`src/city/pieces.ts`).
- **Roads:** the network comes from a fresh OpenStreetMap extract, which includes names, directions, bridges and tunnels. It is aligned to the Blender map using the coordinates stored in the file.
- **Terrain:** roads and buildings are placed on a softened height map: real heights, lowered to 60%. Streets are smoothed along their length and kept to slopes of about 13%, so that they are not bumpy. Cliffs without streets stay steep. Bridges and tunnels keep their own heights.
- **Raised roads:** OpenStreetMap's bridge, tunnel and layer data decides which roads go over others. The VCI and its slip roads get ramps, decks, pillars and side barriers, and local roads pass underneath. The game must know which level the car is on, for collisions, navigation and traffic.
- **Physics:** a custom arcade car model with its own collisions against building walls. No physics library was needed for stage 1.
- **Traffic and pedestrians:** they exist only near the player and follow the road network. The road file says for every street which way traffic goes, how many lanes it has, and on which sides cars park.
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

- **Raised roads:** all the places where a bridge passes over another road are raised from OpenStreetMap data, with ramps, decks, pillars, banks and barriers. Overpasses are 5 m high. Where a street passes below a bridge and also leads up to it, the street stays level and the bridge comes down to it, as at Rua de Pedro Hispano and Avenida de Sidónio Pais. The autopilot drives the whole VCI both ways, and passes over and under all 444 crossings. Where the outlines of two roads nearly meet, the slit between them is closed, because it would get a barrier on both sides in the middle of the road. Where the map puts a building in the way of cars, the building gives way: its corners move to the side of the road, it is made lower if a high road passes over it, or it gets an opening if the road goes through it. Driveways stop short of the garage.
- **Hills:** the whole map, from the DGT ground model, up to 96 m above the river. Streets, houses and bridges follow them. At first the slopes were limited everywhere, which pulled down the streets above the river cliffs: Rua de Alexandre Herculano was up to 24 m too low, and 73 km of streets were more than 5 m too low. Now only streets are limited, and about 8 km are, mostly steep lanes on the cliffs themselves.
- **Smooth roads:** streets are level from side to side: the sideways slope is under 0.6% on 95% of them. Before, it was under 6.7%. The ground has a point every 10 m where that matters, and every 20 m elsewhere, so a street beside a cliff or the river can be level while the ground next to it is steep. The survey had caught parts of bridge decks, so streets climbed under the Arrábida: the ground under bridges is now as high as beside them. The ground has no hard creases, ramps are rounded where they meet bridges and the ground, and the car has suspension. On the drive from Ribeira to Antas the strongest jolt fell from 13.2 to 2.6 m/s².
- **Tunnels:** 46 tunnels and underpasses are underground, 3.8 km in total, the deepest about 18 m below the hill above it. They have open ramps cut into the ground, portals, walls, ceilings and lamps. The autopilot drives all of them both ways. A tunnel goes underground if a street passes over it at ground level, or if it is longer than 60 m. Túnel da Ribeira and Túnel Goelas de Pau go through a hill, so they run straight from the street at one end to the street at the other, and need no ramps down. The rest stay at ground level: nothing passes over them, the road above is already raised, or they are tiny or right at the edge of the map.
- **No railways:** the tracks are left out, and so are 42 bridges and short underpasses that only crossed tracks, paths or streams. They are ordinary streets now. The upper deck of Luís I stays, with its metro rails.
- **One closed surface:** all raised roads, ramps, cuttings and tunnels that touch are now cut into one mesh (`tools/road_sheets.py`). Before, every road was built separately, so there were holes and overlaps where they joined, for example at the Túnel dos Almadas. Each edge now either joins its neighbour or gets a barrier, a retaining wall or a tunnel wall. Where two roads run side by side at different heights, each keeps to its own half.
- **What you see is what you hit:** the car drives on the drawn surface (`src/city/ground.ts`), and the walls that stop it come from the drawn faces of roads and buildings. Only fences, garden walls and trees have their own, simpler walls. The car climbs kerbs up to 45 cm.
- **Passages under buildings:** ceilings at different heights are joined by a step, and the walls carry on across the narrow slit between two neighbouring buildings. Parts of buildings that hang over a street have an underside.
- **No flicker:** most of it came from the windows, which the graphics card paints: on walls at exactly 45 degrees, and on single windows, neighbouring pixels disagreed about what to draw. Buildings that overlap also had walls in the same plane. The smaller one now stands 8 cm further back. Where two tunnels touch, each wall is only drawn on the side of its own tunnel.
- **River bridges:** Arrábida and Infante are about 42 to 46 m above the quays, and Freixo 20 m, and the water is 2 m lower still. This is about 60% of the real height, like the hills, so the high bridges meet the streets on top of the cliffs. Luís I has both its decks on an iron arch, the lower one at 5 m and the upper one at 37 m. Cars can use both, although in reality the upper deck is for the metro and pedestrians. Arrábida has a tall concrete arch, and Infante a thin, flat one between the cliffs. The detailed models come later.
- **Buildings:** where a road goes through a building, about 1,200 buildings have a real passage with inner walls, a ceiling and a stone frame. About 330 that are too low for that have an open gap. Holes in roofs are mended, walls on slopes reach the ground on every side, and roofs that hung in the air stand on the building below or on posts.
- **Sidewalks:** there is always a strip of sidewalk between a building and the road, up to 1 m wide and at least 35 cm in the tightest lanes (`tools/pavements.py`). It is painted over the asphalt, so nothing moves and cars can drive on it. Before, 23% of the places along the walls were right beside asphalt; now 0.14% are.
- **The old centre:** Ribeira and the streets around Aliados, from Miragaia to Santa Catarina, look as they did around 1900 (`tools/old_town.py`). About 4,300 buildings changed, 490 of them large ones. Narrow houses have tall windows in granite frames, iron balconies, and plaster or glazed tiles in three patterns. The large buildings are of stone, with arches on the ground floor, long balconies, cornices, slate roofs with dormers, and a few domes on street corners. Shops have wooden fronts. Around this area the old style thins out: about 28% of the walls 1.2 km away, 8% at 2.5 km, and almost none beyond 4 km.
- **Missing buildings:** where OpenStreetMap also describes parts of a building, such as a tower on its roof, the Blender map often had only those parts. 234 buildings were missing for this reason or because they are newer, among them the Palácio do Comércio, NorteShopping, Banco de Portugal and Alameda Shop & Spot. Their outlines, courtyards and heights now come from OpenStreetMap (`tools/more_buildings.py`). 60 of them have no height there, so theirs is a guess from the kind of building. Lanes of car parks inside these buildings are left out.
- **City Hall:** the Blender map has only its tower, which stood alone at the top of Aliados. The rest is a simple block on the true outline, with a clock on the tower, until the landmarks are made in stage 6.
- **Doors, windows and roofs:** they are made by rule (`tools/facades.py`), and nearly all of them are painted on the walls by the graphics card. Each wall has its own plan, so windows are evenly spaced and never cut by a corner, walls against a neighbour stay blank, and doors stand on the pavement, facing the street. Old houses in a row have tall windows with stone frames and iron balconies. Blocks of flats have wide windows, blinds, garages and balconies. Shops are mostly on the busier streets, with signs and awnings but no names. Most houses that had a flat roof now have a tiled one, some with a chimney. Large halls and some side walls have few windows or none. In all: about 67,000 doors, 82,600 balconies, 31,800 iron balconies and 15,500 tiled roofs. 99% of the addresses have a door within 8 m.
- **Water:** the river, the docks and the sea lie 2 m below the quays, with stone quay walls and sloping beaches. Where the survey is lower than 4 m, water belongs to the river or the sea. Higher water is a pond or a stream, which is painted on the ground.
- **Sea:** it reaches the horizon, with the beaches, the breakwaters and the sand spit at the river mouth. The coastline comes from the DGT ground model: low ground connected to the western edge of the map is sea. The survey also caught waves, so low patches far from higher ground count as water.
- **Trees, parks and fences:** about 108,000 trees, bushes, pines and cypresses, 9,500 parks, gardens and sports pitches, and 360 km of garden walls, retaining walls, railings and hedges, from OpenStreetMap. Single trees and rows stand where the map has them. Woods and parks are filled at random. They leave the roads free, walls open where a path crosses, and trunks, walls and railings stop the car, but bushes do not. Trees shrink away in the distance, 700 m from the camera, or 260 m on weak computers.
- **Motorways:** motorways and their slip roads are straightened and evened out before the map is built (`tools/motorways.py`). Both directions run side by side at the same height, with an even number of lanes, and roads only get wider or narrower slowly. Slip roads leave along the side of the motorway in a smooth curve. There is a barrier between the two directions everywhere: a concrete one where there is less than about 1.2 m of room, or else a strip of grass with a railing on both sides. It is only open at the turns at the edge of the map and where a motorway ends on a street. The lines are the same on the ground and on bridges, and motorways have grass beside them (`tools/lane_lines.py`). Routes to a delivery follow the direction of traffic.
- **The edge of the map:** the player stops a little before the city ends, along a line of about 30 km (`data/map-limit.json`, built by `tools/limits.py`). Seven motorways turn back into the city there: A28, A4, N14, A3, A43, A44 and A1. Every other road ends at red and white blocks with a no-entry sign. Between the roads there is a wall near houses and a fence on open ground, with trees behind it. Leça is outside: the drawbridge of Leixões is closed. One street was added, from the A44 to the riverside of Oliveira do Douro, which would otherwise be cut off. Roads behind the line are only scenery, so no route, address or delivery uses them, and both maps show that area darker. If a car still gets out, it goes back to the nearest road.
- **Speed:** 4 to 5 ms of work per frame on an RTX 3060 laptop, trees and painted buildings included. Weak computers get a simpler version of the painted walls. The speed on built-in Intel graphics is under stage 4.

### 3. The delivery game
Street names, minimap, arrow, single deliveries, timer, package damage, pay and one complete shift.
**Done when:** a new player can finish a shift without help and wants to try another. **This is the point to judge whether the game is fun before going further.**

**First version**

- **The shift:** 8 minutes, starting on Rua do Almada with a package already in the car. Then you collect the next one nearby (80 to 330 m away in a straight line) and deliver it 400 m to 1.6 km further on. The clock of a package starts when it is on board. If the shift ends with a package in the car, you can still deliver it. Opening the menu or the map stops the clock.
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
- **Lamp posts are solid:** about 25,700 of them stop the car like a wall does, and damage the package. The narrowest street beside a post is 3.6 m wide, and none stands in the way of traffic or a delivery stop. The 2,500 lamps that hang on walls are in nobody's way. Bumping into a post does not bend it or put it out.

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
- **How many:** at most 70 around the player, or 40 on the weakest computers. They appear and disappear out of sight, about 200 m away, or further when the player drives fast.
- **Parked cars:** about 19,000 places in the whole city, always the same ones, half on the pavement where there is one. Those within 220 m are there, at most 200, or within 110 m on the weakest computers. They leave a lane free, and stay clear of crossings, lamps and walls.
- **Cars:** hatchbacks, saloons, vans, and black taxis with a green roof, in ten colours. Lights and brake lights work, and headlights light the road at night.
- **Crashes:** all of them are solid. Moving cars are pushed aside and stop for a moment, parked ones stay where they are, and the package suffers.
- **The player's rules:** driving the wrong way is allowed, as planned. The shift starts in the right-hand lane.
- **Checks:** 60 cars at ten places for a minute each, 36 places with the player standing in the road, crashes from five sides, every parked car in the city, and whole shifts through traffic. A driver who always waits and never overtakes delivers 9 packages in four shifts, 7 of them in time, against 15 on empty streets.
- **Speed:** on built-in Intel graphics at the lightest level, a frame on the same stretch by the river took 41.5 ms before this work and takes 27.8 ms now, without traffic. Traffic adds 1 to 3 ms. With it, three fixed places take 29 to 34 ms, which is about 30 frames per second. **The target of 60 is still not met there.** On the laptop's own graphics card the best level keeps 60, with 99% of frames under 17.4 ms.
- **Still to do:** some queues at busy crossings, for example in Ribeira and Matosinhos, last longer than 15 seconds.

**Sound (made, `src/sound/`; Eduardo listened to a recording and found it good)**

- **Made by the game:** every sound is worked out from waves and noise while the city loads, about a second's work beside the game. There are no recordings, so nothing to download or to license.
- **The car:** an engine with five gears that change by themselves, earlier with a gentle driver. Tyres, wind, squealing, rough ground, scraping, and different crashes for walls, posts and cars. The bonnet view sounds more muffled. H blows the horn.
- **Other cars:** the six nearest have an engine, from the side where they are, higher as they come and lower as they leave. Drivers blow the horn when the player blocks the road for some seconds, or hits them hard.
- **The city:** the hum of the streets, the sea along the west coast, the river, gulls, birds where there are trees, crickets at night, and four churches and towers whose bells ring now and then. Tunnels echo.
- **Music:** only a few notes on a Portuguese guitar when a shift starts or ends, and when a package is collected, delivered, late or ruined.
- **Volume:** a button in the menus goes through off, low, medium and loud, and the choice is remembered. Browsers allow sound only after the first key or click. Menus silence the city.
- **Checks:** loops without clicks, the engine at the right pitch, no distortion in recordings of the real game, the sea and river where they belong, and no "off the road" sound for a car in its lane anywhere in the city. It makes no measurable difference to the speed on the built-in Intel graphics.
- **Still to do:** Eduardo has not judged the voices and steps of people by ear yet. They came later than the recording.

**People (made, `src/people/`; Eduardo likes how they look)**

- **Where they walk:** along both sides of the streets, between the kerb and the houses, around corners and across streets. The game works out these places from the roads and the walls when somebody first comes by. Inside the edge of the map, 98% of the streets have room. In old streets without a pavement, people keep close to the wall. Squares, parks and streets only for walking are not in the road file, so they stay empty for now.
- **What they do:** walk alone or in pairs, stop, chat in small groups, wait at the kerb, and cross when no car is near. After six seconds of waiting they step out if the cars have room to stop, and the cars brake. There are more people around the sights and the centre, and fewer in the morning and at night.
- **They always dodge:** they see where the player's car will be in the next 1.3 seconds, or 2.3 if it blows its horn, and jump aside. If a house is in the way, they jump through its door and come out later. As a last resort they leap over the car, so nobody is ever hit. There is no penalty.
- **Look:** one low-poly body in the comic look. Height, clothes, hair, skirts, bags, hats and backpacks come from one number, for about 4,000 different people. The graphics card moves the arms and legs.
- **Voices:** a murmur near groups, steps on the stone, and short cries of those who jump. All are made by the game, like the other sounds.
- **Checks:** 40 seconds of life with traffic at the seven main places, where no car touches anybody, and a car that chases people along the pavements at 11 to 130 km/h without touching one.
- **Speed:** at most 110, 80, 65 or 50 people, by quality. On the built-in Intel graphics they cost about 1 ms of 31 ms per frame.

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

- **What is kept:** finished days, savings, the best shift, and how many packages arrived, in this browser only. The start screen shows the day and the savings, and has a button to start again from the first day.
- **When:** at the end of a shift. If the page is closed in the middle of one, that shift is lost.

**Upgrades (first version, `src/game/upgrades.ts` and `src/game/gps.ts`)**

- **The workshop:** a screen where savings buy upgrades. It opens from the start screen, from the results of a day, and from the menu when no shift is going on. The button says so when there is enough money for something.
- **What there is:**

| Upgrade | Price | What it does |
|---|---|---|
| GPS | €90 | Draws a route to the chosen package on both maps, and a new one after a wrong turn |
| Padded boxes | €60, then €140 | A crash does 35% less damage, then 60% less |
| Better tyres and brakes | €110, then €220 | At the second level the car stops from 50 km/h in 5.8 m, not 7.1, and turns tighter |
| Tuned engine | €130, then €260 | At the second level it reaches 50 km/h in 1.5 s, not 2.1. The top speed goes from 146 to 156 km/h |
| Roof rack | €240 | One more package in every round, 110 to 330 m from another one. The boxes can be seen on the roof |

- **How long it takes:** everything costs €1,250. With the boss's bonuses and the regular customers, that is about 15 days of work at typical speeds, and 22 for a slow driver. The first upgrade is possible after one or two days.
- **What the rack is worth:** in the model of the third day, at typical speeds, the best order earns about €91 with it and €69 without. With a package as far away as the others it was worth almost nothing, because the drive took too long.
- **The GPS chooses streets, not the order.** Which package comes next is still up to the player.
- **Checks:** buying, saving and old saves, how the car drives, the GPS on 35 trips with wrong turns, and that the fastest car cannot break out at any of the 162 road ends. The computer also played whole days with everything fitted, with and without traffic. On built-in Intel graphics the route costs less than 1 ms per frame.

**The boss and the regular customers (first version, `src/game/boss.ts` and `src/game/regulars.ts`)**

- **Dona Odete, the boss:** she runs the company from an office with a cat, and talks to the player over the radio. She introduces the first three days, comments on new upgrades, ruined packages and cars in the river, and sums up every day.
- **Her request:** from the second day on she asks for one thing a day and pays €12 extra for it. It is packages on time, a number of packages, packages without a scratch, or an amount of money, in turns. With a roof rack she asks for more. The display shows how far it is.
- **Six regular customers:** Dona Graça (Rua de São João), Baltasar (Rua de Fernandes Tomás), Tomé (Rua da Torrinha), Professora Helena (Rua da Constituição), Senhor Quintela (Rua de General Torres, in Gaia) and Bia (Rua do Bonfim). All are invented. Baltasar is in a hurry and tips well, Dona Graça has time, and Senhor Quintela notices every scratch.
- **Their stories:** each has five parts. A part is told when a package arrives in time and in good condition, and its contents belong to the story. Every part adds 6% to the tip, and the last one comes with a present of €25. After that they still order, and have a few more things to say.
- **On the street:** they wait at their door, turn towards the car, talk with their hands when it is close, and jump aside like everybody else. They look like their portraits.
- **The list of customers** shows who the player knows, how much of each story, and the last thing they said. Those not met yet are only a street.
- **How often:** in a model of four careers of 24 days, one or two of the four to six packages a day are for a regular customer. The stories end between day 9 and day 24, and slow drivers have some left. Typical and fast drivers manage about 20 of 23 requests, slow ones about 8.
- **The words** are in `src/text/talk.pt.ts` and `src/text/talk.en.ts`: 109 lines each, none longer than 140 letters.
- **Checks:** stories, tips, presents and saving, both languages line by line, who says what and when, and that all six wait at their door, are never hit and come back. The computer also played three different days with traffic, and earned €32, €60 and €99. On the poorest one it got stuck for two minutes while turning round in a narrow street, because it does not know about parked cars.
- **Next:** Eduardo plays some days and judges the prices, the pace and the words. Then stage 6.

### 6. Landmarks and finish
The final hatchback, detailed bridges and landmarks, added one area at a time.
**Done when:** each area has been reviewed and approved.

### 7. Release
Credits, testing on several computers and browsers, the itch.io page and an early public version. Phones come after this.

## Main risks

| Risk | What we do about it |
|---|---|
| The whole city is too heavy for a browser | Prove it in stage 1, before building anything else |
| Hills break roads and buildings | Test one steep area first. Soften further if needed |
| Roads on two levels confuse collisions, routes or the camera | Build and test one VCI junction before raising the rest |
| Narrow streets are frustrating to drive | Tune the car, camera and road widths in stage 1 |
| Every bridge and landmark in detail is a lot of modelling | Simple versions first. Detail comes last, so it never blocks the game |
| Pedestrians and traffic slow the game down | Limit how many exist at once: 40 to 70 moving cars, at most 200 parked ones, and 50 to 110 people |

## Licences

This is a summary, not legal advice. Check it with a specialist before a paid release.

- **OpenStreetMap:** the data is under the Open Database License (ODbL). The game must visibly credit "© OpenStreetMap contributors", for example on the start screen and in the credits.
- **Road network:** the processed road data shipped with the game probably has to be offered under ODbL as well, so MIT can't cover it.
- **Buildings:** the exact position of the 3D building shapes under ODbL is less clear.
- **Elevation:** the Portuguese mapping agency's (DGT) 2 m ground model, published under CC BY 4.0, which requires credit. It covers the map except the sea and part of the south-west corner. The credit is in the game and in `NOTICE.md`.
- **MIT:** covers our code and original work. Anyone may reuse or sell those parts.
- **To do before the map is published:** add a notice file that separates MIT work from map data.

## Open questions

1. How will the game make money, given that itch.io only allows donations for browser games?
2. Which real sources should we use to check the shape of each landmark?
3. Who will check the final Portuguese dialogue and humour? There is a first version of all of it now, in `src/text/talk.pt.ts`.

## Sources

- [itch.io: HTML5 games](https://itch.io/docs/creators/html5)
- [OpenStreetMap: copyright and licence](https://www.openstreetmap.org/copyright)
- [OSMF: attribution guidelines](https://osmfoundation.org/wiki/Licence/Attribution_Guidelines)
- [OSMF: produced work guideline](https://osmfoundation.org/wiki/Licence/Community_Guidelines/Produced_Work_-_Guideline)
- [DGT: LiDAR webinar, July 2025](https://www.dgterritorio.gov.pt/sites/default/files/ficheiros-artigos/Apresentacoes/2025/5-Webinar_LiDAR_15jul2025.pdf)
- [GMT: downloading Portugal's LiDAR data](https://www.generic-mapping-tools.org/GMTjl_doc/tutorials/dgt_lidar/dgt_lidar.html)
