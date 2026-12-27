import type { Street } from './city';
import type { Wall } from './race';

export type Site = { x: number; z: number; yaw: number };
type Kind = 'drain' | 'wall' | 'pole' | 'taxi' | 'boda' | 'shop' | 'stall';
export type Fixture = Site & { kind: Kind; variant: number };
export function local(s: Site, u: number, v: number) {
  const c = Math.cos(s.yaw),
    sn = Math.sin(s.yaw);
  return { x: s.x + c * u + sn * v, z: s.z - sn * u + c * v };
}

// Public OSM POIs in metres from the Kitoro / Kiwafu junction. Sign faces
// are turned toward a public approach. POIs are not surveyed entrance positions.
export const places = [
  { id: 4535945174, name: 'KITOORO MARKET', x: 62, z: -257 },
  { id: 3952573393, name: 'KITOORO TAXI PARK', x: -15, z: -184 },
  { id: 816821725, name: 'JK SUPERMARKET', x: 16, z: -126 },
  { id: 664584090, name: 'BATA', x: -47, z: 54 },
  { id: 10628410505, name: 'AIRGATE SUPERMARKET', x: 130, z: 29 },
  { id: 3247479995, name: 'HOMELY RESTAURANT', x: 138, z: 26 },
  { id: 664584107, name: 'BEAUTY REFLECTIONS', x: 223, z: -9 },
  { id: 664584100, name: 'EDEN PHARMACY', x: 230, z: -12 },
];

export function insideLot(x: number, z: number, b: number[]) {
  let inside = false;
  for (let i = 1, j = b.length - 2; i < b.length; j = i, i += 2) {
    const ax = b[i],
      az = b[i + 1],
      bx = b[j],
      bz = b[j + 1];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside;
  }
  return inside;
}

export function layout(
  streets: Street[],
  buildings: number[][],
  walls: Wall[],
  locate: (x: number, z: number) => { lane: number; road: Street },
) {
  const fixtures: Fixture[] = [];
  const occupied = new Set<number>();
  const key = (x: number, z: number) => Math.round(x) * 10000 + Math.round(z);
  // Reserve lots before placing any roadside props. The one-metre mask also
  // keeps generated vegetation out of compounds, stalls and parking bays.
  for (const b of buildings) {
    if (b[2] < -1720) continue;
    let low = Infinity,
      high = -Infinity,
      left = Infinity,
      right = -Infinity;
    for (let i = 1; i < b.length; i += 2) {
      left = Math.min(left, b[i]);
      right = Math.max(right, b[i]);
      low = Math.min(low, b[i + 1]);
      high = Math.max(high, b[i + 1]);
    }
    for (let x = Math.floor(left); x <= Math.ceil(right); x++)
      for (let z = Math.floor(low); z <= Math.ceil(high); z++)
        if (insideLot(x, z, b)) occupied.add(key(x, z));
  }
  const blocked = (x: number, z: number) => occupied.has(key(x, z));
  function barrier(a: { x: number; z: number }, b: { x: number; z: number }) {
    walls.push({ ...a, endX: b.x, endZ: b.z, y: 0 });
  }
  function place(kind: Kind, site: Site, width: number, depth: number, variant: number) {
    const cells: number[] = [];
    for (let i = 0; i <= Math.ceil(width); i++)
      for (let j = 0; j <= Math.ceil(depth); j++) {
        const { x, z } = local(
          site,
          width * (i / Math.ceil(width) - 0.5),
          depth * (j / Math.ceil(depth) - 0.5),
        );
        const { lane, road } = locate(x, z);
        if (Math.abs(lane) < road.width / 2 + 0.78 || (kind !== 'drain' && blocked(x, z)))
          return false;
        cells.push(key(x, z));
      }
    fixtures.push({ ...site, kind, variant });
    if (kind === 'drain') return true;
    cells.forEach((k) => occupied.add(k));
    const a = local(site, -width / 2, depth / 2),
      b = local(site, width / 2, depth / 2);
    barrier(a, b);
    if (depth > 1) {
      const c = local(site, width / 2, -depth / 2),
        d = local(site, -width / 2, -depth / 2);
      barrier(b, c);
      barrier(c, d);
      barrier(d, a);
    }
    return true;
  }

  // Taxi park courtyard. Use the same clearance checks as at roadside stops.
  for (let x = -50; x <= 10; x += 3.1)
    for (let z = -194; z <= -143; z += 6.4) {
      if (z < -200 - 0.32 * x || z > -168 - 0.85 * x || x < -56 + (z + 175) * 0.45) continue;
      place('taxi', { x, z, yaw: 0.18 }, 2, 5, Math.round(x + z));
    }
  let index = 0;
  for (const s of streets) {
    if (!s.main || s.z < -1510) continue;
    const length = Math.hypot(s.endX - s.x, s.endZ - s.z);
    for (const side of [1, -1]) {
      const at = (d: number, offset: number): Site => {
        const p = local({ x: s.x, z: s.z, yaw: s.heading }, side * (s.width / 2 + offset), d);
        return { ...p, yaw: s.heading - (side * Math.PI) / 2 };
      };
      for (let d = 2; d < length - 1.9; d += 4)
        place('drain', at(d, 1.45), 3.96, 0.72, Math.floor(d / 4));
      if (side === 1 && length > 12) place('pole', at(7, 2.1), 0.28, 0.28, index);
      if (s.z > -210 && length > 25 && side === -1)
        place('taxi', { ...at(19, 3.45), yaw: s.heading + Math.PI }, 2, 5, index);
      for (let d = 9; d < length - 4; d += 11) {
        const k = index++,
          trading = s.z > -245 || (s.z < -530 && s.z > -740);
        if (trading || k % 6 === 0) {
          const shop = place(k % 4 === 2 ? 'stall' : 'shop', at(d, 6.7), 7.3, 4.2, k);
          if (k % 4 === 0 && !shop)
            place('taxi', { ...at(d, 3.35), yaw: s.heading + (side > 0 ? 0 : Math.PI) }, 2, 5, k);
          else
            for (let j = -1; j <= 1; j++)
              place(
                'boda',
                { ...at(d + j * 1.55, 3.05), yaw: at(d, 3).yaw + 0.32 },
                0.86,
                1.95,
                k + j + 1,
              );
        } else if (k % 5 === 1) {
          place('taxi', { ...at(d, 3.4), yaw: s.heading + (side > 0 ? 0 : Math.PI) }, 2, 5, k);
        } else place('wall', at(d, 4.55), 10.8, 0.32, k);
      }
    }
  }
  return { fixtures, blocked };
}
