# *High Pass* Graphics Upgrade Plan for Red Earth Rally

This plan brings the five core visual pillars we observed in **High Pass** (`furka.alexmichael.net`) into **Red Earth Rally** while preserving our 60 FPS desktop / 30+ FPS mobile adaptive-resolution budget, 6AT Polo drivetrain, cockpit, and existing 237-test suite.

```mermaid
flowchart LR
  P1["1 · Poly Haven HDRI Sky\n& ACES Filmic IBL"] --> P2["2 · 2.6 km Entebbe Aerial\n& Lake Victoria Vista"]
  P2 --> P3["3 · Layered Road Ruts,\nFeathered Verge & Guardrails"]
  P3 --> P4["4 · Baked Car AO, Paint/Rim\nCustomizer & PBR Polish"]
  P4 --> P5["5 · Diegetic 3D Pavilion Garage\n& Circular Aerial Minimap"]
  P5 --> P6["6 · Tests, Build & Live\nGitHub + Vercel Deploy"]
```

---

## Phase 1: Photographic CC0 HDRI Skies, Real PMREM IBL & Filmic Color Grading

Replace the 2D canvas gradient reflection map (`diffuseSky()`) and short 148 m procedural dome with real photographic image-based lighting:
- **Assets (`public/rally/sky/`):** Bundle two compact, properly attributed **Poly Haven CC0** panoramas (`equatorial-noon` and `golden-evening`, `.hdr` / high-dynamic `.webp`) and add Poly Haven CC0 attribution to the Title Menu **Credits** modal.
- **Modify** [src/app/rally/light.ts](../../../src/app/rally/light.ts) & [src/app/rally/atmosphere.ts](../../../src/app/rally/atmosphere.ts):
  - Generate prefiltered `PMREMGenerator` environment maps for realistic sky/cloud reflections on car paint, glass, chrome grilles, and wet puddles, keeping a fast procedural fallback for headless Vitest runs.
  - Tune directional sun warmth, cool sky hemisphere bounce, and overcast/rain blending to match *High Pass*'s natural sunlit contrast.
- **Modify** [src/app/rally/Rally.tsx](../../../src/app/rally/Rally.tsx):
  - Enable **`THREE.ACESFilmicToneMapping`** (`toneMappingExposure` calibrated per Noon / Evening / Rain) on the Rally `<Canvas>`.

---

## Phase 2: Multi-Kilometer Entebbe Peninsula & Lake Victoria Vista

Break out of the current `230 m` camera clip (`fog.far = 147 m`) to achieve *High Pass*'s multi-kilometer sense of geographic scale:
- **Modify** [src/app/rally/Scene.tsx](../../../src/app/rally/Scene.tsx) & [src/app/rally/atmosphere.ts](../../../src/app/rally/atmosphere.ts):
  - Expand `camera.far` from `230` → **`2600`**, resize the sky dome to `2400 m`, and replace harsh short-range linear fog cutoff with smooth distance-based **aerial perspective haze** (cool blue-grey atmospheric scattering over distant terrain and water).
- **Modify** [src/app/rally/garden.ts](../../../src/app/rally/garden.ts):
  - Drape the real **Entebbe Zoom-19 Esri satellite mosaic** (`/textures/entebbe-satellite.jpg` aligned via [satellite-meta.json](../../../src/data/satellite-meta.json)) and real shoreline/relief contours over the surrounding park & peninsula terrain outside the immediate `17 m` verge.
  - Expand **Lake Victoria** to a `2800 × 2800 m` open-water vista with Fresnel sky reflection, dual-octave wind ripples, sun-glint specular path, and distant misty peninsula/island silhouettes across the bay.

---

## Phase 3: Multi-Layered Road Shader, Feathered Shoulders & Continuous Guardrails

Give the track surface and roadside the grounded tactile realism seen in *High Pass*:
- **Modify** [src/app/rally/mud.ts](../../../src/app/rally/mud.ts) & [src/app/rally/garden.ts](../../../src/app/rally/garden.ts):
  - **Compacted Dual Wheel Tracks & Surface Micro-Grain:** Enhance the `rally-dirt` shader (`pools`) with two darker, compacted tyre tracks (`roughness ~0.50` vs loose crown/edge gravel `~0.90`), subtle surface ruts/cracks, stronger normal-mapped aggregate relief, and **soft alpha-feathered road edges** so red earth blends naturally into the grass verge without sharp polygon seams.
  - *(Preserves `mesh.name = 'rally-dirt'`, `bumpMap`, `wrapT`, and `userData.soil` contracts required by [tests/rallyGraphics.test.ts](../../../tests/rallyGraphics.test.ts)).*
- **Modify** [src/app/rally/roadside.ts](../../../src/app/rally/roadside.ts) & [src/app/rally/garden.ts](../../../src/app/rally/garden.ts):
  - **Continuous Extruded Metallic W-Beam Guardrails & Stone Retaining Walls:** Place chunked (`< 100 m` bounding sphere) galvanized-steel guardrails along fast outside bends/lakeshore drops—catching moving sun specular highlights and casting crisp shadows onto the road—paired with stacked laterite-stone drainage kerbs, embedded 3D rock/buttress-root outcrops with contact AO, and reflective white/amber delineator posts.

---

## Phase 4: Baked Car Ambient Occlusion, PBR Micro-Detail & Garage Customizer

Close the car-rendering gap with *High Pass* and add its signature car customization controls:
- **Modify** [scripts/rally_mesh.py](../../../scripts/rally_mesh.py), [scripts/polo.py](../../../scripts/polo.py), & [src/app/rally/vehicleBody.ts](../../../src/app/rally/vehicleBody.ts):
  - Bake **ground-proximity + cavity Ambient Occlusion** into vertex attributes/shading (darkening wheel arches, lower sills, grille recesses, window seals, and panel shutlines) and add subtle metallic-flake / micro-roughness variation on `Paint` / `Onyx` clearcoat + deeper chassis contact AO shadows.
- **Add Garage Car Customizer** (`src/app/rally/customization.ts` + [src/app/rally/Rally.tsx](../../../src/app/rally/Rally.tsx)):
  - Just like *High Pass*, let players customize and persist per car:
    - **Paint Color** (curated OEM presets — e.g. Polo *Black Magic Pearl*, *Reflex Silver*, *Flash Red*, *Shadow Blue*, *Tornado Yellow* — plus custom color picker)
    - **Finish:** `Gloss` / `Metallic` / `Matte`
    - **Rims:** `Silver` / `Black` / `Gold` / `White`
    - **Custom Licence Plate** text (defaulting to `EBB 106` / Ugandan format)

> [!NOTE]
> **Optional Real CC-BY 4.0 Car Models:** Just like *High Pass* uses credited Sketchfab CC-BY 4.0 car meshes, we can either keep our upgraded AO-baked procedural cars (100% self-contained, zero third-party license requirements) **or** also import 1–2 CC-BY 4.0 textured Sketchfab `.glb` rally cars with full artist attribution in Credits. Let me know if you prefer staying 100% original procedural+AO or importing CC-BY `.glb` models too.

---

## Phase 5: Diegetic 3D Service Pavilion Garage & Circular Aerial Minimap

- **Diegetic 3D Garage Bay (`src/app/rally/paddock.ts` + [src/app/rally/Scene.tsx](../../../src/app/rally/Scene.tsx)):**
  - When `session.garage` is active, surround the car with a **3D Entebbe Botanical Stone-and-Timber Service Pavilion**: damp-sheen stone/concrete floor pad with subtle specular bounce, turntable ring, **overhead warm linear LED light strips** (reflecting directly across the car's clearcoat and windshield), stone pillars, and an open wide bay looking straight out onto the botanical canopy and Lake Victoria.
- **Circular Aerial/Contour Minimap & Clean Driving HUD (`src/app/rally/RallyMinimap.tsx` + [src/app/rally/Rally.tsx](../../../src/app/rally/Rally.tsx)):**
  - Render a crisp **circular rotating satellite + contour minimap** in the bottom-right corner alongside clean **Speed + Gear** typography (auto-dimming top utility buttons while driving so the viewport matches *High Pass*'s clean, cinematic framing).

---

## Phase 6: Performance Budget, Tests & Mandatory GitHub + Vercel Deploy

1. **Performance Guardrails:** Keep [quality.ts](../../../src/app/rally/quality.ts) adaptive DPR scaling (`0.65×`–`1.25×`) and `< 100 m` instanced batch culling so midrange phones hold 30+ FPS and desktops hold 60 FPS.
2. **Automated Verification:**
   - Extend [tests/rallyGraphics.test.ts](../../../tests/rallyGraphics.test.ts) and add `tests/rallyCustomization.test.ts` testing custom paint/finish/rim/plate application, minimap projection math, chunked guardrail culling bounds, and HDRI fallback.
   - Run `npm run typecheck`, `npm run lint`, `npm run test` (all 34+ test files green), and `npm run build`.
3. **Mandatory GitHub Sync & Live Vercel Production Deploy:**
   - Commit and push all changes to `origin/main`, run `vercel --prod --yes` to publish immediately to https://entebbe-botanical-3d.vercel.app/rally, and verify visually in the live browser.
