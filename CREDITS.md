# Licences and credits

The **code** is under the [MIT licence](LICENSE). The files that come from open data, free fonts, free voices or a free character library keep **their own licence**. If you reuse one of these folders, follow its line.

| Folder | What it is | Licence |
| --- | --- | --- |
| `src/`, `dev/`, `tools/`, `pipeline/` (scripts) | code | MIT |
| `public/data/` (all files except the two lines below) | the city: streets, shops, street furniture, places | derived from OpenStreetMap, [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/), [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) |
| public bike stations inside `public/data/street.json` | names are not kept, only places and sizes | Bicing station feed, Ajuntament de Barcelona ([Open Data BCN](https://opendata-ajuntament.barcelona.cat), CC BY 4.0); the merged file is under ODbL 1.0 |
| `public/data/buildings.*` | footprints, floors, years | derived from data of the Dirección General del Catastro, see below |
| `public/data/terrain.bin` | terrain | Obra derivada de MDT05, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) [scne.es](https://www.scne.es) |
| `public/data/trees.bin` | street trees | Ajuntament de Barcelona, [Open Data BCN](https://opendata-ajuntament.barcelona.cat), CC BY 4.0, merged with trees and woods of © OpenStreetMap contributors: the merged file is under ODbL 1.0 |
| `public/data/horizon*` | hills and city beyond the playable area | relief: Obra derivada de MDT25, CC BY 4.0 scne.es; buildings, land use and coast: © OpenStreetMap contributors, ODbL 1.0 |
| `src/ui/places.json`, `public/assets/furniture/zones.json` | places and zones read from the map | © OpenStreetMap contributors, ODbL 1.0 |
| `public/assets/landmarks/landmarks.json` | footprints and positions of the monuments | © OpenStreetMap contributors, ODbL 1.0 |
| `public/assets/landmarks/*.glb` | our models of the monuments | modelled for this game, outlines from OpenStreetMap (ODbL 1.0) |
| `public/assets/chars/` | people and their motions | Microsoft Rocketbox, MIT, © 2020 Microsoft Corporation, modified: [licence text](public/assets/chars/LICENSE.txt) |
| `public/assets/voices/`, `public/assets/audio/` | insults, choirs, crowd, music and sounds | made for the game; the voices are synthetic: Catalan, songs, crowd and radio by [Piper](https://github.com/OHF-Voice/piper1-gpl) voice models, two of them share-alike, the insults and street lines of the other languages by [Qwen3-TTS](https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign) VoiceDesign (Apache 2.0): treat both folders as [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Voice by voice: [docs/credits/audio.md](docs/credits/audio.md) |
| `public/assets/vehicles/`, `facades/`, `nature/`, `ui/`, textures of `landmarks/` | models and textures made by the scripts of this repository | MIT |
| `public/fonts/`, `pipeline/fonts/` | typefaces | SIL OFL 1.1, texts in the same folders |
| libraries inside the built game | three.js, postprocessing, n8ao, Rapier, earcut, meshoptimizer | [public/THIRD-PARTY-LICENSES.txt](public/THIRD-PARTY-LICENSES.txt) |

The tone curve in `src/core/engine.ts` follows the [Minimal AgX Implementation](https://iolite-engine.com/blog_posts/minimal_agx_implementation), MIT, Copyright (c) 2024 Missing Deadlines (Benjamin Wrensch).

All the data was modified for the game. Details, sources and exact attributions, module by module: [docs/credits/](docs/credits/).

**Buildings.** They are derived from the [INSPIRE services of the Dirección General del Catastro](https://www.catastro.hacienda.gob.es/webinspire/index.html) (downloaded in December 2026): shapes simplified, floors turned into heights, styles invented. This is not cadastral cartography nor official cadastral information. The original files are not redistributed here.

**What the MIT licence does not cover.** The models show existing buildings and works. Our licence covers our models, not the rights of the architects, artists and owners in the works and names they depict.

**Fiction.** Shops, adverts, brands, football teams, announcements, fines and police dialogues are invented; if one of them matches a real business, it is a coincidence. A few signs (metro, bus stops, public bikes, city police) imitate those of the real public services because the street would not look like Barcelona without them. The game is not affiliated with, nor approved by, the Ajuntament de Barcelona, the Guàrdia Urbana, TMB, Bicing, or the owners of the buildings it shows.
