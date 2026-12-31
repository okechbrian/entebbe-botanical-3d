# Ugandan Street & Safari Car Pack — Implementation Plan

Replace the three fictional cars (`Cobalt RS`, `Ember GT`, `Ivory 16V`) with **five real-photo-referenced, Class-A 3D cars seen every day across Kampala, Entebbe Road, and upcountry Uganda**, forming an **all-real 6-car Ugandan garage** alongside your **2006 VW Polo 1.6 (`9N3`)**.

> [!IMPORTANT]
> **Proposed 6-Car Ugandan Garage Roster (Fictional Cars Removed):**
> 1. **2006 VW Polo 1.6 (`9N3`)** — Compact 5-door hatchback · `FWD · 6AT Tiptronic` · Default plate `EBB 106` *(already built, set as default Garage hero at slot 0)*
> 2. **2008 Toyota Premio 1.8X (`NZT260`)** — Uganda’s signature everyday 4-door saloon · `FWD · Smooth VVT-i` · Default plate `UAT 418K`
> 3. **2005 Subaru Forester XT (`SG5`)** — Fast turbo boxy crossover wagon with hood scoop · `Symmetrical AWD · Turbo Boxer` · Default plate `UBA 555X`
> 4. **2006 Toyota Harrier 240G (`XU30` `"Kawundo"`)** — Swept-pillar executive crossover SUV · `AWD · High-comfort tourer` · Default plate `UAZ 240G`
> 5. **2010 Toyota HiAce (`H200` `"Drone"` / Matatu Taxi)** — Iconic cab-over commuter van with switchable clean silver `"Drone"` finish & white/blue-checkered **Ugandan Taxi** livery · `RWD · High-torque commuter` · Default plate `UBH 814T`
> 6. **2007 Toyota Land Cruiser Prado TX (`J120`)** — Tall upcountry 4×4 with blistered arches, side steps & tailgate-mounted spare wheel · `Full-time 4WD · Laterite & mud master` · Default plate `UAM 120P`

```mermaid
flowchart LR
  Ref["1. Fetch Real Reference Photos\n(Wikimedia Commons Front/Rear 3/4)"] --> Mesh["2. Build 5 Class-A .glb Models\n(scripts/uganda_cars.py + rally_mesh.py)"]
  Mesh --> Trim["3. Ugandan Plates, 3D Badges &\nMatatu / OEM Swatches"]
  Trim --> Sim["4. Per-Car Wheelbase, AWD/FWD/RWD,\nEngine Audio & Camera Anchors"]
  Sim --> QA["5. Full Debug Suite\n(Typecheck, Lint, Vitest, Build)"]
  QA --> Sync["6. GitHub Commit/Push (origin/main)\n& Live Vercel Verification"]
```

---

## Phase 1: Real Reference Photo Study & Fictional Asset Removal
1. **Download & Inspect Real Reference Photographs (`scratch/uganda_cars_ref/`):**
   - Fetch real front-3/4 and rear-3/4 photographs from Wikimedia Commons for each of the 5 vehicles (`Toyota Premio T260`, `Subaru Forester SG5 XT`, `Toyota Harrier XU30`, `Toyota HiAce H200`, `Toyota Land Cruiser Prado J120`) and inspect them before modeling so headlamp shapes, grille bars, D-pillar angles, tail lamps, spare-wheel placement, and bumper licence-plate pockets match the real vehicles.
2. **Retire Fictional Cars:**
   - Remove `Cobalt RS`, `Ember GT`, and `Ivory 16V` from [race.ts](../../../src/app/rally/race.ts) and [cars.ts](../../../src/app/rally/cars.ts).
   - Delete `public/rally/cobalt.glb`, `public/rally/ember.glb`, `public/rally/ivory.glb` (plus legacy `scripts/cobalt.blend`, `scripts/ember.blend`, `scripts/ivory.blend`, and `scripts/rally_cars.py`).

---

## Phase 2: Class-A 3D Vehicle Modeling (`scripts/uganda_cars.py`)
Build a dedicated pure-Python glTF 2.0 generator `scripts/uganda_cars.py` powered by the crease-angle normal welder (`52°` crease threshold, `0.5 mm` spatial-hash deduplication) in [rally_mesh.py](../../../scripts/rally_mesh.py). Every model includes enclosed dark wheelhouse inner tubs, recessed 3D headlamp reflector pockets under clear `Lens` covers, `Stop`/`Rear` tail-lamp clusters, third `BrakeBar`, wing mirrors, interior silhouette, tyres/rotors/calipers, and real blueprint dimensions:

| Slot | Output `.glb` | Real Blueprint (`L × W × H`, Wheelbase) | Signature Exterior Details Modeled from Real Photos |
| :--- | :--- | :--- | :--- |
| **0** | `public/rally/polo-9n3.glb` | `3916 × 1650 × 1467 mm` (`2454 mm` WB) | Existing real-photo 2006 VW Polo 9N3 5-door (Reflex Silver default). |
| **1** | `public/rally/premio-t260.glb` | `4595 × 1695 × 1475 mm` (`2700 mm` WB) | Pearl White default; chrome-topped vertical-slat grille, sharp swept-back projector headlamps, lower fog bezels, 6-window 4-door saloon greenhouse with chrome beltline & B-pillar blackouts, wrap-around ruby/clear horizontal tail lamps, chrome trunk garnish bar, 15″ multi-spoke alloys. |
| **2** | `public/rally/forester-sg5.glb` | `4450 × 1735 × 1585 mm` (`2525 mm` WB) | World Rally Blue / Graphite metallic; raised **XT turbo intercooler hood scoop**, crossbar mesh grille, angular dual-chamber headlamps, upright 3-window boxy wagon greenhouse with silver roof rails & tailgate spoiler, triangular SG5 ruby/clear tail lamps, 5-spoke gold alloys. |
| **3** | `public/rally/harrier-xu30.glb` | `4735 × 1845 × 1680 mm` (`2715 mm` WB) | Pearl White / Obsidian Black; signature **forward-raked body-color C-pillar + wrap-around tinted rear quarter glass**, chrome vertical-bar grille, triple-barrel projector headlamps, muscular crossover arches, clear-lens horizontal jewel tail lamps, 17″ 5-twin-spoke alloys. |
| **4** | `public/rally/hiace-h200.glb` | `4695 × 1695 × 1980 mm` (`2570 mm` WB) | Cab-over flat-nose van profile; wide chrome/dark grille, tall vertical headlamps, deep lower air dam, flush dark-tinted panoramic commuter side glass + sliding door rail, vertical pillar tail lamps, rear parking under-mirror, and mid-body belt band supporting both clean Silver `"Drone"` and white-with-blue **Ugandan Matatu Taxi** livery. |
| **5** | `public/rally/prado-j120.glb` | `4715 × 1875 × 1875 mm` (`2790 mm` WB) | Champagne Silver / Dark Green Mica; upright **chrome vertical-tooth Prado grille**, tall swept-up headlamps + bumper fog pods, flared wheel arches + side running boards, tall 3-row SUV greenhouse with roof rails, vertical D-pillar tail lamps, and **rear tailgate-mounted full-size spare wheel hard cover** (offset so the rear plate sits cleanly on the left tailgate pocket, matching real J120 Prados). |

---

## Phase 3: Authentic Ugandan Plates, 3D Badges & Customizer Swatches
1. **Street Trim & Ugandan Registration Plates (`src/app/rally/ugandaTrim.ts` & [cars.ts](../../../src/app/rally/cars.ts)):**
   - Retire giant fictional `ENTEBBE 01` rally door number squares from street vehicles.
   - Add `ugandaTrim(id, kit)` alongside [polo.ts](../../../src/app/rally/polo.ts) so every Ugandan car renders:
     - **3D Chrome Grille & Tailgate Emblems** (Toyota triple-ellipse oval on Premio/HiAce/Prado, Harrier hawk badge on Harrier, Subaru 6-star oval on Forester XT).
     - **Dark-rimmed Chrome Model Lettering** (`PREMIO` / `1.8X`, `SUBARU` / `FORESTER XT`, `HARRIER` / `240G`, `HIACE` / `SUPER GL`, `LAND CRUISER` / `PRADO TX`).
     - **Ugandan RHD Number Plates** (white front plate + yellow rear plate) mounted flush on each vehicle’s exact front bumper plinth and rear tailgate/bumper pocket (`UAT 418K`, `UBA 555X`, `UAZ 240G`, `UBH 814T`, `UAM 120P`), updating live when edited in the Customizer.
     - **Ugandan Matatu Checkered Belt Texture** on the HiAce `H200` when the `"Kampala Taxi"` paint preset is selected, versus a clean body-matched belt in `"Silver Drone"` or custom paint modes.
2. **Per-Car OEM & Ugandan Street Paint Swatches ([customization.ts](../../../src/app/rally/customization.ts) & [Rally.tsx](../../../src/app/rally/Rally.tsx)):**
   - Replace `RALLY_SWATCHES` with authentic Ugandan street palettes per car (e.g., *Pearl White*, *Champagne Gold*, *Silver Metallic*, *Obsidian Black*, *WR Blue Mica*, *Kampala Taxi White*, *Prado Spruce Mica*, *Crimson Mica*), and key customization storage by vehicle slug (`entebbe.rally.custom.v3.<slug>`) so changing roster indices never scrambles saved builds.
3. **Wheelbase-Aware Baked Vertex AO ([vehicleBody.ts](../../../src/app/rally/vehicleBody.ts)):**
   - Pass each car’s actual front/rear axle offsets (`spec.front`, `spec.rear`) into `bakeVehicleAO` instead of hardcoding `id === 3 ? 1.227 : 1.34`.

---

## Phase 4: Real Drivetrain Physics, Engine Audio & Camera Framing
1. **Per-Car Chassis & Drivetrain Specs ([race.ts](../../../src/app/rally/race.ts)):**
   - Set `poloId = 0` so the 2006 VW Polo 1.6 is immediately showcased first in the Garage, followed by Premio (`1`), Forester XT (`2`), Harrier (`3`), HiAce (`4`), and Prado (`5`).
   - Replace the single generic `rallySpec` with a per-car `CHASSIS_SPECS` table encoding real `front` / `rear` axle positions, `halfTrack`, wheel `radius` (`0.298 m` Polo, `0.312 m` Premio, `0.332 m` Forester, `0.356 m` Harrier, `0.338 m` HiAce, `0.388 m` Prado), collision `contact` / `width`, drivetrain torque split (`frontDrive`: `1.0` FWD on Polo/Premio, `0.48` AWD on Forester XT, `0.58` AWD on Harrier, `0.0` RWD on HiAce, `0.45` 4WD on Prado), and rough-shoulder damping (Prado & Forester lose less speed over laterite shoulders and water splashes than low saloons).
2. **Tailored Camera & Headlamp Anchors ([Scene.tsx](../../../src/app/rally/Scene.tsx)):**
   - Drive Chase boom height/distance, Hood camera position, Bumper camera position, Garage preview framing, and `SpotLight` / headlamp glow coordinates from per-car anchors so tall vehicles (`1.98 m` cab-over HiAce and `1.88 m` Prado with rear spare tyre) frame cleanly in all 4 camera views and inside the Service Pavilion.
3. **6-Car Cockpit & Engine Sound Profiles ([cockpit.ts](../../../src/app/rally/cockpit.ts) & [engine.ts](../../../src/app/rally/engine.ts)):**
   - Replace the 3-element hardcoded `brow(..., [0.012, 0.048, 0.028][id], ...)` lookup in [cockpit.ts](../../../src/app/rally/cockpit.ts) with clean per-car instrument brow, dash trim (woodgrain accent on Premio/Harrier/Prado, metallic turbo cluster on Forester XT, commercial grey dash on HiAce), and road-car pillars (no roll-cage bars obstructing everyday Ugandan street cars).
   - Tune [engine.ts](../../../src/app/rally/engine.ts) harmonic partials per engine family: Polo `1.6 BTS` 16V, Premio/Harrier smooth `VVT-i` inline-4, Forester XT unequal-length **Subaru Boxer rumble** + turbo intake whistle, and HiAce/Prado low-rev **torquey turbodiesel (`1KD-FTV`)** note.

---

## Phase 5: Comprehensive Debug Check, GitHub Sync & Live Verification
> [!NOTE]
> Per your global workspace rules, execution includes a thorough full-suite debug pass followed immediately by committing and pushing all code and `.glb` assets to GitHub (`origin/main`) and verifying the live Vercel deployment.

1. **Automated Test Updates & Full Debug Check:**
   - Update [rally.test.ts](../../../tests/rally.test.ts), [rallyCockpit.test.ts](../../../tests/rallyCockpit.test.ts), [rallyCustomization.test.ts](../../../tests/rallyCustomization.test.ts), [gameShellAndSettings.test.ts](../../../tests/gameShellAndSettings.test.ts), and [rallyLoading.test.ts](../../../tests/rallyLoading.test.ts) to validate **all 6 real cars (`0..5`)**—verifying `.glb` parse integrity, finite vertex AO, wheel counts & wheelbase alignment, dent deformation, lamp materials, cockpit hand/lever animation, and AI race completion.
   - Run `npm run typecheck`, `npm run lint`, `npx vitest run`, and `npm run build` until zero errors remain.
2. **Mandatory GitHub Commit & Push + Vercel Live Playtest:**
   - Stage all modified TypeScript files, Python generator scripts, updated `.glb` assets, and deleted fictional `.glb` files; commit and `git push origin main`.
   - Deploy/confirm production readiness on Vercel (`https://entebbe-botanical-3d.vercel.app/rally`) and visually inspect every car in the Garage Pavilion and on the Entebbe road stage via the live browser.
