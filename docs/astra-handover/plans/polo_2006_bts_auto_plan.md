# 2006 VW Polo 9N3 1.6 BTS Automatic — Complete Visual & Drivetrain Upgrade Plan

This plan resolves every discrepancy found in the audit, transforming the in-game Polo from a softened 5-speed manual proxy into a showroom-accurate **2006 Volkswagen Polo Mk4 Facelift (Typ 9N3) 1.6 16V (`BTS`, 105 PS) 6-Speed Tiptronic Automatic (`09G`)**.

---

## Phase 1: Portable Pure-Python `.glb` Builder (`scripts/rally_mesh.py`)

Because Blender (`bpy`) is not installed on this Windows host, `scripts/polo.py` currently cannot be re-run locally to update `public/rally/polo-9n3.glb`.
- **Update** [scripts/rally_mesh.py](../../../scripts/rally_mesh.py): keep the existing `bpy` path intact when run inside Blender, and add a zero-dependency **pure-Python glTF 2.0 binary (`.glb`) exporter** with area-weighted smooth vertex normals and PBR material definitions whenever `bpy` is absent.
- Preserves the exact node names (`Body_<Finish>`, `Wheel_<Finish>`) and material names consumed by [vehicleBody.ts](../../../src/app/rally/vehicleBody.ts) and [tests/rally.test.ts](../../../tests/rally.test.ts).

---

## Phase 2: 2006 Polo 9N3 Exterior Facelift Remodel

### 2.1 Front End — Signature 9N3 V-Mask Grille & Teardrop Headlamps
- **Modify** [scripts/polo.py](../../../scripts/polo.py):
  - **V-Shape Hood & Trapezoidal Grille:** Add the raised 9N3 V-creases sweeping from the A-pillars down around a sharper trapezoidal upper radiator grille with chrome/anthracite trim ribs and a 3-section lower bumper intake.
  - **9N3 Teardrop-Dip Headlamps:** Replace the generic oval headlamp lenses with the angular 2005–2009 9N3 clear polycarbonate housing featuring the **circular lower-inner teardrop dip** around the twin halogen reflectors and inner turn-signal reflector.

### 2.2 Wing-Mirror Blinkers & Crisp Exterior Trim
- **Modify** [scripts/polo.py](../../../scripts/polo.py):
  - **Remove** the pre-facelift (2002 9N) front-fender amber side repeaters (`z = -0.914`).
  - **Reshape** the wing mirrors into crisp 9N3 housings with integrated flush **`SignalL` / `SignalR` turn-signal strips** along the outer mirror caps.
  - Tighten super-ellipsoid exponents on door handles, rub strips, and bumper valances for sharper stamped-steel edges.

### 2.3 Authentic 9N3 Single-Circle Tail Lamps
- **Modify** [scripts/polo.py](../../../scripts/polo.py):
  - Replace the aftermarket-style twin equal circles with the **OEM 2006 9N3 tail-lamp layout**: a vertical red housing dominated by **one large circular outer tail/brake ring** framing a concentric round inner amber/clear lens, with a slim lower reflector strip beneath.

### 2.4 Transparent Chrome Tailgate Badging (Fix Paint-Patch Bug)
- **Modify** [src/app/rally/polo.ts](../../../src/app/rally/polo.ts) & [src/app/rally/cars.ts](../../../src/app/rally/cars.ts):
  - Fix the `#10121a` vs `#20242a` rectangular patch bug on `P O L O` and `1.6` by rendering tailgate badges with **transparent canvas backgrounds and metallic chrome glyph shading** (kept unbatched with `polygonOffset` so they sit cleanly on the curved hatch with zero dark box or Z-fighting), while keeping the white front and yellow rear `EBB 106` Ugandan plates crisp.
- Regenerate [public/rally/polo-9n3.glb](../../../public/rally/polo-9n3.glb) via `python scripts/polo.py`.

---

## Phase 3: Authentic 6-Speed `09G` Tiptronic Automatic Drivetrain

Upgrade the drivetrain from the 5-speed `02T` manual proxy to the real **2006 1.6 `BTS` (105 PS / 153 Nm) + Aisin `09G` 6-Speed Tiptronic Automatic**:

- **Modify** [src/app/rally/poloDrive.ts](../../../src/app/rally/poloDrive.ts) & [src/app/rally/race.ts](../../../src/app/rally/race.ts):
  - Update card subtitle to `'2006 · 1.6 BTS · 6AT Tiptronic'`.
  - Replace the 5-speed `02T` ratios with the **6-speed `09G` automatic gearset** (`1st` through `6th` + `Reverse`), calibrated to preserve real-world 0–100 km/h (`~10.9–11.2 s` / game benchmark) and braking performance.
  - **Fluid Torque Converter Simulation:** Smooth stall-free idle (`~820 rpm`), torque-converter launch multiplication, and lock-up above launch speed—eliminating engine stalling during driving or braking to a stop.
  - **Clutchless Tiptronic `+ / −` Sequential Mode:** Toggling `A / M` (`M` key or HUD button) slides the selector into Tiptronic gate (`M1`–`M6`); `Q` / `E` (or `−` / `+`) shifts sequentially across **6 gears** with **no clutch required**, while enforcing over-rev downshift protection (`RPM too high`) and redline protection.
- **Modify** [src/app/rally/poloElectrics.ts](../../../src/app/rally/poloElectrics.ts) & [src/app/rally/Rally.tsx](../../../src/app/rally/Rally.tsx):
  - Remove the on-screen manual **Clutch** pedal bar (`rr-clutch`) and manual clutch-stall prompts for the Polo; update controls hints to reflect **6-speed Automatic + Tiptronic `+/−`**.

---

## Phase 4: 2006 9N3 Automatic Cockpit & MFD Overhaul

- **Modify** [src/app/rally/poloCabin.ts](../../../src/app/rally/poloCabin.ts):
  1. **Sculpted Center Console Tunnel:** Connect the lower center stack to the floor between the seats (storage cubby, cupholder recess, and shift surround) so the selector never floats in mid-air.
  2. **`P – R – N – D – S` + `+/−` Tiptronic Shifter Assembly:** Replace the round 5-speed H-pattern knob and pleated rubber boot with a **brushed-silver Tiptronic bezel** (`P R N D S` illuminated red track on the left, `+ / −` sequential slot on the right) and an **ergonomic VW T-bar leather/chrome automatic handle** with side thumb button. Animate linear fore-aft travel + right-hand Tiptronic offset and sequential `+ / −` nudges (preserving the `gear-lever` node & driver hand grip contract).
  3. **RHD VW Details:** Add the signature **round VW rotary headlight dial** on the right-hand outboard dash and proper angled indicator/wiper column stalks.
  4. **Day/Night Cabin Lighting Fix:** Scale interior plastic ambient fill by `weather.sky.daylight` instead of a fixed `0.24` self-emissive glow, keeping the dashboard dark anthracite at dusk/night so the indigo-blue gauges, blue `FM 98.6` LCD, and red VW switchgear stand out realistically.
- **Modify** [src/app/rally/poloInstruments.ts](../../../src/app/rally/poloInstruments.ts):
  - Update `gate()` / `selector()` for linear automatic + Tiptronic `+/−` travel.
  - Render the authentic **VW red MFD selector strip** (`P R N D S` with active gear readout `D1`–`D6` in Auto, switching to `1 2 3 4 5 6` with an inverted red highlight box in Tiptronic mode).

---

## Phase 5: Verification, Debug Check & Mandatory GitHub Push

1. **Update & Expand Unit Tests:**
   - Update [tests/poloDrive.test.ts](../../../tests/poloDrive.test.ts), [tests/poloElectrics.test.ts](../../../tests/poloElectrics.test.ts), and [tests/rally.test.ts](../../../tests/rally.test.ts) to verify:
     - 6 forward ratios (`1`–`6`), clutchless Tiptronic `+ / −` shifts, over-rev protection, reverse lockout while rolling, and stall-free torque-converter stops.
     - Regenerated `public/rally/polo-9n3.glb` mesh integrity, wheelbase, transparent glass, independent dent buffers, headlamps, stop lamps, and wing-mirror turn signals.
   - Confirm [tests/rallyCockpit.test.ts](../../../tests/rallyCockpit.test.ts) passes 100% with the new Tiptronic selector lever.
2. **Full Validation Suite:**
   - `python scripts/polo.py`
   - `npm run typecheck` (`tsc --noEmit`) — 0 errors
   - `npm run lint` (`eslint .`) — 0 errors
   - `npm run test` (`vitest run`) — all 33 test files pass
   - `npm run build` (`next build`) — clean production build
3. **Mandatory GitHub Commit & Push:**
   - Commit all updated code and `public/rally/polo-9n3.glb` to `main` and push to `origin/main` (triggering automatic Vercel deployment).
