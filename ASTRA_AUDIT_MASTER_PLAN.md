# Entebbe Botanical Gardens 3D — Complete Master Plan & Astra 6.3 Audit Dossier

> **Purpose:** Single source of truth covering the full architectural plan, ground-truth Entebbe research, completed implementation (Commits `1a5b9ed` → `24a5aa4`), verified test & browser state, strict codebase invariants, and concrete audit targets for **Astra 6.3**.
>
> **Repository:** `https://github.com/okechbrian/entebbe-botanical-3d.git` (`branch: main`)  
> **Production Target:** `https://entebbe-3d.vercel.app` (Vercel project `entebbe-3d`, team `okechagiubrian-8813`)
> **Stack:** Next.js 15.5 (App Router) · React 19 · Three.js / React Three Fiber · Zustand · Tailwind CSS · Vitest · Blender 5.3.1 asset pipeline  
> **Full Research, Plan Archive & Visual References:** [docs/astra-handover/README.md](docs/astra-handover/README.md)

---

## 0. Complete Handover Bundle (`docs/astra-handover/`)

> **Apology to Astra 6.3:** Apologies for omitting the raw research dossiers, historical plans, and visual references in the first handover commit (`582f72d`), and for initially referencing the older `entebbe-botanical-3d.vercel.app` URL instead of `https://entebbe-3d.vercel.app`. All full YouTube/X/High-Pass/DEM research reports, all 10 plans, and all 11 reference images are now committed under `docs/astra-handover/` for your audit.

All primary visual reconnaissance, YouTube studies, X reference analyses, High Pass benchmarks, Copernicus 30m DEM & OSM surveys, reference imagery, and every implementation plan are checked into git under `docs/astra-handover/`:
- **Full YouTube Research (8 HD/4K Tours):** [01_youtube_botanical_gardens_research.md](docs/astra-handover/research/01_youtube_botanical_gardens_research.md) & [02_youtube_entebbe_streets_research.md](docs/astra-handover/research/02_youtube_entebbe_streets_research.md)
- **X Reference Teardowns (*TERANGA RP* & `@kolifa06`):** [03_x_game_references_research.md](docs/astra-handover/research/03_x_game_references_research.md)
- **High Pass Graphics Study & Live Gap Audit:** [04_high_pass_graphics_and_gap_audit.md](docs/astra-handover/research/04_high_pass_graphics_and_gap_audit.md)
- **Copernicus 30m DEM & OSM GIS Survey + Scripts:** [05_copernicus_dem_and_osm_gis_survey.md](docs/astra-handover/research/05_copernicus_dem_and_osm_gis_survey.md)
- **Primary Unified Master Plan + All 9 Earlier Phase Plans:** [docs/astra-handover/plans/entebbe_unified_realism_plan.md](docs/astra-handover/plans/entebbe_unified_realism_plan.md) (plus all 9 phase plans in `docs/astra-handover/plans/`)
- **Curated Visual Reference Pack (11 frames & real Entebbe photos):** `docs/astra-handover/references/`

---

## 1. Product Vision & Experience Pillars

Entebbe Botanical Gardens 3D unifies four playable 3D experiences built on real OpenStreetMap (OSM) geometry, Copernicus 30m DEM elevation, and ground-truth visual reconnaissance of Entebbe, Uganda:

| Route | Mode | Visual & Gameplay North Star |
| :--- | :--- | :--- |
| `/rally` | **Red Earth Rally & Entebbe Free Drive** | **TERANGA RP** living African street realism + **High Pass** graphics, weather, reflections & chassis physics across real 1:1 GPS Entebbe (`Botanical Gardens ↔ Berkeley Rd ↔ Victoria Mall ↔ Entebbe Town ↔ Kitooro ↔ Kiwafu Rd ↔ Nakiwogo Ferry`). |
| `/rally/showroom` | **360° Vehicle Inspection Studio** | Authentic 2006 VW Polo 9N3 1.6 BTS 6-speed Tiptronic (`A 906 BBV`, white background) + Blender 5.3.1 Ugandan fleet inspection & paint/rim/plate customization. |
| `/run` | **Tarzan's Jungle Trail Runner** | **`@kolifa06` misty rainforest flow**: backlit equatorial mist, sunbeam shafts, mossy fallen-log boost ramps (`>>`), aerial Canopy Leaf-Kite Glider, glowing woven-vine portal rings, chasing Vervet monkeys, clean uncluttered HUD. |
| `/explore` | **Entebbe Botanical Gardens 3D Explorer** | Free-roam & auto-trail botanical exploration (Est. 1898): authentic UWA/NARO Main Gate, Tarzan's vine-shrouded rainforest trunks, 7 Ugandan wildlife species, GIS satellite map, live Entebbe weather & lakeshore hydrology. |
| `/story` & `/expedition` | **Botanical Story & Guided Expedition** | Narrative discovery & flight/swimming lakeshore cove progression across all 5 botanical zones. |

---

## 2. Ground-Truth Visual & Geographic Reconnaissance

All recent upgrades were derived directly from real Entebbe video tours, street photography, OSM survey data, and Copernicus DEM elevation queries rather than generic procedural assets:

### 2.1 Watched HD/4K YouTube Reference Tours (8 Videos)
- **Entebbe Botanical Gardens:**
  - `wMxhxs89tm8` — Full 2025 walking tour (Main Gate, ticket check-in, lawns, trails)
  - `xQtU0BjdlHg` — 4K Tarzan's Jungle rainforest walk (25–40 m trunks wrapped floor-to-canopy in green vine sleeves, braided hanging lianas, mossy curbs)
  - `eQvJ8obqz-0` — Main Gate, open lawns, green-and-white octagonal park gazebos, Vervet monkeys, Marabou stork, white lakeside viewpoint guardrail & dark-green bollards, sandy Lake Victoria beach
  - `H5xYVJUSnB0` — Tarzan trail & Lake Victoria shoreline
- **Berkeley Road, Victoria Mall & Best Western:**
  - `ULPBsO2I7l4` — 4K 60fps *Victoria Mall to Imperial Mall — Entebbe* (curved 3-storey cream/beige/tan stucco `VICTORIA MALL` with bold RED fascia, ribbon windows, tan interlocking-brick forecourt, glass entrance pavilion, attached `Best Western Premier Garden Hotel` with stone porte-cochere)
- **Entebbe Town, Kitooro, Kiwafu & Nakiwogo Ferry:**
  - `Y1tlgJMPW_o` — *Kitooro–Nakiwogo Road Transformation* (white UN Land Cruiser Prados, HiAce matatus, Nakiwogo Ferry approach right white wall + black palisade fence, left corrugated passenger waiting shelter on steel columns, MV Kalangala pier + white catamaran ferry & wooden boats)
  - `HJ74krfwoBA` — 4K *Old Entebbe Town | Kitoro* (alternating black-and-yellow painted concrete kerbstones, yellow-and-white striped kerbside bollards, galvanized steel solar street lights, bright red & yellow 20-ft converted shipping container shops, MTN/Airtel parasols, blue-tarp street vendors)
  - `5xap7JbXirM` — *Kitooro Taxi Park Renovated Works* (interlocking concrete block pavers, rows of white Toyota HiAce matatus with blue checkered belts, Bajaj Boxer boda-bodas)

### 2.2 Surveyed GIS & Copernicus 30m DEM Ground Truth
- **OSM Corridor (`scripts/entebbe_drive.py` → `public/rally/entebbe-drive.json`, `417.7 KB`):**
  - Origin: Kitooro / Kiwafu junction (`0.055381°N, 32.4616073°E`).
  - Exact 1:1 GPS alignment with Botanical Gardens Main Gate OSM node `1933650343` at `(1514.35, -880.68)` (`< 1 cm` error).
  - Contains `1,191` drivable street segments, `4,454` surveyed building footprints, `1` mapped roundabout, `44` unique real Entebbe OSM POIs (zero generic placeholder names), `3,289.5 m` Kitooro–Nakiwogo `spine`, and `2,357.2 m` Botanical Gate–Berkeley–Entebbe Town–Kitooro `eastSpine`.
- **Copernicus 30m DEM (`238` grid points cached in `.data/entebbe_dem.json` & baked into `public/rally/entebbe-drive.json`):**
  - Captures real Entebbe peninsula relief: Lake Victoria (`1,133 m` ASL) → Botanical Beach (`~4.2 m` rel) → Botanical Gate (`~16.2 m` rel) → Victoria Mall (`~12.0 m` rel) → Imperial Mall (`~26.6 m` rel) → Central Entebbe / Stanbic Hill crest (`~35.1 m` rel) → Laico Lake Victoria Hotel ridge (`~25.2 m` rel) → smooth C1 blend back to `0 m` at `x = 260` so Kitooro's verified `elevation(z)` profile remains bit-for-bit untouched.

---

## 3. Master Implementation Map (What Is Built & Where It Lives)

### Phase 1 — Blender 5.3.1 Ugandan Fleet, VW Polo 9N3 & High Pass Graphics/Weather Parity
- **Real 6-Car Ugandan Fleet (`scripts/blender_uganda_cars.py`, `public/rally/*.glb`, `src/app/rally/cars.ts`, `src/app/rally/vehicleBody.ts`, `src/app/rally/ugandaTrim.ts`):**
  1. `id 0` — **2006 VW Polo 1.6 BTS 6AT Tiptronic** (`polo-studio.glb`, `polo.ts`, `poloRace.ts`, `poloDrive.ts`, `poloElectrics.ts`, `poloInstruments.ts`, default white-background plate `A 906 BBV`).
  2. `id 1` — **Toyota Premio 1.8X** (`premio-t260.glb`).
  3. `id 2` — **Subaru Forester XT** (`forester-sg5.glb`, unequal-length boxer audio in `engine.ts`).
  4. `id 3` — **Toyota Harrier 240G** (`harrier-xu30.glb`).
  5. `id 4` — **Toyota HiAce Drone / Matatu** (`hiace-h200.glb`, 1KD-FTV diesel audio).
  6. `id 5` — **Toyota Land Cruiser Prado TX** (`prado-j120.glb`, 1KD-FTV diesel audio).
- **Graphics, Weather & Physics (`src/app/rally/atmosphere.ts`, `weather.ts`, `light.ts`, `reflections.ts`, `windshield.ts`, `streetMaterials.ts`, `chase.ts`, `race.ts`):**
  - Photographic sky IBL (noon/evening/storm), dynamic wet asphalt darkening & specular puddle drops, wiper blades + rain streaks, vehicle cubemap reflections, brake dive / body roll / suspension heave, crumple damage, and customizable paint/finish/rims/plates (`customization.ts`).

### Phase 2 (Sprint 1 — Track B) — `/run` Trail Runner & `/explore` Explorer Realism
| File | Key Implemented Features |
| :--- | :--- |
| `src/lib/weather/entebbeSolar.ts` | Luminous backlit equatorial mist fog tones & density (`#cfe5dc` / `#c4dfd6`). |
| `src/components/scene/GardenCanvas.tsx` | Mounts `<UgandanWildlife3D />`, enables `<EffectComposer><Bloom /><Vignette /></EffectComposer>` on both `high` and `ultra`. |
| `src/components/scene/UgandanWildlife3D.tsx` | 12 soft-faded vertex-colored god-ray sunbeam shafts (`fog={false}`), 6 Great Blue Turacos, 4 Grey Crowned Cranes, 6 Vervet Monkeys, 4 Colobus Monkeys, 1 lakeside Marabou Stork, 3 gliding Nile Crocodiles, 2 basking Nile Monitor Lizards; exports pure `buildUgandanWildlifePlacements()`. |
| `src/components/scene/ParkLandmarks.tsx` | Tarzan 1940s rainforest arch wrapped floor-to-canopy in green vine sleeves & braided hanging lianas, 2 green-and-white octagonal open-lawn park gazebos, Lake Victoria white metal guardrail + dark-green bollards overlook. |
| `src/components/scene/InteractiveMarkers.tsx` | Authentic watched-video Main Entry Gate (`gate-north-main`): swung-open cream spear-finial steel picket gates, plastered pillars, clipped hedges, white conical check-in tent + royal-blue chairs, octagonal shingled booth, UWA & PGRC NARO boards, tall silver dual-head solar lamp, cleaner POI sprite scale. |
| `src/lib/runner/edgeFeatures.ts` | Deterministic `EdgeBoostRamp` spawning on trails `>= 34 m` + 3-seed aerial glide arcs + pure `checkBoostRampHit()` & `checkVineRingHit()` collision math. |
| `src/components/scene/RunnerEntities.tsx` | Renders angled 3-log mossy boost ramps with pulsing neon boost chevrons (`>>`) and hovering braided woven-vine circular emerald portal rings (`+150 pts`). |
| `src/components/scene/ExplorerCharacter.tsx` | Log ramp launch (`jumpVel = 16.6`, floaty glide gravity `7.5`, max sink `-2.25 m/s`), banking marigold-orange **Canopy Leaf-Kite Glider** with green leaf wingtip ribs & twin vine tow-lines, dynamic glide FOV boost, vine-ring stunt detection (`+150 pts`). |
| `src/components/hud/RunnerHUD.tsx` | Auto-collapses Rank & Field Missions to a single translucent line during active runs while keeping full details clickable/available on pause & crash. |

### Phase 3 (Sprint 2 — Track A) — `/rally` Living Entebbe Free Drive
| File | Key Implemented Features |
| :--- | :--- |
| `src/app/rally/streetArt.ts` | Expanded sign atlas (`VICTORIA MALL` bold red, `BEST WESTERN PREMIER GARDEN HOTEL`, `WELCOME TO ENTEBBE BOTANICAL GARDENS`, `UWEC · NARO PGRC`, `MTN` yellow with dark text, `AIRTEL` red, `NAKIWOGO FERRY TERMINAL`, `MV KALANGALA PIER`); authentic cream spear-finial UWA Main Gate complex; curved 3-storey cream/tan `VICTORIA MALL` + attached `Best Western` stone porte-cochere; galvanized solar street lights; red/yellow 20-ft converted shipping container shops; MTN/Airtel parasols + blue-tarp displays; full `NAKIWOGO FERRY TERMINAL` + `MV KALANGALA PIER` + white double-deck catamaran ferry + wooden canopy boats. |
| `src/app/rally/town.ts` | Independent `eastGround` 2D DEM mesh (`x ∈ [260..2460]`, world-space `cityBounds` so culled in Kitooro), DEM-aware hillside building foundations & road tessellation, alternating black-and-yellow (Kitooro) & yellow-and-white (Town) painted kerbstones, striped kerbside bollards, interlocking Taxi Park pavers, and sandy Lake Victoria beach strip. |
| `src/app/rally/traffic.ts` | Living Ugandan RHD (keep-left, `left = (fz, -fx)`) traffic system: 16 moving vehicles using real Blender `.glb` fleet (5 white HiAce matatus with blue checkered belt decals, 2 white UN Land Cruiser Prados with `'UN'` door decals, 3 Premios, 3 Foresters, 3 Harriers), 6 Bajaj Boxer boda-bodas with reflective-vest riders, 6 parked vehicles at Kitooro Taxi Park & Victoria Mall, 36 instanced walking pedestrians on town verges, player-yielding braking & brake lamps, covering Victoria Mall ↔ Berkeley Rd ↔ Botanical Gate ↔ Entebbe Town ↔ Kitooro ↔ Nakiwogo. |
| `src/app/rally/relief.ts` & `city.ts` | `terrainHeight(x, z)` smoothly blends Copernicus 30m DEM for `x > 260` while preserving Kitooro's `elevation(z)` for `x <= 260`; `roadHeight(x, z)` & `roadGrade(...)` share this surface cleanly. |
| `src/app/rally/missions.ts` | Optional Ugandan Special-Hire dispatch state machine (`DISPATCH_JOBS`: Botanical Gate → Victoria Mall UGX 15,000, Victoria Mall → Craft Village UGX 18,000, Imperial Mall → Kitooro Taxi Park UGX 20,000, Kitooro Park → Nakiwogo Ferry UGX 35,000). |
| `src/app/rally/Scene.tsx`, `DriveMap.tsx`, `Rally.tsx`, `engine.ts` | Loads traffic GLBs cleanly in Free Drive, steps traffic + dispatch + glowing 3D waypoint beacon, draws dashed GPS destination vector & pin on `DriveMap`, adds `🚕 Special-Hire Dispatch` HUD chip, and adds subtle zone-aware ambient audio (Botanical Gardens breeze vs. Kitooro urban hum). |

---

## 4. Verification Baseline (As of Commit `24a5aa4`)

- **TypeScript (`npm run typecheck`):** `0` errors.
- **ESLint (all Sprint 1 & Sprint 2 files):** `0` errors, `0` warnings. *(3 pre-existing minor warnings remain in untouched files: `kitooroDrive.ts`, `SwimContext.tsx`, `trailGraph.ts`.)*
- **Production Build (`npm run build`):** Passes cleanly (`16/16` static routes generated).
- **Vitest Core Suites (`7/7` files, `81/81` tests passing):**
  - `tests/entebbeDrive.test.ts` (18/18 — including Blender facades, LOD triangle budget `< 0.83`, DEM hills, RHD traffic separation, Special-Hire dispatch, and simulated drive to Nakiwogo ferry)
  - `tests/rally.test.ts` (38/38)
  - `tests/poloStudio.test.ts` (2/2 — fixed Node headless `document` guard in `poloRace.ts`)
  - `tests/runnerMath.test.ts` (9/9 — including boost ramps & vine portal ring hit bounds)
  - `tests/gardenLife.test.ts` (5/5 — including `buildUgandanWildlifePlacements()`)
  - `tests/missionsAndChasers.test.ts` (4/4)
  - `tests/runnerPause.test.ts` (5/5)
- **Full Repo Vitest Snapshot (`45/49` files, `341/345` tests passing; `3` pre-existing failures outside Sprint 1/2 — see Audit Item #1 below).**
- **Browser Production Verification (`http://localhost:3000`):** Verified `/rally`, `/explore`, and `/run` with **0 JS console/page errors and 0 WebGL errors**.

---

## 5. Specific Audit Directives for Astra 6.3

Please audit the repository against the items below, verify root causes, and produce prioritized fixes or an execution plan:

### Audit Area A — Pre-Existing Unit Test Failures & Regressions
1. **`tests/kitooroDrive.test.ts:66` (`samples the shoulder independently`):** `Math.min(...a.player.earth.slice(2))` returned `0.352` (expected `> 0.5`). Audit whether widened VW Polo track/body dimensions shifted right-wheel shoulder sampling or if `kitooroDrive.ts` shoulder sampling needs recalibration.
2. **`tests/firstBloom.test.ts:43` (`lakeshore ramp`) & `tests/seedPaths.test.ts:24` (`arboretum`):** Both exceed `toBeCloseTo(target, 0)` by `0.006–0.102 m` (`18.506` vs `18`, `8.602` vs `8`). Audit deceleration/stopping friction in `src/lib/adventure/motor.ts` vs test stopping thresholds.

### Audit Area B — `/rally` Free Drive Realism, Physics & Traffic Quality
3. **AI Traffic Physical Collision & Road Network Depth (`src/app/rally/traffic.ts`, `race.ts`):**
   - AI traffic currently brakes/yields ahead of the player and runs on 2 continuous corridors (`east` & `north`), but does **not** yet exert physical bumper-to-bumper collision impulse if the player rams an AI vehicle from behind or the side, nor turn onto secondary streets (e.g., Nyondo Road / Circular Road loop). Audit how to integrate lightweight OBB/circle player-vs-AI collision + horn reaction without regressing `tests/entebbeDrive.test.ts` or 60 FPS frame time.
4. **Dead-End Barrier Recovery (`src/app/rally/race.ts` `recover()`):**
   - Pressing `R` right at the northern dead-end barrier on Berkeley Road near Victoria Mall placed the car on top of the barrier (`0 KM/H` wedge). Audit `recover()` so it always backs the car `>= 4 m` clear of any `city.gates` dead-end barrier.
5. **Camera Tree-Canopy Dither/Occlusion (`src/app/rally/chase.ts`, `town.ts`):**
   - Near Victoria Mall, close tree trunks/canopies occasionally cause chase-camera dither/stipple artifacts. Audit camera clearance and tree placement offsets along Berkeley Road.
6. **Upgrade Procedural Box Landmarks to Custom Blender 5.3.1 Hero GLBs (Next Realism Leap):**
   - Currently Victoria Mall, Best Western, Botanical Gardens Gate, and Nakiwogo Ferry / MV Kalangala are instanced primitive assemblies in `streetArt.ts`. Audit feasibility & draw-call budget of replacing these 4 hero landmarks (plus Kitooro Market roof/signage & Bajaj Boxer boda-boda) with bespoke baked-AO Blender `.glb` hero meshes (like our 6 Ugandan cars) to push visual fidelity closer to *TERANGA RP*.

### Audit Area C — `/explore` & `/run` Visual Polish & Frame Rate
7. **Main Gate Beacon Overlap & Outer Terrain Blending (`InteractiveMarkers.tsx`, `TerrainAndShore.tsx`):**
   - On `/explore`, the vertical yellow POI light column still passes visually near the floating `MAIN ENTRY GATE` sprite from certain camera angles; consider hiding the vertical light beam for `poi-north-gate` / `poi-south-gate` (the gate complex itself is already the landmark).
   - Outside the 40-hectare Botanical Gardens perimeter, the zoomed satellite terrain stretches visibly; audit adding a perimeter treeline curtain or soft atmospheric horizon skirt.
8. **Sunbeam Silhouette & Rainforest Depth (`UgandanWildlife3D.tsx`, `BotanicalFoliage.tsx`):**
   - Verify our `fog={false}` + `opacity={0.042}` sunbeam fix live across morning/noon/overcast presets and audit whether a custom radial-edge Fresnel fade shader on the sunbeam cylinders eliminates any residual side silhouette at oblique viewing angles.
9. **Trail Runner HUD & Mobile Ergonomics (`RunnerHUD.tsx`):**
   - Audit preventing rare overlap between top-center `Junction Ahead` fork prompts and stunt callout pills (`🚀 LOG RAMP LAUNCH!`, `🌿 CANOPY VINE RING!`) on narrow viewports.

### Audit Area D — Production Infrastructure, Vercel Auto-Deploy & Persistence
10. **Vercel Production Deployment Sync (`https://entebbe-3d.vercel.app`):**
    - GitHub main deploys to okechagiubrian-8813/entebbe-3d. Verify the commit status, CLI scope and alias before any changes. The old cre8marketebbz-5573/entebbe-botanical-3d project is separate.
11. **Production Leaderboard & Pins Backend (`/api/leaderboard`, `/api/rally-leaderboard`, `/api/pins`):**
    - `/api/leaderboard` returned `HTTP 503` when no persistent store env vars were present. Audit Supabase / Neon / Upstash wiring (`supabase/schema.sql`) and graceful production setup so Trail Runner & Rally leaderboards persist cleanly on Vercel.

---

## 6. Strict Codebase Invariants (Do Not Break)

Any edits proposed or executed after Astra 6.3's audit **MUST preserve** these verified constraints:
1. **`tests/entebbeDrive.test.ts` Contracts:**
   - `track.city.district.fixtures` MUST NEVER contain `'taxi'` or `'boda'` (keep all living vehicles/pedestrians in `traffic.ts` runtime, not static `streetscape.ts` fixtures).
   - Kitooro LOD culling: `optimized.triangles < full.triangles * 0.83` and `optimized.draws < full.draws`.
   - Every `InstancedMesh` in `town()` MUST have `boundingSphere.radius < 160` and finite instance matrices.
   - Paved road vertices MUST match `roadHeight(x, z)` to `maxError < 0.001`.
   - Kitooro relief for `x <= 260` MUST keep `elevation(-280) === 0`, `elevation(-100) ≈ 5.2`, `track.at(410).y > 3`, `track.at(500).y ≈ 0`, and `|slope(z)| < 0.066`.
2. **Authentic Entebbe Naming Only:** Zero generic invented shop labels (`HARDWARE`, `SALOON`, `DRUG SHOP`, `RETAIL SHOP`, `TAILORING`, `MOBILE MONEY`) in `lettering()`. Only real surveyed OSM Entebbe businesses & landmarks.
3. **VW Polo 9N3 Plate Spec:** Default registration for `poloId = 0` MUST remain `A 906 BBV` on white `#fafaf2` background across both `polo.ts` and `poloRace.ts`.
4. **Release Hygiene:** Always run `npm run typecheck`, `eslint`, `vitest`, and `npm run build` before committing and pushing all approved changes straight to GitHub `origin/main`.
