import { crossingExit, rimDistance } from '../character/crossing';
import { footing, sampleFooting } from '../character/trailMotion';
import { jumpPhase } from '../character/fieldMotion';
import { MathUtils } from 'three';
import { poseAutoRiggedHumanoid, type AutoRiggedHumanoid } from '../character/autoRigHumanoid';
import { deck, ground, origin, root, type Player } from './motor';

export function createGait() {
  return { terrain: footing(), speed: 0, balance: 0, crouch: 0, turn:0, look:0, lastFacing:NaN, pace:0 };
}

// The motor owns displacement. Synchronize the legs with distance actually
// travelled, including short steps against a wall and slow bridge crossings.
export function poseExplorer(rig: AutoRiggedHumanoid, p: Player,
  gait: ReturnType<typeof createGait>, dt: number, isSeated=false, isWading=false, swimTilt=0) {
  const climb = Math.sin(Math.PI * p.climb);
  const landing = Math.sin(Math.PI * p.landing / .24);
  gait.crouch = MathUtils.damp(gait.crouch, Number(p.low), 24, dt);
  gait.balance = MathUtils.damp(gait.balance, Number(p.balancing || p.slip > 0), 12, dt);
  const tuck = gait.crouch + .26 * landing;
  dt=Math.min(.1,dt);
  gait.pace=MathUtils.damp(gait.pace,gait.speed,18,dt);
  const speed=gait.pace;
  const turn=p.facing-gait.lastFacing;
  gait.lastFacing=p.facing;
  const rate=Number.isFinite(turn)?Math.atan2(Math.sin(turn),Math.cos(turn))/Math.max(.001,dt):0;
  const moving=Math.min(1,speed/4)*Number(p.grounded&&!isSeated&&!p.balancing);
  gait.turn=MathUtils.damp(gait.turn,MathUtils.clamp(rate/6,-1,1)*moving,10,dt);
  const rim=rimDistance(origin.x+p.x,origin.z+p.z);
  const standing = rim<-.65 && p.grounded && !p.climb && !p.slip && !p.balancing && !p.low && !isSeated;
  sampleFooting(gait.terrain, ground, p.x, p.z, p.facing, dt, standing && Math.abs(ground(p.x,p.z)-p.y)<.12);
  const gaze=Math.PI-p.yaw-p.facing;
  gait.look=MathUtils.damp(gait.look,Math.sin(gaze)*.36*(1-moving),5,dt);
  const timeToRoot = p.vz ? (root - p.z) / p.vz : Infinity;
  const face=p.toZ>-13?-10:-23;
  const direction=p.toZ>-13?-1:1;
  poseAutoRiggedHumanoid(rig, {
    swimTilt, rim, exiting:rim>-.65 && crossingExit(origin.x+p.x,origin.z+p.z,p.facing),
    climbPhase:p.climb,
    contact:p.climb ? {distance:(face-p.z)*direction,height:deck-p.y}
      : !p.grounded && Math.abs(p.z-root)<2 ? {distance:(root-p.z)*Math.cos(p.facing),height:.6-p.y} : undefined,
    vault: timeToRoot >= 0 && timeToRoot < .62 && Math.abs(p.x + p.vx * timeToRoot) < 3,
    stumble: p.slip > 0 || p.stumble > 0,
    resetTraversal: (rim>-.65 && p.grounded) || !!(p.climb || p.gliding || p.balancing || p.low),
    balance: Math.max(gait.balance, climb, Number(p.gliding)),
    expression: p.aim ? 'wildlife_awe' : p.low || p.balancing ? 'sprint_focus' : undefined,
    jumpPhase: p.gliding || p.climb || p.slip ? undefined : jumpPhase(p.vy, 7.2),
    terrain: gait.terrain, speed, stridePhase:p.stride, lateralVelocity:gait.turn*3.4, isJumping: !p.grounded && !p.climb && !p.slip,
    isSliding: false, isSeated, isWading, elapsedTime: p.elapsed, dt,
  });
  if(p.climb || (rim>-.65 && p.grounded)) return;
  // Each call starts from the base pose. Never accumulate bone rotations.
  rig.head.rotation.y+=gait.look;
  rig.hips.position.y -= .325 * tuck;
  rig.spine.rotation.x += .72 * tuck;
  rig.head.rotation.x -= .46 * tuck;
  const swing = Math.sin(p.stride) * .16 * gait.balance;
  for (const side of [1, -1]) {
    const arm = side === 1 ? rig.leftUpperArm : rig.rightUpperArm;
    const thigh = side === 1 ? rig.leftUpLeg : rig.rightUpLeg;
    const shin = side === 1 ? rig.leftLeg : rig.rightLeg;
    arm.rotation.z += side * gait.balance * (1.37 + swing * side);
    arm.rotation.x -= .55 * tuck;
    thigh.rotation.x -= .94 * tuck;
    shin.rotation.x += 1.83 * tuck;
  }
}
