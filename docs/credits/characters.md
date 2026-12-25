# Characters

| What | Source | Licence |
| --- | --- | --- |
| Pedestrians and riders (28 avatars), their textures, skeleton and motion clips | Microsoft Rocketbox avatar library, https://github.com/microsoft/Microsoft-Rocketbox | MIT, Copyright (c) 2020 Microsoft Corporation |
| Ragdoll physics | Rapier (`@dimforge/rapier3d-compat`) | Apache-2.0 |
| Mesh simplification and compression | meshoptimizer | MIT |

Changes made for the game: meshes welded, reduced to 38 bones and three levels of detail, textures moved to one 1024 px atlas per avatar (2048 px for the riders), clips resampled and cleaned into loops. Recoloured or repainted by `pipeline/characters_edits.py`: grey hair and older skin (Carme, Ramon, Josep), sunburn (Kevin), the kit of an invented team (Pau, "PANOT" is an invented sponsor), city police uniforms with a chequered band (guardia1, guardia2, guardia3).

Made from scratch in code: helmet, backpack, phone, cup, trolley and other props (`src/actors/chars-gear.ts`, `src/actors/chars-props.ts`).

The MIT licence text of the library ships with the files: `public/assets/chars/LICENSE.txt`. It is also shown in the credits of the game.
