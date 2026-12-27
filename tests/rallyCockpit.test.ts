import { readFileSync } from 'node:fs';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
const bytes = readFileSync('public/rally/driver.glb');
const pilot = new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '');
import { it, expect, vi } from 'vitest';
import * as T from 'three';
import { articulate, rimGrip, shiftMotion } from '@/app/rally/driver';
import { cockpit } from '@/app/rally/cockpit';
import { course, vehicle } from '@/app/rally/race';
import { climate } from '@/app/rally/weather';

it('feeds the rim continuously with at least one glove closed at all steering angles', () => {
  for (let n = -600; n <= 600; n++) {
    const angle = n * 0.01;
    const l = rimGrip(angle, -1),
      r = rimGrip(angle, 1);
    expect(l.open * r.open).toBe(0);
    expect(Math.abs(l.angle - rimGrip(angle - 0.01, -1).angle)).toBeLessThan(0.05);
    expect(Math.abs(r.angle - rimGrip(angle - 0.01, 1).angle)).toBeLessThan(0.05);
  }
});
it('preserves lever travel during a rapid downshift and skips stale changes', () => {
  const pose = shiftMotion();
  pose(0, 1, 1, 0.17);
  const held = pose(0.19, 1, 1, 0);
  const again = pose(0.19, 2, -1, 0.17);
  expect(again.reach).toBe(held.reach);
  expect(again.pull).toBe(held.pull);
  expect(pose(0.395, 2, -1, 0).pull).toBeCloseTo(-1);
  expect(pose(5, 4, 1, 0).reach).toBe(0);
});
it.each([0, 1, 2, 3, 4, 5])('keeps the hands on the rim and grips the moving lever in car %i', async (id) => {
  const ctx = new Proxy(
    { createLinearGradient: () => ({ addColorStop: () => {} }) },
    { get: (target, k) => Reflect.get(target, k) ?? (() => {}) },
  );
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => ctx }) });
  try {
    const { root, update, views } = cockpit(id, (await pilot).scene);
    const left = root.getObjectByName('left-glove') as T.Mesh;
    const right = root.getObjectByName('right-glove') as T.Mesh;
    const wheel = root.getObjectByName('steering-wheel')!;
    const stick = root.getObjectByName('gear-lever')!;
    const v = vehicle(course('Stage'), id),
      sky = climate();
    for (const ratio of [1.8, 0.48]) {
      const t = v.shiftCount + 1;
      v.lock = 0.02;
      update(v, ratio, t, sky);
      const rim = left.position.clone();
      expect(rim.distanceTo(wheel.position)).toBeCloseTo(0.172 * wheel.scale.x);
      v.shiftCount++;
      v.shiftDirection = 1;
      v.shiftTime = 0.17;
      v.gear++;
      update(v, ratio, t, sky);
      update(v, ratio, t + 0.055, sky);
      expect(left.morphTargetInfluences![0]).toBeGreaterThan(0.9);
      update(v, ratio, t + 0.205, sky);
      expect(left.morphTargetInfluences![left.morphTargetDictionary!.Selector]).toBe(1);
      expect(right.morphTargetInfluences!.every((x) => x === 0)).toBe(true);
      const knob = new T.Vector3(0, 0.17, 0).applyMatrix4(stick.matrix);
      expect(left.position.distanceTo(knob)).toBeLessThan(0.00001);
      expect(right.position.distanceTo(wheel.position)).toBeCloseTo(0.172 * wheel.scale.x);
      update(v, ratio, t + 0.5, sky);
      expect(left.position.distanceTo(rim)).toBeLessThan(0.00001);
    }
    // The wheel and fingers stay still when the cockpit clock is frozen.
    v.lock = 0.59;
    update(v, 1.8, 5, sky);
    const before = wheel.rotation.z;
    v.lock = -0.59;
    update(v, 1.8, 5, sky);
    expect(wheel.rotation.z).toBe(before);
    update(v, 1.8, 5.016, sky);
    expect(Math.abs(wheel.rotation.z - before)).toBeCloseTo(0.192);
    views.dispose();
  } finally {
    vi.unstubAllGlobals();
  }
});

it('loads independent Blender finger shapes and releases the thumb first', async () => {
  const { scene } = await pilot;
  const hand = (scene.getObjectByName('Gauntlet') as T.Mesh).clone();
  const keys = hand.morphTargetDictionary!,
    weights = hand.morphTargetInfluences!;
  expect(Object.keys(keys)).toEqual(['Index', 'Middle', 'Ring', 'Little', 'Thumb', 'Selector']);
  articulate(hand, 0.38, 0);
  expect(weights[keys.Thumb]).toBeGreaterThan(weights[keys.Index]);
  expect(weights[keys.Index]).toBeGreaterThan(weights[keys.Little]);
  for (const target of hand.geometry.morphAttributes.position) {
    expect(target.array.every(Number.isFinite)).toBe(true);
    expect(target.array.some((x) => Math.abs(x) > 0.002)).toBe(true);
  }
  expect((scene.getObjectByName('Forearm') as T.Mesh).geometry.attributes.uv).toBeDefined();
});
