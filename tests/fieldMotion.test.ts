import { expect, it } from 'vitest';
import { Color, InstancedMesh, Matrix4 } from 'three';
import { sampleGait, jumpPhase, sampleJump } from '../src/lib/character/fieldMotion';
import { nearbyInstances } from '../src/lib/geometry/nearbyInstances';

it('loops the two captured gaits and blends each joint at matching foot phases', () => {
  const read = (phase: number, blend: number) => {
    const pose = new Float32Array(11);
    sampleGait(phase, blend, pose);
    return pose;
  };
  for (const phase of [-.3, 0, .37, 2.21, 6.28]) {
    const walk = read(phase, 0), jog = read(phase, 1);
    expect(walk).toEqual(read(phase + Math.PI * 2, 0));
    expect(jog).not.toEqual(walk);
    const mid = read(phase, .5);
    mid.forEach((v,i) => expect(v).toBeCloseTo((walk[i]+jog[i])/2, 5));
  }
  expect(read(Math.PI/2, 0)[3]).toBeLessThan(read(Math.PI/2, 0)[7]);
});

it('keeps nearby vegetation and tints together, skipping uploads until the camera moves', () => {
  const mesh = new InstancedMesh(undefined,undefined,1000);
  for (let i=0;i<1000;i++) {
    mesh.setMatrixAt(i,new Matrix4().makeTranslation(i,0,0));
    mesh.setColorAt(i,new Color(i/1000,.4,.5));
  }
  const update = nearbyInstances(mesh,56);
  update(500,0);
  expect(mesh.count).toBe(113);
  const version = mesh.instanceMatrix.version;
  update(503,0);
  expect(mesh.instanceMatrix.version).toBe(version);
  update(500,500);
  expect(mesh.count).toBe(0);
  update(500,0);
  expect(mesh.instanceMatrix.array[12]).toBe(444);
  expect(mesh.instanceColor!.array[0]).toBeCloseTo(.444);
});

it('uses a distinct fast run and stays continuous around the stride seam', () => {
  const read = (angle: number, sprint: number) => {
    const pose = new Float32Array(11);
    sampleGait(angle, 1, pose, sprint);
    return pose;
  };
  const fast = read(0, 1);
  expect(fast).not.toEqual(read(0, 0));
  const end = read(2*Math.PI - .00001, 1);
  fast.forEach((joint,i) => expect(end[i]).toBeCloseTo(joint, 3));
  expect(read(Math.PI/2,1)[3]).toBeLessThan(read(Math.PI/2,1)[7]);
});

it('tracks the jump apex and clamps fast falls to touchdown without replaying takeoff', () => {
  const pose = new Float32Array(11);
  expect(jumpPhase(7.2,7.2)).toBe(0);
  expect(jumpPhase(0,7.2)).toBe(.5);
  expect(jumpPhase(-28,11.8,54/35)).toBe(1);
  sampleJump(0, pose);
  const arm = pose[5];
  sampleJump(.5, pose);
  expect(pose[5]).toBeGreaterThan(arm+.4);
  const knee = pose[4];
  sampleJump(1, pose);
  expect(pose[4]).toBeGreaterThan(knee);
  expect(pose[2]).toBe(0);
  expect(Array.from(pose).every(Number.isFinite)).toBe(true);
});
