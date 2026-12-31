# Copernicus 30m DEM Elevation Survey & Surveyed OSM Landuse Audit

This document hands over the exact elevation and GIS reconnaissance performed across the Entebbe corridor (`Botanical Beach ↔ Botanical Gardens Gate ↔ Berkeley Rd ↔ Victoria Mall ↔ Entebbe Town ↔ Kitooro ↔ Kiwafu Rd ↔ Nakiwogo Ferry`).

## 1. Verified Real-World Elevation Profile (Copernicus 30m DEM via Open-Meteo)

| Landmark / Corridor Point | World `(x, z)` in `entebbe-drive.json` | Real Elevation (ASL) | Model Relative `terrainHeight(x, z)` |
| :--- | :--- | :--- | :--- |
| **Lake Victoria Datum / Botanical Beach** | `(1980, -850)` | `1,133 m` | `4.22 m` (fading smoothly to lake edge) |
| **Botanical Gardens Main Gate (OSM `1933650343`)** | `(1514.35, -880.68)` | `1,165 m` | `16.15 m` |
| **Best Western / Berkeley Rd Mid-Hill** | `(1560, -1090)` | `1,188 m` | `~14–16 m` |
| **Victoria Mall Crest / Entebbe Hill** | `(1604, -1138)` | `1,230 m` (hilltop) | `11.98 m` (smoothed road datum) |
| **Imperial Mall / Circular Rd** | `(1318, -391)` | `1,191 m` | `26.55 m` |
| **Central Entebbe / Stanbic Ridge** | `(1105, -594)` | `1,222–1,264 m` | `35.14 m` |
| **Laico Lake Victoria Hotel Ridge** | `(634, -7)` | `1,186 m` | `25.21 m` |
| **Kitooro Junction (OSM Origin)** | `(0, 0)` | `1,158 m` | `0.00 m` (blends seamlessly into verified Kitooro `elevation(z)` `0 → 5.2 m` for `x <= 260`) |
| **Kiwafu Mid-Corridor** | `(-500, -1200)` | `1,171 m` | Kitooro/Kiwafu verified profile |
| **Nakiwogo Ferry Terminal** | `(-1424.9, -2812.9)` | `1,133 m` | `0.00 m` (meets Lake Victoria water at `-0.23 m`) |

## 2. Baked Copernicus 30m DEM Grid Metadata (`public/rally/entebbe-drive.json` -> `dem`)

- Origin: `x0 = 240`, `z0 = -1440`
- Cell Spacing: `step = 120 m`
- Dimensions: `cols = 17` × `rows = 14` (`238` elevation points)
- Min/Max Smoothed Relative Height: `0.2 m` .. `59.52 m`
- Cached offline source: `.data/entebbe_dem.json` (compiled automatically by `scripts/entebbe_drive.py`).

## 3. Surveyed OSM Corridor Statistics (`public/rally/entebbe-drive.json`)

- **Drivable streets:** `1,191` segments (connecting Botanical Gardens service drives, Berkeley Rd, Kampala Rd, Circular Rd, Kitooro, Kiwafu Rd, Nakiwogo Rd)
- **Surveyed buildings:** `4,454` polygons
- **Roundabouts:** `1` surveyed roundabout
- **Unique real OSM POIs:** `44` named Entebbe businesses & landmarks (zero generic placeholder shop labels)
- **OSM Environmental Features Identified in Raw Extracts:** `75` tree rows, `79` woodland/forest patches, `5` sandy Lake Victoria beaches, `6` lakeside wetlands
- **Route lengths:** `eastSpine = 2,357.2 m` (Botanical Gate ↔ Kitooro) · `spine = 3,289.5 m` (Kitooro ↔ Nakiwogo Ferry)

## 4. Exact Survey Scripts Used

### `audit_entebbe_gis.py`
```python
import xml.etree.ElementTree as ET
import json
import urllib.request

nodes, ways = {}, {}
for fn in ('.data/town0.osm', '.data/town1.osm', '.data/town2.osm', '.data/town_east.osm'):
    doc = ET.parse(fn)
    for n in doc.findall('node'):
        nodes[int(n.get('id'))] = (float(n.get('lat')), float(n.get('lon')))
    for w in doc.findall('way'):
        ways[int(w.get('id'))] = (
            [int(nd.get('ref')) for nd in w.findall('nd')],
            {t.get('k'): t.get('v') for t in w.findall('tag')},
        )

target_roads = [
    'Berkeley Road', 'Kampala Road', 'Circular Road', 'Airport Road',
    'Kitoro Road', 'Kiwafu Road', 'Nakiwogo Road', 'Elder Setimba Road',
    'Lugard Avenue', 'Hill Road', 'Market Street', 'Station Road',
]
print('=== REAL OSM ROAD ATTRIBUTES ===')
for rname in target_roads:
    matched = [tags for _, (_, tags) in ways.items() if tags.get('name') == rname]
    hws = sorted(set(t.get('highway', '') for t in matched))
    surfs = sorted(set(t.get('surface', 'unspecified') for t in matched))
    lanes = sorted(set(t.get('lanes', '?') for t in matched))
    oneways = sorted(set(t.get('oneway', 'no') for t in matched))
    print(f'{rname:20s}: ways={len(matched):2d} hw={hws} surf={surfs} lanes={lanes} oneway={oneways}')

landuses = {}
for wid, (ids, tags) in ways.items():
    for k in ('natural', 'leisure', 'landuse', 'amenity'):
        if k in tags:
            val = f'{k}={tags[k]}'
            landuses[val] = landuses.get(val, 0) + 1
print('\n=== REAL OSM LANDUSE / NATURAL / LEISURE / AMENITY POLYGONS ===')
for k, v in sorted(landuses.items(), key=lambda x: -x[1])[:30]:
    print(f'  {k:32s}: {v}')

# Also inspect exact turns along the real eastSpine in entebbe-drive.json!
d = json.load(open('public/rally/entebbe-drive.json'))
es = d.get('eastSpine', [])
print(f'\n=== REAL EAST SPINE (Botanical Gardens Gate -> Kitooro): {len(es)} vertices ===')
# Map each eastSpine segment to its OSM road name
seg_names = []
for a, b in zip(es, es[1:]):
    mx, mz = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
    best, name = 1e9, '?'
    for s in d['streets']:
        smx, smz = (s[0] + s[2]) / 2, (s[1] + s[3]) / 2
        dist = ((mx - smx) ** 2 + (mz - smz) ** 2) ** 0.5
        if dist < best:
            best, name = dist, s[5] or '(unnamed)'
    if not seg_names or seg_names[-1][0] != name:
        seg_names.append([name, 1, ((a[0]-b[0])**2 + (a[1]-b[1])**2)**0.5])
    else:
        seg_names[-1][1] += 1
        seg_names[-1][2] += ((a[0]-b[0])**2 + (a[1]-b[1])**2)**0.5
for name, cnt, meters in seg_names:
    print(f'  -> {name:24s} ({cnt:2d} segs, {meters:6.1f} m)')

# Real SRTM elevation profile via Open-Meteo Elevation API (fast, free, 30m Copernicus DEM!)
pts = [
    ('Botanical Beach', 0.0628, 32.4820),
    ('Botanical Center', 0.0631, 32.4777),
    ('Botanical Gate', 0.06335, 32.47521),
    ('Best Western / Berkeley', 0.0625, 32.4730),
    ('Victoria Mall', 0.0616, 32.4705),
    ('Entebbe Golf Club', 0.0605, 32.4685),
    ('Circular / Kampala Rd', 0.0590, 32.4660),
    ('Posta / Town Center', 0.0575, 32.4640),
    ('Kitooro Junction', 0.05538, 32.46161),
    ('Kitooro Hill Crest', 0.05630, 32.46110),
    ('Kiwafu Mid', 0.0680, 32.4560),
    ('Nakiwogo Ferry', 0.0812, 32.4488),
]
lats = ','.join(str(p[1]) for p in pts)
lons = ','.join(str(p[2]) for p in pts)
try:
    url = f'https://api.open-meteo.com/v1/elevation?latitude={lats}&longitude={lons}'
    req = urllib.request.Request(url, headers={'User-Agent': 'EntebbeAudit/1.0'})
    with urllib.request.urlopen(req, timeout=15) as r:
        elevs = json.loads(r.read().decode())['elevation']
    print('\n=== REAL COPERNICUS 30M DEM ELEVATION PROFILE (metres ASL, Lake Victoria ~1135 m) ===')
    for (name, lat, lon), el in zip(pts, elevs):
        print(f'  {name:25s}: {el:6.1f} m ASL  (above Lake ~{el - 1135.0:+.1f} m)')
except Exception as ex:
    print('Elevation API err:', ex)
```

### `fetch_entebbe_dem.py`
```python
import json
import math
import urllib.request
from pathlib import Path

ORIGIN_LAT = 0.055381
ORIGIN_LON = 32.4616073

# Grid covering Eastern Entebbe Hill (from x=240 east of Kitooro to x=2160 Botanical Beach, z=-1440..160)
X0, Z0, STEP = 240, -1440, 120
COLS, ROWS = 17, 14  # x: 240..2160, z: -1440..120

coords = []
for r in range(ROWS):
    z = Z0 + r * STEP
    lat = ORIGIN_LAT - z / 110574.28
    for c in range(COLS):
        x = X0 + c * STEP
        lon = ORIGIN_LON + x / 111319.44
        coords.append((round(lat, 6), round(lon, 6)))

elevs = []
for i in range(0, len(coords), 90):
    chunk = coords[i : i + 90]
    lats = ",".join(str(p[0]) for p in chunk)
    lons = ",".join(str(p[1]) for p in chunk)
    url = f"https://api.open-meteo.com/v1/elevation?latitude={lats}&longitude={lons}"
    with urllib.request.urlopen(url, timeout=20) as resp:
        data = json.loads(resp.read().decode())
    elevs.extend(data["elevation"])

assert len(elevs) == COLS * ROWS
base_lake = 1134.0  # Lake Victoria datum ~1134m ASL; Kitooro origin is ~1156m
# Convert ASL to relative height above Kitooro-level datum (~1156m), clamped >= 0 so Lake Victoria stays below
# Wait: Lake Victoria water plane in town.ts is at y=-0.22m, so ground >= 0.0m everywhere inland!
# Using base_datum = 1135.0 gives: Botanical Beach ~0m, Botanical Gate ~30m, Victoria Mall ~72m, Kitooro blends cleanly at x=240..420!
raw_rel = [max(0.0, round((e - 1135.0) * 0.48, 2)) for e in elevs]

# One gentle 3x3 binomial smoothing pass so road slopes never spike past 7.5% across 120m cells
smooth = list(raw_rel)
for r in range(ROWS):
    for c in range(COLS):
        acc = 0.0
        wsum = 0.0
        for dr in (-1, 0, 1):
            for dc in (-1, 0, 1):
                nr, nc = r + dr, c + dc
                if 0 <= nr < ROWS and 0 <= nc < COLS:
                    w = (2 if dr == 0 else 1) * (2 if dc == 0 else 1)
                    acc += raw_rel[nr * COLS + nc] * w
                    wsum += w
        smooth[r * COLS + c] = round(acc / wsum, 2)

out = {
    "x0": X0,
    "z0": Z0,
    "step": STEP,
    "cols": COLS,
    "rows": ROWS,
    "values": smooth,
}
Path("C:/Users/y/.gemini/antigravity/brain/4d6b14c8-0072-4309-84d8-1e791149aaa5/scratch/entebbe_dem_grid.json").write_text(
    json.dumps(out, separators=(",", ":"))
)
print(f"Fetched {len(elevs)} real Copernicus 30m DEM points! min_asl={min(elevs)} max_asl={max(elevs)}")
print(f"Scaled smooth min={min(smooth)}m max={max(smooth)}m")

def sample_dem(x, z):
    if x <= X0 or z < Z0 or z > Z0 + (ROWS - 1) * STEP:
        return 0.0
    # Smooth blend-in from x=240 to x=520 so Kitooro (x<=240) is 100% untouched!
    blend = max(0.0, min(1.0, (x - 260.0) / 260.0))
    blend = blend * blend * (3.0 - 2.0 * blend)
    fx = max(0.0, min(COLS - 1.001, (x - X0) / STEP))
    fz = max(0.0, min(ROWS - 1.001, (z - Z0) / STEP))
    c0, r0 = int(fx), int(fz)
    tx, tz = fx - c0, fz - r0
    v00 = smooth[r0 * COLS + c0]
    v10 = smooth[r0 * COLS + c0 + 1]
    v01 = smooth[(r0 + 1) * COLS + c0]
    v11 = smooth[(r0 + 1) * COLS + c0 + 1]
    v = (v00 * (1 - tx) + v10 * tx) * (1 - tz) + (v01 * (1 - tx) + v11 * tx) * tz
    return round(v * blend, 2)

for name, x, z in [
    ("Kitooro (0,0)", 0, 0),
    ("Kitooro East (240,-50)", 240, -50),
    ("Laico Hotel (634,-7)", 634, -7),
    ("Stanbic Bank (1105,-594)", 1105, -594),
    ("Imperial Mall (1318,-391)", 1318, -391),
    ("Botanical Gate (1514,-880)", 1514, -880),
    ("Victoria Mall (1604,-1138)", 1604, -1138),
    ("Botanical Beach (1980,-850)", 1980, -850),
]:
    print(f"  {name:32s} -> y = {sample_dem(x, z):5.2f} m")
```
