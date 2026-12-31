# Entebbe Botanical Gardens 3D — Ground-Truth Unified Realism & Gameplay Master Plan

This plan has been **rebuilt from direct visual reconnaissance**—not guesswork—combining:
- **8 Watched HD/4K YouTube Walking & Driving Tours of Our Exact Corridor:**
  - *Entebbe Botanical Gardens:* `wMxhxs89tm8` (2025 full walk), `xQtU0BjdlHg` (4K Tarzan's Jungle — [final_step_188.png](../references/yt_tarzan_jungle_vines.png)), `eQvJ8obqz-0` (Main Gate, lawns, monkeys, Marabou stork & Lake Victoria beach), `H5xYVJUSnB0` (Tarzan trail & shoreline)
  - *Victoria Mall, Best Western & Berkeley Road:* `ULPBsO2I7l4` (4K 60fps *Victoria Mall to Imperial Mall — Entebbe*)
  - *Entebbe Town, Kitooro Market, Kitooro Taxi Park, Kiwafu & Nakiwogo Ferry:* `Y1tlgJMPW_o` (*Kitooro–Nakiwogo Road Transformation*), `HJ74krfwoBA` (4K *Old Entebbe Town | Kitoro* — [final_step_65.png](../references/yt_kitooro_old_entebbe_street.png)), `5xap7JbXirM` (*Kitooro Taxi Park Renovated Works*)
- **6 Real Entebbe Street & Botanical Gardens Reference Photos:** [entebbe_street_2.jpg](../references/entebbe_street_2.jpg), [gardens_5.jpg](../references/gardens_5.jpg), [street_1.jpg](../references/street_1.jpg), [street_2.jpg](../references/street_2.jpg), [street_3.jpg](../references/street_3.jpg), [entebbe_0.jpg](../references/entebbe_0.jpg)
- **Copernicus 30m DEM Real Elevation Survey + Full OSM Landuse/Road Survey:** Uncovered the **real +65 m climb up Entebbe Hill** from Botanical Gardens Gate (`1,165 m` ASL) up Berkeley Road to **Victoria Mall (`1,230 m` ASL)** and back down to Lake Victoria (`1,133 m` ASL) at both **Botanical Beach** and **Nakiwogo Ferry**, plus **75 surveyed OSM tree rows**, **79 woodland/forest patches**, **5 sandy beaches**, and **6 lakeside wetlands**.
- **Two Gameplay & Graphics North Stars:** *TERANGA RP* (living African streets) for **Track A (`/rally` Free Drive)** + `@kolifa06` ([final_step_19.png](../references/x_kolifa06_misty_glider_ref.png)) for **Track B (`/run` Trail Runner & `/explore` Explorer)**.

```mermaid
flowchart LR
  subgraph Research["Ground Truth Verified"]
    YT["8 Watched 4K/HD\nYouTube Tours"] --> DEM["Copernicus 30m DEM\n+65m Entebbe Hill\n+ Surveyed OSM"]
  end
  subgraph TrackB["Sprint 1 — Track B: /run & /explore"]
    B1["B1: Backlit Mist, God-Rays,\nVine-Shrouded Tarzan Trunks\n& Reflective Lake Beach"] --> B2["B2: Real Entebbe Wildlife\nVervet Monkeys, Marabou Storks,\nTuracos & Lakeside Monitors"]
    B2 --> B3["B3: Kinetic Runner Flow\nMossy Log Boost Ramps (>>),\nVine Glide Rings & Clean HUD"]
  end
  subgraph TrackA["Sprint 2 — Track A: /rally Free Drive"]
    A1["A1: True Entebbe Architecture\nReal UWA/NARO Gate, Curved Victoria Mall,\nBest Western, Kitooro Kerbs & Nakiwogo Pier"] --> A2["A2: Living Ugandan Traffic\nHiAce Taxis, White UN Prado, Premios,\nBoda-Bodas, Container Shops & Walkers"]
    A2 --> A3["A3: True DEM Hills &\nOpen-World Dispatch Jobs\nSpecial Hire Routes & Street Audio"]
  end
  Research --> TrackB --> QA1["Verify, Push main\n& Deploy Vercel"]
  Research --> TrackA --> QA2["Verify, Push main\n& Deploy Vercel"]
```

---

## Ground-Truth Zone-by-Zone Realism Blueprint (From Watched Videos)

| Zone | Real Elevation (ASL) | Exact Verified Visual Signature to Build |
| :--- | :--- | :--- |
| **1. Botanical Gardens Beach & Lawns** | `1,133 → 1,155 m` | Pale beige-tan sandy beach (`3–6 m`), low rough-stone retaining wall, white tubular metal viewpoint guardrail + dark-green bollards, weathered timber deck & concrete bench, small painted boats, short emerald-olive lawns, `15–30 m` spaced monumental umbrella trees, black wrought-iron benches on concrete pads, green-and-white octagonal park gazebos, Vervet monkeys & Marabou storks. |
| **2. Tarzan's Jungle Rainforest** | `1,148 → 1,162 m` | `25–40 m` columnar emergent trunks & gnarled strangler figs **completely wrapped floor-to-canopy in green vine sleeves** ([final_step_188.png](../references/yt_tarzan_jungle_vines.png)), heavy braided hanging lianas, aged mossy stone trail curbs, ochre dry leaf scatter, dense ferns/rattan/*Dracaena*, misty sunlit canopy shafts. |
| **3. Botanical Gardens Main Gate** | `1,165 m` | **Cream/off-white vertical steel picket gate with spear finials** (not a generic brick arch!), plastered pillars + wire-mesh perimeter wall + clipped bright-green hedge, **white conical check-in tent + royal-blue plastic chairs**, octagonal shingled kiosk, **dark-green `UWA / WELCOME TO ENTEBBE BOTANICAL GARDENS` board + white `PGRC NARO` fee board**, tall silver solar dual-head lamp. |
| **4. Berkeley Rd, Victoria Mall & Best Western** | `1,165 → 1,230 m` *(+65 m climb!)* | Two-lane dusty grey asphalt with red-laterite verges & Y-shaped twin-arm streetlamps; coral/peach compound walls & cypress/royal palms; **curved 3-storey cream/beige/tan `VICTORIA MALL` with bold RED fascia lettering**, horizontal ribbon windows, glass front pavilion, tan interlocking-brick forecourt & **attached Best Western Premier Garden Hotel with stone porte-cochere** + mint/yellow MTN & Airtel roadside kiosks. |
| **5. Entebbe Town & Kitooro Hub** | `1,222 → 1,158 m` | Yellow-and-white painted median kerbs on main town avenues; **black-and-yellow painted kerbs + yellow-and-white kerbside bollards** in Kitooro ([final_step_65.png](../references/yt_kitooro_old_entebbe_street.png)); 2–3 storey plastered concrete arcades with black tubular balconies, exterior stairs, cream cylindrical colonnades, rolling shutters, **painted 20-ft red/yellow shipping container shops**, galvanized solar streetlights, interlocking pavers inside Kitooro Taxi Park, overhead power cables, *The Bread House*, MTN/Airtel parasols, blue-tarp shoe vendors. |
| **6. Kiwafu Rd → Nakiwogo Ferry Pier** | `1,171 → 1,133 m` | Compacted red-ochre roadbeds & tarmac transitions, 3-storey brick/terracotta blocks, banana groves, descending toward Lake Victoria into the narrow **Nakiwogo Ferry Landing**: white wall + black palisade fence on the right, open-sided corrugated-roof passenger waiting shelter on steel columns on the left, **MV Kalangala pier** with white double-deck catamaran ferry & wooden canopy boats. |

---

## Sprint 1 — Track B: Trail Runner (`/run`) & Explorer (`/explore`) — *Tarzan's Jungle Realism & Kinetic Flow*

### Phase B1: Vine-Shrouded Tarzan Canopy, Backlit Mist & Real Botanical Furniture
1. **Luminous Backlit Equatorial Mist & Sunbeam Shafts ([GardenCanvas.tsx](../../../src/components/scene/GardenCanvas.tsx), [GardenLight.tsx](../../../src/components/scene/GardenLight.tsx), [entebbeSolar.ts](../../../src/lib/weather/entebbeSolar.ts)):**
   - Calibrate `<fogExp2>` and `<Bloom>` for luminous backlit tropical depth separating dark foreground foliage from glowing distant canopy silhouettes.
   - Add slanting soft-alpha **volumetric rainforest sunbeam shafts** piercing high canopy gaps along the Tarzan rainforest corridor.
2. **Real Entebbe Botanical Gardens Foliage, Curbs & Lake Beach ([BotanicalFoliage.tsx](../../../src/components/scene/BotanicalFoliage.tsx), [ParkLandmarks.tsx](../../../src/components/scene/ParkLandmarks.tsx), [FloatingLilies.tsx](../../../src/components/scene/FloatingLilies.tsx), [WaterSurface.tsx](../../../src/components/scene/WaterSurface.tsx)):**
   - Add **floor-to-canopy green vine sleeves** climbing the emergent rainforest trunks & hanging braided lianas ([final_step_188.png](../references/yt_tarzan_jungle_vines.png)), mossy stone path edging, fallen dry leaf scatter, giant floating Lake Victoria lily pads, and **authentic Entebbe park props** observed in the videos: green-and-white octagonal park gazebos, black iron benches on concrete pads, lakeside white metal viewpoint guardrail + dark-green bollards, weathered timber deck, and moored wooden excursion boats.

### Phase B2: Active Real Entebbe Wildlife
1. **Species Verified Directly in Entebbe Botanical Gardens (`src/components/scene/UgandanWildlife3D.tsx`, [RunnerEntities.tsx](../../../src/components/scene/RunnerEntities.tsx), [CoveHabitat.tsx](../../../src/components/scene/CoveHabitat.tsx)):**
   - **Swooping Great Blue Turacos & Grey Crowned Cranes** gliding diagonally overhead through the misty canopy frame (matching the flying birds in [final_step_19.png](../references/x_kolifa06_misty_glider_ref.png)).
   - **Foraging Vervet Monkeys** (olive-grey back, pale belly, black face/hands, long tail—seen on the lawns & trails in `eQvJ8obqz-0` & `xQtU0BjdlHg`) + **Black-and-White Colobus Monkeys** perched on overhanging branches.
   - **Lakeside Marabou Stork** (`eQvJ8obqz-0` 10:09) near the concrete shoreline bench + **Nile Monitor Lizards / Crocodiles** gliding along the reflective Lake Victoria wetland coves.

### Phase B3: Kinetic Trail Runner Flow & Uncluttered Cinematic HUD
1. **Mossy Fallen-Log Launch Ramps (`>>`) & Glowing Woven-Vine Glide Rings ([RunnerEntities.tsx](../../../src/components/scene/RunnerEntities.tsx), [edgeFeatures.ts](../../../src/lib/runner/edgeFeatures.ts), [ExplorerCharacter.tsx](../../../src/components/scene/ExplorerCharacter.tsx), [inputPhysics.ts](../../../src/lib/runner/inputPhysics.ts)):**
   - Add **angled mossy fallen-log launch ramps** topped with **glowing animated triple-chevron (`>>`) boost pads** launching the ranger into smooth **canopy leaf-kite / vine-glider arcs** through **giant woven-vine circular rings filled with glowing emerald mist** for speed & combo chains.
2. **Clean Cinematic HUD ([RunnerHUD.tsx](../../../src/components/hud/RunnerHUD.tsx), [ExplorePauseTools.tsx](../../../src/components/hud/ExplorePauseTools.tsx)):**
   - Auto-minimize non-essential HUD panels during active running/gliding so the backlit jungle, wildlife, and reflective water take center stage.

---

## Sprint 2 — Track A: Entebbe Free Drive (`/rally`) — *TERANGA RP* Living African Streets

### Phase A1: Authentic Ground-Truth Entebbe Architecture, Gate, Victoria Mall & Nakiwogo Pier
1. **Replace Generic Gate & Landmarks With Exact Watched Architecture ([streetArt.ts](../../../src/app/rally/streetArt.ts), [town.ts](../../../src/app/rally/town.ts)):**
   - **Real Botanical Gardens Gate (`1514.35, -880.68`):** Rebuild as the authentic **cream/off-white spear-finial steel picket open gate** + plastered pillars & wire-mesh perimeter fence + clipped green hedge + **white conical check-in canopy tent with royal-blue chairs** + **octagonal shingled kiosk** + **exact dark-green `WELCOME TO ENTEBBE BOTANICAL GARDENS / UWEC` board + white `PGRC NARO` fee board** + tall silver solar dual-head lamp!
   - **Real Victoria Mall & Attached Best Western Premier Garden Hotel (`ULPBsO2I7l4`):** Curved 3-storey cream/beige/tan stucco facade with dark horizontal ribbon windows, **bold RED `VICTORIA MALL` fascia**, tan interlocking-brick forecourt, golden palm planters, glass front pavilion, and **attached Best Western porte-cochere**.
   - **Real Kitooro Street Kit (`HJ74krfwoBA`, `5xap7JbXirM`, [final_step_65.png](../references/yt_kitooro_old_entebbe_street.png)):** Alternating **black-and-yellow painted concrete kerbstones**, **yellow-and-white striped kerbside bollards**, **galvanized steel solar street lights**, **20-ft red & yellow converted shipping container shops**, **interlocking concrete pavers** in Kitooro Taxi Park, bright **MTN yellow & Airtel red booths/parasols**, blue-tarp roadside displays, and **real Kitooro signs** (*The Bread House*, *Kitooro Market*, *JK Supermarket*, *Gapco* fuel canopy).
   - **Real Nakiwogo Ferry Terminal (`Y1tlgJMPW_o`):** Right-side white wall + black metal palisade fence, left-side corrugated-roof passenger waiting shelter on steel columns, and the **MV Kalangala pier** with **white double-deck catamaran ferry & wooden canopy boats** moored on Lake Victoria.
   - **Botanical Gardens Cathedral Canopy & Sandy Beach (`town.ts`):** Add vine-draped towering rainforest trees, mossy stone trail borders, and the sandy Lake Victoria beach along the eastern OSM park boundary.

### Phase A2: Living Ugandan Traffic, Boda-Bodas & Pedestrians
1. **Pooled Ugandan AI Traffic (`src/app/rally/traffic.ts`, [Scene.tsx](../../../src/app/rally/Scene.tsx)):**
   - Spawn **14–18 moving vehicles** keeping left (`RHD` Uganda!) along `Berkeley Road`, `Kampala Road`, `Circular Road`, `Kitooro`, and `Kiwafu Road` reusing our real Blender `.glb` fleet: **white Toyota HiAce matatus with blue checkered belt**, **white UN Land Cruiser Prado**, Premios, Foresters, Harriers, and Polos—with collision avoidance, yielding behind the player, and braking lights.
   - Add **Bajaj Boxer Boda-Boda motorcycles** with riders weaving along shoulders & queued at Kitooro / Berkeley stages, **parked vehicles** (including matooke pickups & taxis at Kitooro Taxi Park), and **30–40 instanced walking pedestrians** along Kitooro & Berkeley Road verges.

### Phase A3: Real Copernicus 30m DEM Elevation & Open-World Ugandan Dispatch Jobs
1. **Real Entebbe Hill Elevation Grid ([entebbe_drive.py](../../../scripts/entebbe_drive.py), [relief.ts](../../../src/app/rally/relief.ts), [city.ts](../../../src/app/rally/city.ts)):**
   - Bake a lightweight Copernicus 30m DEM elevation grid into `entebbe-drive.json` for the eastern corridor (`x > 250`) so driving out of **Botanical Gardens Gate (`1,165 m`)** up **Berkeley Road** delivers the **real +65 m Entebbe Hill climb to Victoria Mall (`1,230 m`)** and smooth descent down Kampala Road into Kitooro (while preserving Kitooro's verified `elevation(z)` profile so all existing `entebbeDrive.test.ts` relief assertions stay 100% green!).
2. **Ugandan Special-Hire / Taxi Dispatch Jobs (`src/app/rally/missions.ts`, [Rally.tsx](../../../src/app/rally/Rally.tsx), [DriveMap.tsx](../../../src/app/rally/DriveMap.tsx)):**
   - Optional Free-Drive dispatch loop: pick up fares & deliveries across real hubs (*Botanical Gardens Gate → Victoria Mall*, *Kitooro Taxi Park → Nakiwogo Ferry*, *Best Western → Entebbe Craft Village*, *Refuel at Gapco*) with glowing pickup/drop-off rings, live GPS waypoint marker on `DriveMap`, UGX fare payouts, and zone-aware ambient sound (rainforest birdsong in Gardens → Kitooro street ambience in town).

---

## Verification, Mandatory GitHub Sync & Rollout

> [!NOTE]
> Per your global workspace rules, each sprint ends with a thorough debug check (`typecheck`, `lint`, `vitest`, `next build`), followed immediately by committing and pushing to GitHub (`origin/main`) and deploying/verifying live on Vercel (`https://entebbe-botanical-3d.vercel.app`).

1. **Sprint 1 (Track B — `/run` & `/explore`):** Build Phases B1–B3 → add/run tests (`runnerMath.test.ts`, `gardenLife.test.ts`, `typecheck`, `lint`, `build`) → **Commit & Push to `origin/main` + Deploy & Live-Verify `/run` & `/explore` on Vercel**.
2. **Sprint 2 (Track A — `/rally` Free Drive):** Build Phases A1–A3 → add/run tests (`entebbeDrive.test.ts`, `rally.test.ts`, `typecheck`, `lint`, `build`) → **Commit & Push to `origin/main` + Deploy & Live-Verify `/rally` on Vercel**.
