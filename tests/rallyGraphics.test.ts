import { graphicsProfile, resolutionControl } from '@/app/rally/quality';
import { flock } from '@/app/rally/wildlife';
import { roadside, bananaLeaf } from '@/app/rally/roadside';
import * as T from 'three';
import { expect, it, vi } from 'vitest';
import { vehicleReflections } from '@/app/rally/reflections';
import { boardVisibility, garden, gardenFrame } from '@/app/rally/garden';
import { course } from '@/app/rally/race';

it('keeps the local reflection separate from the car, restores renderer state and staggers refreshes', () => {
  const car = new T.Group(),
    body = new T.Group(),
    bulb = new T.SpotLight(),
    scene = new T.Scene();
  const hidden = new T.Group();
  hidden.visible = false;
  car.add(body, bulb, hidden);
  const probe = vehicleReflections(body);
  const render = vi.fn(() => {
    expect(body.visible).toBe(false);
    expect(bulb.visible).toBe(true);
    expect(hidden.visible).toBe(false);
  });
  const gl = {
    coordinateSystem: T.WebGLCoordinateSystem,
    render,
    shadowMap: { autoUpdate: true },
    xr: { enabled: false },
    getRenderTarget: () => null,
    getActiveCubeFace: () => 0,
    getActiveMipmapLevel: () => 0,
    setRenderTarget: vi.fn(),
  };
  const update = (t: number) => probe.update(gl as unknown as T.WebGLRenderer, scene, car, t);
  update(-3);
  expect(render).toHaveBeenCalledTimes(6);
  update(-3);
  expect(render).toHaveBeenCalledTimes(6);
  car.position.z = 3;
  update(-2.8);
  expect(render).toHaveBeenCalledTimes(7);
  expect(body.visible).toBe(true);
  expect(hidden.visible).toBe(false);
  expect(gl.shadowMap.autoUpdate).toBe(true);
  expect(gl.setRenderTarget).toHaveBeenLastCalledWith(null, 0, 0);
  probe.dispose();
});

it.each(['Circuit', 'Stage'] as const)(
  'builds finite, independently culled vegetation for %s',
  (mode) => {
    const noop = () => {};
    const ctx = {
      beginPath: noop,
      moveTo: noop,
      lineTo: noop,
      ellipse: noop,
      fill: noop,
      stroke: noop,
      quadraticCurveTo: noop,
      fillRect: noop,
      fillText: noop,
    };
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => ctx }) });
    try {
      const source = Array.from({ length: 5 }, () => new T.Texture());
      const sat = new T.Texture();
      const track = course(mode);
      const world = garden(track, source, 48, sat);
      const outer = world.getObjectByName('rally-outer-peninsula') as T.Mesh;
      expect(outer).toBeDefined();
      const trackBounds = new T.Box3().setFromPoints(track.road).expandByScalar(80);
      const minRoadY = Math.min(...track.road.map((p) => p.y));
      const posAttr = outer.geometry.getAttribute('position');
      for (let i = 0; i < posAttr.count; i++) {
        const wx = posAttr.getX(i) + outer.position.x;
        const wy = posAttr.getY(i) + outer.position.y;
        const wz = posAttr.getZ(i) + outer.position.z;
        if (
          wx >= trackBounds.min.x &&
          wx <= trackBounds.max.x &&
          wz >= trackBounds.min.z &&
          wz <= trackBounds.max.z
        ) {
          expect(wy).toBeLessThan(minRoadY - 1.0);
        }
      }
      const road = world.getObjectByName('rally-dirt') as T.Mesh<
        T.BufferGeometry,
        T.MeshStandardMaterial
      >;
      expect(road.material.map).not.toBe(source[0]);
      expect(road.material.map?.wrapT).toBe(T.RepeatWrapping);
      expect(road.material.bumpMap?.source).toBe(source[4].source);
      expect(road.material.bumpMap?.wrapT).toBe(T.MirroredRepeatWrapping);
      expect(source[4].repeat.x).toBe(1);
      expect(road.material.userData.soil.wet.value).toBe(0);
      const batches = world.children.filter(
        (m): m is T.InstancedMesh => m instanceof T.InstancedMesh,
      );
      for (const name of ['palm-spray', 'tree-bark', 'sawn-timber', 'reed-thatch']) {
        const mesh = batches.find((m) => !Array.isArray(m.material) && m.material.name === name);
        expect(mesh, name).toBeDefined();
        expect(mesh!.geometry.getAttribute('position').array.every(Number.isFinite)).toBe(true);
      }
      const foliage = batches.find(
        (m) => !Array.isArray(m.material) && m.material.name === 'fig-crown',
      );
      expect((foliage?.material as T.MeshLambertMaterial).map?.source).toBe(source[3].source);
      const frame = gardenFrame(world);
      frame(new T.Vector3(), 3, 0, 1, 147);
      const sun = world.userData.lamps.emissiveIntensity;
      const calm = world.userData.wind.strength.value;
      frame(new T.Vector3(), 3, 1, 0, 90);
      expect(world.userData.lamps.emissiveIntensity).toBeGreaterThan(sun);
      expect(world.userData.wind.clock.value).toBe(3);
      expect(world.userData.wind.strength.value).toBeGreaterThan(calm);
      expect(batches.some((m) => m.layers.mask === 2)).toBe(true);
      expect(batches.some((m) => !m.visible)).toBe(true);
      expect(batches.length).toBeGreaterThan(10);
      expect(batches.every((m) => m.boundingSphere && m.boundingSphere.radius < 100)).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  },
);

it.each(['Circuit', 'Stage'] as const)(
  'places warning boards outside the running surface on %s',
  (mode) => {
    const t = course(mode);
    let signs = 0;
    const leaf = bananaLeaf();
    expect(leaf.attributes.position.array.every(Number.isFinite)).toBe(true);
    roadside(
      t,
      (_geo, p, _w, _h, _l, color) => {
        if (color !== '#ffc01b') return;
        signs++;
        expect(Math.min(...t.road.map((q) => Math.hypot(q.x - p.x, q.z - p.z)))).toBeGreaterThan(
          7.09,
        );
      },
      new T.BoxGeometry(),
      leaf,
      () => true,
    );
    expect(signs).toBeGreaterThan(0);
  },
);

it('keeps signs ahead visible but clears the chase camera near the shoulder', () => {
  const world = new T.Group(),
    sign = new T.Group();
  sign.name = 'rally-zone-board';
  world.add(sign);
  const update = boardVisibility(world);
  const eye = new T.Vector3(0, 3, 7),
    car = new T.Vector3();
  sign.position.set(1.5, 2.45, 4);
  update(eye, car, true);
  expect(sign.visible).toBe(false);
  update(eye, car, false);
  expect(sign.visible).toBe(true);
  sign.position.z = -7;
  update(eye, car, true);
  expect(sign.visible).toBe(true);
});

it('keeps the phone profile in landscape and only adapts after sustained load', () => {
  const phone = graphicsProfile(915, 412, true, 3);
  expect(phone).toEqual(graphicsProfile(412, 915, true, 3));
  const desktop = graphicsProfile(1440, 900, false, 2);
  expect(phone.rain).toBeLessThan(desktop.rain);
  expect(phone.shadows).toBeLessThan(desktop.shadows);
  expect(phone.probe).toBeLessThan(desktop.probe);
  const sample = resolutionControl(phone);
  let dpr = phone.maxDpr;
  function frames(count: number, dt: number) {
    for (let i = 0; i < count; i++) dpr = sample(dt, dpr);
  }
  frames(2, 1);
  frames(14, 0.072);
  expect(dpr).toBe(phone.maxDpr);
  frames(200, 0.072);
  expect(dpr).toBe(phone.minDpr);
  frames(140, 1 / 60);
  expect(dpr).toBe(phone.minDpr);
  frames(2400, 1 / 60);
  expect(dpr).toBe(phone.maxDpr);
});
it('keeps birds on simulation time and out of storms and night', () => {
  const f = flock(course('Circuit'));
  f.update(1, 15, 1, 0);
  const formation = f.birds.instanceMatrix.array.slice();
  expect(f.birds.visible).toBe(true);
  f.update(1, 15, 1, 0);
  expect(f.birds.instanceMatrix.array).toEqual(formation);
  f.update(1.2, 15, 1, 0);
  expect(f.birds.instanceMatrix.array).not.toEqual(formation);
  f.update(1.2, 15, 1, 1);
  expect(f.birds.visible).toBe(false);
  f.update(1.2, 15, 0, 0);
  expect(f.birds.visible).toBe(false);
});
