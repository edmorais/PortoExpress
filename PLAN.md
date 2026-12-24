# Porto Express: game plan

Status, 23 December 2026: stages 1 and 2 are done: the whole map has raised roads, hills, the sea, tunnels and high river bridges. Stage 3 is next.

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
| Look | Low-poly. The light changes from morning to night |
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
- **Map pipeline:** scripts run Blender in the background and never change the original file. They cut the city into 500 m tiles: 367 files, 185 MB in total, including raised roads, tunnels, hills and the coast. Open sea needs no files. Each tile has its ground twice: in detail, and in larger pieces for when it is far away.
- **Loading:** tiles load around the car, up to 2.2 km away. Simple shapes for distant tiles turned out not to be needed.
- **Roads:** the network comes from a fresh OpenStreetMap extract, which includes names, directions, bridges and tunnels. It is aligned to the Blender map using the coordinates stored in the file.
- **Terrain:** roads and buildings are placed on a softened height map: real heights smoothed, lowered to 60%, limited to slopes of about 14% and rounded off so that streets are not bumpy. Bridges and tunnels keep their own heights.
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

- **Raised roads:** all 377 places where a bridge passes over another road are raised from OpenStreetMap data, with ramps, decks, pillars, banks and barriers. Overpasses are 5 m high. The autopilot drives the whole VCI both ways, and passes over and under all 490 crossings, tunnels included. Where the map puts a building in the way of cars, the building gives way: its corners move to the side of the road, it is made lower if a high road passes over it, or it gets an opening if the road goes through it. Driveways stop short of the garage.
- **Hills:** the whole map, from the DGT ground model, up to 93 m above the river. Streets, houses and bridges follow them.
- **Smooth roads:** streets are level from side to side: the sideways slope is under 1.2% on 95% of them. Before, it was under 6.7%. The ground has no hard creases, ramps are rounded where they meet bridges and the ground, and the car has suspension. On the drive from Ribeira to Antas the strongest jolt fell from 13.2 to 2.6 m/s².
- **Tunnels:** 43 tunnels and underpasses are underground, 3.8 km in total, the deepest almost 12 m down. They have open ramps cut into the ground, portals, walls, ceilings and lamps. The autopilot drives all of them both ways. A tunnel goes underground if a street passes over it at ground level, or if it is longer than 60 m. The rest stay at ground level: nothing passes over them, the road above is already raised, or they are tiny or right at the edge of the map.
- **River bridges:** Arrábida is 41 m above the quays in the middle, Infante 34 m and Freixo 20 m, and the water is 2 m lower still. This is about 60% of the real height, like the hills, but Infante is about 10 m lower than that, or the streets at its ends would stand far above the houses. Luís I has both its decks on an iron arch, the lower one at 5 m and the upper one at 26 m. Cars can use both, although in reality the upper deck is for the metro and pedestrians. The softened hills are too low right beside the river, so viaducts carry the roads to where the hills are high enough, 150 to 250 m further on. Arrábida has a tall concrete arch, and Infante a thin, flat one between the cliffs. The detailed models come later.
- **Buildings:** where a road goes through a building, about 1,200 buildings have a real passage with inner walls, a ceiling and a stone frame. About 330 that are too low for that have an open gap. Holes in roofs are mended, walls on slopes reach the ground on every side, and roofs that hung in the air stand on the building below or on posts.
- **Water:** the river, the docks and the sea lie 2 m below the quays, with stone quay walls and sloping beaches.
- **Sea:** it reaches the horizon, with the beaches, the breakwaters and the sand spit at the river mouth. The coastline comes from the DGT ground model: low ground connected to the western edge of the map is sea. The survey also caught waves, so low patches far from higher ground count as water.
- **Speed:** about 2.7 ms of work per frame on an RTX 3060 laptop. On built-in Intel graphics at the lightest level it runs at 26 to 29 frames per second, against 30 to 36 without hills.

### 3. The delivery game
Street names, minimap, arrow, single deliveries, timer, package damage, pay and one complete shift.
**Done when:** a new player can finish a shift without help and wants to try another. **This is the point to judge whether the game is fun before going further.**

### 4. A living city
Traffic, pedestrians, parked cars, city sounds, and light from morning to night.
**Done when:** the streets feel busy and the speed target still holds.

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
