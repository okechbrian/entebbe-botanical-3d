import { describe, it, expect } from 'vitest';
import { Vector3 } from 'three';
import { mode, gearLabel, btsTorque, btsRatios } from '@/app/rally/poloDrive';
import { course, poloId, race, tick, shift } from '@/app/rally/race';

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

describe('Polo 1.6 BTS 6AT straight-line calibration', () => {
  it('benchmarks dry acceleration and braking with 09G 6-speed ratios', () => {
    expect(btsRatios).toHaveLength(7); // Neutral + 6 forward gears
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
        // Real 2006 Polo 1.6 BTS 6-speed Tiptronic 0-100 km/h (~10.5 - 12.2 s) & ~38 m stop
        expect(time).toBeGreaterThan(9.8);
        expect(time).toBeLessThan(12.8);
        expect(Math.abs(v.d - d - 38)).toBeLessThan(1.0);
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

  it('shifts sequentially 1 through 6 in clutchless Tiptronic mode', () => {
    const r = straight(),
      v = r.player;
    mode(v);
    expect(v.manual).toBe(true);
    expect(gearLabel(v)).toBe('1');
    for (let i = 0; i < 180; i++) tick(r, gas);
    expect(v.speed).toBeGreaterThan(5);
    expect(v.pitch).toBeLessThan(0);

    for (let target = 2; target <= 6; target++) {
      v.shiftTime = 0;
      expect(shift(v, 1)).toBe(true);
      expect(v.gear).toBe(target);
      expect(gearLabel(v)).toBe(String(target));
    }
    v.shiftTime = 0;
    expect(shift(v, 1)).toBe(false); // 6-speed max
    expect(v.drive.stalled).toBe(false);
  });

  it('never stalls via hydraulic torque converter and auto-returns to 1st on stop', () => {
    const r = straight(),
      v = r.player;
    mode(v);
    v.gear = 3;
    v.forward = 0.2;
    for (let i = 0; i < 140; i++) tick(r, { ...gas, gas: false });
    expect(v.drive.stalled).toBe(false);
    expect(v.rpm).toBeGreaterThanOrEqual(800);
    expect(v.gear).toBe(1);
  });

  it('selects reverse only when stopped and rejects an over-revving downshift', () => {
    const r = straight(),
      v = r.player;
    mode(v);
    v.gear = 0;
    v.forward = 1;
    expect(shift(v, -1)).toBe(false);
    v.forward = 0;
    expect(shift(v, -1)).toBe(true);
    for (let i = 0; i < 115; i++) tick(r, gas);
    expect(gearLabel(v)).toBe('R');
    expect(v.forward).toBeLessThan(-1);
    v.gear = 2;
    v.shiftTime = 0;
    v.forward = 22;
    expect(shift(v, -1)).toBe(false);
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
