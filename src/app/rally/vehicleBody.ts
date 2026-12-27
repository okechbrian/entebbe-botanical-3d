import * as T from 'three';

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
};

// The cached Blender asset is immutable. Each racer gets independent dentable
// buffers and lamp materials, including when the same car is a replay ghost.
export function fitBody(
  asset: T.Group,
  { part, paint, lights, ghost }: Kit,
  id: number,
  stripe: string,
) {
  const finishes: Record<string, string> = {
    Onyx: paint,
    Paint: paint,
    Stripe: stripe,
    Glass: '#354865',
    Rubber: '#0b0d11',
    Chrome: '#d4d9dd',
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
    Alloy: id === 0 ? '#efb042' : '#c3c8d0',
    Rotor: '#77797c',
    Tread: '#151518',
  };
  function mount(wheel?: T.Group, side = 1) {
    if (wheel) wheel.scale.x = side;
    for (const mesh of asset.children) {
      if (!(mesh instanceof T.Mesh) || mesh.name.startsWith('Wheel_') !== !!wheel) continue;
      const name = mesh.material.name;
      const color = finishes[name];
      if (!color) throw new Error('Unknown car finish ' + name);
      const geo = mesh.geometry.clone() as T.BufferGeometry;
      geo.applyMatrix4(mesh.matrix);
      const item = part(geo, color, 0, 0, 0, wheel);

      const mat = item.material as T.MeshPhysicalMaterial;
      mat.name = name;
      if (name === 'Paint' || name === 'Stripe') {
        mat.metalness = 0.31;
        mat.clearcoat = 1;
        mat.clearcoatRoughness = 0.099;
        mat.roughness = 0.27;
        mat.envMapIntensity = 1.42;
      } else if (name === 'Onyx') {
        mat.color.set('#20242a');
        mat.metalness = 0.55;
        mat.roughness = 0.235;
        mat.clearcoat = 1;
        mat.clearcoatRoughness = 0.075;
        mat.envMapIntensity = 3.7;
      } else if (name === 'Glass' || name === 'Lens') {
        mat.transparent = true;
        mat.opacity = ghost ? 0.14 : name === 'Glass' ? 0.71 : 0.29;
        mat.depthWrite = false;
        mat.roughness = 0.092;
        mat.clearcoat = 1;
        mat.envMapIntensity = 2.35;
        item.castShadow = false;
      } else if (['Alloy', 'Chrome', 'Rotor'].includes(name)) {
        mat.metalness = 0.76;
        mat.roughness = name === 'Chrome' ? 0.16 : 0.32;
        mat.envMapIntensity = 1.92;
      } else if (name === 'Stop' || name === 'Rear') {
        mat.clearcoat = 1;
        mat.roughness = 0.18;
        if (name === 'Stop') {
          mat.emissive.set('#fb1606');
          lights.push(mat);
        }
      } else if (name.startsWith('Signal')) {
        mat.color.set('#9c806c');
        mat.roughness = 0.24;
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
export function raceNumbers(id: number, part: Kit['part']) {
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
    ctx.font = plate ? 'bold 91px monospace' : 'italic 900 296px Arial';
    ctx.fillText((plate ? 'EBB 0' : '0') + (id + 1), 256, plate ? 88 : 344);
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
