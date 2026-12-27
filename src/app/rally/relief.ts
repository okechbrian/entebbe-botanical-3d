// Illustrative Kitooro ridge, in metres, not survey data. A continuous
// profile across junctions keeps every approach at exactly the same level.
export function elevation(z: number) {
  if (z <= -270 || z >= 20) return 0;
  const u = z < -100 ? (z + 270) / 170 : (20 - z) / 120;
  return 5.2 * u * u * (3 - 2 * u);
}

export function slope(z: number) {
  return (elevation(z + 1.25) - elevation(z - 1.25)) / 2.5;
}
