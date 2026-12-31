# Equatorial Weather & Atmospheric Realism Overhaul Plan

This plan fixes every structural, visual, and physical flaw uncovered in the weather audit across **Red Earth Rally** (`/rally`) and the **Botanical Gardens Park modes** (`/explore`, `/run`, `/story`), elevating Lake Victoria's equatorial weather to match the cohesive *High Pass* photographic look.

> [!IMPORTANT]
> **Open Design Choice (Optional Feedback Before Proceeding):**
> - **Default Rally Weather Preset:** We plan to default the Rally garage to **Clear Noon** (locked sunny equatorial daylight, matching *High Pass*'s crisp baseline) alongside locked **Golden Sunset**, **Tropical Storm** (daytime Lake Victoria downpour—not pitch-black midnight!), **Moonlit Night**, and an explicit **Dynamic Fronts** preset for shifting day/night/storm endurance runs. Let us know if you prefer a different default preset.

---

## Architecture Overview

```mermaid
flowchart LR
  Presets["Weather Presets\n(Locked Noon / Sunset / Storm / Night + Dynamic)"] --> SkyIBL["Sky Dome & Overcast IBL\n(Layered Storm Deck + Overcast PMREM)"]
  Presets --> Precip["Velocity-Slanted 3D Rain\n(Car Velocity + Wind Ribbons & Puddle Ripples)"]
  Presets --> Spray["Surface & Wheel Physics\n(Fine Mist Rooster-Tails vs Dry Laterite Dust)"]
  Presets --> Glass["Windshield & Park Modes\n(Refractive Beading + Depth-Faded Park Rain)"]
```

---

## Phase 1: Cohesive Weather Presets & Locked Conditions (Rally)

**Files:**
- [weather.ts](../../../src/app/rally/weather.ts)
- [Rally.tsx](../../../src/app/rally/Rally.tsx)

**Changes:**
1. **Fix Midnight `"Rain"` & 15-Second Weather Flipping:**
   - Replace uncontrolled `4×` hyper-cycling on static presets (`daySeconds = 720` at `4×` compressed 24 hours into 180 seconds and rain fronts into 54 seconds, turning `"Morning"` into a storm after 15s and spawning `"Rain"` at `seconds: 360` = pitch-black midnight `daylight: 0`).
   - Define explicit preset descriptors in `starts`:
     - `Dynamic` (index `0`, `rate: 4`, `seconds: 312` — preserves deterministic dusk→rain→night→dawn endurance progression and backward compatibility with `climate()` in [rally.test.ts](../../../tests/rally.test.ts)).
     - `Storm` (index `1`, locked daytime equatorial squall: `daylight: 0.56`, `clouds: 1`, `rain: 0.95`, `mist: 0.36`, `night: false` — so players actually see the brooding Lake Victoria storm sky, wet murram reflections, and spray!).
     - `Night` (index `2`, locked clear/misty equatorial night: `daylight: 0.02`, `night: true`, `clouds: 0.18`, `rain: 0`).
     - `Clear` (index `3`, locked crisp sunny morning/noon: `daylight: 0.96`, `clouds: 0.12`, `rain: 0`, `mist: 0.03` — default selection in `Rally.tsx`).
     - `Sunset` (index `4`, locked golden-hour dusk over Lake Victoria: `daylight: 0.34`, `phase: 'Dusk'`, `clouds: 0.28`, `rain: 0`, `mist: 0.12`).
2. **Subtle Micro-Variation on Locked Presets:**
   - On locked presets (`rate === 0`), allow gentle natural wind-gust and rainfall intensity breathing (`±8%`) without shifting the solar clock or flipping dry runs into storms.

---

## Phase 2: Equatorial Storm Sky, Overcast PMREM IBL & Lightning

**Files:**
- [atmosphere.ts](../../../src/app/rally/atmosphere.ts)
- [light.ts](../../../src/app/rally/light.ts)
- [Scene.tsx](../../../src/app/rally/Scene.tsx)

**Changes:**
1. **Volumetric-Layered Procedural Storm Cloud Deck Over Photographic Sky:**
   - Upgrade the sky dome fragment shader in [atmosphere.ts](../../../src/app/rally/atmosphere.ts) with multi-octave FBM cloud density (`uTime` wind advection + `uRain` / `uClouds` coverage).
   - At low cloudiness (`Clear`, `Sunset`), preserve the crisp Poly Haven photographic sky (`noon.webp` / `evening.webp`). As `clouds` and `rain` rise, smoothly roll in dark slate-indigo equatorial cumulonimbus cloud bases, horizon rain-curtain shafts over Lake Victoria, and sun-disc occlusion (eliminating bright blue sky patches during heavy rain).
2. **Overcast / Storm PMREM Environment Map (`stormEnv`):**
   - Extend `photographicIBL` in [light.ts](../../../src/app/rally/light.ts) to generate a prefiltered overcast storm IBL (`stormEnv`) from a moody slate-grey canopy + cloud-deck canvas/equirectangular source.
   - Switch `scene.environment` and `environmentIntensity` in [Scene.tsx](../../../src/app/rally/Scene.tsx) smoothly to `stormEnv` when `overcast > 0.58`, preventing wet cars and puddles from reflecting bright blue sunny skies during a thunderstorm.
3. **Subtle Distant Sheet Lightning in Heavy Storms:**
   - Add rare, non-blinding distant cloud-to-cloud sheet-lightning pulses on the horizon when `sky.rain > 0.75`, subtly illuminating cloud undersides and wet road speculars.

---

## Phase 3: Velocity-Slanted 3D Rain Ribbons, Puddle Splash Ripples & Wheel Spray

**Files:**
- [atmosphere.ts](../../../src/app/rally/atmosphere.ts)
- [trails.ts](../../../src/app/rally/trails.ts)
- [Scene.tsx](../../../src/app/rally/Scene.tsx)

**Changes:**
1. **Replace 1px Vertical `GL_LINES` with Velocity-Stretched 3D Rain Ribbons:**
   - Replace WebGL's fixed `1px` `LineSegments` in [atmosphere.ts](../../../src/app/rally/atmosphere.ts) with an instanced/batched camera-billboarded ribbon mesh driven by a custom vertex/fragment shader (zero per-drop CPU loop each frame!).
   - Pass vehicle world velocity `(vx, vz)` and gusting crosswind into `atmosphere.update(...)` so raindrops **slant dynamically toward the windshield at 120 km/h** and fall nearly vertically when parked in the Service Pavilion.
2. **Ground & Puddle Splash Ripples:**
   - Add lightweight animated expanding splash rings on ground/puddle level around the active camera during rain (`sky.rain > 0.15`).
3. **Realistic Wet Rooster-Tail Mist vs. Dry Red-Earth Dust in `trails.ts`:**
   - Fix [trails.ts](../../../src/app/rally/trails.ts) where wet roads outside deep puddles (`wet = 1, water = 0`) threw opaque brown icosahedron chunks (`0x763a1c`) and dry roads (`wet < 0.08`) emitted nothing:
     - **Dry unpaved murram (`wet < 0.2`):** Emit soft, billowy terracotta laterite dust plumes behind slipping/fast tyres (`speed > 9 m/s`).
     - **Wet roads & puddles (`wet >= 0.2`):** Emit fine, translucent silver-white water mist rooster-tails mixed with laterite spray proportional to `wet`, `water`, and wheel speed, using a soft radial alpha sprite/material rather than hard faceted icosahedrons.

---

## Phase 4: Cockpit Windshield Droplets & Wiper Polish

**Files:**
- [windshield.ts](../../../src/app/rally/windshield.ts)
- [Scene.tsx](../../../src/app/rally/Scene.tsx)

**Changes:**
1. **Zero Waste Outside Cockpit:**
   - Gate canvas redraws in `screen.update` when `session.view !== 1` while still keeping deterministic `tickWeather` wiper cycle state intact for physics and tests.
2. **Refractive-Style Specular Raindrop Beading & Airflow Slipstream:**
   - Replace flat uniform circles and huge opaque mud ovals with multi-scale beaded water droplets (dark upper rim + bright bottom-edge specular crescent simulating refraction), aerodynamic upward/outward droplet drift at high speed (`car.speed`), a subtle wet wiper arc sheen trail, and feathered semi-translucent mud spatters that don't brick the player's view.
   - Refine wiper arms/blades with slim tapered silhouettes parked cleanly at the cowl base.

---

## Phase 5: Botanical Park Weather Upgrade (`/explore`, `/run`, `/story`)

**Files:**
- [WeatherAndShoreEffects.tsx](../../../src/components/scene/WeatherAndShoreEffects.tsx)
- [GardenCanvas.tsx](../../../src/components/scene/GardenCanvas.tsx)
- [GardenSky.tsx](../../../src/components/scene/GardenSky.tsx)
- [TerrainAndShore.tsx](../../../src/components/scene/TerrainAndShore.tsx)

**Changes:**
1. **Replace Opaque 3-Sided Cylinders in `WeatherAndShoreEffects.tsx`:**
   - Replace the 750 solid `#cbd5e1` 3-sided cylinders with translucent, wind-coupled, distance-faded rain streak quads + ground splash rings around the active camera, respecting wind gusts and hydrology rainfall intensity (`mmPerHr`).
2. **Storm Cloud Layer & Atmospheric Depth in `GardenCanvas.tsx`:**
   - Add an overcast tropical storm cloud dome/layer and realistic slate-blue rain fog (`#6e7f91` day / `#0d1520` night) when `weather === 'rain'` in `/explore` and `/run`, replacing the washed-out flat beige Preetham turbidity dome.
   - Couple `weather === 'rain'` directly to minimum surface wetness sheen in [TerrainAndShore.tsx](../../../src/components/scene/TerrainAndShore.tsx) so murram trails and turf immediately darken and gleam wet even before hydrology runoff peaks.
3. **Fix Cloud Highlight Clipping in `GardenSky.tsx` (`/story`):**
   - Clamp pre-tonemapped sky horizon and cloud values (`1.25` / `1.30` overdrive) in [GardenSky.tsx](../../../src/components/scene/GardenSky.tsx) and add layered FBM storm cloud structure so Story mode transitions smoothly from sunny canopy light to brooding Lake Victoria showers without harsh grey-white clipping.

---

## Phase 6: Comprehensive Debug Check, GitHub Sync & Vercel Production Deploy

1. **Automated Unit & Integration Tests:**
   - Update/add unit tests in [rally.test.ts](../../../tests/rally.test.ts) and [gardenCycle.test.ts](../../../tests/gardenCycle.test.ts) covering:
     - Locked weather presets (`Clear`, `Sunset`, `Storm`, `Night`) holding stable solar/rain conditions across multi-minute races while `Dynamic` preserves full deterministic dusk→rain→night→dawn cycling.
     - Velocity-slanted rain vector math (stationary vs. high-speed forward slant).
     - Windshield wiper sweep & parked blade invariants.
2. **Full Quality Gate:**
   - Run `npm run typecheck`, `npm run lint`, `npm run test`, and `npm run build` with zero errors or warnings.
3. **Mandatory GitHub Commit/Push & Live Vercel Production Deployment:**
   - Stage, commit, and push all changes to `origin/main` (`okechbrian/entebbe-botanical-3d`), then run `vercel --prod --yes` to publish live to https://entebbe-botanical-3d.vercel.app.
