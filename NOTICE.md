# Licences in this repository

The MIT License in [LICENSE](LICENSE) covers the code and original artwork. It does **not** cover the map and height data.

## Map data

`blender/Porto.blend`, `data/porto-roads.json`, `data/porto-green.json`, `data/porto-buildings.json`,
`data/porto-small.json`, `data/porto-rails.json`, `data/porto-buses.json`, `data/porto-signs.json`, `data/porto-cafes.json`,
`data/porto-parishes.json` and everything generated from them in `public/city/` contain data from OpenStreetMap,
© OpenStreetMap contributors, available under the Open Database License (ODbL) 1.0.

- Credit and terms: https://www.openstreetmap.org/copyright
- Licence text: https://opendatacommons.org/licenses/odbl/1-0/

The scripts in `tools/` turn these files into the city of the game. Anyone who shares the map data, or data made from it,
must keep this credit and follow the ODbL. The outlines and heights of the landmarks in `tools/landmarks_*.py` also come from
OpenStreetMap, under the same terms. The rest of those models is original work.

## Height data

`data/porto-heights.npz`, and the ground heights in `public/city/` made from it, come from the 2 m ground model (LiDAR) of the
Direção-Geral do Território (DGT), Portugal, available under the Creative Commons Attribution 4.0 licence (CC BY 4.0).

- Source: https://www.dgterritorio.gov.pt
- Licence text: https://creativecommons.org/licenses/by/4.0/
- Changes made: reduced to a 10 m grid and converted to the map's own coordinates. For the game, the heights are also smoothed, lowered to 60% and
  limited in steepness, so they are not suitable for measuring anything. The coastline in the game is also worked out from these heights.

## Trees

`data/porto-trees.json`, and most trees of Porto in `public/city/`, come from the "Inventário Arbóreo" of the Município do Porto, available
under Creative Commons CC0 1.0, which asks for no credit. The city suggests naming it as the source, and the game does.

- Source: https://dadosabertos.cm-porto.pt/dataset/identificacao-e-caracterizacao-do-arvoredo-do-municipio-do-porto, downloaded on 27 December 2026
- Licence text: https://creativecommons.org/publicdomain/zero/1.0/
- Changes made: places converted to latitude and longitude, and only place, species and age kept. In the game some trees stand a few metres away
  from their real place.

## Fonts

The three files in `src/ui/fonts/` come from Google Fonts, reduced by Google to the letters of western European languages. They are available
under the SIL Open Font License 1.1: free to use, change and share, but not to sell on their own.

- Kanit Bold Italic and Black Italic, © 2020 The Kanit Project Authors (https://github.com/cadsondemak/kanit)
- Barlow Condensed SemiBold, © 2017 The Barlow Project Authors (https://github.com/jpt/barlow)
- Licence text: https://openfontlicense.org

## Libraries

- Three.js, MIT License, © three.js authors
