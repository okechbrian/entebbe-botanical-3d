import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  defaultCustomization,
  finishMaterialParams,
  loadCustomization,
  saveCustomization,
  sanitizePlate,
  type CarCustomization,
} from '@/app/rally/customization';
import { servicePavilion } from '@/app/rally/paddock';
import { worldToSatelliteUV } from '@/app/rally/RallyMinimap';
import { model } from '@/app/rally/cars';
import { poloId } from '@/app/rally/race';

describe('High Pass graphics: customization, baked AO, 3D pavilion, and minimap', () => {
  it('sanitizes plates, maps finish PBR params, and persists per-car customization', () => {
    expect(sanitizePlate(' uba 777q!@# ', 'A 906 BBV')).toBe('UBA 777Q');
    expect(sanitizePlate('   ', 'A 906 BBV')).toBe('A 906 BBV');
    expect(defaultCustomization(poloId, '#c2c9d1').plate).toBe('A 906 BBV');

    const matte = finishMaterialParams('matte');
    const metallic = finishMaterialParams('metallic');
    expect(matte.roughness).toBeGreaterThan(metallic.roughness);
    expect(metallic.clearcoat).toBe(1);
    expect(matte.clearcoat).toBeLessThan(0.2);

    const store = new Map<string, string>();
    const mockStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
    };
    const custom: CarCustomization = {
      paint: '#c81f25',
      finish: 'metallic',
      rim: 'gold',
      plate: 'UAX 206B',
    };
    saveCustomization(poloId, custom, mockStorage);
    expect(loadCustomization(poloId, '#10121a', mockStorage)).toEqual(custom);
    expect(loadCustomization(1, '#e93321', mockStorage)).toEqual(
      defaultCustomization(1, '#e93321'),
    );
  });

  it('bakes finite vertex Ambient Occlusion and applies custom paint/rims to Polo GLB', async () => {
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
      const custom: CarCustomization = {
        paint: '#c81f25',
        finish: 'matte',
        rim: 'black',
        plate: 'UAA 9N3',
      };
      const car = model(poloId, false, scene, custom);
      const onyx = car.body.children.find(
        (m) => (m as T.Mesh<T.BufferGeometry, T.MeshPhysicalMaterial>).material.name === 'Onyx',
      ) as T.Mesh<T.BufferGeometry, T.MeshPhysicalMaterial>;
      expect(onyx).toBeDefined();
      expect(onyx.material.vertexColors).toBe(true);
      expect(onyx.material.color.getHexString()).toBe('c81f25');
      expect(onyx.material.roughness).toBeCloseTo(0.62);
      const colorAttr = onyx.geometry.getAttribute('color');
      expect(colorAttr).toBeDefined();
      expect(colorAttr.array.every((v) => Number.isFinite(v) && v >= 0.35 && v <= 1.01)).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('builds and aligns the diegetic 3D Service Pavilion garage and computes satellite UVs', () => {
    const pavilion = servicePavilion();
    expect(pavilion.group.name).toBe('rally-service-pavilion');
    expect(pavilion.group.children.length).toBeGreaterThan(10);
    pavilion.align(new T.Vector3(12, 2, -30), 0.75);
    expect(pavilion.group.position.x).toBe(12);
    expect(pavilion.group.position.z).toBe(-30);
    expect(pavilion.group.rotation.y).toBeCloseTo(Math.PI - 0.75);

    const post = pavilion.group.getObjectByName('entrance-post')!;
    pavilion.align(new T.Vector3(), 0, 574 / 536);
    expect(post.visible).toBe(false);
    pavilion.align(new T.Vector3(), 0, 16 / 9);
    expect(post.visible).toBe(true);

    const uv = worldToSatelliteUV(0, 0);
    expect(uv.u).toBeGreaterThan(0);
    expect(uv.u).toBeLessThan(1);
    expect(uv.v).toBeGreaterThan(0);
    expect(uv.v).toBeLessThan(1);
  });
});
