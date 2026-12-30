import { expect, it } from 'vitest';
import * as T from 'three';
import { autoRigStaticHumanoidScene, poseAutoRiggedHumanoid } from '../src/lib/character/autoRigHumanoid';
import { chaseView, climbFactor, followTrail, footing, sampleFooting, trailGrade } from '../src/lib/character/trailMotion';
import { strideRate } from '../src/lib/character/groundMotion';

const hill = (x: number, z: number) => .18 * x + .2 * z;
const flat = () => 0;

it('samples in the direction of travel, penalizing climbs more than descents', () => {
  expect(trailGrade(hill, 4, 5, 0, 7)).toBeCloseTo(.2);
  expect(trailGrade(hill, 4, 5, 0, -2)).toBeCloseTo(-.2);
  expect(climbFactor(.2)).toBeLessThan(climbFactor(-.2));
  expect(climbFactor(0)).toBe(1);
});

it.each([30, 60, 120])('holds a world-space boot through midstance at %i Hz and releases on jump', hz => {
  const root = new T.Group();
  root.add(new T.Mesh(new T.BoxGeometry()));
  const rig = autoRigStaticHumanoidScene(root)!;
  const terrain = footing();
  const dt = 1 / hz;
  const speed = 2;
  const positions: number[] = [];
  for (let i = -hz; i <= Math.ceil(hz * .035); i++) {
    const z = i * dt * speed;
    sampleFooting(terrain, flat, 0, z, 0, dt, true);
    poseAutoRiggedHumanoid(rig, { terrain, speed, stridePhase: z * strideRate(speed),
      isJumping: false, isSliding: false, dt, elapsedTime: i * dt + 1 });
    if (Math.abs(z) < .071) {
      const ankle = rig.rightFoot.getWorldPosition(new T.Vector3());
      positions.push(z + ankle.z);
      expect(ankle.y).toBeCloseTo(.09, 1);
    }
  }
  expect(terrain.right.held).toBe(true);
  expect(Math.max(...positions) - Math.min(...positions)).toBeLessThan(.025);
  sampleFooting(terrain, hill, 0, 0, 0, dt, false);
  expect(terrain.right.held).toBe(false);
  expect(terrain.active).toBe(false);
});

it('bends the uphill knee and aligns soles to both slope axes', () => {
  const root = new T.Group();
  root.add(new T.Mesh(new T.BoxGeometry()));
  const rig = autoRigStaticHumanoidScene(root)!;
  const terrain = footing();
  sampleFooting(terrain, hill, 0, 0, 0, .016, true);
  poseAutoRiggedHumanoid(rig, { terrain, speed: 0, dt: .016, elapsedTime: 0, isJumping: false, isSliding: false });
  expect(rig.leftLeg.rotation.x).toBeGreaterThan(rig.rightLeg.rotation.x);
  expect(rig.leftFoot.rotation.z + rig.leftUpLeg.rotation.z).toBeCloseTo(Math.atan(.18));
  expect(rig.leftFoot.rotation.x + rig.leftLeg.rotation.x + rig.leftUpLeg.rotation.x).toBeCloseTo(-Math.atan(.2));
});

it('looks up grades, filters bumps and resets instantly for aiming and teleports', () => {
  const view = chaseView();
  followTrail(view, hill, 0, 1, 0, 0, 1, .016);
  expect(view.lead).toBeCloseTo(.8);
  followTrail(view, hill, 0, 1.2, 0, 0, 1, .016);
  expect(view.height).toBeGreaterThan(1);
  expect(view.height).toBeLessThan(1.2);
  followTrail(view, hill, 0, 5, 0, 0, 1, .016);
  expect(view.height).toBe(5);
  followTrail(view, hill, 0, 5.2, 0, 0, 1, .016, true);
  expect(view).toEqual({height: 5.2, lead: 0});
});

it.each([30, 60, 120])('braces on a sudden stop and recovers to neutral at %i Hz', hz => {
  const root = new T.Group();
  root.add(new T.Mesh(new T.BoxGeometry()));
  const rig = autoRigStaticHumanoidScene(root)!;
  const terrain = footing();
  const dt = 1/hz;
  let elapsedTime = 0;
  function pose(speed: number, lateralVelocity = 0) {
    elapsedTime += dt;
    sampleFooting(terrain, flat, 0, speed * elapsedTime, 0, dt, true);
    poseAutoRiggedHumanoid(rig, { terrain, speed, lateralVelocity, stridePhase: 1.2,
      isJumping: false, isSliding: false, dt, elapsedTime });
  }
  for (let i=0; i<hz/2; i++) pose(7, -4);
  expect(rig.turnWeight).toBeLessThan(-.9);
  expect(rig.hips.position.x).toBeLessThan(0);
  for (let i=0; i<hz/10; i++) pose(0);
  expect(rig.brace).toBeGreaterThan(.35);
  expect(rig.armDrag).toBeLessThan(0);
  expect(rig.hips.position.y).toBeLessThan(rig.restHipsY - .015);
  expect(rig.leftUpLeg.rotation.x).toBeLessThan(rig.rightUpLeg.rotation.x);
  for (let i=0; i<hz; i++) pose(0);
  expect(rig.brace).toBeLessThan(.001);
  expect(Math.abs(rig.turnWeight)).toBeLessThan(.001);
  expect(Math.abs(rig.armDrag)).toBeLessThan(.002);
});
