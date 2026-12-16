export interface SampledPathPoint {
  x: number;
  z: number;
  tx: number; // unit forward tangent X
  tz: number; // unit forward tangent Z
  rx: number; // unit right vector X (when facing forward along T)
  rz: number; // unit right vector Z
  heading: number; // atan2(tx, tz)
}

/**
 * Sample a polyline [x, z][] at normalized progress t in [0, 1] with smooth tangent interpolation.
 * In our coordinate system (+X east, +Z south, +Y up):
 * Forward T = (tx, 0, tz). Looking along T, Right = T x Up = (-tz, 0, tx).
 * Verify: T = (0, 0, 1) (South) -> Right = (-1, 0, 0) (West, which is to the right when facing South!).
 */
export function samplePolylineAtProgress(
  points: [number, number][],
  progress: number
): SampledPathPoint {
  if (points.length === 0) {
    return { x: 0, z: 0, tx: 0, tz: 1, rx: -1, rz: 0, heading: 0 };
  }
  if (points.length === 1) {
    return { x: points[0][0], z: points[0][1], tx: 0, tz: 1, rx: -1, rz: 0, heading: 0 };
  }

  const segLens: number[] = [];
  let totalLen = 0;
  for (let i = 1; i < points.length; i++) {
    const l = Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
    segLens.push(l);
    totalLen += l;
  }

  if (totalLen < 1e-5) {
    return { x: points[0][0], z: points[0][1], tx: 0, tz: 1, rx: -1, rz: 0, heading: 0 };
  }

  const targetDist = Math.max(0, Math.min(1, progress)) * totalLen;
  let accum = 0;
  let segIdx = segLens.length - 1;
  let localT = 1;

  for (let i = 0; i < segLens.length; i++) {
    if (accum + segLens[i] >= targetDist || i === segLens.length - 1) {
      segIdx = i;
      localT = segLens[i] > 1e-6 ? (targetDist - accum) / segLens[i] : 0;
      break;
    }
    accum += segLens[i];
  }

  const a = points[segIdx];
  const b = points[segIdx + 1];
  const x = a[0] + (b[0] - a[0]) * localT;
  const z = a[1] + (b[1] - a[1]) * localT;

  // Smooth tangent across segment boundary near corners
  const segDx = b[0] - a[0];
  const segDz = b[1] - a[1];
  const segLen = Math.hypot(segDx, segDz) || 1;
  let tx = segDx / segLen;
  let tz = segDz / segLen;

  if (localT < 0.25 && segIdx > 0) {
    const pPrev = points[segIdx - 1];
    const pdx = a[0] - pPrev[0];
    const pdz = a[1] - pPrev[1];
    const plen = Math.hypot(pdx, pdz) || 1;
    const w = (0.25 - localT) / 0.5; // up to 0.5 blend at vertex
    tx = tx * (1 - w) + (pdx / plen) * w;
    tz = tz * (1 - w) + (pdz / plen) * w;
  } else if (localT > 0.75 && segIdx < segLens.length - 1) {
    const pNext = points[segIdx + 2];
    const ndx = pNext[0] - b[0];
    const ndz = pNext[1] - b[1];
    const nlen = Math.hypot(ndx, ndz) || 1;
    const w = (localT - 0.75) / 0.5;
    tx = tx * (1 - w) + (ndx / nlen) * w;
    tz = tz * (1 - w) + (ndz / nlen) * w;
  }

  const tNorm = Math.hypot(tx, tz) || 1;
  tx /= tNorm;
  tz /= tNorm;

  const rx = -tz;
  const rz = tx;
  const heading = Math.atan2(tx, tz);

  return { x, z, tx, tz, rx, rz, heading };
}

export const LANE_WIDTH_METERS = 1.35;

/**
 * Offset a sampled path point laterally by lane (-1 = left, 0 = center, +1 = right, or smooth float).
 */
export function getLaneWorldXZ(sample: SampledPathPoint, laneOffset: number): [number, number] {
  const offsetMeters = laneOffset * LANE_WIDTH_METERS;
  return [
    sample.x + sample.rx * offsetMeters,
    sample.z + sample.rz * offsetMeters,
  ];
}
