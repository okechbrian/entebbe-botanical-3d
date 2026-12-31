import { buildings, locate, roadGrade, streets, type City, type Street } from './city';
import { insideLot } from './streetscape';
import type { ChassisSpec, Wall } from './race';

type Point = { x: number; z: number };
export type RoadPose = Point & { yaw: number; street: Street };
type Leg = { road: Street; forward: boolean; from: Point; travelled: number };

function distance(p: Point, wall: Wall) {
  const dx = wall.endX - wall.x, dz = wall.endZ - wall.z;
  const t = ((p.x-wall.x)*dx + (p.z-wall.z)*dz) / (dx*dx + dz*dz || 1);
  const u = Math.max(0, Math.min(1, t));
  return Math.hypot(p.x-wall.x-u*dx, p.z-wall.z-u*dz);
}

// A circle enclosing the full chassis, including the wall contact margin.
// Gate clearance exceeds the 4 m margin of the normal contact index.
export function recoveryRadius(spec: ChassisSpec) {
  return Math.hypot(spec.contact + spec.width, spec.width) + .145;
}

export function clearRoad(city: City, p: Point, radius: number) {
  return city.gates.every(g => distance(p,g) >= 4 + radius) &&
    city.contacts(p.x,p.z).every(w => distance(p,w) > radius) &&
    !buildings.some(b => insideLot(p.x,p.z,b));
}

// Only follow streets sharing a mapped endpoint. A nearby parallel road
// can be on the other side of a building or a perimeter wall.
function* candidates(first: Leg) {
  const queue = [first];
  const visited = new Set<Street>();
  for (const leg of queue) {
    const {road, forward, from, travelled} = leg;
    if (visited.has(road)) continue;
    visited.add(road);
    const end = forward ? {x:road.endX, z:road.endZ} : road;
    const length = Math.hypot(end.x-from.x, end.z-from.z);
    const yaw = -road.heading + (forward ? 0 : Math.PI);
    for (let d = 1; d < length && travelled+d <= 60; d++) {
      yield { street:road, yaw, x:from.x-Math.sin(yaw)*d, z:from.z+Math.cos(yaw)*d };
    }
    if (travelled + length >= 60) continue;
    for (const next of streets) {
      if (visited.has(next)) continue;
      const starts = next.x === end.x && next.z === end.z;
      if (starts || (next.endX === end.x && next.endZ === end.z)) {
        queue.push({ road:next, forward:starts, from:end, travelled:travelled+length });
      }
    }
  }
}

export function recoveryPose(
  city: City, player: Point & {yaw:number}, radius: number,
  occupied: (x:number,z:number) => boolean, fallback?: RoadPose,
): RoadPose | undefined {
  const usable = (p: RoadPose) => {
    if (occupied(p.x,p.z) || !clearRoad(city,p,radius)) return false;
    // Leave space to accelerate without immediately striking a wall or another car.
    const dx = -Math.sin(p.yaw), dz = Math.cos(p.yaw);
    const x = p.x + dx*2, z = p.z + dz*2;
    // Some ends straddle the edge of the elevation survey (notably Church Road).
    // Reject steep launch points and abrupt grade changes along the exit.
    return Math.abs(roadGrade(p.x, p.z, dx, dz, 1.25)) < .25 &&
      Math.abs(roadGrade(x, z, dx, dz, 1.25)) < .25 &&
      !occupied(x, z) && city.contacts(x, z).every(w => distance({ x, z }, w) > radius);
  };
  const hit = locate(player.x,player.z);
  const forward = Math.cos(player.yaw + hit.road.heading) >= 0;
  const current = { x:hit.x, z:hit.z, street:hit.road, yaw:-hit.road.heading+(forward ? 0 : Math.PI) };
  let gate: City['gates'][number] | undefined;
  let nearest = 4 + radius;
  for (const candidate of city.gates) {
    const gap = Math.min(distance(player, candidate), distance(hit, candidate));
    if (gap < nearest) {
      nearest = gap;
      gate = candidate;
    }
  }
  if (gate) {
    const from = {x:(gate.x+gate.endX)/2, z:(gate.z+gate.endZ)/2};
    for (const p of candidates({road:gate.road, forward:gate.start, from, travelled:0})) {
      if (usable(p)) return p;
    }
  } else {
    if (usable(current)) return current;
    for (const direction of [forward,!forward]) {
      for (const p of candidates({road:hit.road, forward:direction, from:hit, travelled:0})) {
        if (usable(p)) return p;
      }
    }
  }
  if (fallback && usable(fallback)) return fallback;
}
