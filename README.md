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
