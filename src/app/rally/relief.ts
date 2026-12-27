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

export function slope(z: number) {
  return (elevation(z + 1.25) - elevation(z - 1.25)) / 2.5;
}
