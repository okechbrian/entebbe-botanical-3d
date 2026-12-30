import { gardensGIS, ENTRY_GATES } from './data';
import { pointInPolygon2D } from './projection';
import { samplePolylineAtProgress } from './splineMath';
import { classifySurfaceAtPoint, type ParkHydrologyState } from '../weather/hydrology';

// The drawn park perimeter cuts across several paths. Include the rendered
// curves as well as the survey lines so leaving Auto is safe even on a bend.
const paths = gardensGIS.edges.flatMap(edge => {
  const count = Math.ceil(edge.length / 4);
  const curve = Array.from({ length: count + 1 }, (_, i) => {
    const { x, z } = samplePolylineAtProgress(edge.points, i / count);
    return [x, z];
  });
  return [edge.points, curve].flatMap(points => points.slice(1).map(([x, z], i) => {
    const [ax, az] = points[i];
    const dx = x - ax, dz = z - az;
    return { ax, az, dx, dz, lengthSq: dx * dx + dz * dz || 1 };
  }));
});

export function trailDistance(x: number, z: number) {
  let best = Infinity;
  for (const p of paths) {
    const u = x - p.ax, v = z - p.az;
    const t = Math.max(0, Math.min(1, (u * p.dx + v * p.dz) / p.lengthSq));
    best = Math.min(best, (u - p.dx * t) ** 2 + (v - p.dz * t) ** 2);
  }
  return Math.sqrt(best);
}

export function roamSurface(x: number, z: number, hydro: ParkHydrologyState) {
  const distance = trailDistance(x, z);
  const surface = classifySurfaceAtPoint(x, z, hydro, distance);
  const inside = distance <= 5 || pointInPolygon2D(x, z, gardensGIS.parkBoundary)
    || ENTRY_GATES.some(g => Math.hypot(x - g.x, z - g.z) <= 6);
  return { ...surface, blocked: !inside || surface.blocked };
}

// Called once per frame with a normalized direction and a capped time step.
export function walkGarden(x: number, z: number, ux: number, uz: number,
  speed: number, delta: number, hydro: ParkHydrologyState) {
  const ground = roamSurface(x, z, hydro);
  const distance = speed * Math.min(delta, 0.05) * ground.speedMultiplier;
  const dx = ux * distance, dz = uz * distance;
  const ahead = roamSurface(x + dx, z + dz, hydro);
  const water = ahead.surface === 'deep_water';
  const wading = ground.surface === 'shallow_water';
  if (!ahead.blocked) return { x: x + dx, z: z + dz, speed: Math.hypot(dx, dz) / (delta || 1), water, wading };
  // Slide along the perimeter, including when a component is exactly zero.
  if (dx && !roamSurface(x + dx, z, hydro).blocked)
    return { x: x + dx, z, speed: Math.abs(dx) / delta, water, wading };
  if (dz && !roamSurface(x, z + dz, hydro).blocked)
    return { x, z: z + dz, speed: Math.abs(dz) / delta, water, wading };
  return { x, z, speed: 0, water, wading };
}

export function safeRoamStart(x: number, z: number, hydro: ParkHydrologyState) {
  if (!roamSurface(x, z, hydro).blocked) return { x, z };
  // A weather change can submerge the player's current position.
  const distance = (p: { x: number; z: number }) => Math.hypot(p.x - x, p.z - z);
  const safe = [...gardensGIS.nodes].sort((a, b) => distance(a) - distance(b))
    .find(n => !roamSurface(n.x, n.z, hydro).blocked);
  return safe ? { x: safe.x, z: safe.z } : { x, z };
}
