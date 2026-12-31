import { cityCourse, GARDEN_SPAWN, locate, roadGrade, type City, type Street } from './city';
import { clearRoad, recoveryPose, recoveryRadius, type RoadPose } from './recovery';
import { electrics, park, electricalStep, engineRuns } from './poloElectrics';
import { btsDrive, btsRatios, runningGear, selectGear, suspension } from './poloDrive';
import { climate, tickWeather } from './weather';
import { intact, strike } from './damage';
import { depth } from './surface';
import { contactSurface, drivingWeight, lateralGrip, rideSetup, steeringRate } from './kitooroDrive';
import data from '@/data/gardens-gis.json';
import { CatmullRomCurve3, Vector3, MathUtils } from 'three';

export const cars = [
  {
    name: 'VW Polo 1.6',
    type: '2006 · 1.6 BTS · 6AT Tiptronic',
    paint: '#1c2129',
    stripe: '#1f2329',
    power: 6.3,
    grip: 1.09,
    limit: 53.3,
  },
  {
    name: 'Toyota Premio 1.8X',
    type: '2008 · 1.8 VVT-i · FWD Saloon',
    paint: '#eceee8',
    stripe: '#c8ced6',
    power: 7.8,
    grip: 1.07,
    limit: 46.5,
  },
  {
    name: 'Subaru Forester XT',
    type: '2005 · 2.0 Turbo · Symmetrical AWD',
    paint: '#1646a8',
    stripe: '#232933',
    power: 9.8,
    grip: 1.16,
    limit: 49.5,
  },
  {
    name: 'Toyota Harrier 240G',
    type: '2006 · 2.4 VVT-i · AWD Crossover',
    paint: '#f0f1ec',
    stripe: '#b8b4a6',
    power: 8.6,
    grip: 1.11,
    limit: 47.0,
  },
  {
    name: 'Toyota HiAce Drone',
    type: '2010 · 3.0 D-4D · RWD Commuter / Taxi',
    paint: '#f2f3ee',
    stripe: '#1152a8',
    power: 7.4,
    grip: 1.02,
    limit: 42.5,
  },
  {
    name: 'Land Cruiser Prado TX',
    type: '2007 · 3.0 D-4D · Full-Time 4WD',
    paint: '#c9cfd4',
    stripe: '#5c636b',
    power: 8.9,
    grip: 1.18,
    limit: 45.5,
  },
];

export type ChassisSpec = {
  front: number;
  rear: number;
  halfTrack: number;
  radius: number;
  contact: number;
  width: number;
  ratios: number[];
  frontDrive: number;
  shiftAt: number;
  redline: number;
  roughFactor: number;
  chaseDist: number;
  chaseHeight: number;
  lookHeight: number;
  hoodY: number;
  hoodZ: number;
  bumperZ: number;
  garageLerp: number;
  garageY: number;
  beam: [number, number, number];
};

const CHASSIS_SPECS: ChassisSpec[] = [
  // 0: 2006 VW Polo 1.6 (9N3) — FWD 6AT
  {
    front: 1.227,
    rear: 1.227,
    halfTrack: 0.72,
    radius: 0.298,
    contact: 1.1,
    width: 0.84,
    ratios: btsRatios,
    frontDrive: 1,
    shiftAt: 5900,
    redline: 6500,
    roughFactor: 1.0,
    chaseDist: -5.35,
    chaseHeight: 1.72,
    lookHeight: 0.88,
    hoodY: 1.28,
    hoodZ: 0.48,
    bumperZ: 2.08,
    garageLerp: 0.22,
    garageY: 1.55,
    beam: [0.55, 0.67, -2.02],
  },
  // 1: Toyota Premio 1.8X (NZT260) — FWD
  {
    front: 1.35,
    rear: 1.35,
    halfTrack: 0.77,
    radius: 0.312,
    contact: 1.22,
    width: 0.87,
    ratios: [0, 17.5, 11.8, 8.9, 6.9, 5.5, 4.6],
    frontDrive: 1.0,
    shiftAt: 6000,
    redline: 6600,
    roughFactor: 1.02,
    chaseDist: -5.75,
    chaseHeight: 1.80,
    lookHeight: 0.92,
    hoodY: 1.28,
    hoodZ: 0.56,
    bumperZ: 2.34,
    garageLerp: 0.18,
    garageY: 1.62,
    beam: [0.539, 0.644, -2.235],
  },
  // 2: Subaru Forester XT (SG5) — Symmetrical AWD Turbo
  {
    front: 1.265,
    rear: 1.26,
    halfTrack: 0.79,
    radius: 0.334,
    contact: 1.18,
    width: 0.89,
    ratios: [0, 18.8, 12.6, 9.4, 7.3, 5.8, 4.9],
    frontDrive: 0.48,
    shiftAt: 6450,
    redline: 7200,
    roughFactor: 0.78,
    chaseDist: -5.75,
    chaseHeight: 1.92,
    lookHeight: 0.98,
    hoodY: 1.38,
    hoodZ: 0.52,
    bumperZ: 2.22,
    garageLerp: 0.18,
    garageY: 1.68,
    beam: [0.569, 0.753, -2.121],
  },
  // 3: Toyota Harrier 240G (XU30 "Kawundo") — AWD Crossover
  {
    front: 1.358,
    rear: 1.357,
    halfTrack: 0.84,
    radius: 0.358,
    contact: 1.26,
    width: 0.94,
    ratios: [0, 18.2, 12.1, 9.1, 7.1, 5.7, 4.8],
    frontDrive: 0.56,
    shiftAt: 5900,
    redline: 6500,
    roughFactor: 0.84,
    chaseDist: -6.05,
    chaseHeight: 2.02,
    lookHeight: 1.04,
    hoodY: 1.48,
    hoodZ: 0.56,
    bumperZ: 2.36,
    garageLerp: 0.17,
    garageY: 1.76,
    beam: [0.581, 0.722, -2.254],
  },
  // 4: Toyota HiAce H200 ("Drone" / Matatu Taxi) — RWD Cab-Over Van
  {
    front: 1.32,
    rear: 1.25,
    halfTrack: 0.785,
    radius: 0.338,
    contact: 1.25,
    width: 0.88,
    ratios: [0, 19.6, 13.0, 9.6, 7.4, 5.9, 4.9],
    frontDrive: 0.0,
    shiftAt: 4400,
    redline: 5000,
    roughFactor: 0.96,
    chaseDist: -6.35,
    chaseHeight: 2.34,
    lookHeight: 1.22,
    hoodY: 1.72,
    hoodZ: 1.56,
    bumperZ: 2.28,
    garageLerp: 0.16,
    garageY: 1.92,
    beam: [0.556, 0.796, -2.224],
  },
  // 5: Toyota Land Cruiser Prado TX (J120) — Full-Time 4WD
  {
    front: 1.395,
    rear: 1.395,
    halfTrack: 0.855,
    radius: 0.388,
    contact: 1.3,
    width: 0.96,
    ratios: [0, 20.4, 13.6, 10.1, 7.8, 6.2, 5.2],
    frontDrive: 0.45,
    shiftAt: 4500,
    redline: 5100,
    roughFactor: 0.66,
    chaseDist: -6.35,
    chaseHeight: 2.24,
    lookHeight: 1.14,
    hoodY: 1.62,
    hoodZ: 0.58,
    bumperZ: 2.34,
    garageLerp: 0.16,
    garageY: 1.88,
    beam: [0.586, 0.881, -2.246],
  },
];

export const poloId = 0;
export const chassis = (id: number) => CHASSIS_SPECS[id] ?? CHASSIS_SPECS[1];
export type Mode = 'Stage' | 'Circuit';
const routes = {
  Stage: [22, 23, 21, 20, 19, 6, 8, 7, 3, 2, 1, 0, 9, 10, 17, 11, 14, 13, 12, 31],
  Circuit: [8, 7, 3, 4, 5, 6, 8],
};
export const clamp = MathUtils.clamp;
export function course(mode: Mode | 'Free Drive') {
  if (mode === 'Free Drive') return cityCourse();
  const loop = mode === 'Circuit',
    ids = routes[mode],
    points: Vector3[] = [],
    splits: number[] = [];
  let length = 0;
  for (let i = 1; i < ids.length; i++) {
    const a = 'n' + ids[i - 1],
      b = 'n' + ids[i];
    const edge = data.edges.find(
      (e) =>
        e.highway === 'service' &&
        e.surface === 'unpaved' &&
        ((e.from === a && e.to === b) || (e.from === b && e.to === a)),
    );
    if (!edge) throw Error('Missing rally road ' + a + ' to ' + b);
    const path = edge.from === a ? edge.points : [...edge.points].reverse();
    for (const [x, z] of path) {
      const p = new Vector3(x, 0, z);
      if (!points.length || points.at(-1)!.distanceTo(p) > 2) points.push(p);
    }
    length += edge.length;
    if (!loop && [6, 0].includes(ids[i])) splits.push(length);
  }
  if (loop) {
    points.pop();
    splits.push(length, length * 2);
  }
  const curve = new CatmullRomCurve3(points, loop);
  curve.arcLengthDivisions = 3000;
  // Filter tight survey kinks over a car-length scale, then sample at roughly one metre.
  const count = Math.round(length);
  function index(i: number) {
    return loop ? ((i % count) + count) % count : clamp(i, 0, count);
  }
  const raw = curve.getSpacedPoints(count);
  const road = raw.map((_, i) => {
    const p = new Vector3();
    for (let j = -10; j <= 10; j++) p.addScaledVector(raw[index(i + j)], (11 - Math.abs(j)) / 121);
    p.y =
      0.9 * Math.sin(((2 * Math.PI * i) / count) * (loop ? 3 : 10)) +
      0.24 * Math.sin(((2 * Math.PI * i) / count) * (loop ? 7 : 26));
    return p;
  });
  function at(d: number) {
    const f = (d * count) / length,
      i = Math.floor(f);
    return road[index(i)].clone().lerp(road[index(i + 1)], f - i);
  }
  function heading(d: number) {
    const v = at(d + 2).sub(at(d - 2));
    return Math.atan2(v.x, v.z);
  }
  function turn(d: number, span = 8) {
    const angle = heading(d + span) - heading(d);
    return -Math.atan2(Math.sin(angle), Math.cos(angle));
  }
  return {
    city: undefined as City | undefined,
    loop,
    length,
    surface: 'gravel' as 'gravel' | 'asphalt',
    total: loop ? length * 3 : length,
    splits,
    road,
    at,
    heading,
    turn,
    walls: barriers(length, loop, at, heading, splits),
  };
}
export type Track = ReturnType<typeof course>;
export const step = 1 / 120;
export type Input = {
  steer: number;
  gas: boolean;
  brake: boolean;
  clutch?: boolean;
  horn?: boolean;
  slide: boolean;
};
export function vehicle(track: Track, id: number, lane = 0, d = 0) {
  const p = track.at(d),
    yaw = -track.heading(d);
  return {
    id,
    street: track.city ? locate(p.x,p.z).road : undefined as Street | undefined,
    lane,
    d,
    x: p.x - lane * Math.cos(yaw),
    z: p.z - lane * Math.sin(yaw),
    yaw,
    vx: 0,
    vz: 0,
    spin: 0,
    speed: 0,
    forward: 0,
    side: 0,
    steering: 0,
    lock: 0,
    travel: 0,
    instruments: { fuel: 0.88, temp: 64, distance: 0 },
    mud: 0,
    damage: intact(),
    water: [0, 0, 0, 0],
    district: 0,
    earth: [0, 0, 0, 0],
    bumps: [0, 0, 0, 0],
    scrub: [0, 0, 0, 0],
    skid: 0,
    roll: 0,
    pitch: 0,
    slip: 0,
    braking: false,
    gear: 1,
    electric: electrics(),
    drive: runningGear(),
    manual: false,
    rpm: 975,
    shiftTime: 0,
    shiftDirection: 0,
    load: 0,
    shiftCount: 0,
    reverse: 0,
    impact: 0,
    finish: 0,
    stuck: 0,
  };
}
export type Driver = ReturnType<typeof vehicle>;
export function race(track: Track, id: number, start = 0, cold = false) {
  let player: Driver;
  if (track.city) {
    const hit = locate(GARDEN_SPAWN.x, GARDEN_SPAWN.z);
    player = Object.assign(vehicle(track, id, 0, 0), {
      x: hit.x,
      z: hit.z,
      yaw: -GARDEN_SPAWN.heading,
      street: hit.road,
      lane: 0,
      d: track.city.distanceAlong(hit.x, hit.z),
    });
  } else {
    player = vehicle(track, id);
  }
  if (cold && id === poloId) park(player);
  return {
    track,
    player,
    drivers: track.loop
      ? [
          player,
          vehicle(track, (id + 1) % cars.length, -3.1),
          vehicle(track, (id + 2) % cars.length, 3.1),
        ]
      : [player],
    weather: climate(start),
    time: track.city ? 0 : -3,
    paused: false,
    penalty: 0,
    splits: [] as number[],
    hit: 0,
    reset: 0,
    lastSafe: undefined as RoadPose | undefined,
    trafficOccupied: undefined as ((x: number, z: number) => boolean) | undefined,
    trace: [] as number[][],
  };
}
export type Race = ReturnType<typeof race>;

// Progress is measured from the car, never used to set its pose during driving.
// Stay on adjacent segments so hairpins and the start/finish seam can't skip laps.
function measure(t: Track, v: Driver) {
  if (t.city) {
    const here = locate(v.x, v.z);
    v.street = here.road;
    v.lane = here.lane;
    // Only the bird and camera animation need a position on the reference line.
    v.d = t.city.distanceAlong(v.x,v.z);
    v.forward = -Math.sin(v.yaw) * v.vx + Math.cos(v.yaw) * v.vz;
    v.side = -Math.cos(v.yaw) * v.vx - Math.sin(v.yaw) * v.vz;
    v.speed = Math.hypot(v.vx, v.vz);
    return;
  }
  const scale = t.length / (t.road.length - 1);
  let best = Infinity,
    dist = v.d,
    lane = v.lane;
  const base = Math.floor(v.d / scale);
  for (let i = base - 5; i <= base + 5; i++) {
    const count = t.road.length - 1;
    if (!t.loop && (i < 0 || i >= count)) continue;
    const j = ((i % count) + count) % count,
      a = t.road[j],
      b = t.road[j + 1];
    const dx = b.x - a.x,
      dz = b.z - a.z,
      len = dx * dx + dz * dz;
    if (len < 1e-8) continue;
    const x = v.x - a.x,
      z = v.z - a.z,
      u = clamp((x * dx + z * dz) / len, 0, 1);
    const error = (x - u * dx) ** 2 + (z - u * dz) ** 2;
    if (error < best) {
      best = error;
      dist = (i + u) * scale;
      lane = (z * dx - x * dz) / Math.sqrt(len);
    }
  }
  v.d = dist;
  v.lane = lane;
  v.forward = -Math.sin(v.yaw) * v.vx + Math.cos(v.yaw) * v.vz;
  v.side = -Math.cos(v.yaw) * v.vx - Math.sin(v.yaw) * v.vz;
  v.speed = Math.hypot(v.vx, v.vz);
}
export function recover(r: Race) {
  if (r.time < 0 || r.paused || r.player.finish) return;
  const city = r.track.city;
  const radius = recoveryRadius(chassis(r.player.id));
  const occupied = (x: number, z: number) => Boolean(r.trafficOccupied?.(x,z)) ||
    r.drivers.some(b => b !== r.player && Math.hypot(b.x-x,b.z-z) <= radius + recoveryRadius(chassis(b.id)));
  const safe = city && recoveryPose(city, r.player, radius, occupied, r.lastSafe);
  if (city && !safe) return;
  const d = safe && city ? city.distanceAlong(safe.x,safe.z) : Math.max(0, r.player.d - 3);
  for (const offset of [0, -3, 3]) {
    const pose = vehicle(r.track, r.player.id, offset, d);
    if (safe) Object.assign(pose, safe);
    if (safe || r.drivers.slice(1).every((b) => Math.hypot(b.x - pose.x, b.z - pose.z) > 4.6)) {
      Object.assign(r.player, pose, {
        electric: r.player.electric,
        rpm: r.player.rpm,
        drive: { ...pose.drive, stalled: r.player.drive.stalled },
        instruments: r.player.instruments,
        manual: r.player.manual,
        gear: r.player.id === poloId && r.player.manual ? 0 : 1,
        mud: r.player.mud,
        damage: r.player.damage,
      });
      if (!r.track.city) r.penalty += 5;
      r.reset = 1.5;
      return;
    }
  }
}
export function rival(t: Track, v: Driver, index: number): Input {
  const ahead = 4 + v.speed * 0.43;
  const p = t.at(v.d + ahead),
    a = t.heading(v.d + ahead);
  const offset = index === 1 ? -1.6 : index === 2 ? 1.6 : 0;
  const dx = p.x - offset * Math.cos(a) - v.x,
    dz = p.z + offset * Math.sin(a) - v.z;
  const lateral = -dx * Math.cos(v.yaw) - dz * Math.sin(v.yaw);
  const steer = Math.atan2(5.36 * lateral, dx * dx + dz * dz);
  let target = index === 2 ? 21 : 24;
  for (let m = 0; m < 50; m += 4) {
    const curvature = Math.abs(t.turn(v.d + m, 7)) / 7;
    target = Math.min(target, Math.sqrt(5.1 / (curvature + 0.001) + Math.max(0, m - 5) * 11));
  }
  return {
    steer: clamp(steer / steerLimit(v.speed), -1, 1),
    gas: v.speed < target,
    brake: v.speed > target + 0.6,
    slide: false,
  };
}
const steerLimit = (speed: number) => 0.61 / (1 + speed * 0.079);
// Overall ratios include the final drive. Wheel radius matches the tyre mesh.
const rpmAt = (id: number, speed: number, gear: number) =>
  (Math.abs(speed) * 60 * chassis(id).ratios[gear]) / (2 * Math.PI * chassis(id).radius);
export function shift(v: Driver, direction: 1 | -1, clutch = false) {
  if (v.id === poloId) return selectGear(v, direction, clutch);
  const next = v.gear + direction;
  if (
    v.shiftTime > 0 ||
    v.reverse > 0.32 ||
    next < 1 ||
    next >= chassis(v.id).ratios.length ||
    rpmAt(v.id, v.forward, next) > chassis(v.id).redline - 50
  )
    return false;
  v.gear = next;
  v.shiftTime = 0.17;
  v.shiftDirection = direction;
  v.shiftCount++;
  return true;
}
export function transmission(v: Driver, forward: number, gas: boolean, backing: boolean) {
  v.shiftTime = Math.max(0, v.shiftTime - step);
  if (backing) v.gear = 1;
  if (!v.manual && !backing) {
    const rpm = rpmAt(v.id, forward, v.gear);
    if (rpm > chassis(v.id).shiftAt) shift(v, 1);
    else if (rpm < 3150) shift(v, -1);
  }
  const coupled = rpmAt(v.id, forward, v.gear);
  const { ratios } = chassis(v.id);
  const limiter = coupled > chassis(v.id).redline;
  const target = Math.min(chassis(v.id).redline + 120, Math.max(gas ? 2350 : 975, coupled));
  v.rpm += (target - v.rpm) * step * (v.shiftTime > 0 ? 18 : 12);
  const clutch = clamp(1 - v.shiftTime / 0.12, 0, 1);
  v.load = backing ? 0.55 : gas && !limiter ? clutch : 0;
  const torque = 0.76 + 0.24 * Math.sin(Math.PI * clamp((v.rpm - 1200) / 7000, 0, 1));
  return v.load * torque * (ratios[v.gear] / ratios[1]) ** 0.32;
}
function drive(t: Track, v: Driver, input: Input, wet: number) {
  const spec = chassis(v.id),
    car = cars[v.id],
    s = Math.sin(v.yaw),
    c = Math.cos(v.yaw);
  const forward = -s * v.vx + c * v.vz,
    side = -c * v.vx - s * v.vz;
  const local = v.district = drivingWeight(t, v);
  const setup = rideSetup(v.id);
  const rack = MathUtils.lerp(4.3, steeringRate(input.steer, v.steering, v.speed), local);
  v.steering += clamp(input.steer - v.steering, -step * rack, step * rack);
  const damage = v.damage;
  v.lock =
    steerLimit(Math.abs(forward)) * (v.steering * (1 - 0.13 * damage.front) + 0.085 * damage.alignment);
  const polo = v.id === poloId,
    gravel = v.street ? !v.street.paved : t.surface === 'gravel';
  let engine: number, brake: number;
  if (polo) {
    engine = btsDrive(v, input, forward, step);
    const pressure = 11.7 * v.drive.pressure;
    brake = clamp(forward / step, -pressure, pressure);
  } else {
    v.reverse = input.brake && !input.gas && forward < 0.35 ? v.reverse + step : 0;
    const backing = v.reverse > 0.32;
    v.braking = input.slide || (input.brake && !backing);
    const torque =
      transmission(v, forward, input.gas && !input.brake, backing) * (1 - 0.42 * damage.engine);
    engine = backing
      ? forward > -9
        ? -4.8
        : 0
      : input.gas && !input.brake
        ? car.power * torque * clamp(1 - (Math.max(0, forward) / car.limit) ** 2, 0, 1)
        : 0;
    brake = input.brake && !backing ? clamp(forward / step, -12, 12) : 0;
  }
  const relative = v.yaw + (v.street?.heading ?? t.heading(v.d));
  const halfRoad = v.street ? v.street.width / 2 : 4.55;
  const surface = (x: number) => 1 - 0.42 * clamp((Math.abs(x) - halfRoad) / 2.6, 0, 1);
  let ax = 0,
    ay = 0,
    moment = 0,
    slip = 0;
  let loose = 0;
  // The rendered origin sits midway between the axles. A front-heavy
  // chassis yaws about a point ahead of that origin, even under braking.
  const centre = local * (setup.front - .5) * (spec.front + spec.rear);
  // Bicycle model with combined longitudinal and lateral grip at each axle.
  for (const front of [true, false]) {
    const z = front ? spec.front : -spec.rear;
    const steer = front ? v.lock : 0,
      cs = Math.cos(steer),
      sn = Math.sin(steer);
    const lateral = side + v.spin * (z - centre),
      across = lateral * cs - forward * sn,
      along = forward * cs + lateral * sn;
    const lane = v.lane + Math.sin(relative) * z;
    const axle = v.d + Math.cos(relative) * z;
    const k = front ? 0 : 1;
    let roadGrip = 0;
    for (const side of [-1, 1]) {
      const wheel = k + side + 1;
      if (local > 0) {
        const lateralOffset = side * spec.halfTrack;
        const contact = contactSurface(v.x - s*z - c*lateralOffset, v.z + c*z - s*lateralOffset, wet);
        roadGrip += contact.grip * .5;
        v.earth[wheel] = contact.earth * local;
        v.bumps[wheel] = contact.bump;
      } else {
        v.earth[wheel] = v.bumps[wheel] = 0;
      }
      v.water[wheel] = t.city ? 0 : depth(
        t,
        axle - side * spec.halfTrack * Math.sin(relative),
        lane + side * spec.halfTrack * Math.cos(relative),
        wet,
      );
    }
    const water = (v.water[k] + v.water[k + 2]) * 0.5;
    const distance = v.speed * step;
    if (!v.street?.paved) v.mud += (1 - v.mud) * distance * wet * (0.0035 + 0.017 * water + 0.005 * v.slip);
    const legacyGrip =
      (surface(lane - spec.halfTrack * Math.cos(relative)) +
        surface(lane + spec.halfTrack * Math.cos(relative))) *
      0.5;
    const grip = MathUtils.lerp(legacyGrip, roadGrip, local);
    const earth = (v.earth[k] + v.earth[k + 2]) * .5;
    // Rolling resistance follows the same four contact patches as grip.
    loose += (1 - grip) * .5;
    const originalLoad = polo ? clamp(0.61 + v.pitch * 3.65, 0.39, 0.83) : 0.51 + v.pitch * 1.55;
    const transfer = v.pitch * setup.height / (.005 * 9.81 * (spec.front + spec.rear));
    const frontLoad = MathUtils.lerp(originalLoad, clamp(setup.front + transfer, .31, .82), local);
    const load = front ? frontLoad : 1 - frontLoad;
    const suspension = 1 - (front ? 0.19 * damage.front : 0.26 * damage.rear);
    const capacity =
      (polo ? (gravel ? 8.38 + local * 3.27 : 11.65) : 10.8 * car.grip) *
      load *
      grip *
      suspension *
      (1 - 0.23 * wet - 0.15 * water);
    ax -= water * along * Math.abs(along) * 0.002;
    const locked = input.slide && !front;
    const demand = locked
      ? -clamp(along / step, -capacity, capacity)
      : engine * (front ? spec.frontDrive : 1 - spec.frontDrive) -
        brake * MathUtils.lerp(polo ? load : front ? 0.6 : 0.4, load, local);
    const traction = clamp(demand, -capacity * 0.87, capacity * 0.87);
    const angle = Math.atan2(across, Math.max(3, Math.abs(along)));
    // Cornering stiffness grows more slowly than normal load. An unloaded
    // rear tyre still responds to small slip angles before reaching its limit.
    const response = local ? lateralGrip(angle * Math.sqrt(.5 / load), earth, wet) : 0;
    const corner =
      -MathUtils.lerp(Math.tanh(angle * 8), response, local) *
      Math.sqrt(Math.max(0, capacity ** 2 - traction ** 2)) *
      (locked ? 0.09 : 1);
    const force = corner * cs + traction * sn;
    ax += traction * cs - corner * sn;
    ay += force;
    moment += force * (z - centre);
    const scrub = locked ? 1 : Math.max(Math.abs(angle) * 2.6,
      local * MathUtils.smoothstep(Math.abs(demand) / Math.max(.01, capacity), .83, 1.45));
    v.scrub[k] = v.scrub[k + 2] = Math.min(1, scrub);
    slip = Math.max(slip, scrub);
  }
  const drag = polo
    ? ((gravel ? 0.245 : 0.128) + 0.00035 * forward ** 2 + 1.15 * loose) *
      clamp(forward * 4, -1, 1)
    : (0.58 + forward ** 2 * 0.0019 + 1.75 * spec.roughFactor * loose) * clamp(forward * 3, -1, 1);
  ax -= drag;
  // Resolve gravity along the actual heading, including reverse travel.
  // Tyres hold the cross slope at rest. Gravity does not pitch the springs.
  const grade=t.city?roadGrade(v.x, v.z, -s, c, 1.25):
    (t.at(v.d+1.25).y-t.at(v.d-1.25).y)*Math.cos(relative)/2.5;
  const sprungAx=ax;
  const moving=clamp(Math.abs(forward)*3,0,1);
  ax -= moving*9.81*grade/Math.sqrt(1+grade*grade);
  v.vx += (-s * ax - c * ay) * step;
  v.vz += (c * ax - s * ay) * step;
  const inertia = MathUtils.lerp(1.68, .25 * (spec.front + spec.rear) ** 2, local);
  v.spin = clamp(v.spin + step * (moment / inertia - v.spin * 0.46), -3.9, 3.9);
  v.yaw += v.spin * step;
  v.x += v.vx * step;
  v.z += v.vz * step;
  v.travel += forward * step;
  if (v.id === poloId) {
    // Gauge estimates only. A short race starts with a partially warmed engine.
    const g = v.instruments;
    if (engineRuns(v)) {
      g.distance += v.speed * step;
      g.fuel = Math.max(0, g.fuel - (step * (0.8 + v.load * v.rpm * 0.003)) / (3600 * 45));
      g.temp += (90 + v.damage.engine * 17 - g.temp) * step * (0.017 + 0.022 * v.load);
    }
  }
  suspension(v, sprungAx, ay, step, gravel, spec.front, spec.rear, spec.halfTrack);
  v.slip = clamp(slip, 0, 1);
  v.skid += (v.slip - v.skid) * step * (v.slip > v.skid ? 24 : 9);
  v.impact = Math.max(0, v.impact - step);
}

// Three overlapping contact circles represent the cabin and bumpers.
// Resolve the closing velocity at the contact, including its lever arm.
function contact(
  a: Driver,
  b: Driver | null,
  ax: number,
  az: number,
  bx: number,
  bz: number,
  radius: number,
) {
  const dx = ax - bx,
    dz = az - bz,
    len = Math.hypot(dx, dz);
  if (len >= radius || len < 1e-8) return;
  const nx = dx / len,
    nz = dz / len;
  const la = (ax - a.x) * nz - (az - a.z) * nx;
  const lb = b ? (bx - b.x) * nz - (bz - b.z) * nx : 0;
  const closing =
    (a.vx - (b?.vx ?? 0)) * nx + (a.vz - (b?.vz ?? 0)) * nz + a.spin * la - (b?.spin ?? 0) * lb;
  const correction = (radius - len) * (b ? 0.5 : 1);
  const impulse = (-1.23 * closing) / ((b ? 2 : 1) + (la * la + lb * lb) / 1.68);
  if (impulse > 2.5) {
    strike(a, ax - a.x - nx, az - a.z - nz, impulse);
    if (b) strike(b, bx - b.x + nx, bz - b.z + nz, impulse);
  }
  a.x += nx * correction;
  a.z += nz * correction;
  if (b) {
    b.x -= nx * correction;
    b.z -= nz * correction;
  }
  if (closing >= 0) return;
  const friction = clamp(
    (-(a.vx - (b?.vx ?? 0)) * nz + (a.vz - (b?.vz ?? 0)) * nx) * (b ? 0.5 : 1),
    -impulse * 0.34,
    impulse * 0.34,
  );
  const ix = nx * impulse + nz * friction,
    iz = nz * impulse - nx * friction;
  a.vx += ix;
  a.vz += iz;
  a.spin += (la * impulse) / 1.68;
  if (b) {
    b.vx -= ix;
    b.vz -= iz;
    b.spin -= (lb * impulse) / 1.68;
  }
  if (closing < -2) {
    a.impact = 0.45;
    if (b) b.impact = 0.45;
  }
}
export function collide(a: Driver, b: Driver) {
  if (Math.hypot(a.x - b.x, a.z - b.z) > 5) return;
  const ca = chassis(a.id),
    cb = chassis(b.id);
  for (const i of [ca.contact, 0, -ca.contact])
    for (const j of [cb.contact, 0, -cb.contact])
      contact(
        a,
        b,
        a.x - i * Math.sin(a.yaw),
        a.z + i * Math.cos(a.yaw),
        b.x - j * Math.sin(b.yaw),
        b.z + j * Math.cos(b.yaw),
        ca.width + cb.width,
      );
}
export type Wall = { x: number; z: number; endX: number; endZ: number; y: number };
function barriers(
  length: number,
  loop: boolean,
  at: (d: number) => Vector3,
  heading: (d: number) => number,
  splits: number[],
) {
  const walls: Wall[] = [];
  function point(d: number, lane: number) {
    const p = at(d),
      h = heading(clamp(d, 0, length)),
      extra = d - clamp(d, 0, length);
    return {
      x: p.x - lane * Math.cos(h) + extra * Math.sin(h),
      z: p.z + lane * Math.sin(h) + extra * Math.cos(h),
      y: p.y,
    };
  }
  function add(a: ReturnType<typeof point>, b: ReturnType<typeof point>) {
    walls.push({ ...a, endX: b.x, endZ: b.z });
  }
  for (const side of [-1, 1]) {
    const first = loop ? 0 : -16,
      last = loop ? length : length + 16;
    for (let d = first; d < last; d += 3)
      add(point(d, side * 8.2), point(Math.min(d + 3, last), side * 8.2));
    for (const d of loop ? [0] : [0, ...splits, length]) {
      const post = point(d, side * 6.6);
      add(post, post);
    }
  }
  if (!loop) for (const d of [-16, length + 16]) add(point(d, -8.2), point(d, 8.2));
  return walls;
}
function hitWalls(t: Track, v: Driver) {
  for (const wall of t.city ? t.city.contacts(v.x,v.z) : t.walls) {
    const { x, z, endX, endZ } = wall;
    if (
      v.x < Math.min(x, endX) - 3 ||
      v.x > Math.max(x, endX) + 3 ||
      v.z < Math.min(z, endZ) - 3 ||
      v.z > Math.max(z, endZ) + 3
    )
      continue;
    const dx = endX - x,
      dz = endZ - z;
    const spec = chassis(v.id);
    for (const i of [spec.contact, 0, -spec.contact]) {
      const px = v.x - Math.sin(v.yaw) * i,
        pz = v.z + Math.cos(v.yaw) * i;
      const u = clamp(((px - x) * dx + (pz - z) * dz) / (dx * dx + dz * dz || 1), 0, 1);
      contact(v, null, px, pz, x + dx * u, z + dz * u, spec.width + 0.145);
    }
  }
}
export function tick(r: Race, input: Input) {
  const { player, track } = r;
  if (r.paused || player.finish) return;
  electricalStep(player, input, step);
  if (player.id === poloId) {
    if (r.time < 0 && !engineRuns(player)) {
      player.drive.timer = Math.max(0, player.drive.timer - step);
      return;
    }
  }
  r.time += step;
  tickWeather(r.weather, r.time, step);
  if (r.time < 0) return;
  r.reset = Math.max(0, r.reset - step);
  for (const [i, v] of r.drivers.entries()) {
    if (v.finish) continue;
    drive(track, v, i ? rival(track, v, i) : input, r.weather.wet);
    if (i) {
      v.stuck = v.speed < 2 ? v.stuck + step : 0;
      if (v.stuck > 2.5) {
        const next = vehicle(track, v.id, i === 1 ? -2 : 2, Math.max(0, v.d - 5));
        if (r.drivers.every((b) => b === v || Math.hypot(b.x - next.x, b.z - next.z) > 5))
          Object.assign(v, next, { mud: v.mud, damage: v.damage, instruments: v.instruments });
      }
    }
  }
  for (let i = 0; i < r.drivers.length; i++)
    for (const b of r.drivers.slice(i + 1)) {
      const a = r.drivers[i];
      if (!a.finish && !b.finish) collide(a, b);
    }
  for (const v of r.drivers) {
    if (v.finish) continue;
    hitWalls(track, v);
    measure(track, v);
    if (!track.city && v.d >= track.total - 0.001 && Math.abs(v.lane) < 6.5 && v.forward > 0) {
      v.finish = r.time + (v === player ? r.penalty : 0);
      v.d = track.total;
    }
  }
  r.hit = player.impact;
  if (track.city) {
    // Keep a validated centreline fallback, sampled once a second rather than per tyre tick.
    if (Math.floor(r.time) !== Math.floor(r.time-step) && Math.abs(player.lane) < 1) {
      const { x,z,road } = locate(player.x,player.z);
      if (clearRoad(track.city,{x,z},recoveryRadius(chassis(player.id)))) {
        const yaw = -road.heading + (Math.cos(player.yaw+road.heading)<0 ? Math.PI : 0);
        r.lastSafe = { x,z,street:road,yaw };
      }
    }
    return;
  }
  if (player.d >= track.splits[r.splits.length]) r.splits.push(r.time + r.penalty);
  if (!track.loop && r.trace.length < 6000 && r.time >= r.trace.length * 0.1)
    r.trace.push([player.d, player.x, player.z, player.yaw, player.travel]);
}
export function place(r: Race) {
  return (
    1 +
    r.drivers
      .slice(1)
      .filter((v) => (v.finish ? !r.player.finish || v.finish < r.player.finish : v.d > r.player.d))
      .length
  );
}
export function clock(t: number) {
  return Math.floor(t / 60) + ':' + ((Math.floor(t * 100) % 6000) / 100).toFixed(2).padStart(5, '0');
}
