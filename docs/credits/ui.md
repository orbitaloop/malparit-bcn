# Interface: sources and licences

| What | Source | Licence |
| --- | --- | --- |
| Street plaques (`placa.woff2`) | Josefin Sans 700, `@fontsource/josefin-sans` | SIL OFL 1.1 |
| Ceramic letters and numbers (`rajola.woff2`) | Abril Fatface, `@fontsource/abril-fatface` | SIL OFL 1.1 |
| Shop signs, insults (`retol.woff2`) | Londrina Solid, `@fontsource/londrina-solid` | SIL OFL 1.1 |
| Notices and labels (`avis-500.woff2`, `avis-600.woff2`) | Barlow Semi Condensed 500, Barlow Condensed 600, `@fontsource` | SIL OFL 1.1 |
| Tiles, marble, paper, panot, shadow of the plane tree (`public/assets/ui/`) | drawn by `tools/ui-textures.py` | ours |
| Pictures of the bikes (`bike-*.webp`) | rendered from the game models by `dev/ui-bikes.html`, `tools/ui-bikes.py` | ours |
| Icons, frames of the tiles | drawn in `src/ui/dom.ts` and `src/ui/tiles.ts` | ours |
| Plan of the city, minimap, positions of the places (`src/ui/places.json`) | `public/data` (see `city.md`) and OpenStreetMap through `tools/ui-places.py` | ODbL, "© OpenStreetMap contributors" |

The licence text and the copyright lines of the fonts are shipped in `public/fonts/OFL.txt`. The screen Credits of the game (`src/ui/menus.ts`, class `Credits`) shows every mandatory attribution of this folder: update it when a source is added.
