import type { ElevationGrid } from './types';

export const ORIGIN_LAT = 0.0630694;
export const ORIGIN_LON = 32.4777172;
const METERS_PER_DEG_LAT = 110574;
const METERS_PER_DEG_LON = 111320 * Math.cos((ORIGIN_LAT * Math.PI) / 180);

/**
 * Project WGS84 latitude/longitude into local ENU meters centered on Entebbe Botanical Gardens.
 * +X points East (towards Lake Victoria), +Z points South.
 */
export function latLonToENU(lat: number, lon: number): [number, number] {
  const x = (lon - ORIGIN_LON) * METERS_PER_DEG_LON;
  const z = -(lat - ORIGIN_LAT) * METERS_PER_DEG_LAT;
  return [Number(x.toFixed(2)), Number(z.toFixed(2))];
}

/**
 * Inverse projection from local ENU meters back to WGS84 latitude/longitude.
 */
export function enuToLatLon(x: number, z: number): { lat: number; lon: number } {
  return {
    lat: Number((ORIGIN_LAT - z / METERS_PER_DEG_LAT).toFixed(7)),
    lon: Number((ORIGIN_LON + x / METERS_PER_DEG_LON).toFixed(7)),
  };
}

/**
 * Bilinearly interpolate smoothed terrain height (meters above Lake Victoria surface) at world (x, z).
 * Ensures gentle walkable slopes on trails while preserving the peninsula hill-to-lake gradient.
 */
export function sampleElevation(x: number, z: number, grid: ElevationGrid): number {
  const u = Math.max(0, Math.min(1, (x - grid.minX) / (grid.maxX - grid.minX)));
  const v = Math.max(0, Math.min(1, (z - grid.minZ) / (grid.maxZ - grid.minZ)));

  const colF = u * (grid.cols - 1);
  const rowF = v * (grid.rows - 1);
  const c0 = Math.floor(colF);
  const r0 = Math.floor(rowF);
  const c1 = Math.min(grid.cols - 1, c0 + 1);
  const r1 = Math.min(grid.rows - 1, r0 + 1);
  const tx = colF - c0;
  const tz = rowF - r0;

  const h00 = grid.heights[r0 * grid.cols + c0] ?? 1;
  const h10 = grid.heights[r0 * grid.cols + c1] ?? 1;
  const h01 = grid.heights[r1 * grid.cols + c0] ?? 1;
  const h11 = grid.heights[r1 * grid.cols + c1] ?? 1;

  const top = h00 * (1 - tx) + h10 * tx;
  const bot = h01 * (1 - tx) + h11 * tx;
  const raw = top * (1 - tz) + bot * tz;

  // Scale DEM relief subtly (0.38x) so steep Entebbe hill edges stay comfortable for Temple Run traversal
  // and clamp lake-edge heights gently near water level.
  const shorelineDecay = x > 260 ? Math.max(0.15, 1 - (x - 260) / 220) : 1;
  return Number((Math.min(18, raw * 0.32) * shorelineDecay + 0.35).toFixed(3));
}

export function pointInPolygon2D(x: number, z: number, poly: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0];
    const zi = poly[i][1];
    const xj = poly[j][0];
    const zj = poly[j][1];
    const intersect =
      zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}
