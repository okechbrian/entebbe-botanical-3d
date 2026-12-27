"""Build the Rally corridor offline from OSM API 0.6 map XML files in .data.
town0.osm bbox=32.456,0.053,32.465,0.064
town1.osm bbox=32.45,0.064,32.463,0.074
town2.osm bbox=32.445,0.074,32.458,0.084
Only public geometry and road attributes are retained. Run from the repo root.
"""
import json
import math
import xml.etree.ElementTree as ET
from collections import defaultdict
from pathlib import Path

nodes, ways = {}, {}
for i in range(3):
    doc = ET.parse(f'.data/town{i}.osm')
    for n in doc.findall('node'):
        nodes[int(n.get('id'))] = (
            round((float(n.get('lon')) - 32.4616073) * 111319.44, 2),
            round((.055381 - float(n.get('lat'))) * 110574.28, 2))
    for w in doc.findall('way'):
        ways[int(w.get('id'))] = ([int(n.get('ref')) for n in w.findall('nd')],
                                  {t.get('k'): t.get('v') for t in w.findall('tag')})

kiwafu = ways[48598670][0]
north = ways[181609144][0]
assert kiwafu[0] == 614132393 and north[-1] == 611186814
spine = kiwafu + north[north.index(kiwafu[-1])+1:]
def pairs(seq):
    return zip(seq, seq[1:])

def samples(a, b):
    x, z = nodes[a]
    u, v = nodes[b]
    count = math.ceil(math.hypot(x-u, z-v)/6) or 1
    for i in range(count+1):
        yield (x+(u-x)*i/count, z+(v-z)*i/count)

line = [p for a,b in pairs(spine) for p in samples(a,b)]
# Limit the prototype to a swath around the through road, with extra space in town.
edges = []
adj = defaultdict(set)
bins = defaultdict(list)
for x,z in line:
    bins[x//160,z//160].append((x,z))
near = {i for i, p in nodes.items() if -1650 < p[0] < 300 and -3030 < p[1] < 190
        and any(math.dist(q,p) < (245 if p[1] > -510 else 155) for u in range(-2,3) for v in range(-2,3) for q in bins.get((p[0]//160+u,p[1]//160+v),()))}
for wid, (ids, tags) in sorted(ways.items()):
    if tags.get('highway') not in ('residential','tertiary','secondary','unclassified','primary','living_street'):
        continue
    if any(tags.get(k) in ('no','private','customers') for k in ('access','vehicle','motor_vehicle','motorcar')):
        continue
    for a,b in pairs(ids):
        if a in near and b in near and nodes[a] != nodes[b]:
            edges.append((a,b,wid))
            adj[a].add(b)
            adj[b].add(a)
seen, todo = set(), [spine[0]]
while todo:
    n = todo.pop()
    if n not in seen:
        seen.add(n)
        todo.extend(adj[n]-seen)
assert set(spine) <= seen
route = set(pairs(spine))
streets, grid, buildings = [], defaultdict(list), []
for a,b,wid in edges:
    if a not in seen:
        continue
    tags = ways[wid][1]
    main = (a,b) in route
    paved = tags.get('surface') in ('asphalt','paved','concrete') or (
        'surface' not in tags and (main or wid in (48346437,48346432)))
    width = float(tags.get('width','0')) if tags.get('width','').isdigit() else 0
    streets.append([*nodes[a],*nodes[b],wid,tags.get('name',''),width or (7 if main else 5.6),
                    int(paved),int(main),int(len(adj[a])==1),int(len(adj[b])==1)])
    for x,z in samples(a,b):
        grid[x//80,z//80].append((x,z,streets[-1][6]))

for wid,(ids,tags) in sorted(ways.items()):
    if 'building' not in tags or len(ids)<4 or ids[0]!=ids[-1]:
        continue
    points = [nodes[i] for i in ids[:-1]]
    x,z = points[0]
    dist = min((math.dist((x,z),q[:2]) for i in (-1,0,1) for j in (-1,0,1)
                for q in grid.get((x//80+i,z//80+j),[])),default=999)
    if dist > 68:
        continue
    # Drop conflicting footprints rather than block the road with a guessed wall.
    perimeter = [p for a,b in pairs(ids) for p in samples(a,b)]
    if any(math.dist(p,q[:2]) < q[2]/2+1 for p in perimeter
           for i in (-1,0,1) for j in (-1,0,1)
           for q in grid.get((p[0]//80+i,p[1]//80+j),[])):
        continue
    levels = tags.get('building:levels','1')
    buildings.append([int(levels) if levels.isdigit() else 1,*[round(c,1) for p in points for c in p]])

assert sum(e[8] for e in streets)==len(route)
data = dict(source='© OpenStreetMap contributors, ODbL 1.0 https://www.openstreetmap.org/copyright',
            origin=[.055381,32.4616073], spine=[nodes[i] for i in spine], streets=streets, buildings=buildings)
Path('public/rally/entebbe-drive.json').write_text(json.dumps(data,separators=(',',':'))+'\n')
print(len(streets),'segments',len(buildings),'buildings',sum(math.dist(nodes[a],nodes[b]) for a,b in route),'metres',
      sorted({e[5] for e in streets}))
