<p align="center"><img src="release/banner.png" width="640" alt="Porto Delivery Ace"></p>

<p align="center">A driving game for the browser: deliver packages across the real streets of Porto, against the clock and without a scratch.</p>

<h3 align="center"><a href="https://edmorais.itch.io/porto-delivery-ace">▶ Play it on itch.io</a></h3>

<p align="center">For computers, with a keyboard or a gamepad. In English and European Portuguese. Nothing to install.</p>

| | |
|---|---|
| ![Driving along the quay in Gaia in the evening, with the Luís I bridge ahead](release/screenshots/1-evening-by-the-bridge.png) | ![Driving up Rua dos Clérigos towards the church](release/screenshots/2-rua-dos-clerigos.png) |
| ![Choosing a car and its colour in the garage](release/screenshots/3-garage.png) | ![Rain in Foz](release/screenshots/4-rain-in-foz.png) |

## The game

- **The whole city:** from Foz and Matosinhos to Campanhã, and across the river to Gaia, with its hills, bridges, tunnels, trams and landmarks.
- **Shifts of eight minutes:** collect up to three packages at once, or more with a van, and choose your own order and way. Every day starts in another part of the city.
- **Packages with a will of their own:** a francesinha that gets cold, a rooster that wakes up when you stop, and six more.
- **People to get to know:** your boss asks for something every day, and sixteen regular customers tell you their stories, one delivery at a time.
- **A name in every quarter:** good deliveries make people wave, tips grow, and shops send their packages with you.
- **A garage:** five cars and vans, each with its own upgrades, and paints for all of them.
- **When you are not working:** eight timed runs against your own ghost, 24 painted tiles to find, or just a drive around.

The game is saved in your browser.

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

## Run it yourself

You need [Node.js](https://nodejs.org) 24 or later, and [Blender](https://www.blender.org) 5.3 to build the map.

```
npm install
npm run map     # turns blender/Porto.blend into the city of the game (about 25 minutes)
npm run dev     # then open http://localhost:5173
```

- [DEVELOPING.md](DEVELOPING.md) explains the tests, the options for trying things out, and which file does what.
- [PLAN.md](PLAN.md) tells how the game was designed and built, and why.

## Credits and licences

Concept and game design by Eduardo Morais. Code, models, sounds and words made with Claude, by Anthropic. Music: Claude, after a theme by Eduardo Morais.

The code is under the [MIT License](LICENSE). The map and height data have their own licences: map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL. Heights: [Direção-Geral do Território](https://www.dgterritorio.gov.pt), CC BY 4.0, adapted. Trees: Município do Porto, CC0. [NOTICE.md](NOTICE.md) has the details.

Though the game is based on the real streets of Porto, Gaia, Matosinhos and other surrounding municipalities, we took some creative liberties. Do not use this game to find your way.
