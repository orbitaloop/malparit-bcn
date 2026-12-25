# Monuments: sources and licences

| What | Source | Licence |
| --- | --- | --- |
| Footprints, heights and positions of the monuments (cached in `raw/osm_lm/`), positions of the modernista lamp posts | (c) OpenStreetMap contributors, https://www.openstreetmap.org/copyright | ODbL |
| All 3D models (27 files in `public/assets/landmarks/`) | built from zero by `pipeline/landmarks*.py` | ours |
| All textures (`detail_a.webp`, `detail_n.webp`, 31 layers) | computed by `pipeline/landmarks_tex.py` | ours |
| Lettering of the bell towers | Jost, `pipeline/fonts/jost.ttf` | SIL Open Font License 1.1 |
| Sign of the Boqueria | Bodoni Moda, `pipeline/fonts/bodoni.ttf` | SIL Open Font License 1.1 |
| Mesh compression and decoding | meshoptimizer | MIT |
| Baked ambient occlusion | Embree through `embreex` | Apache-2.0 (tool only, nothing shipped) |

No third party 3D model, scan, photograph or photogrammetry was used or copied. Shapes come from the plan in OpenStreetMap, from published dimensions (total heights, number of towers, number of storeys) and from general knowledge of the buildings. Sculptures, mosaics, reliefs, ironwork and the pavement mosaic of the Rambla are simplified drawings of our own in the spirit of the place, not reproductions.

Known liberties: the Sagrada Familia is shown as it stands at the end of 2026, without the Glory facade and its four bell towers, so 14 towers and not 18. The texts of the fun facts were written for the game.

To show in the credits of the game: "Monuments modelled for this game from (c) OpenStreetMap contributors data (ODbL)."

Rebuild: `PYTHONPATH=pipeline .venv/bin/python pipeline/landmarks.py [id...]`, then `node pipeline/landmarks_pack.mjs [id...]`. Look at one: `dev/landmarks.html?id=sagrada&dist=250&az=40&night=0`.
