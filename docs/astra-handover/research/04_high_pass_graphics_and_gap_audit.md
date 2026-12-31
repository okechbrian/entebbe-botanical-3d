# High Pass (furka.alexmichael.net) Graphics Benchmark & Live Rally Gap Audit

- Reference Benchmark: https://furka.alexmichael.net/

---

## Part 1 — High Pass Graphics & Architecture Study

I visited https://furka.alexmichael.net/ ("High Pass") and inspected the loading/title screen, garage menu, Credits modal, map selector, Evening/Noon lighting presets, multiple camera views, and live 3D driving gameplay on Furka Pass and Sustenpass (`?map=sustenpass`).

### 1. Title/Loading Screen, Credits, Author Links & Quality Settings
- **Title / Loading Screen:** Styled as a blue Swiss highway sign (`High Pass` / road name, e.g. `Furka Pass` or `Sustenpass`) with a yellow progress bar over a blurred/live 3D background. Once loaded, the Sustenpass transition shows a rolling tracking shot of the car driving along the mountain road with road/wheel motion blur.
- **Author & Links:** Footer displays `Feedback`, `Credits`, and `Made by @alexmichael` linking to `https://x.com/alexmichael`. No GitHub or blog link is present on the page.
- **Credits & Data Sources (from the `Credits` modal):**
  - Terrain & aerial photos: Federal Office of Topography **swisstopo**
  - Road geometry: **OpenStreetMap** contributors
  - Distant terrain: **Mapzen / AWS Terrain Tiles**
  - Cars (Sketchfab CC BY 4.0, modified): Porsche 930 (`karolmiklas`), BMW M3 & Mercedes 300 SL (`Lexyc16`), Porsche 356 (`egelsky`), Aston Martin DB5 (`OddPhish3D`), Lancia Delta (`TARANTULA`), Toyota AE86 (`Martin Trafas`), Lamborghini Countach 5000QV (`vecarz`), Fiat 500 (`mk2design`) — 6 playable cars currently in the garage selector (`Porsche 930`, `Lancia Delta`, `Toyota AE86`, `Aston DB5`, `Countach`, `Fiat 500`).
  - Plants, rocks, sky, and textures: **Poly Haven** (CC0)
  - Driver: **MakeHuman** (CC0)
  - Radio & sounds: **ElevenLabs**
- **Graphics / Quality Settings:** There are **no user-facing graphics/quality settings** in the UI. Instead, the app enforces an aggressive internal render scale (`0.6x` resolution: `<canvas id="c" width="768" height="432">` stretched via CSS to the `1280x720` viewport, i.e. effective DPR `0.6`) and provides two lighting presets: **Evening** and **Noon**, plus three driving modes (**Casual**, **Realistic**, **Time trial**), three tracks (**Furka Pass**, **Route des Crêtes**, **Sustenpass**), and car customization (**Paint** presets + custom hex color picker, **Finish**: `Gloss` / `Metallic` / `Matte`, **Rims**: `Black` / `Silver` / `Gold` / `White` / `Body`, **Stripe**: `None` / `Twin` / `Side` / `Pinstripe`, and custom **Plate** number).

---

### 2. Overall Art Direction & Visual Aesthetic
- **Photorealistic European Alpine Rally / Touge Aesthetic:** Grounded, sunlit realism with zero arcade neon or stylized exaggeration. The entire UI uses authentic **Swiss blue/white/yellow road sign typography** (`High Pass`, directional yellow `Continue`/`Drive`/`Start here` arrow signs, Swiss coat-of-arms license plates `FK 9242`, roadside white/orange delineator posts).
- **Lighting & Color Grading:**
  - **Evening:** Warm low-angle golden sunlight casting long crisp shadows across the tarmac, rich orange/amber highlights on slopes and stone walls, deeper contrast in shadowed rock faces.
  - **Noon:** High-altitude crisp daylight with cooler sky bounce, brighter valley illumination, and clear separation between sunlit alpine grass and granite cliffs.
- **Atmosphere & Sense of Scale:** Strong aerial perspective over multi-kilometer alpine valleys. Distant mountain ridges and snow-capped glaciers fade cleanly into cool blue-grey atmospheric haze, giving genuine mountain-pass elevation scale (the Furka map selector shows a `5.0 km` route climbing from `2269 m` to `2429 m` and descending to `2303 m` over a swisstopo contour map).
- **Garage / Menu Presentation:** Seamless diegetic 3D garage bay built directly into the mountain pass (stacked dry-stone wall, concrete floor with wet/glossy specular reflections and turntable ring, overhead linear LED strip lights, and an open doorway looking out at Hotel Belvédère on Furka or glacier peaks on Sustenpass).

---

### 3. Car Model & Shader Quality
- **Mesh & Component Splitting (observed via network requests):** Cars are split into modular custom binary/JSON assets rather than raw unoptimized GLBs:
  - `car.json` + `car.bin` (exterior bodywork)
  - `shapes.bin` (morph/blend-shape deformation targets for the *"Leave the road, crash, and wreck"* damage system in Realistic mode)
  - `cab.json` + `cab.bin` + `driver.bin` (interior cabin and MakeHuman driver visible through transparent windows)
  - `guts.json` + `guts.bin` (undercarriage/mechanical internals)
- **PBR Materials & Surface Detail:** Each car loads multi-part `.webp` texture sets (`a0..a4` albedo, `n0..n4` normal, `m0..m4` metallic/roughness/AO). In hood/close-up views (e.g., Porsche 930 and Lancia Delta), the paint exhibits glossy clearcoat specular reflections, subtle micro-roughness/road grime/water-speckle texture variation, and crisp environment reflections from the sky and garage overhead strip lights.
- **Wheels, Glass & Lighting:** Transparent tinted rear/side glass clearly reveals seats, headrests, and the seated driver; rear wiper, mudflaps, badge/plate geometry, and auxiliary rally lamps (on the Lancia Delta) are modeled cleanly.
- **Motion & Audio Coupling:** During acceleration/loading pans, wheels and road surface show subtle radial/directional motion blur, paired with 5-band RPM engine audio synthesis (`idle`, `low`, `mid`, `high`, `over` + `bov.mp3` turbo blow-off valve, `shift`, `gravel`, `tyres`, `skid`, `squeal`).

---

### 4. Environment & Terrain Tech
- **Road Mesh & Shader:** Smooth spline-based mountain tarmac with worn darker wheel tracks, tar-sealed asphalt cracks, subtle aggregate normal/roughness micro-detail visible in bumper/hood cams, painted white dashed centerlines and solid shoulder lines, plus a dirt/gravel verge blending into grass. Continuous extruded steel W-beam guardrails (with metallic sun specular highlights), dry-stone retaining walls, landmarks (e.g., Hotel Belvédère), and Swiss delineator posts line the road.
- **Terrain Texturing & Cliffs:** Driven by real-world **swisstopo** elevation/imagery near the road and **Mapzen/AWS Terrain Tiles** for distant mountain ranges. Steep cliffs show slope-based blending between alpine turf and fractured grey rock textures; on very steep transitions some grass/rock polygon interleaving is faintly visible up close, offset by 3D normal-mapped rock outcrop meshes (`rocks.json` + `rocks.bin`) embedded along road cuts with dark contact AO.
- **Foliage & Instancing:** Dense roadside grass tufts/cards along the shoulder plus billboard/impostor vegetation (`v/bush*n.webp`, `v/fir*n.webp`, `v/r0a`/`r0n`, `v/r1a`/`r1n`) scattered across slopes—keeping draw calls low while preserving silhouette/lighting normal variation.
- **Sky, Clouds & Fog:** Sky/lighting bundles per time of day (observed `a/m/sky/noon.webp`, `noon.json`, `noon_s.png`) drive both the sky dome/cumulus clouds and environment IBL/SH lighting, paired with distance-based atmospheric haze/fog over distant peaks.
- **Shadows:** Soft directional sun shadows cast by the car, guardrails, and delineator posts onto the tarmac, reinforced by a soft contact/ambient shadow under the chassis.

---

### 5. Post-Processing, Camera Feel & Rendering Architecture Notes
- **Rendering Stack (observed from live DOM, canvas, and network assets):**
  - Because `page.evaluate` is restricted in this sandbox and `<script>` tags are stripped from DOM reads, the exact JS framework (Three.js vs custom WebGL2/WebGPU) could not be queried directly from runtime globals. Visually and structurally (custom `.json` + `.bin` geometry buffers, `.webp` PBR atlases `a*/n*/m*`, `noon.json` + `noon_s.png` + `noon.webp` sky/env assets, `0.6x` canvas internal resolution `768x432` upscaled to `1280x720`), it uses a lean, custom asset pipeline optimized for fast web load and 60fps performance at reduced render resolution rather than heavy multi-pass full-res post-processing.
  - **Post-Processing:** Filmic/ACES-style tone mapping with restrained contrast, subtle speed/camera motion blur on wheels/road during movement, and soft anti-aliased/upscaled `0.6x` canvas presentation (no heavy bloom or chromatic aberration).
- **Camera Framing & HUD:**
  - Three cycling camera modes (`C` key or `Camera` button): **Chase cam** (low-to-mid rear follow cam showing road ahead, car stance, and alpine vista), **Hood/Bonnet cam** (framing front fenders and paint detail), and **Bumper/Low road cam** (maximizing speed sensation and asphalt texture).
  - Minimalist driving HUD: auto-hiding bottom-left text controls (`Menu`, `Camera`, `Radio: Disco/Funk/...`, `Mute`) and bottom-right circular swisstopo contour **minimap** (`Open map`), digital **speedometer**, and **gear** indicator.

### Key Captured Screenshots (saved in `browser_sandbox/screenshots/`)
- Title / Loading screen (Furka Pass): `(local browser capture; curated frames copied to ../references/)
- Garage Menu (Evening, Porsche 930): `(local browser capture; curated frames copied to ../references/)
- Garage Menu (Noon, Lancia Delta): `(local browser capture; curated frames copied to ../references/)
- Driving Chase Cam (Evening, Porsche 930, Furka): `(local browser capture; curated frames copied to ../references/)
- Driving Hood Cam (Evening, Porsche 930, Furka): `(local browser capture; curated frames copied to ../references/)
- Driving Bumper Cam (Noon, Furka, accelerating): `(local browser capture; curated frames copied to ../references/)
- Driving Chase Cam (Noon, Lancia Delta, Furka): `(local browser capture; curated frames copied to ../references/)
- Driving Chase Cam (Noon, Lancia Delta, Sustenpass): `(local browser capture; curated frames copied to ../references/)
- Topographic Map Selector & Elevation Profile: `(local browser capture; curated frames copied to ../references/)
- Rolling Loading Screen (Sustenpass): `(local browser capture; curated frames copied to ../references/)

---

## Part 2 — Live Playtest Comparison (Entebbe Rally vs High Pass)

Playtested and visually/mechanically compared **Red Earth Rally** (`https://entebbe-botanical-3d.vercel.app/rally`) across Garage, Circuit race, Time trial (Storm/Rain), and Free Drive (Kitooro) against **High Pass** (`https://furka.alexmichael.net/`) across its Garage (Noon & Evening) and Furka Pass driving (Chase, Cockpit, Hood, and Bumper views).

---

### 1. Lighting, Shadows & Post-Processing
- **Missing / broken real-time directional cast shadows (Critical)**:
  - In **High Pass**, the sun casts crisp, high-contrast directional shadows from the car onto the tarmac, from Hotel Belvedere and its awning across the road, from every guardrail post, and even onto the interior cockpit dashboard (`step_96_shot_2.png`). Even in the Garage, the car sits on a crisp contact shadow + glossy floor reflection (`step_96_shot_1.png`).
  - In **Red Earth Rally**, despite Settings defaulting to `Dynamic Shadows: On` (`Balanced 60 FPS`), cars in both the Garage (`step_2.png`, `step_12.png`) and out on the Circuit/Kitooro/Rain roads (`step_22_shot_1.png`, `step_28_shot_2.png`, `step_45_shot_3.png`) lack a strong directional cast shadow and tight contact shadow, making cars feel slightly pasted/floating over the road.
  - **Visible shadow-frustum seam**: In Circuit Clear weather (`step_28_shot_2.png`), a straight horizontal shadow-map cutoff line is visibly drawn across the red dirt road ~25 m ahead of the car, darkening the near foreground unevenly.
- **Severe Storm/Rain near-road shading bug**:
  - In **Time trial + Storm/Rain** (`step_57.png`), the near-field road surface directly in front of the Hood camera renders **pitch black** while the red dirt only appears farther down the road.
- **Indoor Garage weather leakage**:
  - Switching Garage weather to **Storm** (`step_10.png`) renders rain streaks falling *inside* the covered Service Pavilion roof.
- **Atmosphere & Post-Processing**:
  - **High Pass** uses cohesive atmospheric distance haze, subtle color grading, wet/dry asphalt specular contrast, and speed-driven radial motion blur (`step_84_shot_2.png`, `step_91_shot_2.png`) that unify sky, distant alpine peaks, cliffs, and tarmac.
  - **Red Earth Rally** has flat, high-saturation greens against dark shadowed tree interiors with little aerial perspective/depth fog, and lacks motion blur or atmospheric bloom/tonemapping cohesion.

---

### 2. Terrain, Road Surface, Foliage & World Cohesion
- **Road-to-shoulder seams & palette jarring**:
  - In **Red Earth Rally** Circuit Clear (`step_22_shot_1.png`, `step_28_shot_2.png`), a pale cyan-grey strip runs right along the outer border between the red earth road and grass shoulder, breaking terrain continuity.
  - **High Pass** blends asphalt edges into dirt/gravel shoulders, alpine grass tufts, and procedural/textured rock cliffs seamlessly with no hard border seams (`step_65.png`, `step_84_shot_2.png`). (High Pass's only minor terrain blemish is slight cross-plane grass-card grid repetition when parked off-road in the meadow.)
- **Foliage clipping & Chase camera occlusion (Critical)**:
  - In **Red Earth Rally**, low-hanging tree branches clip straight through trackside signs (`ENTEBB[E] HERITAGE` in Circuit `step_22_shot_1.png`; `ENTEBBE RAINFOREST` in Time trial) and through sidewalks in Kitooro Free Drive (`step_45_shot_3.png`).
  - Worse, in **Time trial (Storm/Rain)** (`step_59.png`), dense low tree canopies on the left shoulder extend directly across the Chase camera frustum, blocking >60% of the player's view while driving.
- **Scale & Road Width**:
  - **High Pass** uses authentic alpine pass proportions—wide enough two-lane tarmac with crisp lane markings, stone retaining walls, and sweeping elevation vistas (`step_84_shot_2.png`) that give drivers clear sightlines into hairpins.
  - **Red Earth Rally** Circuit roads feel enclosed in a narrow corridor of uniform green foliage and repetitive wooden/metal guardrail segments with pre-baked twin tire ruts stretching endlessly down the centerline (`step_28_shot_2.png`).
- **Kitooro Free Drive**:
  - Kitooro streets (`step_45_shot_3.png`) have charming local flavor (warm shop lighting, `MOBILE MONEY`, `ROLEX / CHAPATI` signage, market stalls, cracked asphalt), though buildings read as blocky extruded boxes with flat dark windows and unblended curb-to-grass transitions.

---

### 3. Car Model, Materials, Wheels & Reflections
- **Geometry & Proportions**:
  - **High Pass** car models (Porsche 930, Lancia Delta, etc.) have authentic silhouettes, recessed wheel arches, crisp mudflaps, readable badging, and an animated driver visible through transparent glass (`step_96_shot_1.png`).
  - **Red Earth Rally** cars look noticeably more blocky/low-poly: VW Polo 1.6 has protruding bug-eyed headlight rings and a visible front-bumper mesh seam near the `EBB 106` plate (`step_12.png`); Cobalt RS has faceted polygonal headlights (`step_2.png`); and taillights on the Polo/Ivory 16V read as flat emissive stickers (`step_22_shot_1.png`, `step_45_shot_3.png`).
- **Paint, Glass & Garage Reflections**:
  - **High Pass** Garage features a wet/glossy concrete floor with real-time planar/SSR-style reflections of the car and Swiss alpine backdrop (`step_96_shot_1.png`), plus subtle surface speckles/imperfections on the hood in Hood view (`step_105_shot_1.png`).
  - **Red Earth Rally** Garage paints have strong overhead strip-light speculars on a flat matte/satin concrete pad with no floor reflection (`step_2.png`, `step_12.png`). During driving, the Polo roof shows a glossy sky reflection (`step_22_shot_1.png`), while wheel wells look pitch-black/flat and tires lack crisp rim/brake-caliper depth.
- **Cockpit Interior & Mirrors**:
  - **Red Earth Rally** deserves credit for animated gloved hands on the steering wheel, live analog+digital gauges, and RHD gear shifter (`step_30.png`), **but** the three live mirrors float as sharp-edged flat rectangles without 3D bezel housings (and side mirrors sit mid-screen detached from realistic A-pillar mounts).
  - **High Pass** Cockpit (`step_96_shot_2.png`) integrates its interior mirror and side mirror naturally into the cabin frame with realistic windshield framing, working analog tach/speedo needles, digital clock/radio (`98.4`), and real-time sunlight shadows falling across the dashboard.

---

### 4. Camera Dynamics & Sense of Speed (Chase / Cockpit / Hood)
- **Chase Camera Dynamics**:
  - **High Pass** Chase camera (`step_65.png`, `step_84_shot_2.png`) sits lower and slightly tighter behind the car with subtle spring lag, pitch/yaw damping during cornering, and radial motion blur as speed builds—making even 33–57 km/h feel fast and planted.
  - **Red Earth Rally** Chase camera (`step_22_shot_1.png`, `step_28_shot_2.png`, `step_45_shot_3.png`) feels rigidly locked to the car's centerline with minimal lateral swing/look-ahead into corners, a steeper downward pitch angle, and no motion blur or FOV kick, making 46 km/h in Kitooro or 20–32 km/h in Circuit feel sluggish.
- **Hood & Bumper Views**:
  - **High Pass** cycles cleanly across 4 distinct perspectives (Chase -> Cockpit -> Hood -> Bumper), with Hood view (`step_105_shot_1.png`) showing the sculpted Lancia hood vent and reflections, and Bumper view (`step_111_shot_3.png`) giving strong ground-rush speed sense.
  - **Red Earth Rally** Hood view (`step_57.png`) sits low and is currently marred by the pitch-black near-road shader issue in Rain.
- **Camera Key / Controls Friction**:
  - In **High Pass**, the bottom-left `Camera` DOM button works reliably when stationary (it auto-hides while driving), though `C` key presses during Playwright synthetic input did not toggle it when moving. In **Red Earth Rally**, both `C` and the top-right Camera icon button toggle views reliably mid-drive.

---

### 5. Driving Physics, Steering Feel, Braking & Weight Transfer
- **Launch & Acceleration Pacing**:
  - In **Red Earth Rally** Circuit, launching VW Polo 1.6 requires a **2-step ignition sequence** (`I` for accessory/ignition -> `I` again or button to crank engine) while AI rivals immediately launch far ahead once the countdown hits `GO!`. Even with full `ArrowUp` throttle on flat red dirt, Polo 1.6 accelerated sluggishly (reaching only 18–21 km/h after ~6s in `D1` in Step 28, and 32 km/h after sustained driving in Step 30), whereas Ivory 16V in Kitooro Free Drive reached 67 km/h in `A2` much more briskly.
  - **High Pass** starts immediately in gear on `Drive` with punchy throttle response (reaching 33–57 km/h within seconds up/down Furka Pass).
- **Body Roll, Suspension & Slide Feedback**:
  - **High Pass** visibly conveys suspension compression, body roll, front wheel steering angles, black tire skidmarks on asphalt, and billowing dust particles when clipping gravel/grass shoulders (`step_84_shot_2.png`). Braking (`ArrowDown`) smoothly slows to a stop and shifts to Reverse (`R`).
  - **Red Earth Rally** has working wet/mud buildup on rear bumpers (`step_59.png`) and loose-shoulder speed loss (`Loose shoulder` toast), plus a `Recover +5 s` reset, **but** car chassis body roll/pitch under braking and steering feels stiff compared to High Pass, and grazing the outer barrier easily scrubs speed down to 7–12 km/h.

---

### 6. UI / HUD & Presentation Polish
- **HUD Minimalism & Desktop Layout (Critical gap)**:
  - **High Pass** uses an ultra-clean Swiss road-sign aesthetic in menus (`step_96_shot_1.png`) and an almost invisible driving HUD: just a crisp circular topo minimap + large white `speed · gear` readout in the bottom-right, and 4 plain text actions (`Menu Camera Radio: Funk Mute`) in the bottom-left that **fade out automatically as soon as you drive** (`step_84_shot_2.png`, `step_111_shot_3.png`).
  - **Red Earth Rally** renders **large mobile touch controls** (`<-`, `->`, `Slide`, `Brake`, `Gas`, `- D1 +`) permanently on a `1280x720` desktop viewport (`step_22_shot_1.png`, `step_30.png`, `step_45_shot_3.png`). In Cockpit view (`step_30.png`), the `<-` / `->` buttons overlap the car's interior shifter/infotainment cluster, and the bottom-center `KM/H` box + top-right icon toolbar clutter the frame.
- **Garage UI Bugs**:
  - In **Red Earth Rally** Customize panel (`outputs/step_4.json` / `step_4_shot_1.png`), active selected buttons for Finish (`Glossy`) and Rim color (`Gold`) had invisible/white-on-light button labels when selected. Expanding `Controls & shortcuts` (`step_12.png`) pushes the legend below the `1280x720` fold.
  - Also noticed minor inconsistencies: selecting `Sunset` + `Cobalt RS` before Free Drive still spawned `Ivory 16V` in `17:32 · Clear` (`step_45_shot_3.png`), and the `OpenStreetMap` attribution text sits directly under the circular minimap in Kitooro Free Drive.

---

### Captured Screenshots Inventory (`(local browser capture; curated frames copied to ../references/))
- **Red Earth Rally — Garage**:
  - `step_2.png` (Garage, Cobalt RS, Clear)
  - `step_4_shot_1.png` (Garage Customize panel)
  - `step_10.png` (Garage, VW Polo 1.6, Storm — rain inside pavilion)
  - `step_12.png` (Garage, VW Polo 1.6, Sunset + bumper seam & Controls toggle)
- **Red Earth Rally — Driving (Circuit, Time trial, Free Drive)**:
  - `step_18_shot_1.png` / `step_18_shot_2.png` (Circuit grid Cockpit & Hood)
  - `step_22_shot_1.png` / `step_28_shot_2.png` (Circuit Chase driving in Clear — shows border seam & shadow-frustum cutoff)
  - `step_30.png` (Circuit Cockpit driving at 32 km/h)
  - `step_45_shot_1.png` / `step_45_shot_2.png` / `step_45_shot_3.png` (Kitooro Free Drive Cockpit & Chase at 46 km/h)
  - `step_57.png` (Time trial Storm/Rain Hood view at 56 km/h — pitch-black near road bug)
  - `step_59.png` (Time trial Storm/Rain Chase view — tree-branch occlusion blocking >60% of camera)
- **High Pass — Garage & Furka Pass Driving**:
  - `step_63.png` (Loading screen over Hotel Belvedere hairpin)
  - `step_96_shot_1.png` (Garage, Lancia Delta, Evening mode with floor reflection)
  - `step_65.png` / `step_68_shot_1.png` / `step_68_shot_2.png` (Noon Chase camera start & cornering)
  - `step_84_shot_2.png` / `step_91_shot_1.png` / `step_91_shot_2.png` (Noon Chase camera high-speed cornering, motion blur, shadows & mountain vista)
  - `step_96_shot_2.png` / `step_96_shot_3.png` (Evening Cockpit view stationary & driving)
  - `step_105_shot_1.png` (Evening Hood view)
  - `step_111_shot_1.png` / `step_111_shot_2.png` / `step_111_shot_3.png` / `step_111.png` (Evening Bumper view driving)
