import { gardensGIS } from './data';
import { ORIGIN_LAT, ORIGIN_LON } from './projection';
import type { ZoneId } from './types';

const EARTH_RADIUS_M = 6371000;

/**
 * Haversine distance in meters between two WGS84 coordinates.
 */
export function haversineMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function distanceFromEntebbeGardensMeters(lat: number, lon: number): number {
  return haversineMeters(lat, lon, ORIGIN_LAT, ORIGIN_LON);
}

export interface TrailSnapResult {
  edgeId: string;
  progress: number;
  snappedX: number;
  snappedZ: number;
  distanceMeters: number;
  zone: ZoneId;
}

/**
 * Project a live phone GPS coordinate (in local ENU meters) onto the nearest mapped trail edge.
 */
export function snapWorldToNearestTrail(x: number, z: number): TrailSnapResult {
  let best: TrailSnapResult = {
    edgeId: gardensGIS.edges[0].id,
    progress: 0.1,
    snappedX: x,
    snappedZ: z,
    distanceMeters: Infinity,
    zone: gardensGIS.edges[0].zone,
  };

  for (const edge of gardensGIS.edges) {
    const pts = edge.points;
    let totalLen = 0;
    const segLens: number[] = [];
    for (let i = 1; i < pts.length; i++) {
      const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      segLens.push(l);
      totalLen += l;
    }
    if (totalLen < 1e-4) continue;

    let accum = 0;
    for (let i = 0; i < segLens.length; i++) {
      const ax = pts[i][0];
      const az = pts[i][1];
      const bx = pts[i + 1][0];
      const bz = pts[i + 1][1];
      const vx = bx - ax;
      const vz = bz - az;
      const lenSq = vx * vx + vz * vz;
      const t = lenSq < 1e-6 ? 0 : Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / lenSq));
      const px = ax + t * vx;
      const pz = az + t * vz;
      const d = Math.hypot(x - px, z - pz);
      if (d < best.distanceMeters) {
        best = {
          edgeId: edge.id,
          progress: Math.max(0.02, Math.min(0.98, (accum + t * segLens[i]) / totalLen)),
          snappedX: px,
          snappedZ: pz,
          distanceMeters: d,
          zone: edge.zone,
        };
      }
      accum += segLens[i];
    }
  }

  return best;
}

/**
 * Compute cardinal direction (N, NE, E, SE, S, SW, W, NW) from (x1, z1) to (x2, z2).
 * Remember: +X = East, +Z = South, -Z = North.
 */
export function getCardinalDirection(
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number
): string {
  const dx = toX - fromX;
  const dz = toZ - fromZ;
  // Bearing degrees clockwise from North (-Z)
  const bearing = ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360;
  const dirs = ['North', 'NE', 'East', 'SE', 'South', 'SW', 'West', 'NW'];
  return dirs[Math.round(bearing / 45) % 8];
}
