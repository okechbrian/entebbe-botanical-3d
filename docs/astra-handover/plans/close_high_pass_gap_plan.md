# Closing the Graphics & Driving Experience Gap with *High Pass*

Based on a live side-by-side playtest of https://entebbe-botanical-3d.vercel.app/rally and https://furka.alexmichael.net/ verified directly against our shaders, physics, and UI source code, this plan closes the remaining visual and gameplay gaps across **7 surgical phases**.

> [!IMPORTANT]
> **Optional Preferences Before Execution:**
> 1. **Desktop Touch Pedals:** On desktop (`pointer: fine`), we plan to hide the giant mobile on-screen pedals (`←`, `→`, `Slide`, `Brake`, `Gas`) by default—matching *High Pass*'s clean viewport—while keeping them automatic on touch/mobile screens (plus a toggle in Controls if needed).
> 2. **VW Polo Race-Grid Ignition:** We plan to start **Circuit** and **Time Trial** with the Polo's engine already running in `D1` so you launch immediately on `GO!` alongside rivals (while keeping the `I` ignition key fully interactive at any time).

---

## Architecture of the Gap-Closing Upgrade

```mermaid
flowchart TD
  Audit["Live Side-by-Side Playtest\n(Red Earth Rally vs High Pass)"] --> P1["Phase 1: Real-Time Shadows & Wet Road PBR\n(Fix shadow projection + Storm black-out)"]
  Audit --> P2["Phase 2: Garage Pavilion Polish\n(Clip indoor rain + glossy reflective floor)"]
  Audit --> P3["Phase 3: Road Shoulder & Canopy Sightlines\n(Alpha-feathered verges + camera foliage clearance)"]
  Audit --> P4["Phase 4: Car Exterior & Cockpit Framing\n(Flush Polo lamps/bumper + framed cabin mirrors)"]
  Audit --> P5["Phase 5: Camera & Speed Sensation\n(Lower spring Chase cam + Bumper cam + speed vignette/blur)"]
  Audit --> P6["Phase 6: Launch, Weight Transfer & Minimal HUD\n(Running grid start + body roll + High Pass desktop HUD)"]
  P1 & P2 & P3 & P4 & P5 & P6 --> P7["Phase 7: Full Debug Check, GitHub Push & Vercel Deploy"]
```

---

## Phase 1: Real-Time Cast Shadows & Wet-Road PBR Fix

**Files:**
- [Scene.tsx](../../../src/app/rally/Scene.tsx)
- [mud.ts](../../../src/app/rally/mud.ts)
- [atmosphere.ts](../../../src/app/rally/atmosphere.ts)

**Changes:**
1. **Fix Broken Directional Shadow Frustum (`updateProjectionMatrix`):**
   - Call `sun.shadow.camera.updateProjectionMatrix()` after configuring `left/right/top/bottom/near/far` (`±38 m` extent, `PCFSoftShadowMap`, tuned `bias`/`normalBias`) and align the shadow camera smoothly forward along the camera view vector so cars, guardrails, buildings, and trees cast crisp directional shadows without a visible 25 m horizontal cutoff seam.
2. **Eliminate Pitch-Black Near-Road in Storm / Hood View:**
   - Fix `pools(...)` in [mud.ts](../../../src/app/rally/mud.ts) where `silt` + `pool` crushed wet road albedo down to near-zero (`vec3(0.094, 0.053, 0.028)`) without sufficient IBL sky reflection at grazing angles:
     - Keep rich damp terracotta-umber albedo (`vec3(0.24, 0.13, 0.075)`) in wet silt and realistic sky-tinted specular (`envMapIntensity = 1.65`) on standing puddles so wet murram gleams with storm-sky reflections instead of turning black.
3. **Aerial Perspective & Tonemapping Cohesion:**
   - Harmonize foliage/meadow saturation with distant horizon haze in [atmosphere.ts](../../../src/app/rally/atmosphere.ts) so distant tree lines step smoothly into Lake Victoria mist like *High Pass*'s alpine valleys.

---

## Phase 2: Dry Roofed Garage Pavilion & Reflective Workshop Floor

**Files:**
- [atmosphere.ts](../../../src/app/rally/atmosphere.ts)
- [paddock.ts](../../../src/app/rally/paddock.ts)
- [Scene.tsx](../../../src/app/rally/Scene.tsx)

**Changes:**
1. **Exclude Rain & Splashes Under the Pavilion Roof:**
   - Pass an optional roof-shelter volume (`uShelter` box aligned to the Service Pavilion when `session.garage === true`) into the rain shader and splash loop in [atmosphere.ts](../../../src/app/rally/atmosphere.ts) so Storm rain pours dramatically *outside* the open pavilion archways while keeping the indoor workshop bay completely dry.
2. **Glossy Sealed Workshop Floor & Crisp Under-Car Contact Shadow:**
   - Upgrade the Service Pavilion floor pad in [paddock.ts](../../../src/app/rally/paddock.ts) with a polished wet-seal clearcoat (`MeshPhysicalMaterial` with `clearcoat: 0.85, clearcoatRoughness: 0.16, roughness: 0.22`) and subtle radial floor Reflection/AO grounding ring under the tyres.

---

## Phase 3: Seamless Road-to-Shoulder Blending & Unobstructed Sightlines

**Files:**
- [garden.ts](../../../src/app/rally/garden.ts)
- [mud.ts](../../../src/app/rally/mud.ts)
- [plants.ts](../../../src/app/rally/plants.ts)

**Changes:**
1. **Eliminate the Pale Cyan-Grey Road Border Seam:**
   - Match the verge ribbon elevation flush with the outer road edge in [garden.ts](../../../src/app/rally/garden.ts) (replacing washed-out `#f2f7d7` with warm equatorial turf `#b8c47e`), and feather the outer 18% of `rally-dirt` in [mud.ts](../../../src/app/rally/mud.ts) smoothly into the exact grass/ochre shoulder palette with organic noise breakup instead of a straight UV stripe.
2. **Stop Tree Branches Blocking Chase Camera & Clipping Signs:**
   - Push roadside tree trunks outward (`>= 13.5 m` from road centerline), lift lower canopy branches clear of the road corridor (`y >= 3.8 m`), keep roadside shrubs low (`<= 0.95 m`) and clear of zone signs, and add **camera-proximity alpha fade** (`smoothstep(1.2, 4.0, camDist)`) to `foliage` in [plants.ts](../../../src/app/rally/plants.ts) so no branch can ever block 60% of the Chase camera on tight bends.

---

## Phase 4: Car Exterior Proportions & Framed Cockpit Mirrors

**Files:**
- [polo.py](../../../scripts/polo.py) & `public/rally/polo-9n3.glb`
- [vehicleBody.ts](../../../src/app/rally/vehicleBody.ts)
- [mirrors.ts](../../../src/app/rally/mirrors.ts)

**Changes:**
1. **Refine Polo 9N3 Front Headlamp Bezels, Bumper Seam & 3D Tail Lamps:**
   - Recess the Polo 9N3 headlamp reflector rings flush behind the polycarbonate lens contour, close the front bumper valence seam behind the `EBB 106` plate, and add recessed inner circular tail-lamp reflector depth in [polo.py](../../../scripts/polo.py), regenerating `public/rally/polo-9n3.glb`.
   - Deepen wheel-arch inner liner shading and brake-disc/caliper contrast in [vehicleBody.ts](../../../src/app/rally/vehicleBody.ts).
2. **Natural Cockpit Mirror Mounts & Bezel Integration:**
   - Reposition and sculpt the 3 live mirrors in [mirrors.ts](../../../src/app/rally/mirrors.ts) so the center mirror mounts cleanly from the upper windshield header and wing mirrors anchor naturally at the lower A-pillar corners with tapered automotive housings rather than floating mid-screen.

---

## Phase 5: *High Pass* Camera Dynamics, Bumper View & Sense of Speed

**Files:**
- [Scene.tsx](../../../src/app/rally/Scene.tsx)
- [Rally.tsx](../../../src/app/rally/Rally.tsx)
- [rally.css](../../../src/app/rally/rally.css)

**Changes:**
1. **Lower, Planted Spring-Damped Chase Camera:**
   - Lower Chase camera elevation from `~2.7–3.0 m` down to a dramatic, planted automotive chase height (`1.72–1.92 m`, `5.3–5.9 m` behind) looking `14 m` down the road horizon instead of steeply down at the trunk, with smoother lateral corner look-ahead and pitch/roll spring lag.
2. **4-Camera Cycle (Chase → Cockpit → Hood → Bumper):**
   - Add *High Pass*-style low **Bumper Camera** (`view === 3`, `0.52 m` above the road ahead of the front grille) for high-adrenaline ground rush.
3. **Speed-Driven FOV & Subtle Edge Motion-Streak / Vignette Overlay:**
   - Smoothly widen Chase/Bumper FOV (`55° → 64°`) with speed and add a lightweight GPU/CSS radial edge speed-blur & peripheral vignette above `55 km/h` that makes `60–130 km/h` feel genuinely fast.

---

## Phase 6: Responsive Grid Launch, Weight Transfer & Minimal Desktop HUD

**Files:**
- [Rally.tsx](../../../src/app/rally/Rally.tsx)
- [Scene.tsx](../../../src/app/rally/Scene.tsx)
- [race.ts](../../../src/app/rally/race.ts)
- [rally.css](../../../src/app/rally/rally.css)

**Changes:**
1. **Ready-to-Launch Engine on the Starting Grid & Smoother Shoulder Scrub:**
   - Start races in [Rally.tsx](../../../src/app/rally/Rally.tsx) with the Polo's engine running in `D1` (`cold = false`) so pressing Gas on `GO!` launches immediately alongside AI rivals (preserving `I` for manual ignition stop/start and keeping `cold = true` unit-tested).
   - Smooth out off-center `loose` shoulder rolling drag in [race.ts](../../../src/app/rally/race.ts) so clipping an apex or grass verge kicks up dust and loosens rear grip progressively rather than bogging down to `10 km/h` (preserving all straight-line `poloDrive.test.ts` benchmarks).
2. **Visible Chassis Weight Transfer (Body Roll & Brake Dive):**
   - Amplify visual chassis suspension articulation (`pitch` & `roll`) in [Scene.tsx](../../../src/app/rally/Scene.tsx) so cornering load and braking nose-dive read clearly in Chase view.
3. ***High Pass*-Clean Desktop HUD & Customizer Button Fix:**
   - Fix the CSS specificity bug in [rally.css](../../../src/app/rally/rally.css) where `.rr-chip-row button[aria-pressed='true']` rendered dark text on a dark background.
   - Hide mobile touch pedals (`←`, `→`, `Slide`, `Brake`, `Gas`) on desktop (`@media (hover: hover) and (pointer: fine)`), pair a crisp bottom-right **Speed + Gear** readout right below the circular aerial minimap (just like *High Pass*), auto-dim top toolbar chrome while driving at speed, and tidy the Free Drive attribution placement.

---

## Phase 7: Comprehensive Debug Check, GitHub Sync & Vercel Production Deploy

1. **Automated Tests:**
   - Add/update tests in [rally.test.ts](../../../tests/rally.test.ts) and [rallyCustomization.test.ts](../../../tests/rallyCustomization.test.ts) verifying shadow frustum projection matrix updates, indoor garage shelter rain exclusion, 4-mode camera cycling, and regenerated `polo-9n3.glb` mesh integrity.
2. **Full Quality Gate:**
   - Run `npm run typecheck`, `npm run lint`, `npm run test`, and `npm run build` with zero errors.
3. **Mandatory GitHub Push & Live Vercel Deploy:**
   - Commit and push all changes to `origin/main` (`okechbrian/entebbe-botanical-3d`), deploy live via `vercel --prod --yes`, and run a quick live browser check on https://entebbe-botanical-3d.vercel.app/rally to confirm every visual fix in-game.
