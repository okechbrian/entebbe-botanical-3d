import map from '../../../public/rally/entebbe-drive.json';

type DemGrid = {
  x0: number;
  z0: number;
  step: number;
  cols: number;
  rows: number;
  values: number[];
};

const dem: DemGrid | undefined = (map as unknown as { dem?: DemGrid }).dem;

// Illustrative Kitooro ridge, in metres, not survey data. A continuous
// profile across junctions keeps every approach at exactly the same level.
// The 500 m station falls between spine nodes 12 and 13 (z ≈ -437).
export const reliefEnd = -437;

export function elevation(z: number) {
  if (z <= reliefEnd || z >= 20) return 0;
  // A lower, asymmetric second rise beyond the market. Keep the valley
  // level at the junction and meet the existing flat district tangentially.
  if (z < -280) {
    const t = z < -365 ? (z - reliefEnd) / (-365 - reliefEnd) : (-280 - z) / 85;
    return 3.05 * t * t * (3 - 2 * t);
  }
  if (z <= -270) return 0;
  const u = z < -100 ? (z + 270) / 170 : (20 - z) / 120;
  return 5.2 * u * u * (3 - 2 * u);
}

/**
 * Full 2D terrain elevation across Entebbe:
 * - Preserves the exact Kitooro/Kiwafu profile (`elevation(z)`) for x <= 260.
 * - Blends smoothly into the surveyed Copernicus 30m DEM across Entebbe Hill,
 *   Central Entebbe, Berkeley Road, Victoria Mall, and Entebbe Botanical Gardens (x > 260).
 */
export function terrainHeight(x: number, z: number): number {
  const base = elevation(z);
  if (!dem || x <= 260) return base;
  const maxX = dem.x0 + (dem.cols - 1) * dem.step;
  const maxZ = dem.z0 + (dem.rows - 1) * dem.step;
  if (z < dem.z0 || z > maxZ || x > maxX + 180) return base;

  // Smooth C1 ramp in from x=260..520 and soft shore fade east of Botanical Beach (x>2040)
  const inT = Math.max(0, Math.min(1, (x - 260) / 260));
  const blendIn = inT * inT * (3 - 2 * inT);
  const outT = Math.max(0, Math.min(1, (maxX + 120 - x) / 180));
  const blendOut = outT * outT * (3 - 2 * outT);

  const fx = Math.max(0, Math.min(dem.cols - 1.0001, (x - dem.x0) / dem.step));
  const fz = Math.max(0, Math.min(dem.rows - 1.0001, (z - dem.z0) / dem.step));
  const c0 = Math.floor(fx);
  const r0 = Math.floor(fz);
  const tx = fx - c0;
  const tz = fz - r0;
  const v00 = dem.values[r0 * dem.cols + c0];
  const v10 = dem.values[r0 * dem.cols + c0 + 1];
  const v01 = dem.values[(r0 + 1) * dem.cols + c0];
  const v11 = dem.values[(r0 + 1) * dem.cols + c0 + 1];
  const h = (v00 * (1 - tx) + v10 * tx) * (1 - tz) + (v01 * (1 - tx) + v11 * tx) * tz;
  return base + h * blendIn * blendOut;
}

export function slope(z: number) {
  return (elevation(z + 1.25) - elevation(z - 1.25)) / 2.5;
}
