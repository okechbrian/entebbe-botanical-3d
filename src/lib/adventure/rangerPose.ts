import { MathUtils } from 'three';
import { poseAutoRiggedHumanoid, type AutoRiggedHumanoid } from '../character/autoRigHumanoid';
import { ground, type Player } from './motor';

export function createGait() {
  return { speed: 0, balance: 0, crouch: 0, turn:0, incline:0, look:0, lastFacing:NaN, pace:0 };
}

// The motor owns displacement. Synchronize the legs with distance actually
// travelled, including short steps against a wall and slow bridge crossings.
export function poseExplorer(rig: AutoRiggedHumanoid, p: Player,
  gait: ReturnType<typeof createGait>, dt: number, isSeated=false, isWading=false) {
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
  const u=Math.sin(p.facing)*.45,v=Math.cos(p.facing)*.45;
  const slope=ground(p.x+u,p.z+v)-ground(p.x-u,p.z-v);
  gait.incline=MathUtils.damp(gait.incline,MathUtils.clamp(slope,-.24,.24)*moving,8,dt);
  const gaze=Math.PI-p.yaw-p.facing;
  gait.look=MathUtils.damp(gait.look,Math.sin(gaze)*.36*(1-moving),5,dt);
  poseAutoRiggedHumanoid(rig, {
    speed: speed * 1.42, stridePhase:p.stride, lateralVelocity:gait.turn*3.4, isJumping: !p.grounded && !p.climb && !p.slip,
    isSliding: false, isSeated, isWading, elapsedTime: p.elapsed, dt,
  });
  // Each call starts from the base pose. Never accumulate bone rotations.
  rig.head.rotation.y+=gait.look+.21*gait.turn;
  rig.spine.rotation.y+=.12*gait.turn;
  rig.spine.rotation.x+=.46*gait.incline;
  rig.head.rotation.x-=.3*gait.incline;
  rig.hips.position.y -= .325 * tuck + .09 * climb;
  rig.spine.rotation.x += .72 * tuck + .53 * climb;
  rig.head.rotation.x -= .46 * tuck + .24 * climb;
  const reach = Math.sin(Math.PI * Math.min(1, p.climb * 1.42));
  const swing = Math.sin(p.stride) * .16 * gait.balance;
  for (const side of [1, -1]) {
    const arm = side === 1 ? rig.leftUpperArm : rig.rightUpperArm;
    const thigh = side === 1 ? rig.leftUpLeg : rig.rightUpLeg;
    const shin = side === 1 ? rig.leftLeg : rig.rightLeg;
    arm.rotation.z += side * gait.balance * (1.37 + swing * side);
    arm.rotation.x -= reach * 2.28 + .55 * tuck + .54 * climb;
    thigh.rotation.x -= .94 * tuck + climb * (side === 1 ? 1.45 : .51);
    const lift=Math.max(0,-side*Math.cos(p.stride))*Math.max(0,gait.incline);
    thigh.rotation.x-=lift;
    shin.rotation.x+=1.5*lift;
    shin.rotation.x += 1.83 * tuck + climb * (side === 1 ? 1.36 : .81);
  }
}
