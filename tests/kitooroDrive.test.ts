import { expect, it } from 'vitest';
import { chaseResponse } from '@/app/rally/chase';
import { drivingWeight, lateralGrip, steeringRate } from '@/app/rally/kitooroDrive';
import { cars, course, race, tick, vehicle } from '@/app/rally/race';
import { graphicsProfile, resolutionControl } from '@/app/rally/quality';

const track = course('Free Drive');
const coast = { gas: false, brake: false, slide: false, steer: 0 };

it.each([90, 120])('handles a %i km/h rolling start and braking into the bends', kmh => {
  const r = race(track, 0), p = r.player, speed = kmh / 3.6;
  Object.assign(p, vehicle(track, 0, 0, 12));
  p.speed = p.forward = speed;
  p.vx = -Math.sin(p.yaw) * speed;
  p.vz = Math.cos(p.yaw) * speed;
  p.gear = 4;
  let deviation = 0;
  // Test driver only. Brake progressively to 13 m/s by the first bend.
  for (let i = 0; i < 4000 && p.d < 500; i++) {
    const target = track.at(p.d + Math.max(8, p.speed * .56));
    const angle = -Math.atan2(target.x - p.x, target.z - p.z) - p.yaw;
    const limit = p.d < 330 ? Math.min(speed, Math.sqrt(169 + 8 * Math.max(0, 145 - p.d))) : speed;
    tick(r, {
      gas: p.speed < limit, brake: p.speed > limit + .25, slide: false,
      steer: Math.max(-1, Math.min(1, Math.atan2(Math.sin(angle), Math.cos(angle)) * 2.4)),
    });
    const q = track.at(p.d);
    deviation = Math.max(deviation, Math.hypot(p.x - q.x, p.z - q.z));
  }
  expect(p.d).toBeGreaterThanOrEqual(500);
  expect(deviation).toBeLessThan(1);
  expect(p.damage.revision).toBe(0);
  expect(p.speed).toBeGreaterThan(24);
}, 20000);

it('reduces resolution on sustained slow frames and recovers outside Kitooro', () => {
  const profile = graphicsProfile(1280, 720, false, 1);
  const sample = resolutionControl(profile);
  let scale = profile.maxDpr;
  for (let i = 0; i < 10; i++) scale = sample(.6, scale, 1);
  expect(scale).toBe(.65);
  for (let i = 0; i < 600; i++) scale = sample(1 / 60, scale, 0);
  expect(scale).toBeGreaterThanOrEqual(profile.minDpr);
});
function rolling(id = 0, lane = 0) {
  const r = race(track, id);
  const v = Object.assign(r.player, vehicle(track, id, lane, 30));
  v.forward = v.speed = 15;
  v.vx = -15 * Math.sin(v.yaw);
  v.vz = 15 * Math.cos(v.yaw);
  return r;
}

it('blends back to standard handling before leaving the first 500 m', () => {
  const weight = (d: number) => drivingWeight(track, vehicle(track, 0, 0, d));
  expect([weight(50), weight(450), weight(475), weight(500)]).toEqual([1, 1, .5, 0]);
  expect(drivingWeight(track, vehicle(track, 0, 26, 30))).toBe(0);
});

// At 30 m the pavement edge is 3.70 m from centre and the Polo half-track is .72 m.
it.each([[3.15, .352], [3.30, .648]])('blends the outer tyres at %f m from centre', (lane, weight) => {
  const r = rolling(0, lane);
  tick(r, coast);
  expect(r.player.earth.slice(0, 2)).toEqual([0, 0]);
  for (const tyre of r.player.earth.slice(2)) expect(tyre).toBeCloseTo(weight, 3);
});

it('samples the shoulder independently and repeats the same bumps on return', () => {
  const a = rolling(0, 3.30), b = rolling(0, 3.30);
  b.player.travel = 124;
  tick(a, coast);
  tick(b, coast);
  expect(a.player.earth.slice(0, 2)).toEqual([0, 0]);
  expect(Math.min(...a.player.earth.slice(2))).toBeGreaterThan(.5);
  expect(a.player.drive.road).toEqual(b.player.drive.road);
  expect(a.player.drive.road).toEqual(a.player.bumps);
});

it('loads the front springs under braking in every car', () => {
  cars.forEach((_, id) => {
    const r = rolling(id);
    for (let i = 0; i < 35; i++) tick(r, { ...coast, brake: true });
    expect(r.player.pitch).toBeGreaterThan(.01);
    expect(r.player.speed).toBeLessThan(14);
  });
});

it('allows rear lock and progressive breakaway with quicker countersteering', () => {
  const r = rolling();
  tick(r, { ...coast, slide: true });
  expect(r.player.scrub[1]).toBe(1);
  expect(r.player.scrub[0]).toBeLessThan(1);
  expect(lateralGrip(.22, 0, 0)).toBeGreaterThan(lateralGrip(.68, 0, 0));
  expect(steeringRate(-1, .4, 20)).toBeGreaterThan(steeringRate(1, .4, 20));
});

it('anticipates turn-in with consistent damping across frame rates', () => {
  const v = rolling().player;
  v.district = 1;
  v.lock = .22;
  const full = chaseResponse(v, 1 / 30), half = chaseResponse(v, 1 / 60);
  expect(full.lead).toBeGreaterThan(0);
  expect(full.arm).toBeCloseTo(1 - (1 - half.arm) ** 2);
  expect(full.target).toBeCloseTo(1 - (1 - half.target) ** 2);
  v.skid = 1;
  expect(chaseResponse(v, 1 / 30).lead).toBeLessThan(full.lead);
});
