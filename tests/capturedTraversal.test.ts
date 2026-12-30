import { expect, it } from 'vitest';
import * as T from 'three';
import { createTraversal, crossesBench, updateTraversal } from '../src/lib/character/capturedTraversal';
import { autoRigStaticHumanoidScene, type AutoRigPoseInput } from '../src/lib/character/autoRigHumanoid';
import clips from '../src/lib/character/traversal.json';
import { advance, controls, spawn, step } from '../src/lib/adventure/motor';
import { createGait, poseExplorer } from '../src/lib/adventure/rangerPose';

function sample(hz = 60) {
  const s = createTraversal();
  const play = (data: Partial<AutoRigPoseInput> = {}) => {
    updateTraversal(s, { speed: 7, elapsedTime: 0, dt: 1/hz, isJumping: false, isSliding: false, ...data });
    return s.action;
  };
  return { s, play };
}

it('has finite retargeted samples with arm spread and no airborne translation', () => {
  for (const rows of Object.values(clips)) {
    for (const row of rows) {
      expect(row).toHaveLength(14);
      expect(row.every(Number.isFinite)).toBe(true);
    }
  }
  expect([...clips.jump,...clips.vault].every(row=>row[2]===0)).toBe(true);
  expect(clips.jump[8]).not.toEqual(clips.vault[9]);
  expect(clips.stumble.at(-1)).toEqual(clips.recover[0]);
});

it.each([30,60,120])('ties flight to physics and plays recovery just once at %i Hz', hz => {
  const {s,play} = sample(hz);
  expect(play({isJumping:true, jumpPhase:.5})).toBe('jump');
  expect(s.pose[3]).toBeCloseTo(clips.jump[8][3]);
  expect(play()).toBe('land');
  expect(play({isJumping:true, jumpPhase:.1, vault:true})).toBe('vault');
  expect(play({isJumping:true, jumpPhase:.9})).toBe('vault');
  expect(play()).toBe('vaultLand');
  for (let i=0; i<hz/2; i++) play();
  expect(s.action).toBeNull();
  const seen = new Set();
  for (let i=0; i<hz; i++) seen.add(play({stumble:true}));
  expect([...seen]).toEqual(['stumble','recover',null]);
  expect(s.weight).toBe(0);
});

it('waits for touchdown after clipping a root, and clears actions on slide, glide or restart', () => {
  const {play,s} = sample();
  expect(play({isJumping:true, jumpPhase:.6, vault:true, stumble:true})).toBe('vault');
  expect(play()).toBe('stumble');
  const elapsed = s.elapsed;
  play({dt:0});
  expect(s.elapsed).toBe(elapsed);
  expect(play({isSliding:true})).toBeNull();
  expect(play({isJumping:true, jumpPhase:.1})).toBe('jump');
  expect(play({isJumping:true})).toBeNull();
  expect(play()).toBeNull();
  play({stumble:true});
  expect(play({resetTraversal:true})).toBeNull();
});

it('requires a forward crossing within reach of a mapped bench', () => {
  const b = {x:2,z:0,seatHeading:Math.PI/2};
  expect(crossesBench(0,0,Math.PI/2,5,b)).toBe(true);
  expect(crossesBench(0,0,-Math.PI/2,5,b)).toBe(false);
  expect(crossesBench(0,0,Math.PI/2,2,b)).toBe(false);
  expect(crossesBench(0,2,Math.PI/2,5,b)).toBe(false);
});

it('plays the vault over the Story root and the trip on a missed jump', () => {
  for (const jump of [true,false]) {
    const root = new T.Group();
    root.add(new T.Mesh(new T.BoxGeometry()));
    const rig = autoRigStaticHumanoidScene(root)!;
    const p = spawn(), i = controls(), gait = createGait();
    const actions = new Set();
    i.sprint = true;
    i.forward = 1;
    let launched = false;
    for(let n=0;n<120;n++) {
      if (jump && !launched && p.z<6.8) i.jump = launched = true;
      const before = p.travelled;
      advance(p,i);
      advance(p,i);
      gait.speed = (p.travelled - before)/(step*2);
      poseExplorer(rig,p,gait,step*2);
      actions.add(rig.traversal.action);
      expect(rig.leftUpperArm.rotation.toArray().slice(0,3).every(Number.isFinite)).toBe(true);
    }
    expect(actions.has(jump?'vault':'stumble')).toBe(true);
    expect(actions.has(jump?'vaultLand':'recover')).toBe(true);
    expect(p.stage).toBe(jump?1:0);
  }
});
