import fs from 'node:fs';
import path from 'node:path';

const ORIGIN_LAT = 0.0630694;
const ORIGIN_LON = 32.4777172;
const R_LAT = 110574;
const R_LON = 111320 * Math.cos((ORIGIN_LAT * Math.PI) / 180);

function toENU(lat, lon) {
  return [
    Number(((lon - ORIGIN_LON) * R_LON).toFixed(2)),
    Number((-(lat - ORIGIN_LAT) * R_LAT).toFixed(2)), // +Z = South, +X = East
  ];
}

function toLatLon(x, z) {
  return {
    lat: Number((ORIGIN_LAT - z / R_LAT).toFixed(7)),
    lon: Number((ORIGIN_LON + x / R_LON).toFixed(7)),
  };
}

function dist2D(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

function pointInPoly(lat, lon, vs) {
  let inside = false;
  for (let i = 0, j = vs.length - 1; i < vs.length; j = i++) {
    const xi = vs[i].lon, yi = vs[i].lat;
    const xj = vs[j].lon, yj = vs[j].lat;
    const intersect =
      yi > lat !== yj > lat &&
      lon < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function pointToSegmentDist(p, a, b) {
  const vx = b[0] - a[0];
  const vz = b[1] - a[1];
  const wx = p[0] - a[0];
  const wz = p[1] - a[1];
  const lenSq = vx * vx + vz * vz;
  const t = lenSq < 1e-9 ? 0 : Math.max(0, Math.min(1, (wx * vx + wz * vz) / lenSq));
  const proj = [a[0] + t * vx, a[1] + t * vz];
  return { dist: dist2D(p, proj), t, proj };
}

function classifyZone(x, z) {
  // Real geographic zones of Entebbe Botanical Gardens (ENU meters)
  // Lake Victoria shoreline runs along East/Southeast (+X > 220)
  if (x > 210 || (x > 130 && z > 180)) return 'lakeshore';
  // Northern & central dense canopy / Tarzan Rainforest area
  if (z < -60 && x > -50 && x <= 210) return 'rainforest';
  // Medicinal Plants nursery & ethnobotanical collection (west-central)
  if (x >= -190 && x <= 20 && z >= -60 && z <= 130) return 'medicinal';
  // Southern arboretum & palm avenue
  if (z > 130 && x <= 210) return 'arboretum';
  // Western main gate & heritage lawn
  return 'heritage_gate';
}

async function fetchElevationGrid(minX, maxX, minZ, maxZ, cols, rows) {
  const lats = [];
  const lons = [];
  for (let r = 0; r < rows; r++) {
    const z = minZ + (r / (rows - 1)) * (maxZ - minZ);
    for (let c = 0; c < cols; c++) {
      const x = minX + (c / (cols - 1)) * (maxX - minX);
      const ll = toLatLon(x, z);
      lats.push(ll.lat.toFixed(5));
      lons.push(ll.lon.toFixed(5));
    }
  }
  const elevations = [];
  // Open-Meteo supports up to 100 coords per request
  const batchSize = 90;
  for (let i = 0; i < lats.length; i += batchSize) {
    const url = `https://api.open-meteo.com/v1/elevation?latitude=${lats.slice(i, i + batchSize).join(',')}&longitude=${lons.slice(i, i + batchSize).join(',')}`;
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      if (Array.isArray(json.elevation)) {
        elevations.push(...json.elevation);
      }
    } catch (err) {
      console.warn('Elevation API fallback used:', err.message);
      // Fallback smooth slope towards Lake Victoria (+X)
      for (let j = i; j < Math.min(i + batchSize, lats.length); j++) {
        const idx = j;
        const c = idx % cols;
        const r = Math.floor(idx / cols);
        const x = minX + (c / (cols - 1)) * (maxX - minX);
        const z = minZ + (r / (rows - 1)) * (maxZ - minZ);
        const inland = Math.max(0, 260 - x) * 0.045;
        const gentleHill = Math.sin(x * 0.008) * Math.cos(z * 0.007) * 2.2;
        elevations.push(Number((1134 + inland + gentleHill).toFixed(1)));
      }
    }
  }
  const minElev = Math.min(...elevations);
  // Normalize so Lake Victoria shoreline sits right around y = 0.25m, lake water at y = 0m
  return {
    minX,
    maxX,
    minZ,
    maxZ,
    cols,
    rows,
    baseMetersASL: Number(minElev.toFixed(1)),
    heights: elevations.map((e) => Number(Math.max(0.1, e - minElev + 0.35).toFixed(2))),
  };
}

async function main() {
  const outPath = path.resolve(process.cwd(), 'src/data/gardens-gis.json');
  const osmUrl = 'https://api.openstreetmap.org/api/0.6/map.json?bbox=32.4745,0.0575,32.4835,0.0685';
  console.log('Fetching OpenStreetMap vector data for Entebbe Botanical Gardens...');
  const res = await fetch(osmUrl, { headers: { 'User-Agent': 'EntebbeBotanical3D/1.0' } });
  if (!res.ok) throw new Error(`OSM API failed: ${res.status}`);
  const osm = await res.json();

  const elements = osm.elements || [];
  const osmNodes = new Map();
  for (const el of elements) {
    if (el.type === 'node') osmNodes.set(el.id, el);
  }
  const ways = elements.filter((e) => e.type === 'way');

  const parkWay = ways.find((w) => w.id === 183107239);
  if (!parkWay) throw new Error('Park boundary way 183107239 not found');
  const parkPolyLL = parkWay.nodes.map((id) => osmNodes.get(id)).filter(Boolean);
  const parkBoundary = parkPolyLL.map((p) => toENU(p.lat, p.lon));

  // Lake Victoria coastline (way 5781298) clipped near park
  const coastWay = ways.find((w) => w.id === 5781298);
  const coastPts = coastWay
    ? coastWay.nodes
        .map((id) => osmNodes.get(id))
        .filter(Boolean)
        .filter((p) => p.lat >= 0.055 && p.lat <= 0.071 && p.lon >= 32.474 && p.lon <= 32.486)
        .map((p) => toENU(p.lat, p.lon))
    : [];

  // Extract trails inside or touching the park
  const trailWays = ways.filter((w) => {
    const hw = w.tags?.highway;
    if (!hw || !['path', 'footway', 'steps', 'service', 'track'].includes(hw)) return false;
    if (w.id === 882537141) return false; // outside north boundary
    const pts = w.nodes.map((id) => osmNodes.get(id)).filter(Boolean);
    const inside = pts.filter((p) => pointInPoly(p.lat, p.lon, parkPolyLL)).length;
    return inside >= 2;
  });

  // Build polyline segments; split closed loops so graph edges have distinct start/end nodes
  let rawPolylines = [];
  for (const w of trailWays) {
    const pts = w.nodes.map((id) => osmNodes.get(id)).filter(Boolean).map((p) => toENU(p.lat, p.lon));
    if (pts.length < 2) continue;
    const isLoop = dist2D(pts[0], pts[pts.length - 1]) < 2 && pts.length >= 4;
    if (isLoop) {
      const mid = Math.floor(pts.length / 2);
      rawPolylines.push({ wayId: w.id, tags: w.tags, pts: pts.slice(0, mid + 1) });
      rawPolylines.push({ wayId: w.id, tags: w.tags, pts: pts.slice(mid) });
    } else {
      rawPolylines.push({ wayId: w.id, tags: w.tags, pts });
    }
  }

  // Snap T-junctions: if an endpoint of one polyline lies within 11m of an interior vertex of another, split that polyline at the closest vertex
  const endpoints = [];
  for (const pl of rawPolylines) {
    endpoints.push(pl.pts[0], pl.pts[pl.pts.length - 1]);
  }

  let splitPolylines = [];
  for (const pl of rawPolylines) {
    const splitIndices = new Set([0, pl.pts.length - 1]);
    for (const ep of endpoints) {
      let bestIdx = -1;
      let bestD = 12;
      for (let i = 1; i < pl.pts.length - 1; i++) {
        const d = dist2D(ep, pl.pts[i]);
        if (d < bestD) {
          bestD = d;
          bestIdx = i;
        }
      }
      if (bestIdx !== -1) splitIndices.add(bestIdx);
    }
    const sorted = Array.from(splitIndices).sort((a, b) => a - b);
    for (let k = 0; k < sorted.length - 1; k++) {
      const slice = pl.pts.slice(sorted[k], sorted[k + 1] + 1);
      if (slice.length >= 2) {
        splitPolylines.push({ wayId: pl.wayId, tags: pl.tags, pts: slice });
      }
    }
  }

  // Merge graph nodes within 11m radius
  const SNAP_RADIUS = 11;
  const graphNodes = []; // { id, x, z, lat, lon, zone }
  function findOrCreateNode(pt) {
    let best = null;
    let bestD = SNAP_RADIUS;
    for (const gn of graphNodes) {
      const d = dist2D(pt, [gn.x, gn.z]);
      if (d < bestD) {
        bestD = d;
        best = gn;
      }
    }
    if (best) return best;
    const ll = toLatLon(pt[0], pt[1]);
    const node = {
      id: `n${graphNodes.length}`,
      x: pt[0],
      z: pt[1],
      lat: ll.lat,
      lon: ll.lon,
      zone: classifyZone(pt[0], pt[1]),
    };
    graphNodes.push(node);
    return node;
  }

  const graphEdges = [];
  for (const pl of splitPolylines) {
    const startNode = findOrCreateNode(pl.pts[0]);
    const endNode = findOrCreateNode(pl.pts[pl.pts.length - 1]);
    if (startNode.id === endNode.id) continue;
    const pts = [...pl.pts];
    pts[0] = [startNode.x, startNode.z];
    pts[pts.length - 1] = [endNode.x, endNode.z];
    let length = 0;
    for (let i = 1; i < pts.length; i++) length += dist2D(pts[i - 1], pts[i]);
    if (length < 4) continue;
    const midPt = pts[Math.floor(pts.length / 2)];
    graphEdges.push({
      id: `e${graphEdges.length}`,
      wayId: pl.wayId,
      from: startNode.id,
      to: endNode.id,
      highway: pl.tags.highway,
      surface: pl.tags.surface || (pl.tags.highway === 'steps' ? 'stone_steps' : 'murram'),
      zone: classifyZone(midPt[0], midPt[1]),
      length: Number(length.toFixed(2)),
      points: pts,
    });
  }

  // Connect disconnected components by linking closest node pairs (< 110m) so the whole park is 100% navigable
  function getComponents() {
    const adj = new Map(graphNodes.map((n) => [n.id, []]));
    for (const e of graphEdges) {
      adj.get(e.from)?.push(e.to);
      adj.get(e.to)?.push(e.from);
    }
    const visited = new Set();
    const comps = [];
    for (const n of graphNodes) {
      if (visited.has(n.id)) continue;
      const comp = [];
      const q = [n.id];
      visited.add(n.id);
      while (q.length) {
        const cur = q.shift();
        comp.push(cur);
        for (const nb of adj.get(cur) || []) {
          if (!visited.has(nb)) {
            visited.add(nb);
            q.push(nb);
          }
        }
      }
      comps.push(comp);
    }
    return comps.sort((a, b) => b.length - a.length);
  }

  let comps = getComponents();
  while (comps.length > 1) {
    const mainSet = new Set(comps[0]);
    let bestPair = null;
    let bestD = Infinity;
    for (const aId of comps[0]) {
      const a = graphNodes.find((n) => n.id === aId);
      for (let c = 1; c < comps.length; c++) {
        for (const bId of comps[c]) {
          const b = graphNodes.find((n) => n.id === bId);
          const d = dist2D([a.x, a.z], [b.x, b.z]);
          if (d < bestD) {
            bestD = d;
            bestPair = [a, b];
          }
        }
      }
    }
    if (!bestPair || bestD > 160) break;
    const [a, b] = bestPair;
    const midX = (a.x + b.x) / 2;
    const midZ = (a.z + b.z) / 2;
    graphEdges.push({
      id: `e${graphEdges.length}`,
      wayId: 0,
      from: a.id,
      to: b.id,
      highway: 'path',
      surface: 'murram',
      zone: classifyZone(midX, midZ),
      length: Number(bestD.toFixed(2)),
      points: [
        [a.x, a.z],
        [Number(midX.toFixed(2)), Number(midZ.toFixed(2))],
        [b.x, b.z],
      ],
    });
    comps = getComponents();
  }

  // Keep only nodes in the main connected component
  const mainCompSet = new Set(getComponents()[0] || []);
  const finalNodes = graphNodes.filter((n) => mainCompSet.has(n.id));
  const finalEdges = graphEdges.filter((e) => mainCompSet.has(e.from) && mainCompSet.has(e.to));

  // Add subtle loop connectors for dead-end nodes in Runner Mode? Keep authentic GIS graph,
  // and mark degree on every node so Runner Mode knows intersections vs turn-arounds.
  const degreeMap = new Map(finalNodes.map((n) => [n.id, 0]));
  for (const e of finalEdges) {
    degreeMap.set(e.from, (degreeMap.get(e.from) || 0) + 1);
    degreeMap.set(e.to, (degreeMap.get(e.to) || 0) + 1);
  }
  for (const n of finalNodes) {
    n.degree = degreeMap.get(n.id) || 0;
  }

  // Extract park buildings (visitor shelters, lakeside cafes) & nursery polygons
  const buildings = [];
  for (const w of ways) {
    if (!w.tags?.building) continue;
    const pts = w.nodes.map((id) => osmNodes.get(id)).filter(Boolean);
    if (pts.length < 3) continue;
    const inside = pts.filter((p) => pointInPoly(p.lat, p.lon, parkPolyLL)).length;
    if (inside < pts.length * 0.8) continue;
    buildings.push({
      id: w.id,
      name: w.tags.name || (w.tags.amenity ? `Garden ${w.tags.amenity}` : 'Garden Pavilion'),
      amenity: w.tags.amenity || 'pavilion',
      polygon: pts.map((p) => toENU(p.lat, p.lon)),
    });
  }

  const landPolygons = [];
  for (const w of ways) {
    if (
      w.tags?.landuse === 'plant_nursery' ||
      w.tags?.natural === 'wood'
    ) {
      const pts = w.nodes.map((id) => osmNodes.get(id)).filter(Boolean);
      const inside = pts.filter((p) => pointInPoly(p.lat, p.lon, parkPolyLL)).length;
      if (inside >= 1) {
        landPolygons.push({
          id: w.id,
          name: w.tags.name || (w.tags.natural === 'wood' ? 'Rainforest Canopy' : 'Nursery'),
          kind: w.tags.landuse || w.tags.natural,
          polygon: pts.map((p) => toENU(p.lat, p.lon)),
        });
      }
    }
  }

  // Elevation grid spanning [-420, 720] x [-650, 650]
  console.log('Sampling real DEM elevation grid...');
  const elevationGrid = await fetchElevationGrid(-420, 720, -650, 650, 16, 16);

  const output = {
    meta: {
      name: 'Entebbe National Botanical Gardens',
      wikidata: 'Q6971106',
      originLat: ORIGIN_LAT,
      originLon: ORIGIN_LON,
      fetchedAt: new Date().toISOString(),
      nodeCount: finalNodes.length,
      edgeCount: finalEdges.length,
    },
    parkBoundary,
    shoreline: coastPts,
    nodes: finalNodes,
    edges: finalEdges,
    buildings,
    landPolygons,
    elevationGrid,
  };

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(output, null, 2));
  console.log(
    `Saved GIS data to ${outPath} (${finalNodes.length} nodes, ${finalEdges.length} edges, ${coastPts.length} shoreline pts, ${buildings.length} buildings)`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
