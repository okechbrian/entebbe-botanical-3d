import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { Box3, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

it('keeps the mapped main gate open and exports the Blender finishes in metre units', async () => {
  const data = readFileSync('public/models/berkeley-gate.glb');
  const { scene } = await new GLTFLoader().parseAsync(Uint8Array.from(data).buffer, '');
  const finishes = new Map<string, MeshStandardMaterial>();
  const opening = new Box3(new Vector3(-3, 0, -1), new Vector3(3, 2.3, 3.5));
  for (const part of scene.children) {
    // The renderer shares a single static geometry and material per finish.
    expect(part).toBeInstanceOf(Mesh);
    expect(part.matrix.equals(scene.matrix)).toBe(true);
    const mesh = part as Mesh;
    const material = mesh.material as MeshStandardMaterial;
    finishes.set(material.name, material);
    const positions = mesh.geometry.getAttribute('position');
    const point = new Vector3();
    for (let i = 0; i < positions.count; i++) {
      if (opening.containsPoint(point.fromBufferAttribute(positions, i))) {
        throw new Error(material.name + ' intrudes into the gateway');
      }
    }
  }
  expect(new Box3().setFromObject(scene).max.y).toBeCloseTo(6.31, 2);
  expect(finishes.get('Canvas')!.color.r).toBeGreaterThan(.9);
  expect(finishes.get('Forest green')!.color.g).toBeGreaterThan(finishes.get('Forest green')!.color.r);
  expect(finishes.get('Galvanised')!.metalness).toBeGreaterThan(.4);
});
