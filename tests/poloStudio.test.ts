import { readFileSync } from 'node:fs';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Box3, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { expect, it } from 'vitest';

import { carAssets, model, updateVehicle } from '@/app/rally/cars';
import { course, poloId, race } from '@/app/rally/race';
import { strike } from '@/app/rally/damage';

async function poloAsset() {
  const file = readFileSync('public' + carAssets[poloId]);
  const jsonEnd = 20 + file.readUInt32LE(12);
  const gltf = JSON.parse(file.subarray(20,jsonEnd).toString('utf8'));
  const binary = file.subarray(jsonEnd+8);
  const finishes = ['Black','Weave','Grain','Rubber','Hide','Satin'];
  for (const name of finishes) {
    const material = gltf.materials.findIndex((m: {name:string}) => m.name === name);
    const tex = gltf.textures[gltf.materials[material].normalTexture.index];
    const image = gltf.images[tex.source];
    const buffer = gltf.bufferViews[image.bufferView];
    expect(image.mimeType).toBe('image/png');
    expect(binary.readUInt32BE(buffer.byteOffset ?? 0)).toBe(0x89504e47);
    expect(gltf.meshes.some((m: {primitives:{material:number, attributes:{TEXCOORD_0?:number}}[]}) =>
      m.primitives.some(p => p.material===material && p.attributes.TEXCOORD_0 !== undefined))).toBe(true);
    // Node has no image decoder. Preserve the original GLB chunk offsets for geometry checks.
    delete gltf.materials[material].normalTexture;
  }
  const bytes = Uint8Array.from(file);
  bytes.fill(32,20,jsonEnd);
  bytes.set(new TextEncoder().encode(JSON.stringify(gltf)),20);
  const { scene } = await new GLTFLoader().parseAsync(bytes.buffer, '');
  for (const prefix of ['Helm','Cabin','Dashboard']) {
    expect(scene.children.some(m=>m.name.startsWith(prefix+'_'))).toBe(true);
  }
  scene.updateMatrixWorld();
  return scene;
}

it('preserves the inspection model finishes, glass and four grounded wheels', async () => {
  const scene = await poloAsset();
  const materials = new Map<string, MeshStandardMaterial>();
  const wheels = new Set<string>();
  scene.traverse(mesh => {
    if (!(mesh instanceof Mesh)) return;
    const m = mesh.material;
    materials.set(m.name, m);
    if (m.name === 'Rubber') {
      const bounds = new Box3().setFromObject(mesh);
      const center = bounds.getCenter(new Vector3());
      expect(bounds.min.y).toBeCloseTo(0, 2);
      expect(Math.abs(center.z)).toBeCloseTo(1.227, 2);
      expect(Math.abs(center.x)).toBeCloseTo(.719, 2);
      wheels.add(Math.sign(center.x) + ',' + Math.sign(center.z));
    }
  });
  expect(wheels.size).toBe(4);
  expect(materials.get('Black')!.color.r).toBeLessThan(.03);
  expect(materials.get('Rubber')!.roughness).toBeGreaterThan(.6);
  expect(materials.get('Chrome')!.metalness).toBeGreaterThan(.85);
  expect(materials.get('Glass')!.transparent).toBe(true);
  expect(materials.get('Lens')!.opacity).toBeLessThan(.5);
  expect(materials.get('Tail')!.color.g).toBeLessThan(.05);
  expect(materials.get('Plate')!.color.r).toBeGreaterThan(.7);
});

it('drives the inspection asset and isolates crash damage from the cached body and ghost', async () => {
  const scene = await poloAsset();
  const car = model(poloId,false,scene), ghost = model(poloId,true,scene);
  const v = race(course('Free Drive'),poloId).player;
  expect(car.wheels).toHaveLength(4);
  for (const wheel of car.wheels) expect(wheel.getObjectByName('Wheel_Rubber')).toBeDefined();
  expect(car.body.getObjectByName('Wheel_Rubber')).toBeUndefined();
  const panel = car.body.getObjectByName('Coachwork_Black') as Mesh;
  expect((panel.material as MeshStandardMaterial).color.getHexString()).toBe('1c2129');
  const before = panel.geometry.attributes.position.array.slice();
  v.lock = .2;
  v.speed = 25;
  v.rpm = 3200;
  v.braking = true;
  v.electric.side = -1;
  updateVehicle(car,v,1);
  expect(car.signals.map(m=>m.emissiveIntensity)).toEqual([4,0]);
  expect(car.lights.map(m=>m.emissiveIntensity)).toEqual([3,3]);
  for (const name of ['Helm_Hide','Speed_Needle','Tach_Needle'])
    expect(car.body.getObjectByName(name)!.parent!.quaternion.z).toBeLessThan(0);
  const [left,right] = car.headlamps.map(pair=>pair[0]);
  expect(right.emissiveIntensity).toBeGreaterThan(1);
  const c = Math.cos(v.yaw), s = Math.sin(v.yaw);
  strike(v,-c-2*s,-s+2*c,20);
  updateVehicle(car,v,1);
  expect(left.emissiveIntensity).toBeGreaterThan(1);
  expect(right.emissiveIntensity).toBe(0);
  expect(panel.geometry.attributes.position.array.some((n:number,i:number)=>n!==before[i])).toBe(true);
  expect(panel.geometry.attributes.position.array.every((n:number,i:number)=>Math.abs(n-before[i])<.25)).toBe(true);
  const other = ghost.body.getObjectByName('Coachwork_Black') as Mesh;
  expect(other.geometry.attributes.position.array.every((n:number,i:number)=>n===before[i])).toBe(true);
  v.electric.key = 'off';
  v.braking = false;
  updateVehicle(car,v,0);
  expect(left.emissiveIntensity).toBe(0);
  expect(car.body.getObjectByName('Speed_Needle')!.parent!.rotation.z).toBe(0);
});
