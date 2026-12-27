import { MathUtils } from 'three';
import { locate } from './city';
import type { Driver, Track } from './race';

const { clamp, smoothstep, lerp } = MathUtils;

// The route gates the tuning only. Neither the path nor its heading is
// used to steer the car. Blend out at the district edge and on side roads.
export function drivingWeight(track: Track, v: Driver) {
  if (!track.city || v.d >= 500) return 0;
  const p = track.at(v.d);
  return (1 - smoothstep(v.d, 450, 500)) *
    (1 - smoothstep(Math.hypot(v.x - p.x, v.z - p.z), 9, 25));
}

// Approximate sprung-body response, not measured factory specifications.
// Polo, Premio, Forester, Harrier, HiAce and Prado, in garage order.
const setups = [
  { front: .61, height: .51, spring: 110, damping: 14.8 },
  { front: .6, height: .53, spring: 94, damping: 13.1 },
  { front: .56, height: .61, spring: 112, damping: 15.2 },
  { front: .57, height: .65, spring: 88, damping: 12.8 },
  { front: .52, height: .78, spring: 79, damping: 12.1 },
  { front: .54, height: .77, spring: 82, damping: 12.6 },
];
export const rideSetup = (id: number) => setups[id];

export function steeringRate(input: number, current: number, speed: number) {
  // Unwind and countersteer promptly, but allow short taps at speed.
  if (input * current < 0 || Math.abs(input) < Math.abs(current)) return 6.4;
  return lerp(5.6, 2.7, smoothstep(speed, 3, 25));
}

// Repeatable surface texture in world metres. Following wheels cross the
// same patch later, even after a reset, a U-turn or a change of gear.
export function contactSurface(x: number, z: number, wet: number) {
  const { road, lane } = locate(x, z);
  const edge = Math.abs(lane) - road.width / 2;
  const shoulder = smoothstep(edge, -.13, .62);
  const earth = road.paved ? shoulder : 1;
  const verge = smoothstep(edge, .8, 2.2);
  const ripple = Math.sin(x * 1.76 + z * 2.1) * .52 +
    Math.sin(z * 4.19 - x * 2.95) * .31 + Math.sin(x * 7.9 + z * 5.8) * .17;
  const patch = smoothstep(Math.sin(x * .38 - z * .61) + Math.cos(x * .78 + z * .29), .75, 1.8);
  const bump = ripple * (.004 + earth * .023 + patch * .007) -
    .014 * patch - shoulder * .027 - verge * .023 - (road.paved ? 0 : .014);
  const grip = 1 - earth * (.24 + wet * .13) - verge * .15;
  return { grip, earth, bump };
}

export function lateralGrip(angle: number, earth: number, wet: number) {
  // Progressive breakaway beyond the peak. Loose ground gives way earlier.
  const peak = .16 - .036 * wet - .024 * earth;
  const falloff = smoothstep(Math.abs(angle), peak, peak + .34);
  return Math.tanh(angle * (10.4 - earth * 2.2)) * (1 - (.19 + wet * .08) * falloff);
}
