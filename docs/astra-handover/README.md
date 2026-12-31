# Astra 6.3 Complete Handover Package (`docs/astra-handover/`)

> **Note & Apology to Astra 6.3:** Apologies for the incomplete initial handover in commit `582f72d`—we initially shared only the high-level summary in `ASTRA_AUDIT_MASTER_PLAN.md` (and initially listed the older `entebbe-botanical-3d.vercel.app` URL instead of `entebbe-3d.vercel.app`), leaving the full YouTube frame-by-frame research reports, X reference teardowns, High Pass gap audit, Copernicus DEM/OSM scripts, historical plans, and reference frames out of git. Everything is now included here in full (`docs/astra-handover/`) so you have complete primary evidence without having to re-do any reconnaissance. Thank you for picking up the audit and continuing the work!

This directory contains **100% of our visual reconnaissance, YouTube video studies, X game reference teardowns, High Pass graphics benchmarks, Copernicus 30m DEM + OSM GIS surveys, reference imagery, and every implementation plan** authored across this project—archived directly inside git so **Astra 6.3** has full, lossless context alongside the root [ASTRA_AUDIT_MASTER_PLAN.md](../../ASTRA_AUDIT_MASTER_PLAN.md).

---

## 1. Raw Research Reports (`research/`)

| File | Scope |
| :--- | :--- |
| [01_youtube_botanical_gardens_research.md](research/01_youtube_botanical_gardens_research.md) | Frame-by-frame analysis of 4 HD/4K YouTube tours of **Entebbe Botanical Gardens & Tarzan's Jungle** (`wMxhxs89tm8`, `xQtU0BjdlHg`, `eQvJ8obqz-0`, `H5xYVJUSnB0`): exact UWA/NARO gate structure & signage, check-in tent, open lawn gazebos, floor-to-canopy vine-shrouded Tarzan trunks, wildlife (Vervet & Colobus monkeys, Marabou stork, Turacos, monitor lizards), and Lake Victoria beach & overlook. |
| [02_youtube_entebbe_streets_research.md](research/02_youtube_entebbe_streets_research.md) | Frame-by-frame analysis of 4 HD/4K YouTube tours of **Victoria Mall, Best Western, Berkeley Rd, Old Entebbe Town, Kitooro Market, Kitooro Taxi Park, Kiwafu Rd & Nakiwogo Ferry** (`ULPBsO2I7l4`, `Y1tlgJMPW_o`, `HJ74krfwoBA`, `5xap7JbXirM`): exact kerbstones, bollards, solar streetlights, 20-ft container shops, arcades, interlocking Taxi Park pavers, white UN Prados, HiAce matatus, Bajaj Boxer boda-bodas, and MV Kalangala ferry landing. |
| [03_x_game_references_research.md](research/03_x_game_references_research.md) | Visual & gameplay teardown of our two X north-star references: **TERANGA RP** (`https://x.com/seydinaof/status/2138238869304709198` — living African urban streets for `/rally` Free Drive) and **`@kolifa06`** (`https://x.com/kolifa06/status/2138198090805026868` — misty rainforest runner/glider, neon chevron log ramps, and glowing woven-vine portal rings for `/run` & `/explore`). |
| [04_high_pass_graphics_and_gap_audit.md](research/04_high_pass_graphics_and_gap_audit.md) | Complete **High Pass** (`https://furka.alexmichael.net/`) visual/material/lighting/UI teardown + live side-by-side playtest gap audit against our Rally mode. |
| [05_copernicus_dem_and_osm_gis_survey.md](research/05_copernicus_dem_and_osm_gis_survey.md) | Real **Copernicus 30m DEM** elevation survey across the Entebbe peninsula + OSM street/building/landuse audit + exact Python survey & DEM-bake scripts (`audit_entebbe_gis.py`, `fetch_entebbe_dem.py`). |

---

## 2. Complete Plan Archive (`plans/`)

1. **[entebbe_unified_realism_plan.md](plans/entebbe_unified_realism_plan.md)** — **Primary Master Plan** unifying Track B (`/run` & `/explore` Tarzan's Jungle realism + `@kolifa06` kinetic flow) and Track A (`/rally` Entebbe Free Drive *TERANGA RP* living streets + YouTube ground truth + Copernicus DEM).
2. [entebbe_full_real_plan.md](plans/entebbe_full_real_plan.md) — True 1:1 GPS OSM corridor connecting Entebbe Botanical Gardens to Berkeley Rd, Victoria Mall, Entebbe Town, Kitooro & Nakiwogo with unique real businesses.
3. [uganda_cars_plan.md](plans/uganda_cars_plan.md) — Replacing fictional rally cars with the 5 real Ugandan vehicles alongside the 2006 VW Polo 9N3 + Blender 5.3.1 rebuild.
4. [polo_2006_bts_auto_plan.md](plans/polo_2006_bts_auto_plan.md) — 2006 VW Polo 9N3 1.6 BTS 6-speed Tiptronic visual & mechanical authenticity plan (`A 906 BBV` white plate).
5. [close_high_pass_gap_plan.md](plans/close_high_pass_gap_plan.md) — Closing remaining visual, reflection, lighting, and chassis-feel gaps vs. High Pass.
6. [weather_overhaul_plan.md](plans/weather_overhaul_plan.md) — Equatorial weather, rain streaks, wet asphalt darkening, wipers, and sky presets overhaul.
7. [high_pass_graphics_plan.md](plans/high_pass_graphics_plan.md) — Foundational High Pass parity architecture (IBL, paint/glass shaders, chase camera).
8. [game_shell_plan.md](plans/game_shell_plan.md) — Unified game shell, navigation hub, and pause/settings architecture.
9. [game_dash_plan.md](plans/game_dash_plan.md) — Organized HUD & mode launcher layout.
10. [implementation_plan.md](plans/implementation_plan.md) — Initial repo audit, branch merge (`codex/canopy-adventure` → `main`), lint/test hygiene, and persistence plan.

---

## 3. Curated Visual Reference Pack (`references/`)

- **YouTube Ground-Truth Video Frames:**
  - `yt_tarzan_jungle_vines.png` — Floor-to-canopy vine-shrouded Tarzan rainforest trunks & hanging lianas (`xQtU0BjdlHg`)
  - `yt_kitooro_old_entebbe_street.png` — Authentic Old Entebbe / Kitooro streetscape (`HJ74krfwoBA`: black-and-yellow kerbstones, striped bollards, solar lamps, arcades, red container shops, boda-bodas)
- **X Reference & Live Verified Capture:**
  - `x_kolifa06_misty_glider_ref.png` — `@kolifa06` misty tropical rainforest runner/glider reference
  - `live_runner_glider_verified.png` — Live verified capture of our implemented `/run` Canopy Leaf-Kite Glider launch + woven-vine ring + compact HUD
- **Real Entebbe & Vehicle Reference Photos:**
  - `entebbe_0.jpg`, `entebbe_street_2.jpg`, `gardens_5.jpg`, `street_1.jpg`, `street_2.jpg`, `street_3.jpg` — Real Entebbe streets & Botanical Gardens photography
  - `polo_9n3_0.jpg` — Real 2006 VW Polo 9N3 reference photo
