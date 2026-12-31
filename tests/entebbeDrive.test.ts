import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { directionSigns, lettering } from '@/app/rally/streetArt';
import { elevation, slope, terrainHeight } from '@/app/rally/relief';
import { buildTrafficRoutes, sampleTrafficRoute } from '@/app/rally/traffic';
import {
  activeDispatchTarget,
  cancelDispatch,
  createDispatchState,
  startNextDispatch,
  stepDispatch,
} from '@/app/rally/missions';
import { readFileSync } from 'node:fs';
import { districtMaps } from '@/app/rally/streetMaterials';
import { gardenFrame } from '@/app/rally/garden';
import { town } from '@/app/rally/town';
import * as T from 'three';
import { describe, expect, it, vi } from 'vitest';
import { locate, streets, spine, roadHeight, roadGrade } from '@/app/rally/city';
import { clearChase } from '@/app/rally/chase';
import { districtLight, shadowAnchor } from '@/app/rally/kitooroLight';
import { course, race, recover, step, tick, vehicle } from '@/app/rally/race';

const track = course('Free Drive');
const input = { gas: true, brake: false, slide: false, steer: 0 };

describe('Entebbe Free Drive', () => {
  it('fades the Kitooro lighting on approach to 500 m and on side roads', () => {
    const strength = (d: number) => {
      const p = track.at(d);
      return districtLight(p.x, p.z);
    };
    for (let d = 0; d <= 450; d += 10) expect(strength(d)).toBe(1);
    expect(strength(475)).toBeGreaterThan(strength(490));
    expect(strength(500)).toBe(0);
    expect(districtLight(125, -100)).toBe(0);
  });

  it('keeps the shadow projection still for sub-texel movement at low sun', () => {
    const anchor = shadowAnchor();
    const sun = new T.DirectionalLight();
    const direction = new T.Vector3(1, 0.12, -0.3).normalize();
    const right = new T.Vector3(direction.z, 0, -direction.x).normalize();
    const step = (sun.shadow.camera.right - sun.shadow.camera.left) / sun.shadow.mapSize.x;
    for (const shift of [0.1, 0.42, 0.9, 1.2]) {
      const focus = right.clone().multiplyScalar(step * shift).addScaledVector(direction, 4);
      anchor(focus, direction, sun);
      expect(focus.dot(right)).toBeCloseTo(Math.round(shift) * step, 7);
      expect(focus.dot(direction)).toBeCloseTo(4, 7);
    }
  });
  it('keeps each direction sign clear of traffic along its full width', () => {
    for (const [x, z, yaw] of directionSigns) {
      for (const offset of [-1.4, 0, 1.4]) {
        const hit = locate(x + Math.cos(yaw) * offset, z - Math.sin(yaw) * offset);
        expect(Math.abs(hit.lane)).toBeGreaterThan(hit.road.width / 2 + 0.5);
      }
    }
  });

  it('leaves road junctions clear of dense street furniture', () => {
    const { fixtures } = track.city!.district;
    for (const kind of ['shop', 'pole', 'wall', 'drain', 'stall']) {
      const instances = fixtures.filter((s) => s.kind === kind);

      expect(instances.length).toBeGreaterThan(0);
      for (const { x, z } of instances) {
        const { lane, road } = locate(x, z);
        expect(Math.abs(lane)).toBeGreaterThan(road.width / 2);
      }
    }
  });

  it('builds a signed market and Blender facades without parked traffic', async () => {
    const kinds = track.city!.district.fixtures.map((f) => f.kind);
    expect(kinds).not.toContain('taxi');
    expect(kinds).not.toContain('boda');
    const file = readFileSync('public/rally/entebbe-fronts.glb');
    const kit = await new GLTFLoader().parseAsync(Uint8Array.from(file).buffer, '');
    const additions = ['Duka', 'Produce', 'CashWindow', 'Workshop', 'Sunshade',
      'CompoundGate', 'Porch', 'VentWindow', 'MarketGallery', 'MarketEntry'];
    for (const name of ['Casement', 'Inlet', 'Glazier', 'Shutter', 'Kiosk', ...additions]) {
      const mesh = kit.scene.getObjectByName(name) as T.Mesh;
      expect(mesh.geometry.getAttribute('color').count).toBe(
        mesh.geometry.getAttribute('position').count,
      );
    }
    const labels: string[] = [];
    const ctx = {
      fillRect() {},
      fillText(label: string) {
        labels.push(label);
      },
    };
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => ctx }) });
    try {
      const world = town(
        track,
        Array.from({ length: 5 + districtMaps.length }, () => new T.Texture()),
        kit.scene,
      );
      const road = world.getObjectByName('rally-dirt') as T.Mesh<
        T.BufferGeometry,
        T.MeshStandardMaterial
      >;
      expect(road.material.normalMap?.colorSpace).toBe(T.NoColorSpace);
      expect(road.material.map?.colorSpace).toBe(T.SRGBColorSpace);
      expect(road.material.userData.wet.value).toBe(0);
      const walls = world.children.filter((m): m is T.Mesh =>
        m instanceof T.Mesh && m.geometry.hasAttribute('wallEnds'));
      expect(walls.length).toBeGreaterThan(0);
      for (const wall of walls) {
        const ends = wall.geometry.getAttribute('wallEnds');
        expect(ends.count).toBe(wall.geometry.getAttribute('position').count);
        expect(ends.array.every(Number.isFinite)).toBe(true);
      }
      const cross = road.geometry.getAttribute('acrossRoad');
      expect(cross.count).toBe(road.geometry.getAttribute('position').count);
      expect(cross.getX(0)).toBe(-1);
      const positions = road.geometry.getAttribute('position');
      let maxError = 0,
        crest = 0,
        right = -1;
      for (let i = 0; i < positions.count; i++) {
        const y = roadHeight(positions.getX(i), positions.getZ(i));
        maxError = Math.max(maxError, Math.abs(positions.getY(i) - y));
        right = Math.max(right, cross.getX(i));
        crest = Math.max(crest, positions.getY(i));
      }
      expect(right).toBe(1);
      expect(maxError).toBeLessThan(0.001);
      expect(crest).toBeGreaterThan(5);
      const finishes = new Set(
        world.children.flatMap((child) => (child instanceof T.Mesh ? [child.material.name] : [])),
      );
      for (const name of [
        'verge-tuft',
        'tree-bark',
        'palm-spray',
        'banana',
        'fired-brick',
        'weathered-render',
        'galvanised-sheet',
      ])
        expect(finishes.has(name), name).toBe(true);
      const frame = gardenFrame(world);
      const origin = new T.Vector3();
      const view = new T.PerspectiveCamera(62, 16 / 9, .1, 1200);
      const frustum = new T.Frustum();
      const cost = (district: number) => {
        let triangles = 0, draws = 0;
        for (const d of [12, 110, 220, 330, 445, 499]) {
          const p = track.at(d), h = track.heading(d);
          view.position.set(p.x - 6 * Math.sin(h), p.y + 2.7, p.z - 6 * Math.cos(h));
          view.lookAt(p.x + 13 * Math.sin(h), p.y + .9, p.z + 13 * Math.cos(h));
          view.updateMatrixWorld();
          frustum.setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(view.projectionMatrix, view.matrixWorldInverse));
          frame(new T.Vector3(p.x, p.y, p.z), 2, 0, 1, 420, district);
          for (const m of world.children) {
            if (!(m instanceof T.Mesh) || !m.visible || !frustum.intersectsObject(m)) continue;
            draws++;
            triangles += (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3 *
              (m instanceof T.InstancedMesh ? m.count : 1);
          }
        }
        return { triangles, draws };
      };
      world.updateMatrixWorld();
      const full = cost(0), optimized = cost(1);
      expect(optimized.triangles).toBeLessThan(full.triangles * .83);
      expect(optimized.draws).toBeLessThan(full.draws);
      expect(cost(0)).toEqual(full);
      frame(origin, 0, 0, 1, 350);
      expect(world.userData.spill.opacity).toBe(0);
      const dry = world.userData.roofMaterials[0].roughness;
      frame(origin, 10, 0.5, 0, 125);
      expect(world.userData.roofMaterials[0].roughness).toBeLessThan(dry);
      expect(world.userData.spill.opacity).toBeGreaterThan(0.5);
      expect(world.children.some((m) => m.name === 'lamp-pool' && m.visible)).toBe(true);
      expect(labels).toContain('KITOORO MARKET');
      expect(world.getObjectByName('CompoundShrub')).toBeDefined();
      expect(world.children.some(m => m instanceof T.Mesh && m.material.name === 'worn-approach')).toBe(true);
      for (const name of ['SeedGrass', 'VergeRosette', 'FeatherPalm', 'LateriteScatter', 'KitooroCanopy']) {
        const groups = world.children.filter((m): m is T.InstancedMesh =>
          m instanceof T.InstancedMesh && m.name === name);
        expect(groups.length, name).toBeGreaterThan(0);
        for (const group of groups) {
          const tall = name === 'FeatherPalm' || name === 'KitooroCanopy';
          expect(group.userData.range).toBe(tall ? 345 : 58);
          if (name !== 'KitooroCanopy') {
            expect(group.geometry.getAttribute('color').count).toBe(group.geometry.getAttribute('position').count);
            const pose = new T.Matrix4();
            for (let i = 0; i < group.count; i++) {
              group.getMatrixAt(i, pose);
              const { x, z } = new T.Vector3().setFromMatrixPosition(pose);
              const hit = locate(x, z);
              expect(Math.abs(hit.lane), name).toBeGreaterThan(hit.road.width / 2 + (tall ? 3.9 : .4));
              expect(z).toBeGreaterThanOrEqual(-437);
              expect(z).toBeLessThanOrEqual(0);
            }
          }
        }
      }
      for (const name of additions) {
        const instances = world.children.filter((m): m is T.InstancedMesh =>
          m instanceof T.InstancedMesh && m.name === name);
        expect(instances.length, name).toBeGreaterThan(0);
        for (const mesh of instances) {
          expect(mesh.castShadow && mesh.receiveShadow).toBe(true);
          mesh.geometry.computeBoundingBox();
          const bounds = mesh.geometry.boundingBox!;
          for (let i = 0; i < mesh.count; i++) {
            const pose = new T.Matrix4();
            mesh.getMatrixAt(i, pose);
            for (const x of [bounds.min.x, 0, bounds.max.x]) {
              const p = new T.Vector3(x, 0, bounds.max.z).applyMatrix4(pose);
              const hit = locate(p.x, p.z);
              expect(Math.abs(hit.lane), name).toBeGreaterThan(hit.road.width / 2);
            }
          }
        }
      }
      expect(labels).toContain('JK SUPERMARKET');
      for (const m of world.children)
        if (m instanceof T.InstancedMesh) {
          expect(m.instanceMatrix.array.every(Number.isFinite)).toBe(true);
          expect(m.boundingSphere!.radius).toBeLessThan(160);
        }
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it('ships each district texture locally as a JPEG', () => {
    for (const file of districtMaps) {
      const bytes = readFileSync('public' + file);
      expect(bytes.readUInt16BE(0)).toBe(0xffd8);
      expect(bytes.readUInt16BE(bytes.length - 2)).toBe(0xffd9);
    }
  });

  it('joins Kiwafu Road to Nakiwogo Road at the shared OSM node', () => {
    expect(spine[0]).toEqual([0, 0]);
    expect(track.length).toBeCloseTo(3289.53, 1);
    expect(new Set(streets.filter((s) => s.main).map((s) => s.id))).toEqual(
      new Set([48598670, 181609144]),
    );
    for (let i = 1; i < spine.length; i++) {
      const [x, z] = spine[i - 1],
        [endX, endZ] = spine[i];
      expect(
        streets.some((s) => s.main && s.x === x && s.z === z && s.endX === endX && s.endZ === endZ),
      ).toBe(true);
    }
  });

  it('keeps the crest smooth across the junction and eases back onto level roads', () => {
    for (const z of [-270, -100, 20]) expect(Math.abs(slope(z))).toBeLessThan(0.001);
    expect(elevation(-280)).toBe(0);
    expect(elevation(-100)).toBeCloseTo(5.2);
    expect(track.at(410).y).toBeGreaterThan(3);
    expect(track.at(500).y).toBeCloseTo(0, 3);
    for (let d = 0; d <= 500; d += 1) {
      const p = track.at(d);
      expect(p.y).toBeCloseTo(roadHeight(p.x, p.z));
      expect(Math.abs(slope(p.z))).toBeLessThan(0.066);
    }
  });

  it('sheds water to both edges and keeps the crown continuous through bends', () => {
    for (const d of [40, 180, 325, 450]) {
      const p = track.at(d);
      const dx = Math.cos(track.heading(d)), dz = -Math.sin(track.heading(d));
      for (const side of [-1, 1]) {
        const x = p.x + dx * side * 3.5, z = p.z + dz * side * 3.5;
        expect(p.y - elevation(p.z)).toBeCloseTo(0.062, 3);
        expect(roadHeight(x, z) - elevation(z)).toBeLessThan(0.005);
      }
      expect(Math.abs(roadGrade(p.x, p.z, -dz, dx, 1.25))).toBeLessThan(0.07);
    }
    expect(track.at(525).y).toBe(0);
  });

  it('pulls in before walls in both directions and eases back without moving the car', () => {
    for (const side of [-1, 1]) {
      const car = new T.Vector3(), eye = new T.Vector3(0, 2, side * 6);
      const target = new T.Vector3(0, 1, -side * 9);
      const wall = { x: 0.3, z: side * 3, endX: 4, endZ: side * 3, y: 0 };
      const clipped = clearChase({ contacts: () => [wall] }, car, eye, target, 1, 1/60);
      expect(Math.abs(eye.z)).toBeLessThan(2.5);
      expect(eye.y).toBeGreaterThan(3);
      expect(target.z * side).toBeLessThan(0);
      expect(Math.abs(target.z)).toBeLessThan(0.6);
      eye.set(0, 2, side * 6);
      const free = clearChase({ contacts: () => [] }, car, eye, target, clipped, 1/60);
      expect(free).toBeGreaterThan(clipped);
      expect(free).toBeLessThan(0.6);
      expect(car.length()).toBe(0);
    }
  });

  it('coasts faster downhill than uphill on the same Kitooro stretch', () => {
    const speeds = [0, Math.PI].map((turn) => {
      const r = race(track, 0);
      const p = r.player;
      Object.assign(p, vehicle(track, 0, 0, 40));
      p.yaw += turn;
      p.vx = -Math.sin(p.yaw) * 10;
      p.vz = Math.cos(p.yaw) * 10;
      for (let i = 0; i < 60; i++) tick(r, { ...input, gas: false });
      return p.speed;
    });
    expect(speeds[1] - speeds[0]).toBeGreaterThan(0.35);
  });

  it('starts immediately, pauses and recovers on a side street facing the return direction', () => {
    const r = race(track, 0);
    expect(r.time).toBe(0);
    expect(r.drivers).toHaveLength(1);
    const road = streets.find((s) => s.name === 'Nyondo Road')!;
    const x = (road.x + road.endX) / 2,
      z = (road.z + road.endZ) / 2;
    Object.assign(r.player, { x, z, yaw: Math.PI - road.heading });
    r.paused = true;
    tick(r, input);
    expect(r.time).toBe(0);
    r.paused = false;
    recover(r);
    expect(r.player.x).toBeCloseTo(x);
    expect(r.player.z).toBeCloseTo(z);
    expect(r.player.yaw).toBeCloseTo(Math.PI - road.heading);
    expect(r.penalty).toBe(0);
    for (let i = 0; i < 80; i++) tick(r, input);
    expect(r.player.speed).toBeGreaterThan(1);
    expect(r.player.street?.name).toBe('Nyondo Road');
  });

  it('has no finish, penalties, rival or scored ghost at the ferry', () => {
    const r = race(track, 0);
    Object.assign(r.player, vehicle(track, 0, 0, track.length));
    tick(r, input);
    expect(r.player.finish).toBe(0);
    expect(r.trace).toEqual([]);
    expect(r.splits).toEqual([]);
    expect(locate(r.player.x, r.player.z).road.name).toBe('Nakiwogo Road');
  });

  it('lets a simulated driver reach the ferry without passing through a building or barrier', () => {
    const r = race(track, 0),
      p = r.player;
    Object.assign(p, vehicle(track, 0, -1.55, 12));
    let d = 12;
    // A test-only driver aims ahead and uses the same inputs and collision simulation as the keyboard.
    for (let i = 0; i < 520 / step && d < track.length - 12; i++) {
      const target = track.at(d + 7);
      const delta = -Math.atan2(target.x - p.x, target.z - p.z) - p.yaw;
      const steer = Math.max(-1, Math.min(1, Math.atan2(Math.sin(delta), Math.cos(delta)) * 1.8));
      const junction = d > 3065 && d < 3102;
      tick(r, {
        ...input,
        gas: p.speed < (junction ? 3.7 : 9),
        brake: junction && p.speed > 4.1,
        steer,
      });
      if (i % 6 === 0) {
        const here = track.at(d);
        const h = track.heading(d);
        d += (p.x - here.x) * Math.sin(h) + (p.z - here.z) * Math.cos(h);
      }
    }
    expect(d).toBeGreaterThan(track.length - 13);
    expect(p.damage.revision).toBe(0);
    expect(p.finish).toBe(0);
  }, 20000);

  it('connects Entebbe Botanical Gardens at true 1:1 GPS scale via Berkeley Road to Kitooro with unique real OSM businesses', () => {
    const r = race(track, 0);
    expect(r.player.street?.garden).toBe(true);
    expect(r.player.street?.name).toBe('Botanical Gardens Drive');
    // True 1:1 GPS Botanical Gardens Main Gate sits at OSM node 1933650343 (1514.35, -880.68) on Berkeley Road!
    const gateHit = locate(1514.35, -880.68);
    expect(Math.abs(gateHit.lane)).toBeLessThan(1);
    const berkeley = streets.filter((s) => s.name === 'Berkeley Road');
    expect(berkeley.length).toBeGreaterThan(10);
    expect(streets.some((s) => s.name === 'Kampala Road')).toBe(true);
    expect(streets.some((s) => s.name === 'Circular Road')).toBe(true);

    vi.stubGlobal('document', {
      createElement: () => ({
        getContext: () => ({ fillRect: vi.fn(), fillText: vi.fn() }),
      }),
    });
    try {
      const { words } = lettering();
      for (const generic of ['HARDWARE', 'SALOON', 'DRUG SHOP', 'RETAIL SHOP', 'TAILORING', 'MOBILE MONEY']) {
        expect(words).not.toContain(generic);
      }
      for (const realPlace of [
        'ENTEBBE BOTANICAL GARDENS',
        'WELCOME TO ENTEBBE BOTANICAL GARDENS',
        'VICTORIA MALL',
        'BEST WESTERN PREMIER GARDEN HOTEL',
        'NAKIWOGO FERRY TERMINAL',
        'MV KALANGALA PIER',
        'KITOORO MARKET',
        'JK SUPERMARKET',
        'CARREFOUR',
        'IMPERIAL MALL',
        'STANBIC BANK',
        'ENTEBBE CRAFT VILLAGE',
      ]) {
        expect(words).toContain(realPlace);
      }
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('models Copernicus 30m DEM hills east of Kitooro without disturbing Kitooro relief', () => {
    expect(terrainHeight(0, 0)).toBe(elevation(0));
    expect(terrainHeight(240, -100)).toBeCloseTo(elevation(-100), 6);
    // Real Entebbe Hill crest at Central Entebbe (Stanbic) and raised Botanical Gate
    expect(terrainHeight(1105, -594)).toBeGreaterThan(25);
    expect(terrainHeight(1514.35, -880.68)).toBeGreaterThan(10);
    expect(roadHeight(1105, -594)).toBeCloseTo(terrainHeight(1105, -594), 4);
  });

  it('keeps Ugandan AI traffic on the left lane (RHD) with clean opposing lane separation', () => {
    const { east, north } = buildTrafficRoutes();
    expect(east.length).toBeGreaterThan(2000);
    expect(north.length).toBeGreaterThan(3000);
    const fwd = sampleTrafficRoute(east, 600, 1, 1.85);
    const opp = sampleTrafficRoute(east, 600, -1, 1.85);
    // Opposing RHD keep-left lanes are separated by 2 * 1.85 = 3.70 m across the road
    expect(Math.hypot(fwd.x - opp.x, fwd.z - opp.z)).toBeCloseTo(3.7, 1);
    expect(fwd.fx * opp.fx + fwd.fz * opp.fz).toBeCloseTo(-1, 3);
  });

  it('runs Ugandan Special-Hire dispatch jobs from pickup through dropoff and awards UGX fares', () => {
    const d = createDispatchState();
    expect(activeDispatchTarget(d)).toBeNull();
    // Starting right at Botanical Gate jumps straight to dropoff at Victoria Mall
    startNextDispatch(d, 1514, -881);
    const t1 = activeDispatchTarget(d);
    expect(t1?.stage).toBe('dropoff');
    expect(t1?.label).toContain('Victoria Mall');
    expect(stepDispatch(d, t1!.x, t1!.z, 5, 0.1)).toBe(true);
    expect(d.completedCount).toBe(1);
    expect(d.totalEarningsUgx).toBe(15000);
    expect(activeDispatchTarget(d)).toBeNull();
    // Starting far away enters pickup stage first and can be cancelled
    startNextDispatch(d, 0, 0);
    expect(activeDispatchTarget(d)?.stage).toBe('pickup');
    cancelDispatch(d);
    expect(activeDispatchTarget(d)).toBeNull();
  });
});
