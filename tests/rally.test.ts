import type { Mesh, BufferGeometry, MeshPhysicalMaterial } from 'three';
import { readFileSync } from 'node:fs';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { selector, gate } from '@/app/rally/poloInstruments';
import { btsSound } from '@/app/rally/engine';
import { climate, beamLevel, tickWeather, sweep } from '@/app/rally/weather';
import { swept } from '@/app/rally/windshield';
import { depth } from '@/app/rally/surface';
import { broken, strike } from '@/app/rally/damage';
import { carAssets, model, orientWheel, updateVehicle } from '@/app/rally/cars';
import { operate } from '@/app/rally/poloElectrics';
import { chassis, poloId, shift, transmission } from '@/app/rally/race';
import { it, expect, describe, vi } from 'vitest';
import {
  race,
  course,
  tick,
  rival,
  vehicle,
  collide,
  recover,
  step,
  place,
  clock,
} from '@/app/rally/race';

const throttle = { gas: true, brake: false, steer: 0, slide: false };
describe('Red Earth Rally', () => {
  it('moves the Polo Tiptronic selector along PRNDS and pulses in the +/- manual gate', () => {
    expect(gate(0, false)).toEqual({ x: -0.7, z: -0.95 }); // Reverse
    expect(gate(-1, false)).toEqual({ x: -0.7, z: -0.35 }); // Neutral
    expect(gate(1, false)).toEqual({ x: -0.7, z: 0.35 }); // Drive
    expect(gate(3, true)).toEqual({ x: 0.7, z: 0.35 }); // Tiptronic +/- gate
    expect(selector(2, 3, 0.14, true).z).toBeLessThan(gate(3, true).z); // Forward pulse on +
    expect(selector(5, 4, 0.14, true).z).toBeGreaterThan(gate(4, true).z); // Back pulse on -
    expect(selector(5, 4, 0.3, true)).toEqual(gate(4, true)); // Springs back to center
  });
  it('keeps the BTS four-cylinder firing frequency coupled to engine speed', () => {
    expect(btsSound(3000, 1, 2).firing).toBe(100);
    expect(btsSound(6000, 1, 2).firing).toBe(200);
    expect(btsSound(4000, 1, 2).highLift).toBeGreaterThan(btsSound(4000, 0, 2).highLift);
  });
  it('drives the Polo trip, fuel and coolant gauges and keeps readings on recovery', () => {
    const r = race(course('Stage'), poloId);
    r.time = 1;
    for (let i = 0; i < 180; i++) tick(r, throttle);
    const g = { ...r.player.instruments };
    expect(g.distance).toBeGreaterThan(1);
    expect(g.fuel).toBeLessThan(0.88);
    expect(g.temp).toBeGreaterThan(64);
    recover(r);
    expect(r.player.instruments).toEqual(g);
    r.paused = true;
    tick(r, throttle);
    expect(r.player.instruments).toEqual(g);
  });

  it('fits the Polo shell to its wheelbase and six-speed front-drive automatic chassis', async () => {
    const bytes = readFileSync('public/rally/polo-9n3.glb');
    const { scene } = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '');
    vi.stubGlobal('document', {
      createElement: () => ({
        getContext: () => ({
          clearRect: vi.fn(),
          fillRect: vi.fn(),
          fillText: vi.fn(),
          createLinearGradient: () => ({ addColorStop: vi.fn() }),
        }),
      }),
    });
    try {
      const car = model(poloId, false, scene);
      expect(scene.getObjectByName('Body_Onyx')).toBeDefined();
      expect(scene.getObjectByName('Wheel_Alloy')).toBeDefined();
      const ghost = model(poloId, true, scene);
      const finish = (v: typeof car, name: string) =>
        v.body.children.find(
          (m) => (m as Mesh<BufferGeometry, MeshPhysicalMaterial>).material.name === name,
        ) as Mesh<BufferGeometry, MeshPhysicalMaterial>;
      expect(finish(car, 'Glass').material.transparent).toBe(true);
      expect(finish(car, 'Onyx').geometry.attributes.position.array).not.toBe(
        finish(ghost, 'Onyx').geometry.attributes.position.array,
      );
      expect(car.wheels.map((w) => w.scale.x)).toEqual([-1, -1, 1, 1]);
      expect(car.signals).toHaveLength(2);
      for (const lamp of [...car.signals, ...car.lights])
        expect(car.body.children.some((m) => (m as import('three').Mesh).material === lamp)).toBe(true);
      expect(car.lights).toHaveLength(2);
      for (const pair of car.headlamps)
        expect(car.body.children.some((m) => (m as import('three').Mesh).material === pair[0])).toBe(
          true,
        );
      expect(car.wheels.every((w) => w.children.length >= 4)).toBe(true);
      expect(car.wheels).toHaveLength(4);
      expect(car.wheels[1].position.z - car.wheels[0].position.z).toBeCloseTo(2.454);
      expect(car.headlamps[0][0]).not.toBe(car.headlamps[1][0]);
      for (const child of car.body.children) {
        const mesh = child as import('three').Mesh;
        expect(mesh.geometry.attributes.position.array.every(Number.isFinite)).toBe(true);
      }
    } finally {
      vi.unstubAllGlobals();
    }
    const v = vehicle(course('Stage'), poloId);
    v.gear = 6;
    expect(shift(v, 1)).toBe(false);
    expect(chassis(v.id).frontDrive).toBe(1);
  });
  for (const mode of ['Circuit', 'Stage'] as const)
    it('finishes ' + mode + ' in the Polo', () => {
      const track = course(mode),
        r = race(track, poloId);
      expect(new Set(r.drivers.map((d) => d.id)).size).toBe(r.drivers.length);
      for (let i = 0; i < 240 / step && !r.player.finish; i++) tick(r, rival(track, r.player, 0));
      expect(r.player.finish, JSON.stringify(r.player)).toBeGreaterThan(0);
    });
  it('ignores parking taps but damages both cars on a high speed rear end impact', () => {
    const t = course('Stage');
    for (const speed of [2, 28]) {
      const a = Object.assign(vehicle(t, 3), { x: 0, z: 0, yaw: 0, vz: speed });
      const b = Object.assign(vehicle(t, 5), { x: 0, z: 4.3, yaw: 0 });
      collide(a, b);
      expect(a.damage.engine > 0).toBe(speed > 2);
      expect(b.damage.rear > 0).toBe(speed > 2);
      expect(b.damage.engine).toBe(0);
      expect(a.damage.glass[0] > 0).toBe(speed > 2);
    }
  });
  it.each([1, 2, 3, 4, 5])('car %i takes visible and mechanical damage on the right front', async (id) => {
    const bytes = readFileSync('public' + carAssets[id]);
    const { scene } = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '');
    const track = course('Stage');
    const r = race(track, id, 3);
    const clean = race(track, id, 3);
    clean.time = r.time = 1;
    const v = r.player;
    const c = Math.cos(v.yaw),
      s = Math.sin(v.yaw);
    strike(v, -c - 2 * s, -s + 2 * c, 20);
    expect(broken(v.damage, 0)).toBe(false);
    expect(broken(v.damage, 1)).toBe(true);
    expect(v.damage.glass).toEqual([0, 1]);
    // Only the number plate and model badges require a DOM canvas.
    vi.stubGlobal('document', {
      createElement: () => ({
        getContext: () => ({
          clearRect: vi.fn(),
          fillRect: vi.fn(),
          fillText: vi.fn(),
          createLinearGradient: () => ({ addColorStop: vi.fn() }),
        }),
      }),
    });
    let car: ReturnType<typeof model>;
    try {
      car = model(id, false, scene);
      expect(car.wheels).toHaveLength(4);
      expect(car.lights.length).toBe(2);
      expect(car.wheels[0].position.z).toBe(-chassis(id).front);
      for (const pair of car.headlamps)
        expect(car.body.children.some((m) => (m as Mesh).material === pair[0])).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
    expect(car.headlamps[0][0]).not.toBe(car.headlamps[1][0]);
    const mesh = car.body.children.find(
      (m) => (m as Mesh<BufferGeometry, MeshPhysicalMaterial>).material.name === 'Paint',
    ) as Mesh;
    const finish = mesh.material as MeshPhysicalMaterial;
    expect(mesh.geometry.index).not.toBeNull();
    expect((car.wheels[0].children[0] as Mesh).geometry)
      .toBe((car.wheels[3].children[0] as Mesh).geometry);
    expect(finish.normalMap?.generateMipmaps).toBe(true);
    expect(finish.clearcoatNormalMap?.generateMipmaps).toBe(true);
    expect(finish.clearcoatNormalMap).not.toBe(finish.normalMap);
    expect(finish.clearcoatRoughnessMap?.generateMipmaps).toBe(true);
    expect(finish.roughnessMap?.generateMipmaps).toBe(true);
    expect(finish.roughnessMap).not.toBe(finish.clearcoatRoughnessMap);
    const source = (scene.getObjectByName('Body_Paint') as Mesh).geometry;
    const baked = source.getAttribute('_cavity');
    expect(baked.count).toBe(source.getAttribute('position').count);
    expect(baked.array.every((x: number) => x >= 0 && x <= 1)).toBe(true);
    expect(baked.array.some((x: number) => x < .8)).toBe(true);
    expect(mesh.geometry.hasAttribute('_cavity')).toBe(false);
    expect(mesh.geometry.hasAttribute('color')).toBe(true);
    expect(car.lights[0].normalMap?.generateMipmaps).toBe(true);
    expect(car.signals[0].normalMap).toBe(car.lights[0].normalMap);
    for (const wheel of car.wheels) {
      const caliper = wheel.children[wheel.userData.caliperIndex] as Mesh;
      expect(caliper.name).toBe('Caliper');
      orientWheel(wheel, 0, .37);
      caliper.updateWorldMatrix(true, false);
      const steered = caliper.matrixWorld.clone();
      orientWheel(wheel, 2.14, .37);
      caliper.updateWorldMatrix(true, false);
      caliper.matrixWorld.elements.forEach((value, i) => expect(value).toBeCloseTo(steered.elements[i], 6));
      expect(wheel.rotation.x).toBe(2.14);
      orientWheel(wheel, 0, 0);
      expect(caliper.geometry).toBe((car.wheels[0].getObjectByName('Caliper') as Mesh).geometry);
    }
    // Each wheel uses axle-local UVs for tread and circular brake wear.
    const wheelFinish = (name: string) => (car.wheels[0].children.find(
      (part) => (part as Mesh<BufferGeometry, MeshPhysicalMaterial>).material.name === name,
    ) as Mesh<BufferGeometry, MeshPhysicalMaterial>).material;
    for (const name of ['Tread', 'Rotor']) {
      const map = wheelFinish(name).bumpMap;
      expect(map?.generateMipmaps).toBe(true);
      expect(map).not.toBe(wheelFinish('Tyre').bumpMap);
      const uv = (scene.getObjectByName('Wheel_' + name) as Mesh).geometry.attributes.uv;
      expect(uv.array.every(Number.isFinite)).toBe(true);
    }
    // Ensure reshaping the nose never leaves the road beams behind the lamps.
    for (const side of [-1, 1]) {
      const bulb = scene.getObjectByName(side < 0 ? 'Body_BeamL' : 'Body_BeamR') as Mesh;
      bulb.geometry.computeBoundingBox();
      const box = bulb.geometry.boundingBox!;
      const [x,y,z] = chassis(id).beam;
      expect(Math.abs((box.min.x + box.max.x)/2 - side*x)).toBeLessThan(.002);
      expect(Math.abs((box.min.y + box.max.y)/2 - y)).toBeLessThan(.002);
      expect(Math.abs((box.min.z + box.max.z)/2 - z)).toBeLessThan(.002);
    }
    const optics = scene.getObjectByName('Body_Reflector') as Mesh;
    optics.geometry.computeBoundingBox();
    const range = optics.geometry.boundingBox!;
    expect(range.min.z).toBeLessThan(-1.9);
    expect(range.max.z).toBeGreaterThan(1.9);
    const stop = scene.getObjectByName('Body_Stop') as Mesh;
    stop.geometry.computeBoundingBox();
    expect(stop.geometry.boundingBox!.min.x).toBeLessThan(-.5);
    expect(stop.geometry.boundingBox!.max.x).toBeGreaterThan(.5);
    const uv = mesh.geometry.attributes.uv;
    expect(uv.count).toBe(mesh.geometry.attributes.position.count);
    expect(uv.array.every(Number.isFinite)).toBe(true);
    if (id === 4) {
      // Taxi livery stays level across the front and rear wheel openings.
      const stripe = scene.getObjectByName('Body_Stripe') as Mesh;
      stripe.geometry.computeBoundingBox();
      const bounds = stripe.geometry.boundingBox!;
      expect(bounds.max.y - bounds.min.y).toBeCloseTo(.078, 2);
      expect(bounds.max.z - bounds.min.z).toBeGreaterThan(3.9);
    }
    const coords = mesh.geometry.attributes.position.array;
    const before = coords.slice();
    updateVehicle(car, v, 1);
    expect(car.headlamps[0][0].emissiveIntensity).toBeGreaterThan(1);
    expect(car.headlamps[1][0].emissiveIntensity).toBe(0);
    expect(coords.some((n, i) => Math.abs(n - before[i]) > 0.1)).toBe(true);
    const after = coords.slice();
    car.dent(v.damage);
    expect(coords.every((n, i) => n === after[i])).toBe(true);
    for (let i = 0; i < 100; i++) {
      tick(r, throttle);
      tick(clean, throttle);
    }
    expect(v.lock).toBeGreaterThan(0);
    expect(v.speed).toBeLessThan(clean.player.speed);
    const driver = clean.player;
    driver.lock = .13;
    driver.speed = 19;
    driver.rpm = 3000;
    driver.braking = true;
    driver.reverse = .5;
    operate(driver, 'left');
    updateVehicle(car, driver, 1);
    expect(car.signals.map(m => m.emissiveIntensity)).toEqual([4, 0]);
    expect(car.lights.map(m => m.emissiveIntensity)).toEqual([3, 3]);
    const reversing = car.body.children.find(m =>
      (m as Mesh<BufferGeometry, MeshPhysicalMaterial>).material?.name === 'Reverse'
    ) as Mesh<BufferGeometry, MeshPhysicalMaterial>;
    expect(reversing.material.emissiveIntensity).toBeGreaterThan(2);
    for (const name of ['Helm', 'Speed', 'Tach'])
      expect(car.body.getObjectByName(name)!.quaternion.z).toBeLessThan(0);
    expect(car.body.getObjectByName('Shifter')!.rotation.x).toBeLessThan(0);
    driver.braking = false;
    driver.reverse = 0;
    operate(driver, 'hazard');
    updateVehicle(car, driver, 1);
    expect(reversing.material.emissiveIntensity).toBe(0);
    expect(car.lights[1].emissiveIntensity).toBe(0);
    expect(car.signals.map(m => m.emissiveIntensity)).toEqual([4, 4]);
    for (let i=0; i<50; i++) tick(clean, throttle);
    updateVehicle(car, driver, 1);
    expect(car.signals.map(m => m.emissiveIntensity)).toEqual([0, 0]);
    recover(r);
    expect(broken(v.damage, 1)).toBe(true);
    expect(clean.player.damage.revision).toBe(0);
  });
  it('a head-on barrier hit breaks lamps and survives pause', () => {
    const track = course('Stage');
    const r = race(track, 5);
    r.time = 1;
    const v = r.player;
    const x = v.x - 2.4 * Math.sin(v.yaw),
      z = v.z + 2.4 * Math.cos(v.yaw);
    track.walls.push({ x, z, endX: x, endZ: z, y: 0 });
    v.vx = -25 * Math.sin(v.yaw);
    v.vz = 25 * Math.cos(v.yaw);
    tick(r, throttle);
    expect(v.damage.glass).toEqual([1, 1]);
    expect(v.damage.engine).toBe(1);
    r.paused = true;
    const revision = v.damage.revision;
    tick(r, throttle);
    expect(v.damage.revision).toBe(revision);
  });
  it('fills depressions across laps and drains them in dry conditions', () => {
    const track = course('Circuit');
    const d = track.length / Math.round(track.length / 19) / 2;
    expect(depth(track, d, 1, 1)).toBe(1);
    expect(depth(track, d + track.length, 1, 1)).toBe(1);
    expect(depth(track, d, -2, 1)).toBe(0);
    expect(depth(track, d, 1, 0)).toBe(0);
  });
  it('splashes at the right front wheel and keeps accumulated mud through pause and recovery', () => {
    const track = course('Stage');
    const wet = race(track, 1, 1);
    wet.time = 0;
    const d = track.length / Math.round(track.length / 19) / 2 - chassis(1).front;
    Object.assign(wet.player, vehicle(track, 1, 0, d), { speed: 12, vz: 12 });
    tick(wet, throttle);
    expect(wet.player.water[2]).toBe(1);
    expect(wet.player.water[0]).toBe(0);
    const load = wet.player.mud;
    expect(load).toBeGreaterThan(0);
    wet.paused = true;
    tick(wet, throttle);
    expect(wet.player.mud).toBe(load);
    wet.paused = false;
    recover(wet);
    expect(wet.player.mud).toBe(load);
    expect(wet.player.water).toEqual([0, 0, 0, 0]);
    expect(race(track, 0, 1).player.mud).toBe(0);
  });
  for (const mode of ['Circuit', 'Stage'] as const) {
    const track = course(mode);
    it(mode + ' follows continuous mapped roads', () => {
      expect(track.length).toBeCloseTo(mode === 'Circuit' ? 539 : 1977, -1);
      expect(track.at(0).distanceTo(track.at(track.length)) < 0.01).toBe(track.loop);
      expect(track.splits).toHaveLength(2);
    });
    it(mode + ' can finish with ordered splits and freezes at the finish', () => {
      const r = race(track, 1);
      for (let i = 0; i < 180 / step && !r.player.finish; i++) tick(r, rival(track, r.player, 0));
      expect(r.player.finish, JSON.stringify(r.player)).toBeGreaterThan(0);
      expect(r.splits[1]).toBeGreaterThan(r.splits[0]);
      expect(r.player.finish).toBeGreaterThan(r.splits[1]);
      const t = r.time;
      tick(r, throttle);
      expect(r.time).toBe(t);
      if (track.loop) {
        expect(r.drivers).toHaveLength(3);
        expect(r.drivers.every((v) => v.d > 100)).toBe(true);
      } else expect(r.trace.length).toBeGreaterThan(300);
    });
  }
  it('counts down, pauses every vehicle and applies braking', () => {
    const r = race(course('Circuit'), 2);
    for (let i = 0; i < 300; i++) tick(r, throttle);
    expect(r.player.d).toBe(0);
    for (let i = 0; i < 200; i++) tick(r, throttle);
    r.paused = true;
    const before = JSON.stringify(r.drivers);
    tick(r, throttle);
    expect(JSON.stringify(r.drivers)).toBe(before);
    r.paused = false;
    const speed = r.player.speed;
    tick(r, { ...throttle, gas: false, brake: true });
    expect(r.player.speed).toBeLessThan(speed);
  });
  it('uses penalties in final standings', () => {
    const r = race(course('Circuit'), 2);
    r.player.finish = 72;
    r.drivers[1].finish = 71;
    r.drivers[2].finish = 75;
    expect(place(r)).toBe(2);
    expect(clock(72)).toBe('1:12.00');
  });
});

describe('gravel and weight transfer', () => {
  const road = course('Stage');
  function drive(lane = 0) {
    const r = race(road, 2);
    r.time = 1;
    Object.assign(r.player, vehicle(road, 2, lane));
    r.player.vx = -Math.sin(r.player.yaw) * 19;
    r.player.vz = Math.cos(r.player.yaw) * 19;
    r.player.speed = 19;
    return r;
  }
  it('loses acceleration on loose shoulders', () => {
    const dirt = drive(4.25),
      packed = drive();
    for (let k = 0; k < 30; k++) {
      tick(dirt, throttle);
      tick(packed, throttle);
    }
    expect(dirt.player.speed).toBeLessThan(packed.player.speed);
  });
  it('dives under braking and rotates with the handbrake', () => {
    const grip = drive(),
      slide = drive(),
      braking = drive();
    for (let k = 0; k < 50; k++) {
      tick(grip, { ...throttle, steer: 1 });
      tick(slide, { ...throttle, steer: 1, slide: true });
      tick(braking, { ...throttle, brake: true });
    }
    expect(braking.player.pitch).toBeGreaterThan(0);
    expect(grip.player.pitch).toBeLessThan(0);
    expect(slide.player.yaw).toBeGreaterThan(grip.player.yaw);
    expect(slide.player.slip).toBeGreaterThan(grip.player.slip);
  });
});

describe('unassisted driving', () => {
  const track = course('Stage');
  it('does not turn the car to follow the course', () => {
    const r = race(track, 0);
    r.time = 1;
    const start = r.player.yaw;
    for (let i = 0; i < 220; i++) tick(r, throttle);
    expect(r.player.yaw).toBeCloseTo(start, 6);
    let previous = 0;
    for (let i = 0; i < 850 && !r.hit; i++) {
      previous = r.player.speed;
      tick(r, throttle);
    }
    expect(r.hit).toBeGreaterThan(0);
    expect(Math.abs(r.player.lane)).toBeGreaterThan(5);
    expect(r.player.speed).toBeLessThan(previous);
    expect(r.splits).toEqual([]);
  });
  it('steers across a straight without a heading correction', () => {
    const r = race(track, 1);
    r.time = 1;
    const initial = r.player.yaw;
    for (let i = 0; i < 140; i++) tick(r, { ...throttle, steer: 1 });
    expect(r.player.yaw - initial).toBeGreaterThan(0.2);
    expect(r.player.lane).toBeGreaterThan(0.3);
  });
  it('reverses, recovers by request and never awards negative laps', () => {
    const r = race(track, 1);
    r.time = 1;
    for (let i = 0; i < 160; i++) tick(r, { ...throttle, brake: true, gas: false });
    expect(r.player.forward).toBeLessThan(-1);
    expect(r.player.d).toBe(0);
    recover(r);
    expect(r.player.speed).toBe(0);
    expect(r.penalty).toBe(5);
  });
  it('exchanges momentum and spins a car on an offset hit', () => {
    const a = vehicle(track, 3),
      b = vehicle(track, 5);
    Object.assign(a, { x: 0, z: 0, yaw: 0, vz: 15 });
    Object.assign(b, { x: 1, z: 3.9, yaw: 0 });
    collide(a, b);
    expect(a.vz + b.vz).toBeCloseTo(15);
    expect(b.vz).toBeGreaterThan(1);
    expect(Math.abs(a.spin)).toBeGreaterThan(0);
  });
});

describe('rally transmission', () => {
  const road = course('Stage');
  it('cuts torque during an upshift and drops revs on engagement', () => {
    const v = vehicle(road, 2);
    v.forward = 12;
    v.manual = true;
    for (let i = 0; i < 70; i++) transmission(v, 12, true, false);
    const high = v.rpm;
    expect(shift(v, 1)).toBe(true);
    expect(transmission(v, 12, true, false)).toBe(0);
    expect(shift(v, 1)).toBe(false);
    for (let i = 0; i < 70; i++) transmission(v, 12, true, false);
    expect(v.rpm).toBeLessThan(high);
    expect(v.load).toBe(1);
  });
  it('guards downshifts, limits revs and supports automatic gear selection', () => {
    const v = vehicle(road, 1);
    v.forward = 16;
    transmission(v, 16, true, false);
    expect(v.gear).toBe(2);
    for (let i = 0; i < 35; i++) transmission(v, 16, true, false);
    expect(shift(v, -1)).toBe(false);
    v.manual = true;
    v.gear = 1;
    expect(transmission(v, 16, true, false)).toBe(0);
    transmission(v, -3, false, true);
    expect(v.gear).toBe(1);
  });
});

describe('cockpit animation', () => {
  it('reaches the knob before moving it and releases it before returning to the rim', async () => {
    const { shiftPose } = await import('@/app/rally/driver');
    expect(shiftPose(0)).toEqual({ reach: 0, pull: 0 });
    expect(shiftPose(0.205)).toEqual({ reach: 1, pull: 1 });
    expect(shiftPose(0.46)).toEqual({ reach: 0, pull: 0 });
    for (let n = 0; n < 46; n++) {
      const pose = shiftPose(n / 100);
      if (pose.pull > 0) expect(pose.reach).toBe(1);
    }
  });
  it('covers both rear quarters from opposite sides of the car', async () => {
    const { rearCamera } = await import('@/app/rally/mirrors');
    for (const side of [-1, 0, 1]) {
      const camera = rearCamera(side);
      const forward = camera.getWorldDirection(camera.position.clone());
      expect(forward.z).toBeGreaterThan(0.8);
      expect(forward.x).toBeCloseTo(side * 0.43, 1);
      expect(camera.position.x).toBeCloseTo(side * 1.035);
    }
  });
});

describe('race weather', () => {
  it('crosses sunset, rain, night and dawn with deterministic retries', () => {
    const w = climate();
    expect(w.sky.phase).toBe('Dusk');
    tickWeather(w, 16, 1);
    expect(w.sky.night).toBe(true);
    expect(w.sky.rain).toBe(1);
    expect(beamLevel(w)).toBeGreaterThan(0.5);
    tickWeather(w, 96, 1);
    expect(w.sky.phase).toBe('Dawn');
    tickWeather(w, 120, 1);
    expect(w.sky.night).toBe(false);
    const retry = climate();
    tickWeather(retry, 120, 1);
    expect(retry.sky).toEqual(w.sky);
  });
  it('preserves the unswept edges and clears a complete pass across a dropped frame', () => {
    expect(swept(0.3, 0.5, 0.1, 0.9)).toBe(true);
    expect(swept(0.3, 0.5, 0, 0.05)).toBe(false);
    expect(swept(0.92, 0.92, 0, 1)).toBe(false);
  });
  it('parks the blades after switching off and freezes rain on pause', () => {
    const r = race(course('Stage'), 0, 1);
    for (let i = 0; i < 36; i++) tick(r, throttle);
    expect(sweep(r.weather.cycle)).toBeGreaterThan(0.1);
    r.paused = true;
    const before = JSON.stringify(r.weather);
    tick(r, throttle);
    expect(JSON.stringify(r.weather)).toEqual(before);
    r.weather.wiper = 2;
    r.paused = false;
    for (let i = 0; i < 130; i++) tick(r, throttle);
    expect(sweep(r.weather.cycle)).toBeCloseTo(0);
  });
  it('reduces grip in rain and supports manual beam modes', () => {
    const t = course('Stage'),
      dry = race(t, 0, 3),
      wet = race(t, 0, 1);
    dry.time = wet.time = 1;
    for (let i = 0; i < 120; i++) {
      tick(dry, throttle);
      tick(wet, throttle);
    }
    expect(wet.player.speed).toBeLessThan(dry.player.speed);
    expect(beamLevel(dry.weather)).toBe(0);
    wet.weather.lamp = 1;
    expect(beamLevel(wet.weather)).toBe(1);
    wet.weather.lamp = 2;
    expect(beamLevel(wet.weather)).toBeLessThan(1);
  });
  it('locks static weather presets over multi-minute runs and keeps Storm in daylight', () => {
    const clear = climate(3);
    const storm = climate(1);
    const sunset = climate(4);
    const night = climate(2);
    for (const t of [0, 30, 120, 300]) {
      tickWeather(clear, t, 1);
      tickWeather(storm, t, 1);
      tickWeather(sunset, t, 1);
      tickWeather(night, t, 1);
      expect(clear.sky.rain).toBe(0);
      expect(clear.sky.night).toBe(false);
      expect(storm.sky.night).toBe(false);
      expect(storm.sky.rain).toBeGreaterThan(0.75);
      expect(sunset.sky.phase).toBe('Dusk');
      expect(sunset.sky.rain).toBe(0);
      expect(night.sky.night).toBe(true);
      expect(night.sky.rain).toBe(0);
    }
  });
  it('slants rain streaks against vehicle velocity relative to stationary rain', async () => {
    const { rainFallVector, isInsidePavilionShelter } = await import('@/app/rally/atmosphere');
    const parked = rainFallVector(0, 0, 10);
    const fast = rainFallVector(0, 35, 10);
    expect(parked.y).toBeLessThan(-10);
    expect(Math.abs(fast.z)).toBeGreaterThan(Math.abs(parked.z) + 10);

    // Indoor Service Pavilion roof shelters the car bay while allowing rain outside the archway
    expect(isInsidePavilionShelter(10, 1.5, 20, 10, 0, 20, 0)).toBe(true);
    expect(isInsidePavilionShelter(10, 5.2, 20, 10, 0, 20, 0)).toBe(false);
    expect(isInsidePavilionShelter(22, 1.5, 20, 10, 0, 20, 0)).toBe(false);
  });
  it('starts the Polo ready to launch on the race grid while supporting optional cold-parked starts', () => {
    const t = course('Circuit');
    const gridReady = race(t, poloId, 3, false);
    expect(gridReady.player.electric.key).toBe('running');
    expect(gridReady.player.gear).toBe(1);
    const coldParked = race(t, poloId, 3, true);
    expect(coldParked.player.electric.key).toBe('off');
  });
});
