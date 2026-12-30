import { MathUtils } from 'three';
import type { AutoRiggedHumanoid } from './autoRigHumanoid';
import { strideRate } from './groundMotion';

type Height = (x: number, z: number) => number;
const { clamp, damp, lerp, smoothstep } = MathUtils;

export function trailGrade(height: Height, x: number, z: number, dx: number, dz: number) {
  const distance = Math.hypot(dx, dz);
  if (distance < .001) return 0;
  const u = dx * .5 / distance, v = dz * .5 / distance;
  return clamp(height(x + u, z + v) - height(x - u, z - v), -.32, .32);
}

export function climbFactor(grade: number) {
  return 1 - .85 * Math.max(0, grade) - .35 * Math.max(0, -grade - .12);
}

function boot() { return { x: 0, z: 0, held: false }; }
export function footing() {
  return { left: boot(), right: boot(), x: 0, z: 0, yaw: 0, grade: 0, cross: 0, active: false };
}
type Footing = ReturnType<typeof footing>;

export function sampleFooting(f: Footing, height: Height, x: number, z: number,
  yaw: number, dt: number, grounded: boolean) {
  if (!grounded || !f.active || Math.hypot(x - f.x, z - f.z) > 1 ||
      Math.cos(yaw - f.yaw) < .8) f.left.held = f.right.held = false;
  f.x = x; f.z = z; f.yaw = yaw;
  const s = Math.sin(yaw), c = Math.cos(yaw);
  const grade = grounded ? trailGrade(height, x, z, s, c) : 0;
  const cross = grounded ? trailGrade(height, x, z, c, -s) : 0;
  f.grade = f.active ? damp(f.grade, grade, 18, dt) : grade;
  f.cross = f.active ? damp(f.cross, cross, 18, dt) : cross;
  f.active = grounded;
}

// Solve the leg in its sagittal plane. The shin points slightly backwards
// in the bind pose, so remove that angle again before applying the knee.
export function plantFeet(rig: AutoRiggedHumanoid, f: Footing, speed: number, weight: number, brace = 0) {
  if (!f.active || weight <= 0) return;
  const s = Math.sin(f.yaw), c = Math.cos(f.yaw);
  const scale = rig.restHipsY / .78;
  const move = rig.curMoveBlend;
  const rate = strideRate(speed);
  const sin = Math.sin(rig.stridePhase), cos = Math.cos(rig.stridePhase);
  const upper = -rig.leftLeg.position.y;
  const lower = Math.hypot(rig.leftFoot.position.y, rig.leftFoot.position.z);
  const rest = Math.atan2(-rig.leftFoot.position.z, -rig.leftFoot.position.y);
  rig.hips.position.y -= weight * scale * (.14 * Math.abs(f.cross) + .022 * move);
  rig.spine.rotation.x += f.grade * .48 * move * weight;
  rig.head.rotation.x -= f.grade * .32 * move * weight;
  for (let side = -1; side <= 1; side += 2) {
    const left = side === 1;
    const foot = left ? rig.leftFoot : rig.rightFoot;
    const thigh = left ? rig.leftUpLeg : rig.rightUpLeg;
    const shin = left ? rig.leftLeg : rig.rightLeg;
    const anchor = left ? f.left : f.right;
    const lateral = side * .14 * scale;
    // At running speeds support occupies a smaller fraction of the cycle.
    const start = .08 + .72 * smoothstep(speed, 2, 9);
    const contact = weight * lerp(1, smoothstep(-side * cos, start, .97), move);
    // Finish with a staggered stance, then draw the trailing boot under
    // the pelvis as the stop settles. Leave a held support foot anchored.
    const advance = clamp(side * sin / rate, -.26, .26) * move
      + side * rig.leadFoot * .18 * brace * (1 - move);
    const x = f.x + lateral * c, z = f.z - lateral * s;
    if (contact < .05 || !anchor.held || move < .75) {
      anchor.x = x + s * advance;
      anchor.z = z + c * advance;
      anchor.held = contact >= .05 && move >= .75;
    }
    // Release at the limit of anatomical reach during boosts and sharp turns.
    const reach = clamp((anchor.x - x) * s + (anchor.z - z) * c, -.29, .29);
    const down = rig.hips.position.y + thigh.position.y - .09 * scale
      - f.grade * reach - lateral * (f.cross - rig.hips.rotation.z);
    const forward = reach + foot.position.z;
    const knee = Math.max(rest, Math.acos(clamp((down * down + forward * forward - upper * upper - lower * lower)
      / (2 * upper * lower), -1, 1)));
    const hip = Math.atan2(-forward, down) - Math.atan2(lower * Math.sin(knee), upper + lower * Math.cos(knee));
    const clearance = Math.max(0, f.grade) * Math.max(0, side * cos) * move * weight;
    thigh.rotation.x = lerp(thigh.rotation.x - clearance, hip, contact);
    shin.rotation.x = lerp(shin.rotation.x + 1.4 * clearance, knee - rest, contact);
    foot.rotation.x = lerp(foot.rotation.x, -Math.atan(f.grade) - hip - knee + rest, contact);
    foot.rotation.z = contact * (Math.atan(f.cross) - thigh.rotation.z - rig.hips.rotation.z);
  }
}

export function chaseView() { return { height: NaN, lead: 0 }; }

// Filter vertical motion separately from the orbit so turning remains immediate.
export function followTrail(view: ReturnType<typeof chaseView>, height: Height,
  x: number, y: number, z: number, dx: number, dz: number, dt: number, steady = false) {
  const snap = !Number.isFinite(view.height) || Math.abs(y - view.height) > 2 || steady;
  const ahead = clamp(height(x + dx * 4, z + dz * 4) - height(x, z), -1, 1);
  view.lead = steady ? 0 : snap ? ahead : damp(view.lead, ahead, 5, dt);
  view.height = snap ? y : y + clamp(damp(view.height, y, 10, dt) - y, -.32, .32);
  return view;
}
