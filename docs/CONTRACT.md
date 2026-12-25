# Technical contract

A browser game: ride a scooter or a bike through the REAL Barcelona (official map data). GTA-like free roam, Carmageddon-like chaos, but nobody ever dies: pedestrians tumble comically, get up and insult you in Catalan, Spanish or their own language. The player collects insults. **Realistic and beautiful picture, slapstick accidents.** Players who live in Barcelona must recognise it.

## Stack
- Vite + TypeScript + three 0.187 (WebGL2, `WebGLRenderer`), `postprocessing` + `n8ao`, Rapier 3D compat. No framework. No CDN at runtime: every asset is local.
- Each module has a test page `dev/<module>.html` (`<script type=module src="./<module>.ts">`) that sets `window.__ready = true` when the scene is drawn.
- Screenshots and probes with the real GPU: `node tools/shot.mjs http://localhost:5199/dev/x.html shots/x.png [--wait js] [--eval js]... [--settle ms] [--size 1600x900] [--fps]`. Look at the picture before calling something good.
- Downloads: official open sources only, cached in `raw/<name>/` (not in the repository). Note source and licence in `docs/credits/<module>.md`.

## World conventions
- Metres. three.js axes: **x = east, y = up, z = south (z = -north)**. Origin = Placa de Catalunya, sea level y = 0.
- Heading `yaw` in radians: forward = (sin yaw, 0, cos yaw), so yaw 0 looks along +Z and every model FACES +Z. Its right-hand side is -X. `object.rotation.y = yaw`.
- Model origin on the ground, at the centre of the footprint (between the wheels for vehicles).
- Eixample streets are rotated about 45 degrees: "sea side" is roughly +x +z.

## Shared context (`src/core/ctx.ts`)
Every system receives `ctx`. The essentials:
```ts
ctx.scene, ctx.camera, ctx.renderer
ctx.t, ctx.dt, ctx.frame                       // seconds, clamped dt, frame counter
ctx.quality: 'low'|'medium'|'high'|'ultra'
ctx.sun: { dir: Vector3 (towards the sun), night: number 0..1 }
// ctx.lit injects shader names uSkyLut uLampMap uLampBox uFogK uFogSun uMpNight uMpTime vMpW: never declare these yourself (uNight, uTime are free for you)
ctx.lit(material)                               // MUST be called once on every lit material (adds cascaded shadows). Keeps an existing onBeforeCompile.
ctx.ground.height(x, z): number                 // surface height, curbs included
ctx.ground.kind(x, z): GroundKind               // 'road'|'sidewalk'|'cycle'|'plaza'|'park'|'sand'|'water'|'building'|'tram'
ctx.events.on(name, fn) / .emit(name, payload)  // typed, see core/events.ts
```
Dev pages use `makeDevCtx()` from `src/core/devctx.ts`: same interface, flat ground, daylight sky, shadows, tone mapping, OrbitControls. A module works unchanged with both.

## Rules for good pictures at 60 fps
- Whole game budget on an Apple M3 at 1728x1080: 16 ms per frame. Instancing everywhere, merged geometry, few draw calls (whole frame under 900 including shadows), frustum culling by 250 m chunks, LODs.
- MAX_TEXTURE_IMAGE_UNITS is 16 and shadows + environment already use 5. At most 6 textures per material: use atlases and `DataArrayTexture`.
- PBR materials (`MeshStandardMaterial`, `MeshPhysicalMaterial` only for car paint and hero glass), sRGB colour textures, linear data textures. Physically plausible albedo (nothing under 0.03 or above 0.85). Emissive parts read `ctx.sun.night`.
- Look: June in Barcelona, warm Mediterranean light, slightly filmic. No cartoon look, no flat primary colours, no plastic. Edges need bevels, surfaces need dirt, wear, small variation.
- Everything random must be seeded (`src/core/rng.ts`) so that the city is the same on each run.
- No allocation in per-frame code (reuse vectors).
- GLB files: meshopt compression, textures WebP, sized for their size on screen. Whole game download target: under 60 MB.

## UI language
Spanish, Catalan, French and English: the first language of the browser that is one of them, else Spanish. Texts go through `src/ui/i18n.ts` (key → {fr,en,es,ca}). Insults stay in their original language; the UI shows a translation.

## Tone
Slapstick, affectionate mockery of everybody (locals, tourists, cyclists, police). No blood, no death, no children hit, no slurs about origin, religion, gender, sexuality, disability or body. Ordinary vulgarity is welcome (malparit, gilipollas, capullo, ves a cagar). No real brand logos: invent parody names (signs of public services may imitate the real ones).
