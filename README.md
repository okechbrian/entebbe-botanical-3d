# Entebbe Botanical Gardens 3D

Interactive 3D spatial tour and Temple Run-style trail navigation experience mapped to the real OpenStreetMap trails, ecological zones, DEM elevation, and Lake Victoria shoreline of **Entebbe National Botanical Gardens, Uganda** (`0.06307°N, 32.47772°E`).

## Features
- **Real OpenStreetMap GIS & DEM Topology**: 45 trail junctions, 61 footpath/murram/steps segments, 161 Lake Victoria coastline vertices, and 5 ecological zones (*Main Gate & Heritage Lawn*, *Tarzan Rainforest*, *Medicinal Garden*, *Palm & Arboretum Avenue*, *Lake Victoria Shoreline*).
- **Dual Modes**:
  - **3D Tour Mode**: Smooth trail exploration with adjustable pace (*Stroll / Walk / Jog*), mouse/touch free-look, clickable botanical & wildlife beacons, and A* turn-by-turn auto-navigation.
  - **Trail Runner Mode**: Temple Run-style 3-lane trail sprinting (`A/D` switch lanes, `W/Space` jump buttress roots, `S` slide under hanging lianas, branch selection at real trail intersections, and botanical seed collection).
- **3rd-Person & 1st-Person POV (`V`)**: Articulated explorer character rig with chase camera or eye-level sightseeing view.
- **Live 2D GIS Mini-Map & Expandable Park Map**: Displays real-time GPS coordinates, heading cone, active A* route, and clickable POIs.
- **Spatial Web Audio Soundscape (`M`)**: Dynamic Lake Victoria shoreline waves, equatorial birdsong, colobus monkey canopy calls, and surface-aware footsteps.

## Commands
```bash
npm install
npm run fetch-gis   # Refresh OpenStreetMap & DEM GIS dataset
npm run test        # Run Vitest GIS & runner physics unit tests
npm run dev         # Start local development server
npm run build       # Production Next.js build
```

## Leaderboard storage

The leaderboard stores submitted runs on disk and starts empty. Development defaults to
`.data/leaderboard` (ignored by Git). Each run is written and synced to a temporary file,
then published by an atomic rename. Independent records avoid lost updates between
concurrent Node processes. Reads return the top ten scores; ties use the earliest
submission timestamp, then the record id. Records are retained rather than pruned.

Production requires both `LEADERBOARD_STORAGE=file` and an absolute
`LEADERBOARD_DATA_DIR` on a persistent server volume. Keep that directory outside
temporary/build/deployment folders, retain it across releases, and back it up. All
processes serving the same leaderboard must share that filesystem with atomic rename
support. A missing/invalid configuration, unreadable/corrupt record, or storage error
returns HTTP 503; there is no in-memory fallback. Invalid submissions return HTTP 400.
The UI lets visitors retry loading or posting after an outage.

This file backend is for local use or a server with durable disk. It is explicitly
disabled in Vercel Functions and AWS Lambda. Vercel's function filesystem is read-only
apart from temporary scratch space ([runtime documentation](https://vercel.com/docs/functions/runtimes)).
A durable external backend must be selected and configured before enabling a production
leaderboard there; none is provisioned by this project. Builds do not need storage credentials.

The file store scans saved records when ranking, so it is intended for modest traffic
and history sizes. Scores are still supplied by the browser: persistence does not
provide authentication, score verification, anti-cheat, or request deduplication.

Storage and API regression tests run with `npm run test`. For the full local UI and
server-restart check, build the app and run `python tests/leaderboard_persistence_browser.py`
with Python Playwright and Chrome installed. It starts its own local servers, uses
disposable storage in the system temporary directory, tests failure/recovery, and removes its test records.
