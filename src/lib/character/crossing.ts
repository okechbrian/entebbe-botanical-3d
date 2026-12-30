// A game-only raised swimming lane along lakeshore edge e13. The lake
// boundary, GIS elevations and live location coordinates remain untouched.
import { MathUtils } from 'three';
export const lane = { x: 290.5, z: 73, yaw: .24, halfWidth: 3.8, halfLength: 11,
  edge: 'e13', deck: 5.4, water: 5.09, apron: 8 };
const c = Math.cos(lane.yaw), s = Math.sin(lane.yaw);

export function rimDistance(x: number, z: number) {
  const dx=x-lane.x, dz=z-lane.z;
  return Math.min(lane.halfWidth-Math.abs(dx*c-dz*s),lane.halfLength-Math.abs(dx*s+dz*c));
}

export function deckHeight(d: number, ground: number) {
  return MathUtils.lerp(ground, lane.deck, MathUtils.smoothstep(d,-lane.apron,-.75));
}

export function crossingHeight(d: number, ground: number) {
  return deckHeight(d,ground) - (lane.deck-lane.water+.87)*MathUtils.smoothstep(d,0,.65);
}

export function crossingSpeed(d: number, speed: number) {
  if (d < -5 || speed === 0) return speed;
  const cap = MathUtils.lerp(1.35,2.55,MathUtils.smoothstep(d,.6,2));
  return MathUtils.lerp(speed, Math.min(speed,cap), MathUtils.smoothstep(d,-5,-.8));
}

export function crossingExit(x: number, z: number, heading: number) {
  return rimDistance(x+.08*Math.sin(heading),z+.08*Math.cos(heading)) < rimDistance(x,z);
}
