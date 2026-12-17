import * as THREE from 'three';

export interface SampledPathPoint {
  x: number;
  z: number;
  tx: number; // unit forward tangent X
  tz: number; // unit forward tangent Z
  rx: number; // unit right vector X (when facing forward along T)
  rz: number; // unit right vector Z
  heading: number; // atan2(tx, tz)
}

const curveCache = new WeakMap<[number, number][], THREE.CatmullRomCurve3>();

function getCentripetalCurve(points: [number, number][]): THREE.CatmullRomCurve3 | null {
  if (points.length < 3) return null;
  let cached = curveCache.get(points);
  if (!cached) {
    // Deduplicate near-coincident consecutive points to keep centripetal parameterization finite
    const vecs: THREE.Vector3[] = [];
    for (const p of points) {
      const prev = vecs[vecs.length - 1];
      if (!prev || Math.hypot(p[0] - prev.x, p[1] - prev.z) > 0.25) {
        vecs.push(new THREE.Vector3(p[0], 0, p[1]));
      }
    }
    if (vecs.length < 3) return null;
    cached = new THREE.CatmullRomCurve3(vecs, false, 'centripetal', 0.5);
    curveCache.set(points, cached);
  }
  return cached;
}

/**
 * Sample a trail polyline [x, z][] at normalized arc-length progress t in [0, 1].
 * Uses cached centripetal Catmull-Rom splines (C1-smooth corners without overshoot loops)
 * for multi-vertex trails, falling back cleanly to exact linear tangents for 2-point segments.
 *
 * Coordinate convention: +X East, +Z South, +Y Up.
 * Forward T = (tx, 0, tz), Right R = T x Up = (-tz, 0, tx).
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

  const u = Math.max(0, Math.min(1, progress));
  const curve = getCentripetalCurve(points);
  if (curve) {
    const pt = curve.getPointAt(u);
    const tan = curve.getTangentAt(u);
    const tNorm = Math.hypot(tan.x, tan.z) || 1;
    const tx = tan.x / tNorm;
    const tz = tan.z / tNorm;
    const rx = -tz;
    const rz = tx;
    return {
      x: pt.x,
      z: pt.z,
      tx,
      tz,
      rx,
      rz,
      heading: Math.atan2(tx, tz),
    };
  }

  // Exact 2-point segment
  const a = points[0];
  const b = points[points.length - 1];
  const x = a[0] + (b[0] - a[0]) * u;
  const z = a[1] + (b[1] - a[1]) * u;
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const len = Math.hypot(dx, dz) || 1;
  const tx = dx / len;
  const tz = dz / len;
  const rx = -tz;
  const rz = tx;
  return {
    x,
    z,
    tx,
    tz,
    rx,
    rz,
    heading: Math.atan2(tx, tz),
  };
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

/**
 * Frame-rate independent exponential smoothing factor: 1 - exp(-lambda * dt).
 */
export function expDampFactor(lambda: number, dt: number): number {
  return 1 - Math.exp(-lambda * Math.max(0, dt));
}
