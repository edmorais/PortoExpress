# Publishing Porto Delivery Ace on itch.io

Everything to upload is in this folder:

| File | Where it goes |
|---|---|
| `porto-delivery-ace-itch.zip` | Uploads. `npm run itch` makes it again after changes to the game |
| `cover.png` (630 × 500) | Cover image |
| `screenshots/`, five pictures | Screenshots, in this order |
| `banner.png` (960 × 430, transparent) | Edit theme → Banner. Optional |

## Steps

1. Sign in to itch.io, or make an account. Choose **Dashboard → Create new project**.
2. Fill in the form with the values below.
3. Under **Uploads**, choose the zip file. When it has arrived, tick **This file will be played in the browser**.
4. Leave the page as a **Draft** and save. Open it with **View page** and play one whole shift.
5. Check that sound, saving (reload the page) and full screen work.
6. Set **Visibility & access** to **Public** and save. A first project may wait for a review before it appears in search.

## Values for the form

Names of fields may differ a little from what you see.

| Field | Value |
|---|---|
| Title | Porto Delivery Ace |
| Project URL | porto-delivery-ace |
| Short description | Deliver packages across the real streets of Porto, against the clock and without a scratch. |
| Classification | Games |
| Kind of project | HTML |
| Release status | In development |
| Pricing | No payments. Or “$0 or donate”: browser games can only take donations |
| Embed options | **Click to launch in fullscreen** |
| Mobile friendly | Off. The game needs a keyboard or a gamepad |
| SharedArrayBuffer support | Off, if you see it |
| Genre | Racing |
| Tags | 3D, Driving, Low-poly, Arcade, Open World, Cartoon, Cars, City. Take the ones that itch.io suggests as you type |
| AI disclosure | **Yes**: graphics, sound, text & dialog, and code |
| Languages (Metadata) | English, Portuguese (Portugal) |
| Inputs (Metadata) | Keyboard, Mouse, Gamepad (any) |
| Average session (Metadata) | A few minutes |
| Links (Metadata) | Source code: https://github.com/edmorais/PortoExpress |
| Community | Comments |

The answer about AI has to be Yes: itch.io asks for it whenever AI made any of the content, and the credits of the game say so too.

Colours for **Edit theme**: background `#2B2430`, page `#FFF6E9`, text `#2B2430`, links and buttons `#D2351F`.

## Description, to paste

### English

**The packages are in the car. The clock is running. Dona Odete is waiting, and so is the cat.**

Porto Delivery Ace is a driving game in a cartoon version of the real city of Porto. Collect packages, choose your own way through real streets, and hand everything over in time and in one piece.

- **The whole city:** from Foz and Matosinhos to Campanhã, and across the river to Gaia, with its hills, bridges, tunnels, trams and landmarks.
- **Shifts of eight minutes:** up to three packages at once, more with a van. You choose the order and the way.
- **Packages with a will of their own:** a francesinha that gets cold, a wedding cake that hates corners, a rooster that wakes up when you stop, a piano, a wedding guest who is late and loves it when you drive like it, a barrel of old port, a grandfather clock, and a hive of bees that can’t stand the horn.
- **People to get to know:** sixteen regular customers tell you their stories, one delivery at a time.
- **A name in every quarter:** arrive without a scratch and people start to wave, tip and send you more work.
- **A garage:** five cars and vans, with upgrades and paints.
- **When you are not working:** eight timed runs against your own ghost, 24 painted tiles to find, or just a drive around.

**Controls**

- Keyboard: WASD or arrows to drive, Space for the handbrake, M for the map, E for another package, H for the horn, C for the camera, R to get back to the road, P to pause.
- Gamepad: left stick to steer, RT to go, LT to brake, A for the handbrake, X for the map, LB for another package, Y for the camera, Start for the menu.

**Good to know**

- For computers, in a recent browser. The first start loads about 75 MB, and the rest of the city comes while you drive.
- If it runs slowly, choose lower graphics or less traffic in Settings.
- The game is saved in your browser. Clearing its data deletes your progress.
- In English and European Portuguese.

**Credits**

Concept and game design by Eduardo Morais. Code, models, sounds and words made with Claude, by Anthropic. Music: Claude, after a theme by Eduardo Morais.

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL. Heights: [Direção-Geral do Território](https://www.dgterritorio.gov.pt), CC BY 4.0, adapted. Trees: Município do Porto, CC0. The code is open (MIT) and, with the map data, on [GitHub](https://github.com/edmorais/PortoExpress).

Though the game is based on the real streets of Porto, Gaia, Matosinhos and other surrounding municipalities, we took some creative liberties. Do not use this game to find your way.

### Português

**As encomendas estão no carro. O relógio não para. A Dona Odete está à espera, e o gato também.**

Porto Delivery Ace é um jogo de condução numa versão em desenho animado da cidade do Porto. Recolha encomendas, escolha o seu caminho por ruas reais e entregue tudo a tempo e inteiro.

- **A cidade inteira:** da Foz e de Matosinhos a Campanhã, e do outro lado do rio até Gaia, com as suas colinas, pontes, túneis, elétricos e monumentos.
- **Turnos de oito minutos:** até três encomendas de cada vez, ou mais com uma carrinha. A ordem e o caminho são consigo.
- **Encomendas com vontade própria:** uma francesinha que arrefece, um bolo de noiva que detesta curvas, um galo que acorda quando o carro para, um piano, uma convidada atrasada que adora uma condução ousada, um barril de Porto velho, um relógio de pé e uma colmeia de abelhas que não suportam a buzina.
- **Gente para conhecer:** dezasseis clientes habituais contam a sua história, uma entrega de cada vez.
- **Um nome em cada zona:** quem chega sem um arranhão recebe acenos, gorjetas e mais trabalho.
- **Uma garagem:** cinco carros e carrinhas, com melhorias e pinturas.
- **Fora do trabalho:** oito percursos cronometrados contra o seu próprio fantasma, 24 azulejos para encontrar, ou um simples passeio.

Para computador, com teclado ou comando. Em português europeu e em inglês.

## After publishing

- To send a new version, run `npm run itch`, upload the new zip, tick **This file will be played in the browser** on it, and delete the old one. Saved games stay.
- What was tested: the unzipped file, served from a subfolder like on itch.io, inside a frame, in Edge and Firefox on Windows. Not tested: Safari, a Mac, and itch.io itself.
