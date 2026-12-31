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

GitHub main deploys to [entebbe-3d](https://vercel.com/okechagiubrian-8813/entebbe-3d).
Confirm the Vercel team and project before editing Production variables. The older
entebbe-botanical-3d project serves a different build.

For Vercel, configure LEADERBOARD_STORAGE=supabase, SUPABASE_URL and
SUPABASE_PUBLISHABLE_KEY in Production. The NEXT_PUBLIC_SUPABASE_URL and
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY pair also works. Use one project for both
values. Keep privileged credentials server-side. Check the tables and policies
against [the schema](supabase/schema.sql) before deploying. Do not rerun the
schema blindly on existing tables. Deployment does not provision a database.

After a Git deployment, check /api/leaderboard, /api/rally-leaderboard?course=Circuit,
/api/rally-leaderboard?course=Stage and /api/pins. Validate writes and a fresh
read with disposable storage. A 201 with refreshFailed means the save succeeded
and only the list needs refreshing. Missing hosted storage or rejected database
operations return 503. Pins expire by design.

Trail Runner defaults to .data/leaderboard in development. For self-hosted file
storage, set LEADERBOARD_STORAGE=file and an absolute LEADERBOARD_DATA_DIR on a
persistent shared volume with atomic rename support. File storage is unavailable
on Vercel and Lambda. Rally and pins require Supabase in production. Their memory
stores are limited to unconfigured local development and tests.

Scores still come from the browser. Persistence provides no anti-cheat or
request deduplication.

Storage and API regression tests run with `npm run test`. For the full local UI and
server-restart check, build the app and run `python tests/leaderboard_persistence_browser.py`
with Python Playwright and Chrome installed. It starts its own local servers, uses
disposable storage in the system temporary directory, tests failure/recovery, and removes its test records.
