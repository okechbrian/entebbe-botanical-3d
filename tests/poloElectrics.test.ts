import { it, expect, describe } from 'vitest';
import { course, race, tick, poloId, recover } from '@/app/rally/race';
import { engineRuns, operate, warnings, flashes } from '@/app/rally/poloElectrics';
import { mode } from '@/app/rally/poloDrive';

const track = course('Stage');
const idle = { gas: false, brake: false, slide: false, steer: 0 };
const cold = () => race(track, poloId, 3, true);
describe('Polo key, switches and cluster', () => {
  it('waits for ignition, checks lamps, cranks and pauses the starter', () => {
    const r = cold(),
      v = r.player;
    for (let i = 0; i < 500; i++) tick(r, { ...idle, gas: true });
    expect(r.time).toBe(-3);
    expect(v.rpm).toBe(0);
    expect(warnings(v, true).battery).toBe(false);
    operate(v, 'ignition');
    expect(warnings(v, false)).toMatchObject({
      battery: true,
      oil: true,
      epc: true,
      coolant: true,
      fuel: true,
      brake: true,
    });
    for (let i = 0; i < 200; i++) tick(r, idle);
    expect(warnings(v, false)).toMatchObject({
      battery: true,
      oil: true,
      epc: true,
      coolant: false,
      fuel: false,
      brake: false,
    });
    operate(v, 'ignition');
    tick(r, idle);
    expect(v.rpm).toBeGreaterThan(180);
    expect(v.rpm).toBeLessThan(300);
    r.paused = true;
    const remaining = v.electric.starter;
    tick(r, idle);
    expect(v.electric.starter).toBe(remaining);
    r.paused = false;
    for (let i = 0; i < 100; i++) tick(r, idle);
    expect(engineRuns(v)).toBe(true);
    expect(r.time).toBeGreaterThan(-3);
    expect(warnings(v, false)).toMatchObject({ battery: false, oil: false, epc: false });
  });
  it('cuts power, preserves the key on recovery and requires clutch or neutral in manual', () => {
    const r = race(track, poloId);
    r.time = 1;
    const v = r.player;
    operate(v, 'ignition');
    recover(r);
    mode(v);
    v.gear = 1;
    for (let i = 0; i < 120; i++) tick(r, { ...idle, gas: true });
    expect(v.speed).toBe(0);
    expect(v.rpm).toBe(0);
    operate(v, 'ignition');
    operate(v, 'ignition');
    expect(v.electric.key).toBe('on');
    operate(v, 'ignition', true);
    tick(r, idle);
    expect(v.electric.key).toBe('on');
    operate(v, 'ignition', true);
    for (let i = 0; i < 100; i++) tick(r, { ...idle, clutch: true });
    expect(engineRuns(v)).toBe(true);
  });
  it('flashes hazards in sync with the key off and cancels a completed turn', () => {
    const r = cold(),
      v = r.player;
    operate(v, 'left');
    expect(v.electric.side).toBe(0);
    operate(v, 'hazard');
    expect(warnings(v, false)).toMatchObject({ left: true, right: true });
    for (let i = 0; i < 50; i++) tick(r, idle);
    expect(warnings(v, false)).toMatchObject({ left: false, right: false });
    operate(v, 'hazard');
    operate(v, 'ignition');
    operate(v, 'ignition');
    for (let i = 0; i < 465; i++) tick(r, idle);
    operate(v, 'left');
    expect(flashes(v, -1)).toBe(true);
    expect(flashes(v, 1)).toBe(false);
    for (let i = 0; i < 30; i++) tick(r, { ...idle, steer: -1 });
    expect(v.electric.returning).toBe(true);
    for (let i = 0; i < 30; i++) tick(r, idle);
    expect(v.electric.side).toBe(0);
    operate(v, 'right');
    expect(flashes(v, 1)).toBe(true);
    operate(v, 'right');
    expect(v.electric.side).toBe(0);
  });
  it('follows horn release and distinguishes the handbrake, stall and damage', () => {
    const r = race(track, poloId);
    r.time = 1;
    const v = r.player;
    tick(r, { ...idle, horn: true, brake: true });
    expect(v.electric.horn).toBe(true);
    expect(warnings(v, false).brake).toBe(false);
    tick(r, { ...idle, slide: true });
    expect(v.electric.horn).toBe(false);
    v.instruments.fuel = 0.1;
    v.instruments.temp = 108;
    v.damage.engine = 0.5;
    expect(warnings(v, true)).toMatchObject({
      high: true,
      fuel: true,
      coolant: true,
      brake: true,
      epc: true,
    });
    v.drive.stalled = true;
    expect(warnings(v, false)).toMatchObject({ battery: true, oil: true });
    operate(v, 'ignition');
    expect(v.electric.key).toBe('cranking');
  });
});
