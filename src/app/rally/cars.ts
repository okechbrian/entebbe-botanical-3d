import { fleetInstruments } from './fleetCabin';
import { coat } from './mud';
import { flashes } from './poloElectrics';
import { broken } from './damage';
import type { Driver } from './race';
import { crumple } from './dents';
import * as T from 'three';
import { fitBody } from './vehicleBody';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { poloTrim } from './polo';
import { racingPolo } from './poloRace';
import { ugandaTrim } from './ugandaTrim';
import { cars, chassis, poloId } from './race';
import type { CarCustomization } from './customization';

export const carAssets = [
  '/rally/polo-studio.glb',
  '/rally/premio-t260.glb',
  '/rally/forester-sg5.glb',
  '/rally/harrier-xu30.glb',
  '/rally/hiace-h200.glb',
  '/rally/prado-j120.glb',
];

export function orientWheel(wheel: T.Group, spin: number, steer: number) {
  wheel.rotation.set(spin, steer, 0, 'YXZ');
  // Cancel axle rotation only. The brake bridge still follows steering and heave.
  const caliper = wheel.children[wheel.userData.caliperIndex];
  if (caliper) caliper.rotation.x = -spin;
}

export function updateVehicle(car: ReturnType<typeof model>, v: Driver, power: number) {
  car.mud.value = v.mud;
  car.instruments?.(v, power);
  car.dent(v.damage);
  const off = v.electric.key === 'off';
  car.signals.forEach((lamp,i) => { lamp.emissiveIntensity = flashes(v,i ? 1 : -1) ? 4 : 0; });
  car.lights.forEach((lamp,i) => {
    const highStop = !!car.instruments && i === 1;
    lamp.emissiveIntensity = v.braking ? 3 : off || highStop ? 0 : .26 + power*.7;
  });
  car.headlamps.forEach((pair, side) => {
    const out = broken(v.damage,side);
    pair.forEach((lamp,j) => {
      lamp.userData.intactColor ??= lamp.color.clone();
      if (out) lamp.color.setHex(0x231e19);
      else lamp.color.copy(lamp.userData.intactColor);
      lamp.emissiveIntensity = out || off ? 0 : j === 0 ? .05 + power*2 : .035 + power*power*2;
    });
  });
}

export function model(id: number, ghost: boolean, asset: T.Group, custom?: CarCustomization) {
  if (id === poloId && asset.getObjectByName('Coachwork_Black'))
    return racingPolo(asset, ghost, custom);
  const paint = custom?.paint ?? cars[id].paint;
  const { stripe } = cars[id],
    group = new T.Group(),
    body = new T.Group(),
    wheels: T.Group[] = [];
  group.add(body);
  const cache = new Map<string, T.MeshStandardMaterial>();
  function material(color: string, finish = '') {
    // Identical swatches can have different optical properties.
    // Lamp controllers look up their fixed materials by colour. Only
    // player-selectable finishes need their own namespace.
    const glossy = finish === 'Paint' || finish === 'Onyx' || finish === 'Stripe';
    const key = glossy || finish === 'Alloy' ? finish + ':' + color : color;
    const previous = cache.get(key);
    if (previous) return previous;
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
    cache.set(key, mat);
    return mat;
  }
  function part(geo: T.BufferGeometry, color: string, x: number, y: number, z: number, parent = body, finish = '') {
    const mesh = new T.Mesh(geo, material(color, finish));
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
      if (!wheels.length) mount(wheel, side);
      else wheel.scale.x = side;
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
  for (const node of [body, wheels[0]]) {
    const sets = new Map<T.Material, T.BufferGeometry[]>();
    for (const child of [...node.children]) {
      if (!(child instanceof T.Mesh)) continue;
      if (child.material instanceof T.MeshStandardMaterial && child.material.map && child.material.transparent) {
        child.castShadow = false;
        child.receiveShadow = false;
        continue;
      }
      child.updateMatrix();
      // Preserve Blender's shared vertices and smooth normals after a dent.
      const g = child.geometry;
      if (!g.index) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i));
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
      const mesh = new T.Mesh(parts.length === 1 ? parts[0] : mergeGeometries(parts), mat);
      mesh.castShadow = !ghost && !mat.transparent;
      mesh.receiveShadow = true;
      if (mat.name === 'Caliper') mesh.name = 'Caliper';
      node.add(mesh);
      if (parts.length > 1) parts.forEach((g) => g.dispose());
    }
  }
  // Only the groups rotate and steer. Their immutable wheel buffers can be shared.
  for (const wheel of wheels.slice(1))
    for (const part of wheels[0].children) wheel.add(part.clone());
  for (const wheel of wheels) {
    wheel.userData.caliperIndex = wheel.children.findIndex((part) => part.name === 'Caliper');
  }
  return {
    group,
    body,
    wheels,
    lights,
    mud: ghost ? { value: 0 } : coat(cache.values()),
    signals,
    headlamps: [left, right],
    dent: crumple(body, id === poloId ? 1 : .28),
    instruments: id === poloId ? undefined : fleetInstruments(asset, body, ghost),
  };
}
