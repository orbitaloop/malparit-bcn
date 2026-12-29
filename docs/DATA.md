# City data formats

All files are in `public/data/`, produced by `pipeline/` from official open data (see `docs/credits/city.md`). Coordinates: game metres, x east, z south (already flipped) unless said otherwise. Chunks are 250 m squares: chunk (i, j) covers x in [250 i, 250 (i+1)] and **north** y = -z in [250 j, 250 (j+1)].

Never edit these files by hand: change the pipeline.

The online version reads packed copies made by `tools/pack.mjs` (gzip, `.binz` and `.glbz`): `ground` and `buildings` are cut in two, near the first places and `-far` for the rest, the surfaces are stored as runs, and the footpaths of `graph.json` move to `walk.json`. Each ground piece is checked to come back identical.

| File | Reader | Content |
|---|---|---|
| `ground.bin/json`, `terrain.bin` | `src/world/ground.ts` (`CityGround`) | street surfaces, curbs, exact heights, 0.5 m surface raster |
| `buildings.bin/json` | `src/world/city-data.ts` (`CityData.parse(k)`) | every building part: footprint rings, base and top height, real number of floors, real year, style id, walls typed STREET / COURT / PARTY |
| `marks.bin` | 16 bytes per record, sorted by chunk | road paint: i32 x*100, i32 z*100, i16 angle*10000 (rad, direction = (cos a, sin a) in x,z), u8 length*20, u8 width*50, u8 type, 3 pad. Types: 0 white bar, 1 yellow bar, 2 bike symbol, 3 straight arrow, 4 right arrow, 5 left arrow, 6 BUS, 7 "30", 8 yield triangle. Length is along the direction |
| `street.json` | JSON | `furniture`: {kind: [[x, z, yaw, extra]]} with kinds bench, bikerack (extra = capacity), fountain (Barcelona cast iron drinking fountain), bin, container (recycling, colours vary), postbox, busstop, metro (entrance), kiosk, bicing (public bike station, extra = capacity; from the Bicing feed, cached in `raw/bicing.json`, delete it to fetch today's stations), taxi, bollard, motopark, signal (traffic light, faces the traffic along yaw, extra 1 = wide road with overhead arm), lamp. yaw faces the roadway. `shops`: [[x, z, osmKind, hasTerrace]] real shops at their real address. `parked`: [[x, z, yaw, 0 car / 1 van / 2 motorbike]] |
| `trees.bin` | 6 bytes per tree, sorted by chunk | i16 x*10, i16 z*10, u8 species (0 plane tree, 1 round broadleaf such as hackberry, 2 Canary palm, 3 fan palm, 4 stone pine, 5 cypress, 6 jacaranda, 7 tipuana, 8 orange tree), u8 size class 1..4 (4 = monumental). From the official inventory of the city: position and species are real |
| `graph.json` | JSON | traffic: `nodes` [x, z, hasSignal], `edges` [a, b, lanesForward, lanesBackward, km/h, nameIndex, [x,z,x,z...], stop distances, crossing distances, busOnly], `names`; `walk`: `nodes` [x, z], `edges` [a, b, half width, kind 0 sidewalk ring / 1 crossing / 2 pedestrian street / 3 path] |
| `horizon.bin/json`, `horizon_*.webp` | `src/world/horizon.ts` | relief, outer buildings, land cover and shore maps around the playable box, written by `pipeline/horizon.py` |

## Building styles
0 Eixample classic before 1937, 1 old town, 2 1937-1959, 3 1960-1980 brick and terraces, 4 1981-2003, 5 contemporary, 6 offices, 7 industrial or big box, 8 one-storey courtyard extension, 9 public building or church. Wall: solid on the left of p0 -> p1 (north-up view). Party walls ("mitgeres") are blind rendered walls above a lower neighbour.
Floor heights per style [ground floor, upper floors]: 0 [4.7, 3.5], 1 [4.0, 3.15], 2 [4.2, 3.15], 3 [4.0, 3.0], 4 [4.1, 3.0], 5 [4.3, 3.05], 6 [4.5, 3.6], 7 [5.5, 4.0], 8 [4.0, 3.2], 9 [4.8, 3.9]. top = base + ground floor + (floors - 1) * upper floor; the parapet of the roof terrace comes on top.

## Test page
`dev/city.html?x=&z=&y=&yaw=&pitch=&hour=&r=&q=&fov=` shows the real city with the real engine (`src/core/engine.ts`): y is metres above ground, yaw in degrees with 0 = south (+z), 90 = east, 180 = north; hour 0..24 (real June sun); r = radius loaded. Eixample streets run at yaw 45, 135, 225, 315.
