import { describe, expect, it } from 'vitest';
import { driveRanger, launchFraction, strideRate } from '../src/lib/character/groundMotion';

describe('ranger ground motion', () => {
  it('stops a full sprint within one stride without sliding or snapping to rest', () => {
    const m = { vx: 0, vz: 7, facing: 0 };
    let distance = 0;
    for (let frame = 0; frame < 36; frame++) {
      driveRanger(m, 0, 0, 1 / 120, true);
      distance += m.vz / 120;
    }
    expect(m.vz).toBe(0);
    expect(distance).toBeGreaterThan(.65);
    expect(distance).toBeLessThan(.75);
  });

  it.each([30, 60, 120])('brakes before pivoting at %i Hz', hz => {
    const m = { vx: 0, vz: 7, facing: 0 };
    for (let frame = 0; frame < hz / 2; frame++) {
      const before = m.facing;
      driveRanger(m, 0, -7, 1 / hz, true);
      expect(Math.abs(m.facing - before)).toBeLessThanOrEqual(10 / hz + 1e-6);
      if (frame === 0) expect(m.vz).toBeGreaterThan(0);
    }
    expect(m.vz).toBeLessThan(-6);
    expect(m.facing).toBeCloseTo(Math.PI, 1);
    for (let i = 0; i < hz / 3; i++) driveRanger(m, 0, 0, 1 / hz, false);
    expect(m.vz).toBe(0);
  });

  it('turns across the angle boundary without spinning or braking', () => {
    const m = { vx: 0, vz: -4, facing: Math.PI - .02 };
    driveRanger(m, -.08, -4, .05, false);
    expect(m.facing).toBeGreaterThan(Math.PI);
    expect(m.vz).toBe(-4);
  });
});

it('keeps step rate continuous and bounded from walk to speed boosts', () => {
  let previous = 0;
  for (let i = 1; i <= 300; i++) {
    const speed = i / 10;
    const steps = speed * strideRate(speed) / Math.PI;
    expect(steps).toBeGreaterThanOrEqual(previous);
    expect(steps - previous).toBeLessThan(.12);
    expect(steps).toBeLessThan(4.23);
    previous = steps;
  }
  expect(7 * strideRate(7) / Math.PI).toBeCloseTo(3.67, 1);
});

it.each([30, 60, 120])('bounds sprint, turn and braking at %i Hz', hz => {
  const m = { vx: 0, vz: 0, facing: 0 };
  const dt = 1 / hz;
  for (let i=0; i<hz/2; i++) {
    const before = m.vz;
    driveRanger(m, 0, 7, dt, true);
    expect(m.vz - before).toBeLessThanOrEqual(29 * dt + 1e-6);
  }
  expect(m.vz).toBeCloseTo(7, 1);
  driveRanger(m, 7, 0, dt, true);
  expect(m.vx).toBeGreaterThan(0);
  expect(m.vz).toBeGreaterThan(5);
  for (let i=0; i<hz/2; i++) driveRanger(m, 7, 0, dt, true);
  let travel = 0;
  for (let i=0; i<hz/3; i++) {
    driveRanger(m, 0, 0, dt, false);
    travel += m.vx * dt;
    expect(m.vx).toBeGreaterThanOrEqual(0);
  }
  expect(travel).toBeGreaterThan(.5);
  expect(travel).toBeLessThan(.85);
  expect(m.vx).toBe(0);
});

it.each([30, 60, 120])('integrates the same Runner launch distance at %i Hz', hz => {
  let distance = 0;
  for (let i=0; i<hz; i++) distance += 14 * launchFraction(i/hz, 1/hz) / hz;
  expect(distance).toBeCloseTo(14 * .79, 5);
  expect(launchFraction(.5, 1/hz)).toBe(1);
});
