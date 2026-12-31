import * as T from 'three';
import { eastSpine, roadGrade, roadHeight, spine } from './city';
import { model, orientWheel } from './cars';
import { chassis, type Driver } from './race';

export type TrafficSample = {
  x: number;
  z: number;
  fx: number;
  fz: number;
  yaw: number;
};

export type TrafficRoute = {
  name: 'east' | 'north';
  points: [number, number][];
  cumDist: number[];
  length: number;
};

function makeRoute(name: 'east' | 'north', raw: [number, number][]): TrafficRoute {
  const points: [number, number][] = raw.length >= 2 ? raw : [[0, 0], [0, -100]];
  const cumDist = [0];
  for (let i = 1; i < points.length; i++) {
    const d = Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
    cumDist.push(cumDist[i - 1] + d);
  }
  return { name, points, cumDist, length: Math.max(1, cumDist[cumDist.length - 1]) };
}

/**
 * Sample a point and unit forward vector along a traffic corridor.
 * Uganda is RHD (keep-left): left lateral vector for forward (fx, fz) is (fz, -fx).
 */
export function sampleTrafficRoute(
  route: TrafficRoute,
  dist: number,
  direction: 1 | -1,
  leftOffsetMeters: number,
): TrafficSample {
  const clamped = Math.max(0.01, Math.min(route.length - 0.01, dist));
  let lo = 0;
  let hi = route.cumDist.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (route.cumDist[mid] <= clamped) lo = mid;
    else hi = mid;
  }
  const segLen = Math.max(1e-4, route.cumDist[hi] - route.cumDist[lo]);
  const t = (clamped - route.cumDist[lo]) / segLen;
  const [ax, az] = route.points[lo];
  const [bx, bz] = route.points[hi];
  const cx = ax + (bx - ax) * t;
  const cz = az + (bz - az) * t;
  const rawLen = Math.max(1e-4, Math.hypot(bx - ax, bz - az));
  const fx = ((bx - ax) / rawLen) * direction;
  const fz = ((bz - az) / rawLen) * direction;
  // In Entebbe ENU (+X East, +Z South), left of forward (fx, fz) is (fz, -fx).
  const lx = fz;
  const lz = -fx;
  return {
    x: cx + lx * leftOffsetMeters,
    z: cz + lz * leftOffsetMeters,
    fx,
    fz,
    yaw: Math.atan2(fx, fz),
  };
}

export function buildTrafficRoutes() {
  // Extend the eastern corridor north up Berkeley Rd right past Victoria Mall & Best Western
  // so living RHD Ugandan traffic & pedestrians greet drivers immediately outside Botanical Gate!
  const berkeleyNorth: [number, number][] = [
    [1542.52, -1121.65],
    [1535.61, -1095.95],
    [1526.4, -995.0],
  ];
  return {
    east: makeRoute('east', [...berkeleyNorth, ...eastSpine]),
    north: makeRoute('north', spine),
  };
}

function makeDoorDecalTexture(kind: 'matatu' | 'un'): T.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const g = c.getContext('2d')!;
  if (kind === 'matatu') {
    // Classic Ugandan PSV blue-and-white checkered belt
    const sq = 16;
    for (let y = 0; y < 64; y += sq) {
      for (let x = 0; x < 256; x += sq) {
        const even = ((x / sq) + (y / sq)) % 2 === 0;
        g.fillStyle = even ? '#1d4ed8' : '#f8fafc';
        g.fillRect(x, y, sq, sq);
      }
    }
  } else {
    // Authentic white UN Land Cruiser door stencil ('UN' in crisp black)
    g.clearRect(0, 0, 256, 64);
    g.fillStyle = '#0f172a';
    g.font = '900 50px Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('UN', 128, 34);
  }
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function buildBodaBoda(vestColor: number, bikeColor: number) {
  const group = new T.Group();
  const body = new T.Group();
  group.add(body);

  const darkMat = new T.MeshStandardMaterial({ color: 0x1b1e23, roughness: 0.55, metalness: 0.35 });
  const paintMat = new T.MeshStandardMaterial({ color: bikeColor, roughness: 0.3, metalness: 0.45 });
  const chromeMat = new T.MeshStandardMaterial({ color: 0xd4dae0, roughness: 0.22, metalness: 0.8 });
  const vestMat = new T.MeshStandardMaterial({
    color: vestColor,
    emissive: vestColor,
    emissiveIntensity: 0.14,
    roughness: 0.55,
  });
  const skinMat = new T.MeshStandardMaterial({ color: 0x4b3022, roughness: 0.78 });
  const jeansMat = new T.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.82 });
  const lampMat = new T.MeshStandardMaterial({
    color: 0xfff8db,
    emissive: 0xffe4a0,
    emissiveIntensity: 0.9,
  });

  // Wheels (radius 0.31 m)
  const wheelGeo = new T.CylinderGeometry(0.31, 0.31, 0.11, 14);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheels: T.Group[] = [];
  for (const wz of [-0.62, 0.64]) {
    const wg = new T.Group();
    wg.position.set(0, 0.31, wz);
    const tire = new T.Mesh(wheelGeo, darkMat);
    tire.castShadow = true;
    wg.add(tire);
    group.add(wg);
    wheels.push(wg);
  }

  // Bajaj Boxer frame, red/black teardrop tank, black padded bench seat, rear carrier rack
  const chassisBar = new T.Mesh(new T.BoxGeometry(0.22, 0.34, 1.05), darkMat);
  chassisBar.position.set(0, 0.52, 0.02);
  chassisBar.castShadow = true;
  body.add(chassisBar);

  const tank = new T.Mesh(new T.BoxGeometry(0.3, 0.24, 0.52), paintMat);
  tank.position.set(0, 0.78, -0.18);
  tank.castShadow = true;
  body.add(tank);

  const seat = new T.Mesh(new T.BoxGeometry(0.28, 0.14, 0.74), darkMat);
  seat.position.set(0, 0.78, 0.35);
  body.add(seat);

  const fork = new T.Mesh(new T.CylinderGeometry(0.03, 0.03, 0.68, 6), chromeMat);
  fork.position.set(0, 0.68, -0.52);
  fork.rotation.x = 0.28;
  body.add(fork);

  const bars = new T.Mesh(new T.CylinderGeometry(0.02, 0.02, 0.66, 6), chromeMat);
  bars.rotation.z = Math.PI / 2;
  bars.position.set(0, 0.98, -0.42);
  body.add(bars);

  const headlamp = new T.Mesh(new T.SphereGeometry(0.085, 8, 8), lampMat);
  headlamp.position.set(0, 0.88, -0.62);
  body.add(headlamp);

  const exhaust = new T.Mesh(new T.CylinderGeometry(0.04, 0.045, 0.82, 7), chromeMat);
  exhaust.rotation.x = Math.PI / 2;
  exhaust.position.set(0.16, 0.38, 0.32);
  body.add(exhaust);

  // Rider wearing bright reflective Ugandan boda vest & helmet
  const torso = new T.Mesh(new T.BoxGeometry(0.38, 0.52, 0.26), vestMat);
  torso.position.set(0, 1.15, 0.18);
  torso.rotation.x = -0.22;
  torso.castShadow = true;
  body.add(torso);

  const helmet = new T.Mesh(new T.SphereGeometry(0.145, 10, 8), darkMat);
  helmet.position.set(0, 1.54, 0.08);
  helmet.castShadow = true;
  body.add(helmet);

  for (const side of [-1, 1]) {
    const leg = new T.Mesh(new T.BoxGeometry(0.12, 0.44, 0.15), jeansMat);
    leg.position.set(side * 0.19, 0.64, 0.06);
    leg.rotation.x = -0.45;
    body.add(leg);
    const arm = new T.Mesh(new T.BoxGeometry(0.09, 0.1, 0.42), skinMat);
    arm.position.set(side * 0.24, 1.12, -0.14);
    arm.rotation.x = 0.32;
    body.add(arm);
  }

  return { group, body, wheels };
}

type ActiveVehicle = {
  kind: 'car' | 'boda';
  route: TrafficRoute;
  direction: 1 | -1;
  dist: number;
  baseSpeed: number;
  speed: number;
  laneOffset: number;
  wheelRadius: number;
  travel: number;
  group: T.Group;
  wheels: T.Group[];
  brakeLights?: T.MeshStandardMaterial[];
  headlamps?: T.MeshStandardMaterial[][];
};

type PedestrianAgent = {
  route: TrafficRoute;
  direction: 1 | -1;
  dist: number;
  speed: number;
  sideOffset: number;
  phase: number;
  heightScale: number;
  shirtColor: T.Color;
};

const PED_SHIRT_COLORS = [
  0xeab308, // MTN yellow
  0xdc2626, // Airtel / red
  0x2563eb, // royal blue
  0x16a34a, // emerald green
  0xf97316, // burnt orange
  0xf8fafc, // white shirt
  0x7c3aed, // purple
  0x0d9488, // teal
];

export type TrafficFleetAssets = {
  hiace: T.Group;
  prado: T.Group;
  premio: T.Group;
  forester: T.Group;
  harrier: T.Group;
};

export function createEntebbeTraffic(fleet: TrafficFleetAssets) {
  const root = new T.Group();
  root.name = 'entebbe-living-traffic';
  const routes = buildTrafficRoutes();

  const matatuTex = makeDoorDecalTexture('matatu');
  const unTex = makeDoorDecalTexture('un');
  const matatuDecalMat = new T.MeshStandardMaterial({
    map: matatuTex,
    roughness: 0.4,
    metalness: 0.1,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const unDecalMat = new T.MeshStandardMaterial({
    map: unTex,
    transparent: true,
    roughness: 0.4,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });

  const active: ActiveVehicle[] = [];

  // 16 Living RHD Ugandan AI vehicles across East (Botanical Gate <-> Berkeley Rd <-> Victoria Mall <-> Entebbe Town <-> Kitooro)
  // and North (Kitooro <-> Market <-> Kiwafu Rd <-> Nakiwogo Ferry)
  const carSpecs: {
    id: number;
    asset: T.Group;
    paint: string;
    plate: string;
    livery?: 'matatu' | 'un';
    route: TrafficRoute;
    frac: number;
    direction: 1 | -1;
    speed: number;
  }[] = [
    // East corridor (Victoria Mall -> Berkeley Rd -> Botanical Gate -> Entebbe Town -> Kitooro)
    { id: 4, asset: fleet.hiace, paint: '#f3f5f8', plate: 'UAZ 418K', livery: 'matatu', route: routes.east, frac: 0.04, direction: 1, speed: 9.2 },
    { id: 5, asset: fleet.prado, paint: '#f8fafc', plate: 'UN 204U', livery: 'un', route: routes.east, frac: 0.12, direction: -1, speed: 10.4 },
    { id: 1, asset: fleet.premio, paint: '#cbd5e1', plate: 'UBG 612M', route: routes.east, frac: 0.22, direction: 1, speed: 10.8 },
    { id: 4, asset: fleet.hiace, paint: '#f4f6f9', plate: 'UBD 903A', livery: 'matatu', route: routes.east, frac: 0.44, direction: -1, speed: 8.8 },
    { id: 2, asset: fleet.forester, paint: '#1e3a5f', plate: 'UBH 347P', route: routes.east, frac: 0.56, direction: 1, speed: 11.4 },
    { id: 3, asset: fleet.harrier, paint: '#1c2028', plate: 'UBJ 115G', route: routes.east, frac: 0.70, direction: -1, speed: 10.5 },
    { id: 1, asset: fleet.premio, paint: '#f8f6ef', plate: 'UBA 784C', route: routes.east, frac: 0.84, direction: 1, speed: 9.8 },
    { id: 4, asset: fleet.hiace, paint: '#f2f4f7', plate: 'UAY 520T', livery: 'matatu', route: routes.east, frac: 0.94, direction: -1, speed: 8.6 },
    // North corridor (Kitooro -> Market -> Taxi Park -> Kiwafu Rd -> Nakiwogo Ferry)
    { id: 4, asset: fleet.hiace, paint: '#f3f5f8', plate: 'UBC 219E', livery: 'matatu', route: routes.north, frac: 0.04, direction: 1, speed: 8.4 },
    { id: 1, asset: fleet.premio, paint: '#94a3b8', plate: 'UBK 840R', route: routes.north, frac: 0.10, direction: -1, speed: 9.8 },
    { id: 5, asset: fleet.prado, paint: '#f8fafc', plate: 'UN 118U', livery: 'un', route: routes.north, frac: 0.17, direction: 1, speed: 10.6 },
    { id: 3, asset: fleet.harrier, paint: '#cbd2d9', plate: 'UBF 562L', route: routes.north, frac: 0.28, direction: -1, speed: 11.0 },
    { id: 4, asset: fleet.hiace, paint: '#f5f6f8', plate: 'UAX 771W', livery: 'matatu', route: routes.north, frac: 0.42, direction: 1, speed: 9.4 },
    { id: 2, asset: fleet.forester, paint: '#9aa5b1', plate: 'UBE 431N', route: routes.north, frac: 0.58, direction: -1, speed: 11.2 },
    { id: 3, asset: fleet.harrier, paint: '#334155', plate: 'UBL 908B', route: routes.north, frac: 0.75, direction: 1, speed: 10.8 },
    { id: 2, asset: fleet.forester, paint: '#1e293b', plate: 'UBC 655D', route: routes.north, frac: 0.90, direction: -1, speed: 10.0 },
  ];

  const stripeGeo = new T.PlaneGeometry(3.45, 0.24);
  const unLogoGeo = new T.PlaneGeometry(0.95, 0.42);

  for (const spec of carSpecs) {
    const built = model(spec.id, false, spec.asset, {
      paint: spec.paint,
      finish: 'gloss',
      rim: 'silver',
      plate: spec.plate,
    });
    if (spec.livery === 'matatu') {
      // Classic Ugandan blue-and-white checkered belt along both flanks of the HiAce!
      for (const side of [-1, 1]) {
        const belt = new T.Mesh(stripeGeo, matatuDecalMat);
        belt.position.set(side * 0.955, 0.94, 0.15);
        belt.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
        built.body.add(belt);
      }
    } else if (spec.livery === 'un') {
      // Authentic crisp black 'UN' markings on both front doors of the white Prado!
      for (const side of [-1, 1]) {
        const badge = new T.Mesh(unLogoGeo, unDecalMat);
        badge.position.set(side * 0.97, 0.96, -0.2);
        badge.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
        built.body.add(badge);
      }
    }
    root.add(built.group);
    active.push({
      kind: 'car',
      route: spec.route,
      direction: spec.direction,
      dist: spec.route.length * spec.frac,
      baseSpeed: spec.speed,
      speed: spec.speed,
      laneOffset: 1.85,
      wheelRadius: chassis(spec.id).radius,
      travel: 0,
      group: built.group,
      wheels: built.wheels,
      brakeLights: built.lights,
      headlamps: built.headlamps,
    });
  }

  // 6 Living Bajaj Boxer Boda-Bodas with reflective Ugandan safety vests hugging the left verge!
  const bodaConfigs: { route: TrafficRoute; frac: number; direction: 1 | -1; vest: number; bike: number }[] = [
    { route: routes.east, frac: 0.07, direction: 1, vest: 0xa3e635, bike: 0xb91c1c },
    { route: routes.east, frac: 0.50, direction: -1, vest: 0xf97316, bike: 0x1e293b },
    { route: routes.east, frac: 0.88, direction: 1, vest: 0x84cc16, bike: 0xdc2626 },
    { route: routes.north, frac: 0.06, direction: 1, vest: 0xa3e635, bike: 0x991b1b },
    { route: routes.north, frac: 0.22, direction: -1, vest: 0xf59e0b, bike: 0x1f2937 },
    { route: routes.north, frac: 0.64, direction: 1, vest: 0x84cc16, bike: 0xb91c1c },
  ];
  for (const bc of bodaConfigs) {
    const boda = buildBodaBoda(bc.vest, bc.bike);
    root.add(boda.group);
    active.push({
      kind: 'boda',
      route: bc.route,
      direction: bc.direction,
      dist: bc.route.length * bc.frac,
      baseSpeed: 10.6,
      speed: 10.6,
      laneOffset: 2.38,
      wheelRadius: 0.31,
      travel: 0,
      group: boda.group,
      wheels: boda.wheels,
    });
  }

  // 6 Parked Authentic Ugandan Vehicles (4 White HiAce Matatus lined up at Kitooro Taxi Park + 2 at Victoria Mall Forecourt!)
  const parkedSpots: { id: number; asset: T.Group; paint: string; plate: string; x: number; z: number; yaw: number; matatu?: boolean }[] = [
    { id: 4, asset: fleet.hiace, paint: '#f3f5f8', plate: 'UAZ 102B', x: -34, z: -175, yaw: 0.45, matatu: true },
    { id: 4, asset: fleet.hiace, paint: '#f6f7f9', plate: 'UBB 814C', x: -29.5, z: -173, yaw: 0.45, matatu: true },
    { id: 4, asset: fleet.hiace, paint: '#f1f3f6', plate: 'UBD 339M', x: -38.5, z: -177, yaw: 0.45, matatu: true },
    { id: 4, asset: fleet.hiace, paint: '#f5f6f8', plate: 'UBG 509K', x: -32, z: -165, yaw: 0.45 + Math.PI, matatu: true },
    { id: 1, asset: fleet.premio, paint: '#d4dce6', plate: 'UBH 741A', x: 1589, z: -1146, yaw: -1.34 },
    { id: 3, asset: fleet.harrier, paint: '#181c24', plate: 'UBJ 228T', x: 1591, z: -1134, yaw: -1.34 },
  ];
  for (const ps of parkedSpots) {
    const built = model(ps.id, false, ps.asset, {
      paint: ps.paint,
      finish: 'gloss',
      rim: 'silver',
      plate: ps.plate,
    });
    if (ps.matatu) {
      for (const side of [-1, 1]) {
        const belt = new T.Mesh(stripeGeo, matatuDecalMat);
        belt.position.set(side * 0.955, 0.94, 0.15);
        belt.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
        built.body.add(belt);
      }
    }
    const y = roadHeight(ps.x, ps.z);
    built.group.position.set(ps.x, y + 0.01, ps.z);
    built.group.rotation.set(0, ps.yaw, 0);
    root.add(built.group);
  }

  // 36 Living Instanced Walking Entebbe Pedestrians along town & Kitooro verges (zero draw-call bloat!)
  const pedAgents: PedestrianAgent[] = [];
  for (let i = 0; i < 36; i++) {
    const onEast = i < 18;
    const route = onEast ? routes.east : routes.north;
    // Concentrate pedestrians in lively zones: Botanical Gate/Berkeley/Entebbe Town (east) & Kitooro Market/Taxi Park (north 0..0.28)
    const frac = onEast
      ? 0.03 + ((i * 0.053) % 0.93)
      : 0.01 + (((i - 18) * 0.016) % 0.27);
    const side = i % 2 === 0 ? 1 : -1;
    pedAgents.push({
      route,
      direction: i % 3 === 0 ? -1 : 1,
      dist: route.length * frac,
      speed: 1.15 + (i % 5) * 0.16,
      sideOffset: side * (4.9 + (i % 3) * 0.45),
      phase: i * 1.37,
      heightScale: 0.92 + (i % 4) * 0.05,
      shirtColor: new T.Color(PED_SHIRT_COLORS[i % PED_SHIRT_COLORS.length]),
    });
  }

  const pedCount = pedAgents.length;
  const torsoGeo = new T.BoxGeometry(0.42, 0.58, 0.24);
  const legGeo = new T.BoxGeometry(0.32, 0.72, 0.2);
  const headGeo = new T.SphereGeometry(0.145, 8, 8);
  const pedTorsoMat = new T.MeshStandardMaterial({ roughness: 0.82 });
  const pedLegMat = new T.MeshStandardMaterial({ color: 0x222936, roughness: 0.88 });
  const pedHeadMat = new T.MeshStandardMaterial({ color: 0x452b1d, roughness: 0.78 });

  const pedTorsos = new T.InstancedMesh(torsoGeo, pedTorsoMat, pedCount);
  const pedLegs = new T.InstancedMesh(legGeo, pedLegMat, pedCount);
  const pedHeads = new T.InstancedMesh(headGeo, pedHeadMat, pedCount);
  for (const m of [pedTorsos, pedLegs, pedHeads]) {
    m.castShadow = true;
    m.frustumCulled = false;
    root.add(m);
  }
  for (let i = 0; i < pedCount; i++) {
    pedTorsos.setColorAt(i, pedAgents[i].shirtColor);
  }
  if (pedTorsos.instanceColor) pedTorsos.instanceColor.needsUpdate = true;

  const dummy = new T.Object3D();

  function update(dt: number, player: Driver, beamPower: number, timeSec: number) {
    // 1. Update living RHD AI vehicles & boda-bodas with smart player yielding & terrain conforming
    for (let i = 0; i < active.length; i++) {
      const v = active[i];
      const cur = sampleTrafficRoute(v.route, v.dist, v.direction, v.laneOffset);
      // Distance check against player vehicle ahead in the same lane -> yield smoothly!
      const px = player.x - cur.x;
      const pz = player.z - cur.z;
      const pAhead = px * cur.fx + pz * cur.fz;
      const pLat = Math.abs(px * cur.fz - pz * cur.fx);
      let desired = v.baseSpeed;
      if (pAhead > -1.5 && pAhead < 17 && pLat < 3.1) {
        desired = pAhead < 7.5 ? 0 : v.baseSpeed * ((pAhead - 7.5) / 9.5);
      }

      // Also keep clean spacing behind any slower AI vehicle ahead on the same route & direction
      for (let j = 0; j < active.length; j++) {
        if (i === j) continue;
        const o = active[j];
        if (o.route !== v.route || o.direction !== v.direction) continue;
        const gap = (o.dist - v.dist) * v.direction;
        if (gap > 0 && gap < 15) {
          desired = Math.min(desired, gap < 8 ? 0 : o.speed);
        }
      }

      const accel = desired < v.speed ? 12 : 4.5;
      v.speed += (desired - v.speed) * Math.min(1, accel * dt);
      v.dist += v.speed * dt * v.direction;
      if (v.dist >= v.route.length - 4) v.dist = 4;
      else if (v.dist <= 4) v.dist = v.route.length - 4;
      v.travel += v.speed * dt;

      const s = sampleTrafficRoute(v.route, v.dist, v.direction, v.laneOffset);
      const distToPlayer = Math.hypot(s.x - player.x, s.z - player.z);
      v.group.visible = distToPlayer < 340;
      if (!v.group.visible) continue;

      const y = roadHeight(s.x, s.z);
      const pitch = Math.atan(roadGrade(s.x, s.z, s.fx, s.fz, 1.35));
      // Our GLB vehicle meshes face local -Z, so add Math.PI to align with forward (s.fx, s.fz)!
      v.group.position.set(s.x, y + 0.008, s.z);
      v.group.rotation.set(pitch, s.yaw + Math.PI, 0, 'YXZ');

      const spin = -v.travel / v.wheelRadius;
      if (v.kind === 'car') {
        for (const w of v.wheels) orientWheel(w, spin, 0);
        const braking = desired < v.speed - 0.8 || v.speed < 0.4;
        if (v.brakeLights) {
          for (const lamp of v.brakeLights) {
            lamp.emissiveIntensity = braking ? 2.8 : 0.25 + beamPower * 0.7;
          }
        }
        if (v.headlamps) {
          for (const pair of v.headlamps) {
            for (const lamp of pair) {
              lamp.emissiveIntensity = 0.08 + beamPower * 1.9;
            }
          }
        }
      } else {
        for (const w of v.wheels) w.rotation.x = spin;
      }
    }

    // 2. Update 36 Instanced Walking Entebbe Pedestrians
    for (let i = 0; i < pedCount; i++) {
      const p = pedAgents[i];
      p.dist += p.speed * dt * p.direction;
      if (p.dist >= p.route.length - 6) p.direction = -1;
      else if (p.dist <= 6) p.direction = 1;

      const s = sampleTrafficRoute(p.route, p.dist, p.direction, p.sideOffset);
      const near = Math.hypot(s.x - player.x, s.z - player.z) < 220;
      if (!near) {
        dummy.scale.setScalar(0);
        dummy.updateMatrix();
        pedTorsos.setMatrixAt(i, dummy.matrix);
        pedLegs.setMatrixAt(i, dummy.matrix);
        pedHeads.setMatrixAt(i, dummy.matrix);
        continue;
      }

      const groundY = roadHeight(s.x, s.z);
      const bob = Math.abs(Math.sin(timeSec * 5.8 + p.phase)) * 0.065;
      const hs = p.heightScale;

      dummy.rotation.set(0, s.yaw, 0);
      dummy.scale.set(1, hs, 1);
      dummy.position.set(s.x, groundY + 0.36 * hs + bob * 0.4, s.z);
      dummy.updateMatrix();
      pedLegs.setMatrixAt(i, dummy.matrix);

      dummy.position.set(s.x, groundY + 0.99 * hs + bob, s.z);
      dummy.updateMatrix();
      pedTorsos.setMatrixAt(i, dummy.matrix);

      dummy.scale.setScalar(hs);
      dummy.position.set(s.x, groundY + 1.44 * hs + bob, s.z);
      dummy.updateMatrix();
      pedHeads.setMatrixAt(i, dummy.matrix);
    }
    pedTorsos.instanceMatrix.needsUpdate = true;
    pedLegs.instanceMatrix.needsUpdate = true;
    pedHeads.instanceMatrix.needsUpdate = true;
  }

  function dispose() {
    matatuTex.dispose();
    unTex.dispose();
    matatuDecalMat.dispose();
    unDecalMat.dispose();
    stripeGeo.dispose();
    unLogoGeo.dispose();
    torsoGeo.dispose();
    legGeo.dispose();
    headGeo.dispose();
    pedTorsoMat.dispose();
    pedLegMat.dispose();
    pedHeadMat.dispose();
  }

  // Query route positions even when a distant vehicle is culled from the scene.
  function occupied(x: number, z: number) {
    return active.some(v => {
      const p = sampleTrafficRoute(v.route, v.dist, v.direction, v.laneOffset);
      return Math.hypot(x-p.x,z-p.z) < 6;
    });
  }

  return { root, update, dispose, occupied, vehicleCount: active.length, pedestrianCount: pedCount };
}
