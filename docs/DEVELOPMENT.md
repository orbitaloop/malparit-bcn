# Development

`npm run dev` starts the development server on port 5199 (no hot reload: reload by hand). `npx tsc --noEmit` checks the types.

## Test parameters

`/?play=1` skips the title and the riding lesson (add `lesson=1` to keep it). The first rides are scripted in `src/ui/intro.ts`: lesson, five goals, then calls. The title screen photographs the chosen character (`src/actors/costumes.ts`) on the chosen ride (`src/ui/preview.ts`). `hour=17.5`, `x= z= yaw=` (metres from Plaça de Catalunya, x east, z south), `q=low|medium|high|ultra`. `no=` leaves modules out: b buildings, s street furniture and trees, a people and traffic, u interface, n sound. `ai=` leaves parts of the street life out: p people, t traffic, k parked vehicles, g police, c cycles. `nowarm` skips the preparation of the shaders. `lite=1` plays the phone version on a computer, `ease=0..3` forces a comfort step (see below).

The daily challenge (`src/game/day.ts`, `src/ui/daily.ts`) is worked out from the date: job, vehicle and hour, no server. Traffic and passers-by still differ from one ride to the next. A try is spent at the start. Changing the lists or the draw changes the challenge of the day for whoever has the new version.

An insult is sent as `i/es_abrazafarolas.fr.html`: a small page with its own picture for WhatsApp, which goes straight on to `?i=`. The build writes these pages (`tools/insult-pages.mjs`). The pictures are in `public/i/`: after adding or changing an insult, with the dev server running, `node tools/insult-cards.mjs` (missing ones) or `node tools/insult-cards.mjs <id>`. The same tool draws `share.jpg` (`game`).

Links between players (`src/ui/share.ts`): `?j=12-87-102.5` is a result of the daily challenge no. 12 (value, seconds), `?i=es_abrazafarolas` gives an insult, `?d=paella.87` is a challenge on a job (seconds or per cent), `?d=combo.4850` on a single run (cents). The page forgets them once read. The online stats count `share` and `challenge_won`, and mark the visits that came through such a link (`shared`), so that one can see how many players bring another.

## Checks

The browser tests go through `tools/shot.mjs`, which starts Chrome with the real graphics chip and puts the runs in a queue so that they never pile up. **It only works on an Apple silicon Mac for now** (path of Chrome, Metal, `sysctl`): on another system, change the first lines of that file. It uses the Chrome of puppeteer if there is one (`npx puppeteer browsers install chrome`), else the installed Google Chrome. The development server must be running.

| Command | What it proves |
| --- | --- |
| `npx tsc --noEmit` | types |
| `tools/t_police.sh` | chases with an automatic rider: share of escapes, falls of the police, speed at which the caps come |
| `node tools/ai-lab.mjs tools/scen/ghost.js ghost` | police vehicles never go through trees, walls or cars (must be 0 %) |
| `tools/lanes.js` (`--eval` of `tools/shot.mjs`, then `lanes()`) | everything that stands on a traffic lane in the whole city: trees, posts, furniture, walls (about 0) |
| the same with `police`, `driver` | chases one by one; an officer who leaves the car, comes back and drives again |
| the same with `jobs` | the nine jobs played to the end in full traffic, by a good or a beginner rider |
| the same with `route`, `camera`, `assist` | the GPS never cuts through the blocks; nothing hides the rider; the help given to phone players |
| the same with `rambla` | how many people are on the Rambla, and that one can still ride through them (its line, its width and its crowd are in `src/ai/zones.ts`) |
| the same with `longride` | six minutes across the city, one line per minute: memory and everything that looks wrong |
| `tools/t_nan.sh`, `tools/t_where.sh` | one invalid pixel stays one pixel; no invalid pixel while riding |
| `tools/t_long.sh` | long ride: speed, memory, draw calls |
| `node --no-warnings tools/audio_names.mjs` | every sound used in the code exists, every line has a voice |
| `node tools/radio-late.mjs "<address>/?play=1&notrack"` | the radio plays even when the voices arrive late |

Sharpness: `src/core/pace.ts` lowers the resolution of a slow game and brings it back. `node tools/pace-test.mjs` plays it against made-up phones (slow, capped at 30 pictures a second, 50 to 120 Hz) in a second: run it after any change there. A computer never goes under 1 pixel per point (`DESK_DPR` in `src/core/engine.ts`): a slow one gives up details and speed, not sharpness.

Slow devices: a lower resolution only helps the graphics chip, so `src/core/ease.ts` also gives things up in three steps (distance of the shadows, details, trees and people, then the reflections) and takes them back when there is room. A module asks `ease(a, b, c)` for the value of the present step. The step is remembered for the next visit. The same test covers it.

Loading: `node tools/load.mjs "<address>" --mbps 20 --cpu 4` imitates a slow phone and says when the title opens, when one can ride, and which files were asked for nothing. The order is in `src/core/early.ts`: what the title shows, what the ride needs, then the voices, then the rest of the city. The build (`tools/pack.mjs`) cuts the city in two, near the first places and the rest. `window.__open` is true when the title is on the screen, `window.__ready` when people, traffic and sound are there. Someone who presses Play in between sees the loading screen again.

Memory: `node tools/wkmem.mjs "<address>" --stay 14` opens the page in the WebKit of macOS, the nearest thing to an iPhone, and gives its highest and settled memory. `tools/gpumem.js` and `tools/arrays.js` say who holds it. `src/world/pictures.ts` frees pictures once they are on the graphics card. `tools/neg.js` looks for negative light, black and see-through pixels, `tools/flat.js` for triangles whose corners disagree.

Others are pieces of JavaScript run inside the page: `tools/flash.js` (no empty picture when the resolution changes), `tools/glerr.js` (no WebGL error while riding, and the name of the object if there is one), `tools/hitch.js` (long frames and what caused them). `tools/ai-page.js` gives them an automatic rider. For example, 12 seconds of riding while watching for WebGL errors:

```bash
node tools/shot.mjs "http://localhost:5199/?play=1&x=-300&z=-430" shots/x.png --eval "$(cat tools/ai-page.js tools/glerr.js); glerr(12)"
```

## Lessons that cost time

- A `flat` varying must have the same value on the three corners of a triangle: WebGL reads the last corner, Metal the first, and Safari copies every index buffer (200 MB) unless `engine.ts` asks for the first one.
- A varying used as light or colour must be clamped in the fragment shader: with multisampling it is read outside thin triangles, and becomes negative.
- Anything that divides in a shader can give an invalid pixel, and the bloom spreads it into a black square. `mpFinite` in `src/core/engine.ts` contains it, but fix the source too. `isnan()` is removed by the compiler on Metal.
- Resize the picture before drawing it, never after: resizing empties the canvas.
- The coast is corrected by `Streetscape.prepare` before monuments and buildings copy the terrain, otherwise a concrete floor covers the beaches.
- On a phone, what arrives together adds up: the voices and the rest of the city load one after the other to keep the highest memory down. Measure with `lite=1`, several times: one run says nothing.
- Headless Chrome draws one picture every two seconds on a slowed processor unless it gets `--disable-frame-rate-limit --disable-gpu-vsync`.
- A small server that drops connections (`python -m http.server`) makes the loading look broken: about sixty files are asked at once.
- Shaders are compiled behind the loading bar (`Engine.warm`). A new kind of material that only appears during play will cause a stutter.

## Online version

Each push on `main` builds the game twice: GitHub Pages (`.github/workflows/pages.yml`) serves the page, the engine and a full copy of the files; Cloudflare Pages serves the heavy files (`public/_headers`, `public/_redirects`). `public/sw.js` looks in the browser cache, then on Cloudflare, then on GitHub, and checks the SHA-256 of each file. Some Spanish providers block Cloudflare during football matches: `node tools/cdn-lab.mjs silent|closed|page|cut|old` imitates it. Your own copy: `CDN=https://example.org/ npm run build`, or `CDN= npm run build` for none. The online build sends cookieless anonymous stats to PostHog EU only on `orbitaloop.github.io` (disable with `ANALYTICS_KEY= npm run build`).

Players keep the files of the version they last opened. After a change in the format of the files, `node tools/update-ios.mjs <old build> <new build> <simulator id>` opens the new version over the old one in the Safari of an iPhone simulator: the new code must not read the old files. The message about the connection on the loading wall covers any error while the game starts, not only the network.

Interface on phones: `node tools/touch.mjs states --arg sizes=844x390,667x375 --arg langs=es,ca` (too small, cut, covered, outside), `drive` (rides with real touch events), `boot`, `full`, `cost`, `dare` (radio list and challenge button with real fingers), `daily` (the three tries of the daily challenge).

## Rebuilding the city

Not needed to play or to change the game. Python 3.13, about 5 GB of disk, and a few hours because the public servers are slow:

```bash
python3.13 -m venv .venv
.venv/bin/pip install -r pipeline/requirements.txt
cd pipeline
for what in cadastre cadastre_b dtm trees; do ../.venv/bin/python fetch.py $what; done
mkdir -p ../raw/osmfr && curl -L -o ../raw/osmfr/barcelona.osm.pbf https://download.openstreetmap.fr/extracts/europe/spain/catalunya/barcelona-latest.osm.pbf
../.venv/bin/python osm_pbf.py
./rebuild.sh
../.venv/bin/python furniture_zones.py
../.venv/bin/python horizon_osm.py && ../.venv/bin/python horizon.py
```

`fetch.py` keeps what it already has: run it again if a server refused some tiles. The other parts are separate: facades (`facades_cut.py`), monuments (`landmarks_build.sh`), vehicles (`vehicles/build_cars.sh`, `vehicles/build_bikes.sh`), characters (`characters_fetch.py`, `characters_tex.py`, then `tools/chars-*.mjs`), the small textures of the phone version (`small_textures.py`, after the characters and the vehicles), sound (`voices_fetch.py`, then `voices.py`, needs `ffmpeg`). This sequence was run piece by piece while the game was made, never in one go on a clean computer: expect a few stones on the road.

## Sharing the city with Barcelona 3D

`src/world`, the pipeline and most of `src/core` are the same files as in [Barcelona 3D](https://github.com/orbitaloop/barcelona-3d), the city without the game. An improvement made on one side is meant to be copied to the other. With both folders side by side, this shows what differs:

```bash
diff -rq src/world ../barcelona-3d/src/world; diff -rq src/core ../barcelona-3d/src/core; diff -rq pipeline ../barcelona-3d/pipeline
```

Expected differences: in `src/core`, `bin.ts` (the city project always reads packed files), `events.ts`, `geo.mjs`, and the files only one side has (input, statistics, offline files). In `pipeline`, comments and the scripts for vehicles, characters and sounds, which stay here. After a copy, run `npx tsc --noEmit` and look at the city in both projects. City files (`public/data`) are copied after `npm run pack` on the Barcelona 3D side.

## Still to do

1. Over budget: old town (about 6.8 ms for the buildings, limit 5), sea seen from the beach (1.5 ms, limit 1), draw calls in some squares (up to 1143, limit 900).
2. Untested: Safari, Firefox, gamepad, and all the missions in full traffic.
3. Levels of detail of the buildings change without a cross-fade.
