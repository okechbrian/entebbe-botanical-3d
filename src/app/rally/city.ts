import { reliefEnd, terrainHeight } from './relief';
import { layout } from './streetscape';
import { MathUtils, Vector3 } from 'three';
import map from '../../../public/rally/entebbe-drive.json';
import gardensGis from '@/data/gardens-gis.json';
import type { Wall } from './race';

// Exact 1:1 GPS projection from Kitooro origin (0.055381 N, 32.4616073 E) to
// Entebbe National Botanical Gardens origin (0.0630694 N, 32.4777172 E).
// Matches surveyed OSM Berkeley Road Gate node 1933650343 to within 1 cm!
export const GARDEN_OFFSET_X = 1793.34;
export const GARDEN_OFFSET_Z = -850.14;
export const GARDEN_GATE = { x: 1514.35, z: -880.68 } as const;
export const GARDEN_SPAWN = { x: 1554, z: -900, heading: -1.16 } as const;

type StreetRow = [number, number, number, number, number, string, number, number, number, number, number];
export type OsmPoi = { id: number; name: string; x: number; z: number; yaw: number; kind: string };
export type Roundabout = { x: number; z: number; radius: number };

const rawMap = map as unknown as {
  spine: [number, number][];
  eastSpine?: [number, number][];
  roundabouts?: [number, number, number][];
  pois?: [number, string, number, number, number, string][];
  streets: StreetRow[];
  buildings: number[][];
};

function buildStreets() {
  const base = rawMap.streets.map((row) => {
    const [x, z, endX, endZ, id, name, width, paved, main, start, end] = row;
    return {
      x,
      z,
      endX,
      endZ,
      id,
      name: String(name),
      width,
      paved,
      main,
      start,
      end,
      heading: Math.atan2(endX - x, endZ - z),
      garden: false,
    };
  });

  // Real mapped Entebbe National Botanical Gardens unpaved red-earth park roads at true 1:1 GPS coordinates
  let gardenSegId = 991000;
  for (const edge of gardensGis.edges) {
    if (edge.highway !== 'service') continue;
    const pts = edge.points;
    for (let i = 1; i < pts.length; i++) {
      const x = Number((pts[i - 1][0] + GARDEN_OFFSET_X).toFixed(2));
      const z = Number((pts[i - 1][1] + GARDEN_OFFSET_Z).toFixed(2));
      const endX = Number((pts[i][0] + GARDEN_OFFSET_X).toFixed(2));
      const endZ = Number((pts[i][1] + GARDEN_OFFSET_Z).toFixed(2));
      if (Math.hypot(endX - x, endZ - z) < 0.5) continue;
      base.push({
        x,
        z,
        endX,
        endZ,
        id: gardenSegId++,
        name: 'Botanical Gardens Drive',
        width: 6.4,
        paved: 0,
        main: 0,
        start: 0,
        end: 0,
        heading: Math.atan2(endX - x, endZ - z),
        garden: true,
      });
    }
  }

  return base;
}

export const streets = buildStreets();
export type Street = (typeof streets)[number];
export const spine = rawMap.spine;
export const eastSpine: [number, number][] = rawMap.eastSpine ?? [];
export const roundabouts: Roundabout[] = (rawMap.roundabouts ?? []).map(([x, z, radius]) => ({
  x,
  z,
  radius,
}));
export const osmPois: OsmPoi[] = (rawMap.pois ?? []).map(([id, name, x, z, yaw, kind]) => ({
  id,
  name,
  x,
  z,
  yaw,
  kind,
}));

export const buildings = rawMap.buildings;
export const gardenBoundary: [number, number][] = gardensGis.parkBoundary.map(([x, z]) => [
  Number((x + GARDEN_OFFSET_X).toFixed(1)),
  Number((z + GARDEN_OFFSET_Z).toFixed(1)),
]);

// Index once, including a margin so contacts across cell seams are continuous.
function index<T extends Omit<Wall, 'y'>>(lines: T[], margin: number) {
  const cells = new Map<number, T[]>();
  const key = (x: number, z: number) => x * 10000 + z;
  for (const line of lines) {
    const { x, z, endX, endZ } = line;
    for (
      let i = Math.floor((Math.min(x, endX) - margin) / 32);
      i <= Math.floor((Math.max(x, endX) + margin) / 32);
      i++
    )
      for (
        let j = Math.floor((Math.min(z, endZ) - margin) / 32);
        j <= Math.floor((Math.max(z, endZ) + margin) / 32);
        j++
      ) {
        const k = key(i, j);
        if (!cells.has(k)) cells.set(k, []);
        cells.get(k)!.push(line);
      }
  }
  return (x: number, z: number) => cells.get(key(Math.floor(x / 32), Math.floor(z / 32))) ?? [];
}

const nearby = index(streets, 32);
// One shared surface for overlapping strips, junctions, markings and tyres.
// A rounded crown falls about 6 cm to the gutter, fading at both ends.
export function roadHeight(x: number, z: number) {
  const base = terrainHeight(x, z);
  if (x > 260 || z >= 0 || z <= reliefEnd) return base;
  let crown = 0;
  for (const s of nearby(x, z)) {
    if (!s.main || !s.paved) continue;
    const dx = s.endX - s.x,
      dz = s.endZ - s.z;
    const t = MathUtils.clamp(((x - s.x) * dx + (z - s.z) * dz) / (dx * dx + dz * dz), 0, 1);
    const lateral = Math.hypot(x - s.x - dx * t, z - s.z - dz * t);
    crown = Math.max(crown, 1 - MathUtils.smoothstep(lateral, 0, s.width / 2 + 0.35));
  }
  return (
    base +
    0.062 *
      crown *
      MathUtils.smoothstep(-z, 0, 12) *
      MathUtils.smoothstep(z, reliefEnd, reliefEnd + 15)
  );
}

export function roadGrade(x: number, z: number, dx: number, dz: number, span: number) {
  return (
    (roadHeight(x + dx * span, z + dz * span) - roadHeight(x - dx * span, z - dz * span)) /
    (2 * span)
  );
}
export function locate(x: number, z: number) {
  let best = Infinity,
    road = streets[0],
    px = 0,
    pz = 0,
    sign = 1;
  function search(lines: Street[]) {
    for (const s of lines) {
      const dx = s.endX - s.x,
        dz = s.endZ - s.z;
      const t = MathUtils.clamp(((x - s.x) * dx + (z - s.z) * dz) / (dx * dx + dz * dz), 0, 1);
      const a = s.x + t * dx,
        b = s.z + t * dz;
      const d = (x - a) ** 2 + (z - b) ** 2;
      if (d < best) {
        best = d;
        road = s;
        px = a;
        pz = b;
        sign = (z - b) * dx - (x - a) * dz < 0 ? -1 : 1;
      }
    }
  }
  search(nearby(x, z));
  if (best > 32 ** 2) search(streets);
  return { road, x: px, z: pz, lane: sign * Math.sqrt(best) };
}

export function cityNetwork() {
  const walls: Wall[] = [],
    gates: (Wall & { road: Street; start: boolean })[] = [];
  for (const house of buildings) {
    for (let i = 1; i < house.length; i += 2) {
      const j = i + 2 < house.length ? i + 2 : 1;
      walls.push({ x: house[i], z: house[i + 1], endX: house[j], endZ: house[j + 1], y: 0 });
    }
  }
  for (const s of streets) {
    for (const start of [true, false]) {
      if (!(start ? s.start : s.end)) continue;
      const x = start ? s.x : s.endX,
        z = start ? s.z : s.endZ;
      const dx = Math.cos(s.heading) * s.width * 0.55,
        dz = -Math.sin(s.heading) * s.width * 0.55;
      gates.push({ road:s, start, x: x - dx, z: z - dz, endX: x + dx, endZ: z + dz, y: 0 });
    }
  }
  walls.push(...gates);
  const itinerary = spine.slice(1).map(([endX, endZ], i) => ({
    x: spine[i][0],
    z: spine[i][1],
    endX,
    endZ,
  }));
  const offsets: number[] = [];
  let length = 0;
  for (const s of itinerary) {
    offsets.push(length);
    length += Math.hypot(s.endX - s.x, s.endZ - s.z);
  }
  function distanceAlong(x: number, z: number) {
    let d = 0,
      min = Infinity;
    for (let i = 0; i < itinerary.length; i++) {
      const s = itinerary[i];
      const dx = s.endX - s.x,
        dz = s.endZ - s.z;
      const t = MathUtils.clamp(((x - s.x) * dx + (z - s.z) * dz) / (dx * dx + dz * dz), 0, 1);
      const dist = (x - s.x - t * dx) ** 2 + (z - s.z - t * dz) ** 2;
      if (dist < min) {
        min = dist;
        d = offsets[i] + t * Math.hypot(dx, dz);
      }
    }
    return d;
  }
  const district = layout(streets, buildings, walls, locate);
  return { district, walls, gates, contacts: index(walls, 4), distanceAlong };
}

export type City = ReturnType<typeof cityNetwork>;
export function cityCourse() {
  const city = cityNetwork();
  // The highlighted line only supplies distances, start pose and camera samples.
  // Physical motion and tyre contact are independent of this itinerary.
  const road = spine.map(([x, z]) => new Vector3(x, roadHeight(x, z), z));
  const distances = [0];
  for (let i = 1; i < road.length; i++)
    distances.push(
      distances[i - 1] + Math.hypot(road[i].x - road[i - 1].x, road[i].z - road[i - 1].z),
    );
  const length = distances.at(-1)!;
  function at(d: number) {
    const m = MathUtils.clamp(d, 0, length);
    let i = 1;
    while (distances[i] < m) i++;
    const point = road[i - 1]
      .clone()
      .lerp(road[i], (m - distances[i - 1]) / (distances[i] - distances[i - 1]));
    point.y = roadHeight(point.x, point.z);
    return point;
  }
  function heading(d: number) {
    const v = at(d + 1).sub(at(d - 1));
    return Math.atan2(v.x, v.z);
  }
  return {
    city,
    at,
    road,
    length,
    heading,
    loop: false,
    total: length,
    turn: () => 0,
    surface: 'asphalt' as const,
    walls: city.walls,
    splits: [] as number[],
  };
}
