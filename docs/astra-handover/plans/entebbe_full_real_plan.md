# Entebbe Botanical Gardens ↔ Entebbe Town — True 1:1 Real-World Free Drive Plan

Rebuild **Free Drive** from the ground up using **100% surveyed OpenStreetMap geometry** (`.data/town0..2.osm` + `.data/town_east.osm`) so driving out of **Entebbe National Botanical Gardens** takes you along the **actual 1:1 real-world stretch, actual curves, actual intersections, actual roundabouts, and actual buildings & businesses of Entebbe, Uganda**—all the way from the Botanical Gardens through **Berkeley Road**, **Victoria Mall**, **Entebbe Town / Circular Road / Kampala Road**, **Kitooro Market**, and **Kiwafu Road** to **Nakiwogo Ferry**.

> [!IMPORTANT]
> **What Changes From the Current Shortcut Build:**
> - **True 1:1 GPS Coordinates (Zero Fake Teleporting):** Entebbe National Botanical Gardens (`0.0630694° N, 32.4777172° E`) moves to its **exact surveyed position (`+1,793 m E, -850 m N` from Kitooro)** instead of the fake `x = 341` shortcut, joined by the **actual 29 named Entebbe roads** (`Berkeley Road`, `Berkeley Lane`, `Kampala Road`, `Airport Road`, `Circular Road`, `Lugard Avenue`, `Apollo Square`, `Hill Road`, `Gowers Road`, `Church Road`, `Station Road`, `Market Street`, `Elder Setimba Road`, `Golf Lane`, `UWEC Lane`, etc.) and **2 real roundabouts**.
> - **Unique Real Geotagged Businesses (Zero Repeated Names):** Replace round-robin shop signs (`signs[k % signs.length]`) with **real OSM-extracted businesses placed once at their exact surveyed GPS building/node** (`Victoria Mall`, `Carrefour`, `Café Javas`, `KFC`, `Java House`, `BBROOD`, `Goodlife Pharmacy`, `Best Western Premier Garden Hotel Entebbe`, `Entebbe Craft Village`, `Gorilla Conservation Coffee - CTPH`, `Imperial Mall`, `Diamond Trust Bank`, `DFCU Bank - Entebbe Branch`, `Bank of Africa`, `Finance Trust Bank`, `AAR Victoria Medical Centre`, `Gapco`, `Gately Inn`, `K Hotel`, `Kitooro Market`, `JK Supermarket`, `Bata`, `Airgate Supermarket`, `Eden Pharmacy`, `Homely Restaurant`, etc.).
> - **Lush Red-Earth Botanical Gardens + Lake Victoria:** Render all 41 Botanical Gardens roads in textured **red-earth laterite** enclosed by **dense equatorial rainforest canopy** (buttressed figs, oil palms, banana groves, lakeside reeds) along the real park boundary.

```mermaid
flowchart LR
  OSM["1. Merge Surveyed OSM Data\n(.data/town0..2 + town_east.osm)\nTrue 1:1 GPS Metre Scale"] --> Roads["2. Real Road Network & Elevation\n29 Named Roads · 2 Roundabouts\nBotanical Gardens Laterite Trails"]
  Roads --> POIs["3. Real Surveyed Buildings & POIs\nUnique Geotagged Businesses\nMall, Hotels, Banks, Fuel Canopies"]
  POIs --> Flora["4. Dense Botanical Gardens Flora\n& Authentic Entebbe Street Details\nSpeed Humps, Zebra Crossings, Signs"]
  Flora --> QA["5. Full Debug & Test Suite\n(Typecheck, Lint, Vitest, Build)"]
  QA --> Sync["6. Mandatory GitHub Push\n(origin/main) & Live Vercel Verify"]
```

---

## Phase 1: True 1:1 Surveyed OpenStreetMap Corridor Pipeline
1. **Extend Offline OSM Compiler ([entebbe_drive.py](../../../scripts/entebbe_drive.py)):**
   - Merge `.data/town0.osm`, `.data/town1.osm`, `.data/town2.osm`, and the newly downloaded `.data/town_east.osm` (`bbox=32.464,0.054,32.484,0.068`, `5.77 MB` of surveyed Entebbe data) onto the single shared Kitooro origin (`0.055381° N, 32.4616073° E`) using exact spherical metre projection (`111319.44 m/deg lon`, `110574.28 m/deg lat`).
   - Keep the existing `spine` (`Kiwafu Road → Nakiwogo Road`, `3289.53 m`, `id: 48598670 & 181609144`) untouched for full backward compatibility with all existing tests, while adding the **true connected eastern road graph** (`Berkeley Road`, `Kampala Road`, `Airport Road`, `Circular Road`, `Lugard Avenue`, `Market Street`, `Elder Setimba Road`, `Golf Lane`, `Hill Road`, `Station Road`, and both **real OSM roundabouts**) reaching directly into the **Entebbe Botanical Gardens Main Gate** (`~x = +1,514 m, z = -880 m` in Kitooro coordinates).
   - Retain real OSM road metadata per segment: `name`, `width`, `paved`, `roundabout`, `oneway`, `lanes`, and `surface` (`asphalt` vs `unpaved` laterite).
2. **Extract Real Surveyed Buildings & Named POIs from OSM:**
   - Export real building polygons along the full corridor with `levels`, `name`, and `category` (`mall`, `hotel`, `fuel`, `bank`, `market`, `civic`, `commercial`, `residential`) so `Victoria Mall`, `Best Western Premier Garden Hotel`, `Imperial Mall`, `Gapco`, `Entebbe Police Station`, and `Kitooro Market` render from their **exact real-world footprints**—removing all 5 hardcoded `berkeleyBuildings` rectangles from [city.ts](../../../src/app/rally/city.ts).
   - Export deduplicated real OSM named POIs (`pois` array in `public/rally/entebbe-drive.json`), snapped to the nearest road-facing building frontage with exact road-facing `yaw`, so every real business sign faces the street cleanly and **never overlaps the carriageway**.

---

## Phase 2: Unique Real Entebbe Businesses & Architectural Landmarks
1. **Eliminate Repeated Procedural Shop Signs ([streetArt.ts](../../../src/app/rally/streetArt.ts) & [streetscape.ts](../../../src/app/rally/streetscape.ts)):**
   - Stop stamping round-robin business names onto unlabelled residential/side-street boxes; procedural roadside shopfronts without a matched real OSM POI get clean, authentic Ugandan architectural facades (painted veranda shutters, corrugated awnings, sunlit plaster) with **no invented or repeated text**.
   - Render a **dynamic high-resolution sign atlas** from the exact OSM `pois` list so every real Entebbe business appears **once at its true GPS coordinates** with category-appropriate styling (green/gold for *Entebbe Botanical Gardens*, modern navy/gold for *Victoria Mall* & *Carrefour*, warm espresso/gold for *Café Javas* & *Java House*, corporate colors for *DFCU*, *DTB*, *Bank of Africa*, *Finance Trust*, medical teal for *Goodlife Pharmacy* & *AAR*, red/yellow for *KFC* & *Gapco*).
2. **Distinct 3D Architectural Archetypes ([town.ts](../../../src/app/rally/town.ts) & [streetArt.ts](../../../src/app/rally/streetArt.ts)):**
   - **Victoria Mall & Imperial Mall:** Glazed curtain-wall storefront bays, modern fascia parapet, and illuminated entrance canopy.
   - **Fuel Stations (`Gapco` / Entebbe stations):** Overhead steel forecourt canopy on twin columns, illuminated price totem, and pump islands set cleanly off the road.
   - **Hotels (`Best Western Premier Garden Hotel`, `Gately Inn`, `K Hotel`):** Multi-storey balconies, warm plaster & timber portico entrance.
   - **Entebbe Botanical Gardens Main Gate:** Placed at the **exact surveyed OSM entrance** on `Berkeley Road`—twin laterite-stone pillars, wide drive-through archway (`ENTEBBE BOTANICAL GARDENS`), and ranger ticket kiosk.

---

## Phase 3: Lush Red-Earth Botanical Gardens & Authentic Entebbe Street Realism
1. **True Botanical Gardens Rainforest & Red-Earth Roads ([city.ts](../../../src/app/rally/city.ts) & [town.ts](../../../src/app/rally/town.ts)):**
   - Position the 41 mapped Botanical Gardens service roads from [gardens-gis.json](../../../src/data/gardens-gis.json) at their **exact true GPS offset** (`originLon: 32.4777172`, `originLat: 0.0630694` → `offsetX = +1793.34 m`, `offsetZ = -850.14 m`) so they connect naturally to the real OSM `Berkeley Road` entrance without distortion.
   - Render all Botanical Gardens roads with the **rich red-earth laterite material** (`laterite.webp` + `gravel.webp` bump) instead of pale grey dirt.
   - Populate the entire Botanical Gardens park interior with **dense layered equatorial rainforest** (multi-tier buttressed fig canopies, tall oil palms, banana groves, ground ferns, and zone boards) and frame the real **Lake Victoria** shoreline along the south and east edges of the gardens.
2. **Real Entebbe Road Details & Elevation ([town.ts](../../../src/app/rally/town.ts) & [relief.ts](../../../src/app/rally/relief.ts)):**
   - Add **tarmac center dashed lines** across all primary/secondary/tertiary Entebbe tarmac roads (`Berkeley Road`, `Kampala Road`, `Airport Road`, `Circular Road`, `Kiwafu Road`).
   - Add **Ugandan yellow-and-black painted speed humps**, **zebra crossings** near `Victoria Mall`, `Kitooro Market`, and major junctions, and **landscaped circular islands** inside both real OSM roundabouts.
   - Extend [DriveMap.tsx](../../../src/app/rally/DriveMap.tsx) with a crisp full-corridor radar view showing the Botanical Gardens trails, Berkeley Road, the 2 roundabouts, Victoria Mall (`VM`), Kitooro Market (`M`), and Nakiwogo Ferry, plus live GPS street & nearby landmark callouts (showing the real road name you are actually driving on, e.g. `Berkeley Road · Victoria Mall`, `Circular Road`, `Kampala Road`, `Kitooro Market`).

---

## Phase 4: Comprehensive Verification, Mandatory GitHub Sync & Live Playtest
> [!NOTE]
> Per your global workspace rules, execution includes a thorough debug & test pass followed immediately by committing and pushing all changes to GitHub (`origin/main`) and verifying the live Vercel production deployment.

1. **Automated & Structural Debug Checks:**
   - Verify graph connectivity in Python (`entebbe_drive.py`) and TypeScript ([entebbeDrive.test.ts](../../../tests/entebbeDrive.test.ts)): confirm a continuous, unobstructed drivable path from **inside Entebbe Botanical Gardens → Berkeley Road Gate → Victoria Mall → Entebbe Town → Kitooro → Kiwafu → Nakiwogo Ferry** with zero floating buildings, zero road-blocking walls, and zero generic business names.
   - Run `npm run typecheck`, `npm run lint`, `npx vitest run`, and `npm run build` until 0 errors remain.
2. **Mandatory GitHub Commit & Push + Vercel Live Verification:**
   - Commit and push all updated OSM-compiled data, scripts, TypeScript files, and tests to `origin/main`.
   - Deploy to Vercel production (`https://entebbe-botanical-3d.vercel.app/rally`) and verify in the live browser: driving inside the lush red-earth Botanical Gardens, exiting through the real Berkeley Road gate, passing Victoria Mall & real Entebbe landmarks, and confirming zero console/WebGL errors.
