# Buildings and facades: sources and licences

No photograph, no scanned texture, no third party model. Everything on a facade is made by code of this repository.

| What | How | Licence |
| --- | --- | --- |
| Footprints, heights, floors, year, style of each building | `public/data/buildings.*`, see `docs/credits/city.md` | see `city.md` |
| Kinds and places of the shops, street names on the marble plates | `public/data/street.json` and `graph.json` (OpenStreetMap), see `city.md` | ODbL, "© OpenStreetMap contributors" |
| Names on the shop signs | invented: lists of common first names, family names and generic words in `src/world/facade-shops.ts`. No name is read from OpenStreetMap | ours |
| 32 tiling materials (stucco, ashlar, brick, sgraffito, wood, shutters, roof tiles...) | drawn on the GPU at start by `src/world/facade-textures.ts` | ours |
| Balconies, mouldings, tribunes, doors, shop fronts, rooms behind the glass, murals | `src/world/facade-kit.ts`, `facade-ground.ts`, `facade-build.ts`, `facade-material.ts` | ours |
| Atlas of railings, grilles, graffiti, plants, laundry, antennas, letters (`public/assets/facades/cut.webp`, `cut.json`) | drawn by `pipeline/facades_cut.py` | drawings ours, letters SIL OFL 1.1, see below |

## Letters

The atlas holds distance fields of the letters of ten open fonts, all under the SIL Open Font Licence 1.1. The font files and their licence texts are in `pipeline/fonts/`: Jost, Barlow Condensed, Bodoni Moda, Kaushan Script, Nunito, Cinzel, Inter, Caveat Brush, Sedgwick Ave Display, Gochi Hand.

Libraries: three.js (MIT), earcut (ISC).
