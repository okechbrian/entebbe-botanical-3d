import { elevation, reliefEnd } from './relief';
import { layout } from './streetscape';
import { MathUtils, Vector3 } from 'three';
import map from '../../../public/rally/entebbe-drive.json';
import gardensGis from '@/data/gardens-gis.json';
import type { Wall } from './race';

// Translate the mapped Entebbe National Botanical Gardens road network (41 unpaved service roads)
// so its western entrance (n18 at [-279, -30.54]) meets Berkeley Road at (341.0, -45.54),
// seamlessly linking the Botanical Gardens to Kitooro, Kiwafu, and Nakiwogo Ferry.
export const GARDEN_OFFSET_X = 620;
export const GARDEN_OFFSET_Z = -15;
export const GARDEN_GATE = { x: 341, z: -45.54 } as const;
export const GARDEN_SPAWN = { x: 378, z: -62, heading: -1.16 } as const;

type StreetRow = [number, number, number, number, number, string, number, number, number, number, number];

function buildStreets() {
  const base = (map.streets as StreetRow[]).map((row) => {
    const [x, z, endX, endZ, id, name, width, paved, main, start, end] = row;
    // Open the easternmost Elder Setimba Road dead-end (227.75, -45.17) so it connects to Berkeley Road!
    const openEastGate = Math.abs(endX - 227.75) < 0.5 && Math.abs(endZ + 45.17) < 0.5;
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
      end: openEastGate ? 0 : end,
      heading: Math.atan2(endX - x, endZ - z),
      garden: false,
    };
  });

  // Paved Berkeley Road connector from Kitooro / Elder Setimba Rd -> Victoria Mall -> Botanical Gardens Gate
  const berkeleyPoints: [number, number][] = [
    [227.75, -45.17],
    [256, -45.25],
    [286, -45.35],
    [316, -45.45],
    [341.0, -45.54],
  ];
  for (let i = 1; i < berkeleyPoints.length; i++) {
    const [x, z] = berkeleyPoints[i - 1];
    const [endX, endZ] = berkeleyPoints[i];
    base.push({
      x,
      z,
      endX,
      endZ,
      id: 990100 + i,
      name: 'Berkeley Road',
      width: 7.4,
      paved: 1,
      main: 0,
      start: 0,
      end: 0,
      heading: Math.atan2(endX - x, endZ - z),
      garden: false,
    });
  }

  // Real mapped Entebbe Botanical Gardens unpaved red-earth park roads from gardens-gis.json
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
export const spine = map.spine;

// Real Berkeley Road landmark footprints (Victoria Mall, Café Javas, DTB, Entebbe Craft Village, Best Western Garden Hotel)
const berkeleyBuildings: number[][] = [
  // Victoria Mall & Carrefour (2 storeys, north side of Berkeley Rd)
  [2, 244, -22, 276, -22, 276, -34, 244, -34],
  // Café Javas & Goodlife Pharmacy wing (2 storeys, north side of Berkeley Rd)
  [2, 279, -22, 304, -22, 304, -34, 279, -34],
  // Diamond Trust Bank Entebbe (2 storeys, south side of Berkeley Rd)
  [2, 250, -58, 274, -58, 274, -71, 250, -71],
  // Entebbe Craft Village Pavilion (1 storey, south side of Berkeley Rd)
  [1, 278, -58, 301, -58, 301, -70, 278, -70],
  // Best Western Premier Garden Hotel Entebbe (3 storeys, just outside Botanical Gardens Gate)
  [3, 306, -58, 333, -58, 333, -74, 306, -74],
];

export const buildings = [...map.buildings, ...berkeleyBuildings];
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
  const base = elevation(z);
  if (z >= 0 || z <= reliefEnd) return base;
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
    gates: Wall[] = [];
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
      gates.push({ x: x - dx, z: z - dz, endX: x + dx, endZ: z + dz, y: 0 });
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
