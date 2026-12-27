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

let cachedFlakeNormal: T.DataTexture | null = null;
let cachedTyreBump: T.DataTexture | null = null;

/**
 * Procedural 128x128 tileable metallic paint micro-flake normal map.
 * Gives metallic & gloss automotive clearcoats subtle sun-sparkle depth without external image fetches.
 */
function paintFlakeNormal(): T.DataTexture {
  if (cachedFlakeNormal) return cachedFlakeNormal;
  const n = 128;
  const data = new Uint8Array(n * n * 4);
  let seed = 48271;
  for (let i = 0; i < n * n; i++) {
    seed = (seed * 16807) % 2147483647;
    const rx = (seed / 2147483647) * 2 - 1;
    seed = (seed * 16807) % 2147483647;
    const ry = (seed / 2147483647) * 2 - 1;
    // Subtle tangent-space perturbation (~128 ± 14) for fine metallic flake shimmer
    data[i * 4] = Math.round(128 + rx * 14);
    data[i * 4 + 1] = Math.round(128 + ry * 14);
    data[i * 4 + 2] = 252;
    data[i * 4 + 3] = 255;
  }
  const tex = new T.DataTexture(data, n, n, T.RGBAFormat);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.repeat.set(16, 16);
  tex.needsUpdate = true;
  cachedFlakeNormal = tex;
  return tex;
}

/**
 * Procedural rubber micro-grain & tread bump texture for realistic tyres.
 */
function tyreGrainBump(): T.DataTexture {
  if (cachedTyreBump) return cachedTyreBump;
  const n = 128;
  const data = new Uint8Array(n * n * 4);
  let seed = 91823;
  for (let y = 0; y < n; y++) {
    const groove = y % 16 < 3 ? 92 : 210;
    for (let x = 0; x < n; x++) {
      seed = (seed * 16807) % 2147483647;
      const grain = Math.round(groove + ((seed / 2147483647) - 0.5) * 34);
      const v = Math.max(0, Math.min(255, grain));
      const idx = (y * n + x) * 4;
      data[idx] = v;
      data[idx + 1] = v;
      data[idx + 2] = v;
      data[idx + 3] = 255;
    }
  }
  const tex = new T.DataTexture(data, n, n, T.RGBAFormat);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.repeat.set(6, 6);
  tex.needsUpdate = true;
  cachedTyreBump = tex;
  return tex;
}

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
      ao = 0.52 + 0.48 * (t < 0 ? 0 : t > 1 ? 1 : t);
    } else {
      let gt = (y - 0.14) / 0.38;
      gt = gt < 0 ? 0 : gt > 1 ? 1 : gt;
      const groundAO = 0.62 + 0.38 * gt * gt * (3 - 2 * gt);
      const ny = normArr ? normArr[i3 + 1] * 0.5 + 0.5 : 0.75;
      const skyAO = 0.76 + 0.24 * (ny < 0 ? 0 : ny > 1 ? 1 : ny);
      const dz = Math.abs(z < 0 ? -z : z) - wheelZ;
      const dy = y - 0.3;
      const dist = Math.sqrt(dz * dz + dy * dy);
      let at = (dist - 0.3) / 0.18;
      at = at < 0 ? 0 : at > 1 ? 1 : at;
      const archAO = 0.58 + 0.42 * at * at * (3 - 2 * at);
      ao = groundAO * skyAO * archAO;
      if (ao < 0.35) ao = 0.35;
      else if (ao > 1) ao = 1;
    }
    colors[i3] = ao;
    colors[i3 + 1] = ao;
    colors[i3 + 2] = ao;
  }
  geo.setAttribute('color', new T.BufferAttribute(colors, 3));
}

// The cached Blender asset is immutable. Each vehicle gets independent dentable
// buffers, baked AO, automotive clearcoat PBR, custom paint/finish/rims, and independent lamp materials.
export function fitBody(
  asset: T.Group,
  { part, paint, lights, ghost }: Kit,
  id: number,
  stripe: string,
  custom?: CarCustomization,
  wheelZ = 1.227,
) {
  const activePaint = custom?.paint ?? paint;
  const activeRim = custom ? RIM_HEX[custom.rim] : id === 2 ? '#e3ac42' : '#c6ccd4';
  const paintSpec = custom ? finishMaterialParams(custom.finish) : null;
  const flakeMap = ghost ? null : paintFlakeNormal();
  const tyreMap = ghost ? null : tyreGrainBump();

  // On Toyota HiAce (id = 4), keep the iconic blue Ugandan Matatu Taxi belt on white Taxi paint,
  // and blend seamlessly into body paint when the player switches to Silver Drone / custom colors.
  const isTaxiHiace = id === 4 && activePaint.toLowerCase() === '#f2f3ee';
  const activeStripe = id === 4 ? (isTaxiHiace ? '#1152a8' : activePaint) : stripe;

  const finishes: Record<string, string> = {
    Onyx: activePaint,
    Paint: activePaint,
    Stripe: activeStripe,
    Glass: '#0c141d',
    Rubber: '#0b0d11',
    Chrome: '#e4e9ee',
    Trim: '#20242a',
    Rear: '#8e0516',
    Stop: '#dc121c',
    BrakeBar: '#ff4134',
    Lens: '#cfe0eb',
    BeamL: '#fff9de',
    BeamR: '#fff9df',
    SignalL: '#a54c09',
    SignalR: '#a54c0a',
    Cloth: '#555966',
    Leather: '#252931',
    Tyre: '#1c1d20',
    Alloy: activeRim,
    Rotor: '#86898e',
    Tread: '#131417',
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
        bakeVehicleAO(geo, !!wheel, wheelZ);
      }
      const item = part(geo, color, 0, 0, 0, wheel);

      const mat = item.material as T.MeshPhysicalMaterial;
      mat.name = name;
      if (!ghost && aoFinishes.has(name)) {
        mat.vertexColors = true;
      }

      if (name === 'Paint' || name === 'Stripe') {
        if (paintSpec && (name === 'Paint' || (id === 4 && !isTaxiHiace))) {
          Object.assign(mat, paintSpec);
        } else {
          mat.metalness = 0.42;
          mat.roughness = 0.17;
          mat.clearcoat = 1.0;
          mat.clearcoatRoughness = 0.05;
          mat.envMapIntensity = 2.45;
        }
        mat.ior = 1.52;
        mat.reflectivity = 1.0;
        if (flakeMap && (!custom || custom.finish !== 'matte')) {
          mat.normalMap = flakeMap;
          mat.normalScale = new T.Vector2(0.06, 0.06);
        }
      } else if (name === 'Onyx') {
        mat.color.set(custom ? activePaint : '#c2c9d1');
        if (paintSpec) {
          Object.assign(mat, paintSpec);
        } else {
          mat.metalness = 0.62;
          mat.roughness = 0.18;
          mat.clearcoat = 1.0;
          mat.clearcoatRoughness = 0.045;
          mat.envMapIntensity = 2.85;
        }
        mat.ior = 1.52;
        mat.reflectivity = 1.0;
        if (flakeMap && (!custom || custom.finish !== 'matte')) {
          mat.normalMap = flakeMap;
          mat.normalScale = new T.Vector2(0.06, 0.06);
        }
      } else if (name === 'Glass' || name === 'Lens') {
        mat.transparent = true;
        // Dark glossy automotive tinted glass reflects sky & canopy crisply without looking hollow
        mat.opacity = ghost ? 0.14 : name === 'Glass' ? 0.86 : 0.30;
        mat.depthWrite = false;
        mat.metalness = name === 'Glass' ? 0.18 : 0.06;
        mat.roughness = 0.04;
        mat.clearcoat = 1.0;
        mat.clearcoatRoughness = 0.03;
        mat.ior = 1.52;
        mat.reflectivity = 1.0;
        mat.envMapIntensity = name === 'Glass' ? 3.4 : 2.6;
        item.castShadow = false;
      } else if (['Alloy', 'Chrome', 'Rotor'].includes(name)) {
        mat.metalness = name === 'Alloy' && custom?.rim === 'black' ? 0.45 : name === 'Chrome' ? 0.96 : 0.86;
        mat.roughness = name === 'Chrome' ? 0.08 : name === 'Rotor' ? 0.34 : 0.22;
        mat.clearcoat = name === 'Alloy' ? 0.65 : 0.2;
        mat.envMapIntensity = name === 'Chrome' ? 2.8 : 2.2;
      } else if (name === 'Stop' || name === 'Rear') {
        mat.clearcoat = 1.0;
        mat.clearcoatRoughness = 0.06;
        mat.roughness = 0.12;
        mat.envMapIntensity = 2.4;
        if (name === 'Stop') {
          mat.emissive.set('#fb1606');
          lights.push(mat);
        }
      } else if (name.startsWith('Signal')) {
        mat.color.set('#b48d68');
        mat.roughness = 0.18;
        mat.clearcoat = 1.0;
      } else if (name === 'Tyre' || name === 'Tread') {
        mat.roughness = 0.86;
        mat.metalness = 0.04;
        mat.side = T.DoubleSide;
        if (tyreMap) {
          mat.bumpMap = tyreMap;
          mat.bumpScale = 0.004;
        }
      } else if (name === 'Trim' || name === 'Rubber') {
        mat.roughness = name === 'Rubber' ? 0.78 : 0.46;
        mat.metalness = name === 'Trim' ? 0.16 : 0.04;
        mat.envMapIntensity = 1.1;
      }
    }
  }
  mount();
  return mount;
}
