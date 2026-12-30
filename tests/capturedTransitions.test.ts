import { expect, it } from 'vitest';
import * as T from 'three';
import clips from '../src/lib/character/transitions.json';
import { createTransitions, updateTransitions } from '../src/lib/character/capturedTransitions';
import { driveRanger } from '../src/lib/character/groundMotion';
import { autoRigStaticHumanoidScene, poseAutoRiggedHumanoid } from '../src/lib/character/autoRigHumanoid';
import { footing } from '../src/lib/character/trailMotion';

it('retains distinct non-looping takes with twelve finite channels', () => {
  expect(new Set(Object.values(clips).map(rows => JSON.stringify(rows))).size).toBe(10);
  for (const rows of Object.values(clips)) {
    expect(rows.length).toBeGreaterThan(20);
    expect(rows[0]).not.toEqual(rows.at(-1));
    for (const row of rows) expect(row.length === 12 && row.every(Number.isFinite)).toBe(true);
  }
});

it.each([30,60,120])('follows motor starts, sprints, reversals and stops at %i Hz', hz => {
  const m = { vx: 0, vz: 0, facing: 0 };
  const state = createTransitions();
  const dt = 1/hz;
  let previous = 0;
  function run(z: number, sprint: boolean) {
    const events: string[] = [];
    for (let i=0; i<hz; i++) {
      driveRanger(m, 0, z, dt, sprint);
      const speed = Math.hypot(m.vx, m.vz);
      const before = state.take;
      updateTransitions(state, speed, previous, 1, m.facing, 0, dt, true);
      if (state.take && state.take !== before) events.push(state.take);
      previous = speed;
    }
    expect(state.weight).toBe(0);
    return events;
  }
  expect(run(4, false)).toEqual(['start']);
  expect(run(7, true)).toEqual(['sprint']);
  expect(run(4, false)).toEqual(['ease']);
  expect(run(7, true)).toEqual(['sprint']);
  expect(run(-7, true)).toEqual(['left', 'pivotLeft']);
  expect(run(0, false)).toEqual(['ease', 'stop']);
  expect(run(0, false)).toEqual([]);
});

it('chooses right turns across the yaw seam and interrupts on an airborne pose', () => {
  const state = createTransitions();
  for (let i=0; i<14; i++) {
    const yaw = -3 - i * .16;
    updateTransitions(state, 5, 5, 0, Math.atan2(Math.sin(yaw),Math.cos(yaw)), 0, 1/60, true);
    if (i===2) expect(state.take).toBe('right');
  }
  expect(state.take).toBe('pivotRight');
  updateTransitions(state, 5, 5, 0, 0, 0, 1/60, false);
  expect(state.take).toBeNull();
  expect(state.weight).toBe(0);
});

it('plays a running start, lane cut and sudden stop on the rig without moving its root', () => {
  const root = new T.Group();
  root.add(new T.Mesh(new T.BoxGeometry()));
  const rig = autoRigStaticHumanoidScene(root)!;
  const terrain = footing();
  terrain.active = true;
  terrain.yaw = Math.PI;
  let elapsedTime = 0;
  const frame = (speed: number, lateralVelocity = 0, isSliding = false) => {
    elapsedTime += 1/60;
    poseAutoRiggedHumanoid(rig, { terrain, speed, lateralVelocity, stridePhase: .6,
      isJumping: false, isSliding, elapsedTime, dt: 1/60 });
    return rig.transitions.take;
  };
  expect(frame(1, -4)).toBe('start');
  expect(frame(7)).toBe('accelerate');
  for(let i=0;i<30;i++) frame(14);
  const old = rig.leftUpperArm.rotation.x;
  for(let i=0;i<6;i++) expect(frame(14,-5)).toBe('right');
  expect(Math.abs(old-rig.leftUpperArm.rotation.x)).toBeGreaterThan(.05);
  expect(frame(0)).toBe('hardStop');
  expect(frame(0,0,true)).toBeNull();
  expect(rig.stridePhase).toBe(.6);
  expect(root.position.length()).toBe(0);
});

it('allows braking to interrupt a pivot when steering ends', () => {
  const state = createTransitions();
  for (let i=0;i<6;i++) updateTransitions(state,6,6,1,i*.5,0,.05,true);
  expect(state.take).toBe('pivotLeft');
  updateTransitions(state, 2, 6, 1, 2.5, 0, .05, true);
  updateTransitions(state, .8, 2, 1, 2.5, 0, .05, true);
  expect(state.take).toBe('stop');
  expect(state.weight).toBeGreaterThan(0);
  updateTransitions(state, 0, .8, 1, 2.5, 0, .05, true);
  expect(state.elapsed).toBeCloseTo(.1);
});
