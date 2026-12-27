import { coat } from './mud';
import { crumple } from './dents';
import * as T from 'three';
import { fitBody } from './vehicleBody';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { poloTrim } from './polo';
import { ugandaTrim } from './ugandaTrim';
import { cars, chassis, poloId } from './race';
import type { CarCustomization } from './customization';

export const carAssets = [
  '/rally/polo-9n3.glb',
  '/rally/premio-t260.glb',
  '/rally/forester-sg5.glb',
  '/rally/harrier-xu30.glb',
  '/rally/hiace-h200.glb',
  '/rally/prado-j120.glb',
];

export function model(id: number, ghost: boolean, asset: T.Group, custom?: CarCustomization) {
  const paint = custom?.paint ?? cars[id].paint;
  const { stripe } = cars[id],
    group = new T.Group(),
    body = new T.Group(),
    wheels: T.Group[] = [];
  group.add(body);
  const cache = new Map<string, T.MeshStandardMaterial>();
  function material(color: string) {
    const previous = cache.get(color);
    if (previous) return previous;
    const glossy = color === paint;
    const mat = new T.MeshPhysicalMaterial({
      clearcoat: glossy ? 1 : 0,
      clearcoatRoughness: 0.13,
      color,
      metalness: glossy ? 0.48 : 0.08,
      roughness: glossy ? 0.18 : 0.52,
      envMapIntensity: glossy ? 2.45 : 0.6,
      transparent: ghost,
      opacity: ghost ? 0.26 : 1,
      depthWrite: !ghost,
    });
    cache.set(color, mat);
    return mat;
  }
  function part(geo: T.BufferGeometry, color: string, x: number, y: number, z: number, parent = body) {
    const mesh = new T.Mesh(geo, material(color));
    mesh.position.set(x, y, z);
    parent.add(mesh);
    mesh.castShadow = !ghost;
    return mesh;
  }
  const lights: T.MeshStandardMaterial[] = [];
  const spec = chassis(id);
  const kit = { part, paint, lights, ghost, plate: custom?.plate };
  const mount = fitBody(asset, kit, id, stripe, custom, spec.front);
  if (id === poloId) poloTrim(kit);
  else ugandaTrim(id, kit);
  for (const side of [-1, 1])
    for (const z of [-spec.front, spec.rear]) {
      const wheel = new T.Group();
      wheel.position.set(side * spec.halfTrack, spec.radius, z);
      mount(wheel, side);
      group.add(wheel);
      wheels.push(wheel);
    }
  const left = [material('#fff9de')],
    right = [material('#fff9df')];
  for (const bulb of [left[0], right[0]]) bulb.emissive.set('#fff1b9').multiplyScalar(3);
  material('#ff4134').emissive.set('#ff2005');
  lights.push(material('#ff4134'));
  const signals = [material('#a54c09'), material('#a54c0a')];
  for (const lamp of signals) {
    lamp.emissive.setHex(0xff7300);
    lamp.emissiveIntensity = 0;
  }
  // Batch rigid parts by finish while keeping the suspension, wheels, and transparent decals independent.
  for (const node of [body, ...wheels]) {
    const sets = new Map<T.Material, T.BufferGeometry[]>();
    for (const child of [...node.children]) {
      if (!(child instanceof T.Mesh)) continue;
      if (child.material instanceof T.MeshStandardMaterial && child.material.map && child.material.transparent) {
        child.castShadow = false;
        child.receiveShadow = false;
        continue;
      }
      child.updateMatrix();
      const g = child.geometry.index ? child.geometry.toNonIndexed() : child.geometry;
      if (g !== child.geometry) child.geometry.dispose();
      g.applyMatrix4(child.matrix);
      g.clearGroups();
      if (!g.hasAttribute('uv'))
        g.setAttribute(
          'uv',
          new T.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2),
        );
      const batch = sets.get(child.material) ?? [];
      batch.push(g);
      sets.set(child.material, batch);
      node.remove(child);
    }
    for (const [mat, parts] of sets) {
      const needsColor = parts.some((g) => g.hasAttribute('color'));
      if (needsColor) {
        for (const g of parts) {
          if (!g.hasAttribute('color')) {
            const count = g.attributes.position.count;
            const white = new Float32Array(count * 3).fill(1);
            g.setAttribute('color', new T.BufferAttribute(white, 3));
          }
        }
      }
      const mesh = new T.Mesh(mergeGeometries(parts), mat);
      mesh.castShadow = !ghost && !mat.transparent;
      mesh.receiveShadow = true;
      node.add(mesh);
      parts.forEach((g) => g.dispose());
    }
  }
  return {
    group,
    body,
    wheels,
    lights,
    mud: ghost ? { value: 0 } : coat(cache.values()),
    signals,
    headlamps: [left, right],
    dent: crumple(body),
  };
}
