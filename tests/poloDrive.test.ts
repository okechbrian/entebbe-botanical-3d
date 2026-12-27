import { describe, it, expect } from 'vitest';
import { Vector3 } from 'three';
import { mode, gearLabel, btsTorque } from '@/app/rally/poloDrive';
import { course, poloId, race, tick, step, shift } from '@/app/rally/race';

const gas = { gas: true, brake: false, steer: 0, slide: false };
const brake = { ...gas, brake: true, gas: false };
function straight(gravel = false, wet = false) {
  const road = Array.from({ length: 3001 }, (_, z) => new Vector3(0, 0, z));
  const track = {
    ...course('Stage'),
    road,
    length: 3000,
    total: 3000,
    walls: [],
    heading: () => 0,
    at: (d: number) => new Vector3(0, 0, d),
    surface: gravel ? ('gravel' as const) : ('asphalt' as const),
  };
  const r = race(track, poloId, wet ? 1 : 3);
  r.time = 0;
  return r;
}
describe('Polo 1.6 straight-line calibration', () => {
  it('benchmarks dry acceleration and braking', () => {
    const stops: number[] = [];
    for (const [gravel, wet] of [
      [false, false],
      [true, false],
      [true, true],
    ]) {
      const r = straight(gravel, wet),
        v = r.player;
      while (r.time < 24 && v.speed < 100 / 3.6) tick(r, gas);
      const time = r.time,
        d = v.d;
      while (r.time < time + 10 && v.speed > 0.05) tick(r, brake);
      if (!gravel) {
        expect(Math.abs(time - 10.4)).toBeLessThan(0.15);
        expect(Math.abs(v.d - d - 38)).toBeLessThan(0.5);
      }
      stops.push(v.d - d);
      expect(v.speed).toBeLessThan(0.05);
      expect(time).toBeLessThan(24);
    }
    expect(stops[1]).toBeGreaterThan(stops[0]);
    expect(stops[2]).toBeGreaterThan(stops[1]);
  });
  it('matches the 153 Nm peak and 77 kW rating', () => {
    expect(btsTorque(3800)).toBe(153);
    expect((btsTorque(5600) * 5600 * Math.PI) / 30000).toBeCloseTo(77, 0);
  });
  it('requires clutch, free revs, launches and unloads during an upshift', () => {
    const r = straight(),
      v = r.player;
    mode(v);
    expect(gearLabel(v)).toBe('N');
    expect(shift(v, 1)).toBe(false);
    expect(shift(v, 1, true)).toBe(true);
    for (let i = 0; i < 60; i++) tick(r, { ...gas, clutch: true });
    expect(v.speed).toBe(0);
    expect(v.rpm).toBeGreaterThan(2400);
    for (let i = 0; i < 205; i++) tick(r, gas);
    expect(v.speed).toBeGreaterThan(5);
    expect(v.pitch).toBeLessThan(0);
    const before = v.speed;
    expect(shift(v, 1, true)).toBe(true);
    for (let i = 0; i < 15; i++) tick(r, { ...gas, clutch: true });
    expect(v.speed).toBeLessThan(before);
    expect(v.gear).toBe(2);
    expect(v.drive.stalled).toBe(false);
  });
  it('stalls on clutch release without gas and restarts with clutch and throttle', () => {
    const r = straight(),
      v = r.player;
    mode(v);
    shift(v, 1, true);
    for (let i = 0; i < 140; i++) tick(r, { ...gas, gas: false });
    expect(v.drive.stalled).toBe(true);
    expect(v.rpm).toBe(0);
    tick(r, { ...gas, clutch: true });
    expect(v.drive.stalled).toBe(false);
    expect(v.rpm).toBeGreaterThan(800);
  });
  it('selects reverse only when stopped and rejects an over-revving downshift', () => {
    const r = straight(),
      v = r.player;
    mode(v);
    v.forward = 1;
    expect(shift(v, -1, true)).toBe(false);
    v.forward = 0;
    expect(shift(v, -1, true)).toBe(true);
    for (let i = 0; i < 115; i++) tick(r, gas);
    expect(gearLabel(v)).toBe('R');
    expect(v.forward).toBeLessThan(-1);
    v.gear = 2;
    v.forward = 20;
    expect(shift(v, -1, true)).toBe(false);
  });
  it('pitches under braking and settles without automatically reversing', () => {
    const r = straight(true),
      v = r.player;
    for (let i = 0; i < 440; i++) tick(r, gas);
    for (let i = 0; i < 40; i++) tick(r, brake);
    expect(v.pitch).toBeGreaterThan(0.01);
    expect(v.drive.road[0]).not.toBe(v.drive.road[1]);
    for (let i = 0; i < 600; i++) tick(r, brake);
    expect(v.reverse).toBe(0);
    expect(v.speed).toBeLessThan(0.1);
    expect(Math.abs(v.drive.pitchRate)).toBeLessThan(0.001);
  });
});
