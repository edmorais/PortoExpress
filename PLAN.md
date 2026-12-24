# Porto Express: game plan

Status, 24 December 2026: stages 1 and 2 are done. Stage 3 has a first playable shift, which people now need to try before we go further.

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
- **Map pipeline:** scripts run Blender in the background and never change the original file. They cut the city into 500 m tiles: 369 files, about 394 MB in total, including raised roads, tunnels, hills, the coast, walls and trees. Open sea needs no files. Each tile has its ground twice: in detail, and in larger pieces for when it is far away.
- **Loading:** tiles load around the car, up to 2.2 km away. Simple shapes for distant tiles turned out not to be needed.
- **Roads:** the network comes from a fresh OpenStreetMap extract, which includes names, directions, bridges and tunnels. It is aligned to the Blender map using the coordinates stored in the file.
- **Terrain:** roads and buildings are placed on a softened height map: real heights, lowered to 60%. Streets are smoothed along their length and kept to slopes of about 13%, so that they are not bumpy. Cliffs without streets stay steep. Bridges and tunnels keep their own heights.
- **Raised roads:** OpenStreetMap's bridge, tunnel and layer data decides which roads go over others. The VCI and its slip roads get ramps, decks, pillars and side barriers, and local roads pass underneath. The game must know which level the car is on, for collisions, navigation and traffic.
- **Physics:** a custom arcade car model with its own collisions against building walls. No physics library was needed for stage 1.
- **Traffic and pedestrians:** they exist only near the player and follow the road network.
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

- **Raised roads:** all the places where a bridge passes over another road are raised from OpenStreetMap data, with ramps, decks, pillars, banks and barriers. Overpasses are 5 m high. The autopilot drives the whole VCI both ways, and passes over and under all 490 crossings, tunnels included. Where the map puts a building in the way of cars, the building gives way: its corners move to the side of the road, it is made lower if a high road passes over it, or it gets an opening if the road goes through it. Driveways stop short of the garage.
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
- **The old centre:** Ribeira and the streets around Aliados, from Miragaia to Santa Catarina, look as they did around 1900 (`tools/old_town.py`). About 4,300 buildings changed, 490 of them large ones. Narrow houses have tall windows in granite frames, iron balconies, and plaster or glazed tiles in three patterns. The large buildings are of stone, with arches on the ground floor, long balconies, cornices, slate roofs with dormers, and a few domes on street corners. Shops have wooden fronts. At the edges of this area, old and ordinary houses mix over about 70 m.
- **City Hall:** the Blender map has only its tower, which stood alone at the top of Aliados. The rest is a simple block on the true outline, with a clock on the tower, until the landmarks are made in stage 6.
- **Doors, windows and roofs:** they are made by rule (`tools/facades.py`), and nearly all of them are painted on the walls by the graphics card. Each wall has its own plan, so windows are evenly spaced and never cut by a corner, walls against a neighbour stay blank, and doors stand on the pavement, facing the street. Old houses in a row have tall windows with stone frames and iron balconies. Blocks of flats have wide windows, blinds, garages and balconies. Shops are mostly on the busier streets, with signs and awnings but no names. Most houses that had a flat roof now have a tiled one, some with a chimney. Large halls and some side walls have few windows or none. In all: about 67,000 doors, 85,000 balconies, 32,000 iron balconies and 15,400 tiled roofs. 99% of the addresses have a door within 8 m.
- **Water:** the river, the docks and the sea lie 2 m below the quays, with stone quay walls and sloping beaches. Where the survey is lower than 4 m, water belongs to the river or the sea. Higher water is a pond or a stream, which is painted on the ground.
- **Sea:** it reaches the horizon, with the beaches, the breakwaters and the sand spit at the river mouth. The coastline comes from the DGT ground model: low ground connected to the western edge of the map is sea. The survey also caught waves, so low patches far from higher ground count as water.
- **Trees, parks and fences:** about 99,000 trees, bushes, pines and cypresses, 9,500 parks, gardens and sports pitches, and 360 km of garden walls, retaining walls, railings and hedges, from OpenStreetMap. Single trees and rows stand where the map has them. Woods and parks are filled at random. They leave the roads free, walls open where a path crosses, and trunks, walls and railings stop the car, but bushes do not. Trees shrink away in the distance, 700 m from the camera, or 260 m on weak computers.
- **Speed:** 4 to 5 ms of work per frame on an RTX 3060 laptop, trees and painted buildings included. On built-in Intel graphics at the lightest level it runs at about 23 frames per second, against 25 with the plain buildings and 30 to 36 without hills. That is still far below the target. Weak computers get a simpler version of the painted walls.

### 3. The delivery game
Street names, minimap, arrow, single deliveries, timer, package damage, pay and one complete shift.
**Done when:** a new player can finish a shift without help and wants to try another. **This is the point to judge whether the game is fun before going further.**

**First version**

- **The shift:** 8 minutes, starting on Rua do Almada with a package already in the car. Then you collect the next one nearby (80 to 330 m away in a straight line) and deliver it 400 m to 1.6 km further on. The clock of a package starts when it is on board. If the shift ends with a package in the car, you can still deliver it. Opening the menu or the map stops the clock.
- **Finding the way:** an arrow, the distance, a round map that turns with the car, the name of the street you are on, and a large map (M) with street names. Neither map shows a route. A ring and a beam of light mark where to stop.
- **Pay:** a fixed part, a part for the distance, and a tip of up to half for speed. Damage lowers the pay in proportion. Being late lowers it gradually, never below 30%.
- **Packages:** 13 kinds. They differ in how easily they break, how urgent they are, what they pay and how heavy they make the car.
- **Addresses:** about 10,400 on real streets, beside real buildings, plus 15 landmarks. OpenStreetMap has few house numbers here, so ours are invented: they grow along the street, even on one side and odd on the other.
- **Languages:** everything on the screen is in European Portuguese and English. The game starts in the browser's language, and the menu switches it.
- **Checks:** the computer works six whole shifts in the real city. At 40 to 70 km/h, on the best route, it delivers 2 to 4 packages and earns about €30 to €70.
- **Still open:** the numbers in `src/game/shift.ts` are first guesses, to be tuned after people have played. One-way directions are not used yet: they matter when there is traffic, in stage 4.

### 4. A living city
Traffic, pedestrians, parked cars, city sounds, and light from morning to night.
**Done when:** the streets feel busy and the speed target still holds.

**Cartoon shader (made):** the whole game has one comic-book look, which Eduardo chose from three samples. The other two and the old light are gone. It came first because traffic, people and the final car should be made for it.

- **One look for everything:** ground, buildings, trees, water and cars share the same light (`src/city/light.ts`), so nothing seems to come from another game.
- **Light in steps:** three flat bands instead of soft shading, with coloured shadows that are never black. The bands come from one small picture, looked up once per pixel.
- **Day and night:** a small table of colours for the sun, the sky, the shadows and the haze, for morning, noon, dusk and night. For now the game is always at noon, `?time=night` starts at another hour, and T switches while driving.
- **Night:** some windows and shops light up. Street lamps and headlights are pools of light painted on the ground, not real lights.
- **Ink lines:** drawn along the edges of everything within about 170 m (`src/ink.ts`). In the narrow streets of the centre they add very little flicker. Weak computers do without them, because there they cost 3 to 6 ms.
- **Speed:** on built-in Intel graphics a frame takes about 42 ms by day and 45 ms at night, against 44 ms with the old light. Weak computers redraw the picture of the lamplight only every second frame. On an RTX 3060 laptop it is 4 to 5 ms.
- **Still to do:** move smoothly between the hours, and make lamp posts solid. For now cars drive through them.

### 5. Progression and characters
Several packages at once, upgrades including the GPS, saved progress, free roam, the boss and regular customers, in both languages.
**Done when:** there is a reason to keep playing across many shifts.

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
| Pedestrians and traffic slow the game down | Limit how many exist at once |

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
3. Who will check the final Portuguese dialogue and humour?

## Sources

- [itch.io: HTML5 games](https://itch.io/docs/creators/html5)
- [OpenStreetMap: copyright and licence](https://www.openstreetmap.org/copyright)
- [OSMF: attribution guidelines](https://osmfoundation.org/wiki/Licence/Attribution_Guidelines)
- [OSMF: produced work guideline](https://osmfoundation.org/wiki/Licence/Community_Guidelines/Produced_Work_-_Guideline)
- [DGT: LiDAR webinar, July 2025](https://www.dgterritorio.gov.pt/sites/default/files/ficheiros-artigos/Apresentacoes/2025/5-Webinar_LiDAR_15jul2025.pdf)
- [GMT: downloading Portugal's LiDAR data](https://www.generic-mapping-tools.org/GMTjl_doc/tutorials/dgt_lidar/dgt_lidar.html)
