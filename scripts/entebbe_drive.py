"""Build the true 1:1 GPS Entebbe Free Drive corridor offline from surveyed OSM API 0.6 XML files in .data:
  - town0.osm (Kitooro / Kiwafu south)
  - town1.osm (Kiwafu mid)
  - town2.osm (Nakiwogo Ferry)
  - town_east.osm (Entebbe Town, Kampala Rd, Circular Rd, Victoria Mall, Berkeley Rd, Botanical Gardens)

Origin: Kitooro / Kiwafu junction (0.055381 N, 32.4616073 E).
Only public geometry, road attributes, building footprints, and named public POIs are retained.
Run from the repo root: py -3.13 scripts/entebbe_drive.py
"""
import heapq
import json
import math
import xml.etree.ElementTree as ET
from collections import defaultdict
from pathlib import Path

ORIGIN_LAT = 0.055381
ORIGIN_LON = 32.4616073
GARDEN_GATE_NODE = 1933650343  # Surveyed OSM node where Botanical Gardens entrance meets Berkeley Road

nodes, node_tags, ways = {}, {}, {}
for fname in ('.data/town0.osm', '.data/town1.osm', '.data/town2.osm', '.data/town_east.osm'):
    doc = ET.parse(fname)
    for n in doc.findall('node'):
        nid = int(n.get('id'))
        nodes[nid] = (
            round((float(n.get('lon')) - ORIGIN_LON) * 111319.44, 2),
            round((ORIGIN_LAT - float(n.get('lat'))) * 110574.28, 2),
        )
        tags = {t.get('k'): t.get('v') for t in n.findall('tag')}
        if tags:
            node_tags[nid] = tags
    for w in doc.findall('way'):
        ways[int(w.get('id'))] = (
            [int(nd.get('ref')) for nd in w.findall('nd')],
            {t.get('k'): t.get('v') for t in w.findall('tag')},
        )

kiwafu = ways[48598670][0]
north = ways[181609144][0]
assert kiwafu[0] == 614132393 and north[-1] == 611186814
spine = kiwafu + north[north.index(kiwafu[-1]) + 1 :]


def pairs(seq):
    return zip(seq, seq[1:])


def samples(a, b):
    x, z = nodes[a]
    u, v = nodes[b]
    count = math.ceil(math.hypot(x - u, z - v) / 6) or 1
    for i in range(count + 1):
        yield (x + (u - x) * i / count, z + (v - z) * i / count)


# 1. Build full connected drivable graph from all 4 OSM extracts to find the real tarmac eastSpine
#    from Kitooro (spine[0]) to Entebbe Botanical Gardens Gate (GARDEN_GATE_NODE).
DRIVABLE = ('primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'trunk')
full_adj = defaultdict(list)
for wid, (ids, tags) in sorted(ways.items()):
    hw = tags.get('highway')
    if hw not in DRIVABLE:
        continue
    if any(tags.get(k) in ('no', 'private', 'customers') for k in ('access', 'vehicle', 'motor_vehicle', 'motorcar')):
        continue
    # Prefer major tarmac roads (primary/secondary/tertiary) for the highlighted Botanical Gardens -> Kitooro route
    weight_mul = 1.0 if hw in ('primary', 'secondary', 'tertiary', 'trunk') else 2.2
    for a, b in pairs(ids):
        if a in nodes and b in nodes and nodes[a] != nodes[b]:
            d = math.hypot(nodes[a][0] - nodes[b][0], nodes[a][1] - nodes[b][1]) * weight_mul
            full_adj[a].append((b, d))
            full_adj[b].append((a, d))

# Dijkstra from GARDEN_GATE_NODE -> spine[0] (Kitooro)
dist_map = {GARDEN_GATE_NODE: 0.0}
prev_map = {}
pq = [(0.0, GARDEN_GATE_NODE)]
while pq:
    cur_d, u = heapq.heappop(pq)
    if cur_d > dist_map.get(u, 1e18):
        continue
    if u == spine[0]:
        break
    for v, w in full_adj[u]:
        nd = cur_d + w
        if nd < dist_map.get(v, 1e18):
            dist_map[v] = nd
            prev_map[v] = u
            heapq.heappush(pq, (nd, v))

assert spine[0] in prev_map, 'No continuous drivable OSM path found from Botanical Gardens Gate to Kitooro!'
east_spine = []
cur = spine[0]
while cur != GARDEN_GATE_NODE:
    east_spine.append(cur)
    cur = prev_map[cur]
east_spine.append(GARDEN_GATE_NODE)
east_spine.reverse()  # Ordered: Botanical Gardens Gate -> Berkeley Rd -> Entebbe Town -> Kitooro!

# 2. Retain a generous corridor swath around BOTH the Kiwafu/Nakiwogo spine AND the real Entebbe Town / Berkeley Rd spine
line = [p for a, b in pairs(spine) for p in samples(a, b)] + [
    p for a, b in pairs(east_spine) for p in samples(a, b)
]
bins = defaultdict(list)
for x, z in line:
    bins[x // 160, z // 160].append((x, z))

near = {
    i
    for i, p in nodes.items()
    if -1650 < p[0] < 2250
    and -3030 < p[1] < 240
    and any(
        math.dist(q, p) < (245 if p[1] > -1250 else 155)
        for u in range(-2, 3)
        for v in range(-2, 3)
        for q in bins.get((p[0] // 160 + u, p[1] // 160 + v), ())
    )
}

edges = []
adj = defaultdict(set)
roundabout_ways = {}
for wid, (ids, tags) in sorted(ways.items()):
    hw = tags.get('highway')
    if hw not in DRIVABLE:
        continue
    if any(tags.get(k) in ('no', 'private', 'customers') for k in ('access', 'vehicle', 'motor_vehicle', 'motorcar')):
        continue
    if tags.get('junction') == 'roundabout' and all(i in nodes for i in ids):
        roundabout_ways[wid] = ids
    for a, b in pairs(ids):
        if a in near and b in near and nodes[a] != nodes[b]:
            edges.append((a, b, wid))
            adj[a].add(b)
            adj[b].add(a)

seen, todo = set(), [spine[0]]
while todo:
    n = todo.pop()
    if n not in seen:
        seen.add(n)
        todo.extend(adj[n] - seen)
assert set(spine) <= seen and set(east_spine) <= seen

route = set(pairs(spine))
east_route = set(pairs(east_spine)) | {(b, a) for a, b in pairs(east_spine)}
streets, grid, buildings = [], defaultdict(list), []
for a, b, wid in edges:
    if a not in seen:
        continue
    tags = ways[wid][1]
    hw = tags.get('highway', '')
    main = (a, b) in route
    is_major = hw in ('primary', 'secondary', 'tertiary', 'trunk') or (a, b) in east_route
    paved = tags.get('surface') in ('asphalt', 'paved', 'concrete') or (
        'surface' not in tags and (main or is_major or wid in (48346437, 48346432))
    )
    width = float(tags.get('width', '0')) if tags.get('width', '').isdigit() else 0
    default_w = 7.4 if (main or hw in ('primary', 'trunk')) else 6.8 if is_major else 5.6
    # Never place a dead-end barrier at the Botanical Gardens Gate node so vehicles drive right in & out!
    dead_a = int(len(adj[a]) == 1 and a != GARDEN_GATE_NODE)
    dead_b = int(len(adj[b]) == 1 and b != GARDEN_GATE_NODE)
    streets.append([
        *nodes[a],
        *nodes[b],
        wid,
        tags.get('name', ''),
        width or default_w,
        int(paved),
        int(main),
        dead_a,
        dead_b,
    ])
    for x, z in samples(a, b):
        grid[x // 80, z // 80].append((x, z, streets[-1][6]))

# 3. Real roundabouts (center x, z and inner island radius)
roundabouts = []
for wid, ids in roundabout_ways.items():
    pts = [nodes[i] for i in ids if i in seen]
    if len(pts) < 4:
        continue
    cx = sum(p[0] for p in pts) / len(pts)
    cz = sum(p[1] for p in pts) / len(pts)
    rad = sum(math.hypot(p[0] - cx, p[1] - cz) for p in pts) / len(pts)
    if rad > 4.5:
        roundabouts.append([round(cx, 1), round(cz, 1), round(max(2.5, rad - 3.6), 1)])

# 4. Real surveyed buildings along the corridor + named building POIs
SKIP_NAMES = {'gift store', 'information centre', 'bus park', 'casuality department'}
PRIORITY_KWS = (
    'victoria mall', 'carrefour', 'javas', 'best western', 'goodlife', 'kfc',
    'craft village', 'bbrood', 'imperial mall', 'stanbic', 'dfcu', 'diamond trust',
    'bank of africa', 'gapco', 'mtn', 'posta', 'jk supermarket', 'kitooro', 'bata',
    'eden pharmacy', 'aar', 'homely', 'gorilla', 'java house', '4 turkeys', 'nicky',
    'gately', 'k hotel', 'entebbe police', 'municipal', 'library', 'traveller',
)
pois_raw = []
for wid, (ids, tags) in sorted(ways.items()):
    if 'building' not in tags or len(ids) < 4 or ids[0] != ids[-1]:
        continue
    if not all(i in nodes for i in ids):
        continue
    points = [nodes[i] for i in ids[:-1]]
    x, z = points[0]
    dist = min(
        (
            math.dist((x, z), q[:2])
            for i in (-1, 0, 1)
            for j in (-1, 0, 1)
            for q in grid.get((x // 80 + i, z // 80 + j), [])
        ),
        default=999,
    )
    max_b_dist = 44 if x > 300 else 68
    if dist > max_b_dist:
        continue
    if tags.get('name') and tags['name'].strip().lower() not in SKIP_NAMES:
        cx = sum(p[0] for p in points) / len(points)
        cz = sum(p[1] for p in points) / len(points)
        kind = tags.get('amenity') or tags.get('shop') or tags.get('tourism') or tags.get('building', 'commercial')
        pois_raw.append((wid, tags['name'].strip(), cx, cz, kind))
    perimeter = [p for a, b in pairs(ids) for p in samples(a, b)]
    if any(
        math.dist(p, q[:2]) < q[2] / 2 + 1
        for p in perimeter
        for i in (-1, 0, 1)
        for j in (-1, 0, 1)
        for q in grid.get((p[0] // 80 + i, p[1] // 80 + j), [])
    ):
        continue
    levels = tags.get('building:levels', '1')
    lvl = int(levels) if levels.isdigit() else 1
    buildings.append([lvl, *[round(c, 1) for p in points for c in p]])

# 5. Real named OSM node POIs (shops, banks, restaurants, pharmacies, hotels, fuel stations, malls)
for nid, tags in sorted(node_tags.items()):
    name = tags.get('name', '').strip()
    if not name or name.lower() in SKIP_NAMES or len(name) < 3 or len(name) > 36:
        continue
    kind = tags.get('amenity') or tags.get('shop') or tags.get('tourism') or tags.get('office')
    if not kind:
        continue
    if kind in ('toilets', 'waste_basket', 'bench', 'parking', 'atm', 'post_box'):
        continue
    x, z = nodes[nid]
    if not (-1200 < x < 1850 and -1600 < z < 160):
        continue
    pois_raw.append((nid, name, x, z, kind))

# Snap each unique real POI to its nearest road segment (keeping only POIs within 42 m of a drivable street,
# placed cleanly outside the carriageway facing the street!)
def nearest_street(px, pz):
    best_d, best = 1e18, None
    for s in streets:
        sx, sz, ex, ez = s[0], s[1], s[2], s[3]
        dx, dz = ex - sx, ez - sz
        l2 = dx * dx + dz * dz
        if l2 < 1e-6:
            continue
        t = max(0.0, min(1.0, ((px - sx) * dx + (pz - sz) * dz) / l2))
        ax, az = sx + t * dx, sz + t * dz
        d = math.hypot(px - ax, pz - az)
        if d < best_d:
            best_d = d
            best = (d, ax, az, s[6])
    return best


# Prioritize iconic Entebbe landmarks & commercial businesses first, then fill remaining slots
def poi_priority(item):
    nl = item[1].lower()
    for idx, kw in enumerate(PRIORITY_KWS):
        if kw in nl:
            return (0, idx)
    return (1, item[0])

pois_raw.sort(key=poi_priority)

pois = []
seen_poi_names = set()
for pid, name, px, pz, kind in pois_raw:
    key_name = name.upper()
    if key_name in seen_poi_names:
        continue
    hit = nearest_street(px, pz)
    if not hit:
        continue
    d, ax, az, road_w = hit
    max_d = 95 if ('mall' in key_name.lower() or 'western' in key_name.lower() or 'carrefour' in key_name.lower() or 'javas' in key_name.lower()) else 58
    if d > max_d or d < road_w * 0.5 + 1.0:
        continue
    # Avoid crowding two signboards within 12 m of each other
    if any(math.hypot(px - q[2], pz - q[3]) < 12 for q in pois):
        continue
    # Face the signboard directly toward the nearest point on the street
    yaw = round(math.atan2(ax - px, az - pz), 2)
    seen_poi_names.add(key_name)
    # Compact tuple: [id, name, x, z, yaw, kind]
    pois.append([pid, key_name, round(px, 1), round(pz, 1), yaw, kind])

# Cap to 44 crisp real POIs so the 4096 px sign atlas stays razor-sharp
pois = pois[:44]

assert sum(e[8] for e in streets) == len(route)
dem_path = Path('.data/entebbe_dem.json')
dem = json.loads(dem_path.read_text()) if dem_path.exists() else None
data = dict(
    source='© OpenStreetMap contributors, ODbL 1.0 https://www.openstreetmap.org/copyright; Copernicus 30m DEM via Open-Meteo',
    origin=[ORIGIN_LAT, ORIGIN_LON],
    spine=[nodes[i] for i in spine],
    eastSpine=[nodes[i] for i in east_spine],
    roundabouts=roundabouts,
    pois=pois,
    dem=dem,
    streets=streets,
    buildings=buildings,
)
out = Path('public/rally/entebbe-drive.json')
out.write_text(json.dumps(data, separators=(',', ':')) + '\n')
east_len = sum(math.dist(nodes[a], nodes[b]) for a, b in pairs(east_spine))
print(
    f'streets={len(streets)} buildings={len(buildings)} roundabouts={len(roundabouts)} '
    f'pois={len(pois)} eastSpine={east_len:.1f}m file={out.stat().st_size / 1024:.1f}KB'
)
print('Real OSM POIs:', [p[1] for p in pois])
