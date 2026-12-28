import * as T from 'three';
import { trim } from './trim';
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
    finish?: string,
  ) => Part;
  paint: string;
  lights: T.MeshStandardMaterial[];
  ghost: boolean;
  plate?: string;
};

let cachedFlakeNormal: T.DataTexture | null = null;
let cachedCoat: T.DataTexture | null = null;

// A second, coarser clear layer breaks up highlights at inspection range.
// Wrap the height derivatives across tile boundaries so no seam catches light.
function clearcoatTexture() {
  if (cachedCoat) return cachedCoat;
  const n = 256, height = new Float32Array(n*n), data = new Uint8Array(n*n*4);
  let seed = 10223;
  for (let i = 0; i < height.length; i++) {
    seed = (seed*16807)%2147483647;
    height[i] = seed/2147483647;
  }
  const at = (x:number,y:number) => height[(x & 255) + (y & 255)*n];
  for (let y=0; y<n; y++) for (let x=0; x<n; x++) {
    const i = (x+y*n)*4;
    let dx=0, dy=0;
    for (let k=-1;k<=1;k++) {
      dx += at(x-1,y+k)-at(x+1,y+k);
      dy += at(x+k,y-1)-at(x+k,y+1);
    }
    data[i] = Math.round(128+dx*17);
    data[i+1] = Math.round(128+dy*17);
    data[i+2] = 252;
    data[i+3] = 255;
  }
  cachedCoat = tiled(data,n,3);
  return cachedCoat;
}

function tiled(data:Uint8Array<ArrayBuffer>, n:number, repeat:number) {
  const tex = new T.DataTexture(data,n,n,T.RGBAFormat);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.repeat.setScalar(repeat);
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.magFilter = T.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

// Linear data maps shared across the fleet. Filter repeating cells at distance
// so the small reflector facets do not flash as the chase camera moves.
const finishesBySurface = new Map<string,T.DataTexture>();
function surfaceMap(surface: 'prisms' | 'varnish' | 'machined' | 'rubber' | 'tread' | 'disc' | 'grain' | 'basecoat') {
  const existing = finishesBySurface.get(surface);
  if (existing) return existing;
  const n = 256;
  const pixels = new Uint8Array(n*n*4);
  let seed = 49387;
  const noise = () => {
    seed = (seed*16807)%2147483647;
    return seed/2147483647-.5;
  };
  // Blend multiple octaves of tileable grain instead of a single noise frequency.
  const field = new Float32Array(n*n);
  for (const size of surface === 'prisms' ? [] : [8,32,128]) {
    const values = Float32Array.from({length:size*size},noise);
    const at = (x:number,y:number) => values[(y%size)*size+(x%size)];
    for (let y=0;y<n;y++) for (let x=0;x<n;x++) {
      const a = x*size/n, b = y*size/n;
      const i = Math.floor(a), j = Math.floor(b);
      const u = a-i, v = b-j;
      field[y*n+x] += ((1-u)*at(i,j)+u*at(i+1,j))*(1-v)
        + ((1-u)*at(i,j+1)+u*at(i+1,j+1))*v;
    }
  }
  for (let y=0;y<n;y++) for (let x=0;x<n;x++) {
    const i = y*n+x;
    const grain = field[i];
    if (surface === 'tread') {
      // Blender supplies axle position in metres and an unwrapped revolution.
      // Stagger diagonal sipes either side of the centre rib.
      const across = Math.abs(x/n-.5);
      const phase = 2*Math.PI*(y/n*4+across*1.7);
      const groove = Math.max(0, Math.cos(phase))**6;
      const slot = Math.max(0, Math.cos(2*Math.PI*(across*5+.5)))**12;
      const block = 1-Math.max(.78*slot,groove);
      const height = Math.round(48+184*block+12*grain);
      pixels[4*i] = Math.max(0,Math.min(255,height));
      pixels[4*i+1] = Math.round(192+51*block);
      pixels[4*i+2] = 255;
    } else if (surface === 'basecoat') {
      // Pack fine flake density into blue and slower spray variation into green.
      const flake = noise();
      pixels[4*i] = 255;
      pixels[4*i+1] = Math.min(255,Math.round(218+grain*13-32*flake));
      pixels[4*i+2] = Math.min(255,Math.round(225+48*flake+8*grain));
    } else if (surface === 'disc') {
      const ring = 2*Math.PI*y/n;
      const cut = 15*Math.sin(23*ring)+8*Math.cos(51*ring)+12*noise();
      pixels.fill(Math.round(194+cut),4*i,4*i+3);
    } else if (surface === 'grain') {
      const value = Math.round(190+31*grain+26*noise());
      pixels.fill(Math.min(255,value),4*i,4*i+3);
    } else if (surface === 'prisms') {
      const a = 2*Math.PI*(x+.5)/16, b = 2*Math.PI*(y+.5)/16;
      pixels[4*i] = Math.round(128+65*Math.sin(a)*Math.cos(b));
      pixels[4*i+1] = Math.round(128+65*Math.cos(a)*Math.sin(b));
      pixels[4*i+2] = 240;
    } else {
      const value = surface === 'varnish' ? 219+18*grain+14*noise()
        : surface === 'machined' ? 202+21*Math.sin(Math.PI*y/2)+29*noise()+9*grain
        : 186+27*grain+36*noise();
      pixels.fill(Math.max(0,Math.min(255,Math.round(value))),4*i,4*i+3);
    }
    pixels[4*i+3] = 255;
  }
  const texture = tiled(pixels,n,surface === 'prisms' ? 5 : surface === 'machined' ? 8 : 2);
  if (surface === 'tread') {
    texture.repeat.set(3.5, 16);
    texture.offset.x = .5;
  }
  if (surface === 'basecoat') texture.repeat.setScalar(6);
  if (surface === 'disc') texture.repeat.set(1, 11);
  if (surface === 'grain') texture.repeat.setScalar(4);
  finishesBySurface.set(surface,texture);
  return texture;
}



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
  const tex = tiled(data,n,14);
  cachedFlakeNormal = tex;
  return tex;
}



/**
 * Bake subtle ground-proximity, wheel-arch cavity, and upward sky-visibility Ambient Occlusion
 * directly into vertex colors so bodywork, sills, grilles, and alloys look grounded instead of flat.
 */
export function bakeVehicleAO(geo: T.BufferGeometry, isWheel: boolean, wheelZ = 1.227) {
  const pos = geo.getAttribute('position');
  if (!pos) return;
  // Blender's local contact bake is independent of sky and axle occlusion.
  const cavity = geo.getAttribute('_cavity');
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
    if (cavity) ao *= .22+.78*cavity.getX(i);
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
  const tyreMap = ghost ? null : surfaceMap('rubber');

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
    Reflector: '#82909c',
    Rear: '#720513',
    Stop: '#dc121c',
    BrakeBar: '#ff4134',
    Lens: '#cfe0eb',
    BeamL: '#fff9de',
    BeamR: '#fff9df',
    SignalL: '#a54c09',
    SignalR: '#a54c0a',
    Dial: '#dfe8ed',
    Reverse: '#eeeef5',
    Piping: ['','#b18c61','#ae3541','#d3b899','#92969e','#b1845c'][id],
    Cloth: ['#555966','#ab9781','#434959','#bdab93','#717886','#a99883'][id],
    Leather: '#252931',
    Tyre: '#1c1d20',
    Alloy: activeRim,
    Rotor: '#999b9e',
    Caliper: id === 2 ? '#923327' : '#565a60',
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
      if (mesh.userData.pivot || (ghost && mesh.name.startsWith('Cabin_'))) continue;
      const name = mesh.material.name;
      const color = finishes[name];
      if (!color) throw new Error('Unknown car finish ' + name);
      const geo = mesh.geometry.clone() as T.BufferGeometry;
      geo.applyMatrix4(mesh.matrix);
      if (!ghost && aoFinishes.has(name)) {
        bakeVehicleAO(geo, !!wheel, wheelZ);
      }
      // The scalar has been folded into vertex colour. Keep the shared GLB
      // intact for other cars and avoid uploading an unused attribute.
      geo.deleteAttribute('_cavity');
      const item = part(geo, color, 0, 0, 0, wheel, name);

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
        mat.reflectivity = .52;
        if (flakeMap && (!custom || custom.finish !== 'matte')) {
          mat.normalMap = flakeMap;
          mat.normalScale.setScalar(custom?.finish === 'gloss' ? .038 : .068);
          mat.clearcoatNormalMap = clearcoatTexture();
          mat.clearcoatNormalScale.setScalar(.032);
          mat.clearcoatRoughnessMap = surfaceMap('varnish');
          // The pigmented substrate has broader highlights than the lacquer.
          mat.roughnessMap = surfaceMap('basecoat');
          if (custom?.finish === 'metallic') mat.metalnessMap = mat.roughnessMap;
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
        mat.opacity = ghost ? .14 : name === 'Glass' ? .59 : .18;
        mat.depthWrite = false;
        mat.metalness = name === 'Glass' ? 0.18 : 0.06;
        mat.roughness = 0.04;
        mat.clearcoat = 1.0;
        mat.clearcoatRoughness = 0.03;
        mat.ior = 1.52;
        mat.reflectivity = name === 'Glass' ? .57 : .52;
        if (name === 'Glass') {
          mat.color.set('#14282c');
          mat.metalness = .035;
          mat.clearcoat = .56;
        }
        mat.envMapIntensity = name === 'Glass' ? 2.15 : 1.55;
        if (!ghost && name === 'Lens') {
          mat.clearcoatRoughnessMap = surfaceMap('varnish');
          mat.side = T.DoubleSide;
          mat.forceSinglePass = true;
        }
        item.castShadow = false;
      } else if (name === 'Caliper') {
        mat.metalness = .52;
        mat.roughness = .38;
        mat.clearcoat = .28;
      } else if (['Alloy', 'Chrome', 'Rotor'].includes(name)) {
        mat.metalness = name === 'Alloy' && custom?.rim === 'black' ? 0.45 : name === 'Chrome' ? 0.96 : 0.86;
        mat.roughness = name === 'Chrome' ? 0.08 : name === 'Rotor' ? 0.34 : 0.22;
        if (!ghost && name !== 'Chrome') {
          mat.roughnessMap = surfaceMap(name === 'Rotor' && id !== 0 ? 'disc' : 'machined');
          if (name === 'Rotor') {
            mat.bumpMap = mat.roughnessMap;
            mat.bumpScale = .00025;
          }
        }
        mat.clearcoat = name === 'Alloy' ? 0.65 : 0.2;
        mat.envMapIntensity = name === 'Chrome' ? 2.8 : 2.2;
      } else if (name === 'Reflector' || name === 'Reverse') {
        mat.metalness = .78;
        mat.roughness = .22;
        mat.clearcoat = .64;
        mat.side = T.DoubleSide;
        if (!ghost) {
          mat.normalMap = surfaceMap('prisms');
          mat.normalScale.setScalar(.58);
        }
      } else if (name === 'Stop' || name === 'Rear') {
        mat.side = T.DoubleSide;
        if (!ghost) {
          mat.normalMap = surfaceMap('prisms');
          mat.normalScale.setScalar(.38);
        }
        mat.clearcoat = 1.0;
        mat.clearcoatRoughness = 0.06;
        mat.roughness = 0.12;
        mat.envMapIntensity = 2.4;
        if (name === 'Stop') {
          mat.emissive.set('#fb1606');
          lights.push(mat);
        }
      } else if (name.startsWith('Beam')) {
        mat.color.set('#8fa2b2');
        mat.clearcoat = 1;
        mat.roughness = .14;
        mat.metalness = .52;
      } else if (name.startsWith('Signal')) {
        mat.color.set('#cf761d');
        mat.side = T.DoubleSide;
        if (!ghost) {
          mat.normalMap = surfaceMap('prisms');
          mat.normalScale.setScalar(.44);
        }
        mat.roughness = 0.18;
        mat.clearcoat = 1.0;
      } else if (name === 'Tyre' || name === 'Tread') {
        mat.roughness = 0.86;
        mat.metalness = 0.04;
        mat.side = T.DoubleSide;
        if (tyreMap) {
          const tread = name === 'Tread' && id !== 0;
          mat.bumpMap = tread ? surfaceMap('tread') : tyreMap;
          mat.bumpScale = tread ? .006 : .0012;
          mat.roughnessMap = mat.bumpMap;
        }
      } else if (name === 'Cloth' || name === 'Leather') {
        if (!ghost && !mat.bumpMap) {
          trim(item, name === 'Leather');
          mat.emissiveIntensity = .055;
          item.material.bumpMap?.repeat.set(4,4);
        }
        mat.roughness = name === 'Cloth' ? .92 : .54;
        mat.sheen = .32;
        mat.sheenColor.copy(mat.color);
        mat.side = T.DoubleSide;
      } else if (name === 'Trim' || name === 'Rubber') {
        mat.roughness = name === 'Rubber' ? 0.78 : 0.46;
        if (tyreMap && name === 'Trim') {
          mat.bumpMap = surfaceMap('grain');
          mat.roughnessMap = mat.bumpMap;
          mat.bumpScale = .00055;
        }
        mat.metalness = name === 'Trim' ? 0.16 : 0.04;
        mat.envMapIntensity = 1.1;
      }
    }
  }
  mount();
  return mount;
}
