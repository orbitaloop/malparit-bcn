# MALPARIT!

**Ride a scooter through the real Barcelona. Knock people over. Nobody dies: they get up and insult you.**

A browser game, half open-world chaos, half love letter to a city. The map is not inspired by Barcelona, it *is* Barcelona: the buildings come from the land registry with their real footprint, number of floors and year, the street trees from the city inventory, and the streets, squares, fountains and hills are where they are. The playable area is about 5 by 6 km, from Montjuïc to Sant Pau and Park Güell, with the old town, the Eixample, Gràcia and the beaches. The accidents are slapstick. The insults come in Catalan, Spanish and the language of the tourist you just hit, with a translation, and you collect them like stickers.

**Two projects, one city:** this is the game. The city alone, without the scooters and the insults, is [Barcelona 3D](https://github.com/orbitaloop/barcelona-3d), a free base for your own game, simulation or map.

![The title screen above the Sagrada Família](docs/img/title.webp)

| | |
| --- | --- |
| ![Riding through a café terrace](docs/img/terrace.webp) | ![The beach](docs/img/beach.webp) |
| ![A police motorbike has met a tree](docs/img/police.webp) | ![Shops in the Eixample](docs/img/shops.webp) |

**Trailer, 32 seconds, with the sound on: [català](https://orbitaloop.github.io/malparit-bcn/press/trailer-ca.mp4), [castellano](https://orbitaloop.github.io/malparit-bcn/press/trailer-es.mp4), [English](https://orbitaloop.github.io/malparit-bcn/press/trailer-en.mp4), [français](https://orbitaloop.github.io/malparit-bcn/press/trailer-fr.mp4).** Or [20 more seconds](https://orbitaloop.github.io/malparit-bcn/clip.mp4).

Writing about the game? Everything is in the [press kit](https://orbitaloop.github.io/malparit-bcn/press/).

## Play

**In the browser: [orbitaloop.github.io/malparit-bcn](https://orbitaloop.github.io/malparit-bcn/)** (about 45 MB on a phone and 55 MB on a computer the first time, then the browser keeps the files; you can ride long before the end).

On your own machine, you need [Node.js](https://nodejs.org) 22.12 or later and a computer with a decent graphics chip.

```bash
git clone https://github.com/orbitaloop/malparit-bcn.git
cd malparit-bcn
npm install
npm run build
npm run preview -- --port 5200
```

Then open http://localhost:5200. The game speaks Spanish, Catalan, French and English: it follows the language of your browser (Spanish when it knows none of yours), and you can change it in the settings.

A first ride starts with a short lesson (steer, accelerate, brake), then goals that get harder, then jobs that call you wherever you are. On the title screen you choose who rides: four locals, a pirate with a parakeet, a courier, a pigeon or a casteller.

It was developed and tested in Chrome on an Apple Silicon Mac. It also runs in Firefox 161 and in the engine of Safari on the same machine. Phones have touch controls and a light mode, and the game lowers its own quality when it runs slowly. It is still heavy for old phones, which may close the page. Windows and Linux are untested. Reports are welcome.

## Controls

| Key | Action | Key | Action |
| --- | --- | --- | --- |
| `W` `S` or arrows | accelerate, brake | `V` | change vehicle (five of them) |
| `A` `D` or arrows | steer | `C` | change camera |
| `Shift` | flat out | `M` | map |
| `Space` | skid | `I` | album of insults |
| `E` | hop (kerbs) | `R` | radio |
| `B` | bell | `O` | photo mode |
| `G` | answer an insult | `Backspace` | get back on the road |
| `F` | take a job | `Esc` | pause |

On a computer the same actions also have buttons at the bottom of the screen.

Sightseeing comes in two sizes: five fine monuments near you, or all of them. A marker with its name shows where to look, and a sight counts only when you can see it: ahead of you, from its good side, with no house in the way.

The radio also has a button above the small map (next to it on a phone): it lists the three stations.

Every day there is one challenge, the same for everybody: same job, same vehicle, same hour, three tries.

Players can send each other an insult (from the album), a challenge (after a job) or the bill of their ride (pause menu). Everything is in the link: no account, no name, no server.

Gamepad support is written but nobody has tested it yet. The police want a word with you: stay out of their sight, or change vehicle while they are not looking. The settings offer three police forces: easy-going, normal and relentless.

## What is real and what is not

**Real:** building footprints, floors and years; streets, crossings, lanes, bike racks, bins and drinking fountains; the position and species of street trees; the terrain and the hills on the horizon; the course of the June sun.

**Invented:** the drawing of each facade (its style follows the year, district and height of the building, so your own house will not match window for window), all shop names, the people, the boats and the terrace tables.

## How it works

TypeScript, [three.js](https://threejs.org) and [Rapier](https://rapier.rs), no game engine, no server: everything is a static file.

| Folder | Content |
| --- | --- |
| `src/core` | renderer, sky, shadows, colour, input |
| `src/world` | ground, facades, trees, street furniture, sea, monuments |
| `src/ai` | pedestrians, traffic, parked vehicles, police |
| `src/actors` | crowd, riders, ragdolls |
| `src/game` | riding, falls, missions, score, insults |
| `src/ui` | title, map, album, photo mode |
| `src/audio` | sounds, voices, three radio stations |
| `pipeline` | Python and Node scripts that turn open data into the city |
| `tools`, `dev` | automatic tests, test pages |

- [docs/DATA.md](docs/DATA.md): formats of the city files.
- [docs/CONTRACT.md](docs/CONTRACT.md): conventions shared by all the modules.
- [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md): test parameters, checks, lessons learned, what is left to do.

You do not need the pipeline to play or to change the game: its results are in `public/`.

Only want the city, without the scooters and the insults? It is a project of its own: [Barcelona 3D](https://github.com/orbitaloop/barcelona-3d), a base for other games, simulations and maps.

> **Agent note (sync with Barcelona 3D):** whenever a session modifies the shared city (monuments in `pipeline/landmarks*` or `public/assets/landmarks/`, or buildings, ground, trees, facades in `src/world/` or `public/data/`), remind the maintainer at the end of the session to sync those changes to `../barcelona-3d` (for landmarks: `cd ../barcelona-3d && npm run sync:landmarks -- --push --release`).

## Make it yours

The game is open source, so take it: fix it, change it, publish your own version, even a paid one. New insults, new jobs, another vehicle, a kinder city or a worse one, most of it is in `src/game`. If you only want the streets, start from [Barcelona 3D](https://github.com/orbitaloop/barcelona-3d).

**If you publish a modified version, please credit [Simple AI Studio](https://simpleaistudio.com) with a link** where players can see it, in your credits or on your page. Ready to copy:

```html
Based on <a href="https://github.com/orbitaloop/malparit-bcn">MALPARIT!</a> by <a href="https://simpleaistudio.com/">Simple AI Studio</a>
```

The licence obliges you to keep the copyright notice, which carries this request, in every copy of the code. The data and the voices have their own terms, see [Licences](#licences). Then open an issue to show us what you made.

## Improve this version

**Are you a developer, or good with AI? Pull requests are welcome, and there is plenty to improve.** Speed on old phones, Windows, Linux and gamepads nobody has tested, new jobs, better insults: ideas and the few rules are in [CONTRIBUTING.md](CONTRIBUTING.md). AI-written code is fine (this game is full of it) as long as you tried it in the game yourself.

### Wanted: volunteers to make the city more real

This is the help we would love most. The footprints, heights and trees are real, but the facades are invented and many places are still missing. If you know Barcelona, 3D modelling, shaders or open data, pick something:

- **Truer facades**: colours, materials, balconies and corner shapes closer to the real streets.
- **More monuments**: Mercat de Sant Antoni, Hospital Clínic, more of the Park Güell.
- **More city**: Sants, Les Corts, Sarrià, Poblenou, Sant Andreu and Horta are only a distant backdrop.
- **Seasons and weather**: it is always 21 June, and it never rains.
- **Your own street**: tell us what is wrong in it.

The city is shared by both projects, so **send this work to [Barcelona 3D](https://github.com/orbitaloop/barcelona-3d#what-could-be-better)**: we copy it into the game, and every project built on the city gets it too. Changes to the game itself (riding, people, police, jobs, insults) come here.

Not a developer? Bug reports, corrections by people who live there and better insults in your language are just as welcome: [open an issue](https://github.com/orbitaloop/malparit-bcn/issues/new/choose).

House rules for the insults: rude and funny, never about skin, religion, gender, sexuality, disability or body, and never about origin either (the only exception is a pair of affectionate nicknames that Catalans give to people from Barcelona). Nobody dies and no child is ever hit.

## Who made it

A French person who settled near Barcelona, fell for the city and is learning Catalan, one insult at a time. MALPARIT! was made with AI agents by their company, [Simple AI Studio](https://simpleaistudio.com), which teaches small companies to put AI to work on their own tasks: [AI training in Barcelona](https://simpleaistudio.com/es/formacion-ia-barcelona/) in your office, or live online. The story of the project, and what a business can learn from it: [English](https://simpleaistudio.com/blog/what-building-a-video-game-with-ai-teaches-small-business/), [español](https://simpleaistudio.com/es/blog/videojuego-barcelona-ia-lecciones-pymes/), [français](https://simpleaistudio.com/fr/blog/jeu-video-barcelone-ia-lecons-pme/).

## Licences

Code under the [MIT licence](LICENSE). The map data, voices, characters and fonts have their own open licences: see [CREDITS.md](CREDITS.md). In short: © OpenStreetMap contributors (ODbL), Dirección General del Catastro, Ajuntament de Barcelona, Instituto Geográfico Nacional, Microsoft Rocketbox, voices by Piper (CC BY-SA) and Qwen3-TTS.
