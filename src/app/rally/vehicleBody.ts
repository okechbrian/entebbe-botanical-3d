import * as T from 'three';
import {
  finishMaterialParams,
  RIM_HEX,
  type CarCustomization,
} from './customization';

type Part = T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>;
export type Kit = {
  part: (
    geo: T.BufferGeometry,
    color: string,
    x: number,
    y: number,
    z: number,
    parent?: T.Group,
  ) => Part;
  paint: string;
  lights: T.MeshStandardMaterial[];
  ghost: boolean;
  plate?: string;
};

/**
 * Bake subtle ground-proximity, wheel-arch cavity, and upward sky-visibility Ambient Occlusion
 * directly into vertex colors so bodywork, sills, grilles, and alloys look grounded instead of flat.
 */
function bakeVehicleAO(geo: T.BufferGeometry, isWheel: boolean, wheelZ = 1.227) {
  const pos = geo.getAttribute('position');
  if (!pos) return;
  const norm = geo.getAttribute('normal');
  const posArr = pos.array as Float32Array;
  const normArr = norm ? (norm.array as Float32Array) : null;
  const count = pos.count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    const x = posArr[i3];
    const y = posArr[i3 + 1];
    const z = posArr[i3 + 2];
    let ao: number;
    if (isWheel) {
      const t = (x + 0.09) * 5;
      ao = 0.56 + 0.44 * (t < 0 ? 0 : t > 1 ? 1 : t);
    } else {
      let gt = (y - 0.14) / 0.38;
      gt = gt < 0 ? 0 : gt > 1 ? 1 : gt;
      const groundAO = 0.64 + 0.36 * gt * gt * (3 - 2 * gt);
      const ny = normArr ? normArr[i3 + 1] * 0.5 + 0.5 : 0.75;
      const skyAO = 0.78 + 0.22 * (ny < 0 ? 0 : ny > 1 ? 1 : ny);
      const dz = Math.abs(z < 0 ? -z : z) - wheelZ;
      const dy = y - 0.3;
      const dist = Math.sqrt(dz * dz + dy * dy);
      let at = (dist - 0.31) / 0.17;
      at = at < 0 ? 0 : at > 1 ? 1 : at;
      const archAO = 0.78 + 0.22 * at * at * (3 - 2 * at);
      ao = groundAO * skyAO * archAO;
      if (ao < 0.45) ao = 0.45;
      else if (ao > 1) ao = 1;
    }
    colors[i3] = ao;
    colors[i3 + 1] = ao;
    colors[i3 + 2] = ao;
  }
  geo.setAttribute('color', new T.BufferAttribute(colors, 3));
}

// The cached Blender/Python asset is immutable. Each racer gets independent dentable
// buffers, baked AO, custom paint/finish/rims, and independent lamp materials.
export function fitBody(
  asset: T.Group,
  { part, paint, lights, ghost }: Kit,
  id: number,
  stripe: string,
  custom?: CarCustomization,
) {
  const activePaint = custom?.paint ?? paint;
  const activeRim = custom ? RIM_HEX[custom.rim] : id === 0 ? '#efb042' : '#c3c8d0';
  const paintSpec = custom ? finishMaterialParams(custom.finish) : null;

  const finishes: Record<string, string> = {
    Onyx: activePaint,
    Paint: activePaint,
    Stripe: stripe,
    Glass: '#2e415c',
    Rubber: '#0b0d11',
    Chrome: '#d7dce0',
    Trim: '#292d32',
    Rear: '#930316',
    Stop: '#d4161f',
    BrakeBar: '#ff4134',
    Lens: '#b6ced9',
    BeamL: '#fff9de',
    BeamR: '#fff9df',
    SignalL: '#a54c09',
    SignalR: '#a54c0a',
    Cloth: '#636775',
    Leather: '#30333b',
    Tyre: '#202022',
    Alloy: activeRim,
    Rotor: '#77797c',
    Tread: '#151518',
  };

  const aoFinishes = new Set([
    'Onyx',
    'Paint',
    'Stripe',
    'Trim',
    'Rubber',
    'Alloy',
    'Tyre',
    'Tread',
    'Rotor',
  ]);

  function mount(wheel?: T.Group, side = 1) {
    if (wheel) wheel.scale.x = side;
    for (const mesh of asset.children) {
      if (!(mesh instanceof T.Mesh) || mesh.name.startsWith('Wheel_') !== !!wheel) continue;
      const name = mesh.material.name;
      const color = finishes[name];
      if (!color) throw new Error('Unknown car finish ' + name);
      const geo = mesh.geometry.clone() as T.BufferGeometry;
      geo.applyMatrix4(mesh.matrix);
      if (!ghost && aoFinishes.has(name)) {
        bakeVehicleAO(geo, !!wheel, id === 3 ? 1.227 : 1.34);
      }
      const item = part(geo, color, 0, 0, 0, wheel);

      const mat = item.material as T.MeshPhysicalMaterial;
      mat.name = name;
      if (!ghost && aoFinishes.has(name)) {
        mat.vertexColors = true;
      }

      if (name === 'Paint' || name === 'Stripe') {
        if (paintSpec && name === 'Paint') {
          Object.assign(mat, paintSpec);
        } else {
          mat.metalness = 0.34;
          mat.clearcoat = 1;
          mat.clearcoatRoughness = 0.085;
          mat.roughness = 0.24;
          mat.envMapIntensity = 1.65;
        }
      } else if (name === 'Onyx') {
        mat.color.set(custom ? activePaint : '#20242a');
        if (paintSpec) {
          Object.assign(mat, paintSpec);
        } else {
          mat.metalness = 0.56;
          mat.roughness = 0.22;
          mat.clearcoat = 1;
          mat.clearcoatRoughness = 0.07;
          mat.envMapIntensity = 2.6;
        }
      } else if (name === 'Glass' || name === 'Lens') {
        mat.transparent = true;
        mat.opacity = ghost ? 0.14 : name === 'Glass' ? 0.68 : 0.29;
        mat.depthWrite = false;
        mat.roughness = 0.08;
        mat.clearcoat = 1;
        mat.envMapIntensity = 2.4;
        item.castShadow = false;
      } else if (['Alloy', 'Chrome', 'Rotor'].includes(name)) {
        mat.metalness = name === 'Alloy' && custom?.rim === 'black' ? 0.38 : 0.78;
        mat.roughness = name === 'Chrome' ? 0.14 : 0.28;
        mat.envMapIntensity = 2.0;
      } else if (name === 'Stop' || name === 'Rear') {
        mat.clearcoat = 1;
        mat.roughness = 0.16;
        if (name === 'Stop') {
          mat.emissive.set('#fb1606');
          lights.push(mat);
        }
      } else if (name.startsWith('Signal')) {
        mat.color.set('#b48d68');
        mat.roughness = 0.22;
        mat.clearcoat = 1;
      } else if (name === 'Tyre' || name === 'Tread') {
        mat.roughness = 0.88;
        mat.side = T.DoubleSide;
      }
    }
  }
  mount();
  return mount;
}

// Event markings stay crisp without baking text into the paint texture.
export function raceNumbers(id: number, part: Kit['part'], plateText?: string) {
  const plateLabel = plateText || 'EBB 0' + (id + 1);
  for (const placement of ['door', 'front', 'back']) {
    const plate = placement !== 'door';
    const front = placement === 'front';
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = plate ? 112 : 384;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = front ? '#f7f8ef' : plate ? '#ffbf38' : '#fff8e6';
    ctx.fillRect(0, 0, 512, canvas.height);
    ctx.textAlign = 'center';
    if (!plate) {
      ctx.fillStyle = '#102c26';
      ctx.fillRect(0, 0, 512, 82);
      ctx.fillStyle = '#ffbf38';
      ctx.font = 'bold 52px Arial';
      ctx.fillText('ENTEBBE', 256, 61);
    }
    ctx.fillStyle = '#121920';
    ctx.font = plate ? 'bold 88px monospace' : 'italic 900 296px Arial';
    ctx.fillText(plate ? plateLabel : '0' + (id + 1), 256, plate ? 88 : 344, 480);
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    for (const side of plate ? [0] : [-1, 1]) {
      const sign = part(
        new T.PlaneGeometry(plate ? 0.52 : 0.407, plate ? 0.113 : 0.305),
        front ? '#fffcfa' : plate ? '#fffefd' : '#fffefb',
        side * 0.985,
        front ? 0.479 : plate ? 0.586 : 0.613,
        front ? -2.217 : plate ? 2.204 : -0.331,
      );
      sign.rotation.y = front ? Math.PI : (side * Math.PI) / 2;
      sign.material.map = map;
    }
  }
}
