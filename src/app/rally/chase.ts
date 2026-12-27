import { MathUtils, type Vector3 } from 'three';
import type { Driver } from './race';
import type { City } from './city';

export function chaseResponse(v: Pick<Driver, 'district' | 'speed' | 'lock' | 'spin' | 'side' | 'skid'>, dt: number) {
  const { smoothstep, clamp, lerp } = MathUtils;
  const cruise = clamp(v.spin * 1.28 + v.side * .15, -2.05, 2.05) * smoothstep(v.speed, 1, 32);
  const motion = smoothstep(v.speed, 1.5, 14);
  // Preview the steering input, but favour actual travel during a slide.
  const yaw = (v.lock * 2.4 + v.spin * 1.45) * (1 - .6 * v.skid);
  const lead = motion * clamp(yaw + v.side * .18, -1.9, 1.9);
  const turn = motion * clamp(Math.abs(v.spin) + Math.abs(v.lock) * 2, 0, 1);
  return {
    lead: lerp(cruise, lead, v.district),
    arm: 1 - Math.exp(-dt * lerp(8.2, 10.5 + turn * 4, v.district)),
    target: 1 - Math.exp(-dt * lerp(11.8, 14 + turn * 4, v.district)),
  };
}

// Clip the damped boom in plan view, not the car. Probe both sides of
// the near plane so a wall corner can't pass between camera and target.
export function clearChase(
  city: Pick<City, 'contacts'>, car: Vector3, eye: Vector3, target: Vector3,
  previous: number, dt: number,
) {
  const dx = eye.x - car.x, dz = eye.z - car.z;
  const length = Math.hypot(dx, dz);
  if (length < 0.001) return 1;
  const ux = dx / length, uz = dz / length;
  let clear = length;
  // Contacts are indexed with a four-metre margin. Two samples cover
  // the whole boom, including the extension at speed.
  for (const f of [0.25, 0.75]) {
    for (const wall of city.contacts(car.x + dx * f, car.z + dz * f)) {
      const ax = wall.x - car.x, az = wall.z - car.z;
      const bx = wall.endX - car.x, bz = wall.endZ - car.z;
      const a = ax * uz - az * ux, b = bx * uz - bz * ux;
      if (Math.min(a, b) > 0.48 || Math.max(a, b) < -0.48) continue;
      const start = ax * ux + az * uz, end = bx * ux + bz * uz;
      // Intersect the wall segment with the full width of the swept arm.
      const t0 = a === b ? 0 : (-0.48 - a) / (b - a);
      const t1 = a === b ? 1 : (0.48 - a) / (b - a);
      const p = start + (end - start) * Math.max(0, Math.min(t0, t1));
      const q = start + (end - start) * Math.min(1, Math.max(t0, t1));
      if (Math.max(p, q) > 0) clear = Math.min(clear, Math.min(p, q) - 0.65);
    }
  }
  // Pull in immediately, then ease out. At very short range look down
  // over the roof so reverse remains useful against a shop wall.
  const ratio = Math.min(Math.max(0, clear / length), 1 - (1 - previous) * Math.exp(-4 * dt));
  eye.x = car.x + dx * ratio;
  eye.z = car.z + dz * ratio;
  eye.y += (1 - ratio) * 2.65;
  // Shorten the forward look faster than the arm. Otherwise, when the
  // camera rises, a distant target pushes the car below the lower edge.
  target.lerp(car, 0.979 * (1 - ratio ** 4));
  return ratio;
}
