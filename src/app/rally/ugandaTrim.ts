import * as T from 'three';
import type { Kit } from './vehicleBody';

type TrimSpec = {
  brand: 'toyota' | 'subaru' | 'harrier';
  defaultPlate: string;
  frontEmblem: [number, number, number];
  rearEmblem: [number, number, number];
  frontPlate: [number, number, number];
  rearPlate: [number, number, number];
  leftBadge: [string, number, number, number, number];
  rightBadge: [string, number, number, number, number];
};

// Exact plinth coordinates calibrated to scripts/uganda_cars.py nose_surface & rear_surface.
const UGANDA_TRIM: Record<number, TrimSpec> = {
  // 1: Toyota Premio 1.8X (NZT260)
  1: {
    brand: 'toyota',
    defaultPlate: 'UAT 418K',
    frontEmblem: [0, .659, -2.353],
    rearEmblem: [0, 0.855, 2.288],
    frontPlate: [0, 0.455, -2.358],
    rearPlate: [0, 0.655, 2.298],
    leftBadge: ['P R E M I O', -0.42, 0.785, 2.282, 0.21],
    rightBadge: ['1.8 X', 0.44, 0.785, 2.282, 0.13],
  },
  // 2: Subaru Forester XT (SG5)
  2: {
    brand: 'subaru',
    defaultPlate: 'UBA 555X',
    frontEmblem: [0, .719, -2.233],
    rearEmblem: [0, 0.875, 2.216],
    frontPlate: [0, 0.485, -2.238],
    rearPlate: [0, 0.725, 2.222],
    leftBadge: ['F O R E S T E R', -0.44, 0.79, 2.212, 0.23],
    rightBadge: ['2.0 XT', 0.45, 0.79, 2.212, 0.14],
  },
  // 3: Toyota Harrier 240G (XU30 "Kawundo")
  3: {
    brand: 'harrier',
    defaultPlate: 'UAZ 240G',
    frontEmblem: [0, .780, -2.373],
    rearEmblem: [0, 0.945, 2.326],
    frontPlate: [0, 0.525, -2.378],
    rearPlate: [0, 0.765, 2.334],
    leftBadge: ['H A R R I E R', -0.46, 0.855, 2.318, 0.23],
    rightBadge: ['240 G', 0.48, 0.855, 2.318, 0.14],
  },
  // 4: Toyota HiAce H200 ("Drone" / Ugandan Taxi)
  4: {
    brand: 'toyota',
    defaultPlate: 'UBH 814T',
    frontEmblem: [0, .928, -2.293],
    rearEmblem: [0, 0.985, 2.328],
    frontPlate: [0, 0.368, -2.298],
    rearPlate: [0, 0.785, 2.334],
    leftBadge: ['H I A C E', -0.46, 0.865, 2.325, 0.19],
    rightBadge: ['SUPER GL', 0.45, 0.865, 2.325, 0.19],
  },
  // 5: Toyota Land Cruiser Prado TX (J120) — offset left plate beside rear spare wheel!
  5: {
    brand: 'toyota',
    defaultPlate: 'UAM 120P',
    frontEmblem: [0, .908, -2.343],
    rearEmblem: [0.20, 0.925, 2.586],
    frontPlate: [0, 0.575, -2.348],
    rearPlate: [-0.47, 0.745, 2.334],
    leftBadge: ['LAND CRUISER', -0.49, 0.865, 2.319, 0.24],
    rightBadge: ['PRADO TX', 0.20, 0.85, 2.586, 0.20],
  },
};

export function drawBrandEmblem(
  part: Kit['part'],
  brand: TrimSpec['brand'],
  [x, y, z]: [number, number, number],
  front: boolean,
) {
  const dir = front ? -1 : 1;
  const chrome = '#dfe5eb';
  const backing = brand === 'subaru' ? '#122f6e' : '#11151b';
  const rx = brand === 'subaru' ? 0.068 : 0.062;
  const ry = brand === 'subaru' ? 0.036 : 0.042;

  const back = part(new T.CylinderGeometry(rx, rx, 0.012, 24), backing, x, y, z);
  back.rotation.x = Math.PI / 2;
  back.scale.set(1, 1, ry / rx);

  const ring = part(new T.TorusGeometry(rx, 0.0055, 6, 28), chrome, x, y, z + dir * 0.007);
  ring.scale.set(1, ry / rx, 1);

  if (brand === 'toyota') {
    const innerH = part(new T.TorusGeometry(rx * 0.64, 0.0045, 6, 24), chrome, x, y + ry * 0.18, z + dir * 0.008);
    innerH.scale.set(1, 0.36, 1);
    const innerV = part(new T.TorusGeometry(ry * 0.78, 0.0045, 6, 24), chrome, x, y, z + dir * 0.008);
    innerV.scale.set(0.36, 1, 1);
  } else if (brand === 'subaru') {
    // 6-star Pleiades cluster
    const stars: [number, number, number][] = [
      [-0.45, 0.05, 0.011],
      [0.05, 0.28, 0.007],
      [0.32, 0.18, 0.007],
      [0.12, -0.10, 0.007],
      [0.44, -0.08, 0.0065],
      [0.24, -0.30, 0.0065],
    ];
    for (const [sx, sy, sr] of stars) {
      part(
        new T.OctahedronGeometry(sr, 0),
        chrome,
        x + sx * rx,
        y + sy * ry,
        z + dir * 0.009,
      );
    }
  } else {
    // Harrier stylized hawk emblem
    const wing = part(new T.BoxGeometry(rx * 1.1, 0.009, 0.006), '#d4b45c', x, y + 0.004, z + dir * 0.008);
    wing.rotation.z = 0.14;
    const body = part(new T.BoxGeometry(0.012, ry * 1.15, 0.006), '#d4b45c', x, y, z + dir * 0.008);
    body.rotation.z = -0.18;
  }
}

export function ugandaTrim(id: number, { part, plate: customPlate }: Kit) {
  const spec = UGANDA_TRIM[id];
  if (!spec) return;

  drawBrandEmblem(part, spec.brand, spec.frontEmblem, true);
  drawBrandEmblem(part, spec.brand, spec.rearEmblem, false);

  const plateText = customPlate || spec.defaultPlate;
  const entries: Array<{
    label: string;
    x: number;
    y: number;
    z: number;
    w: number;
    h: number;
    isPlate: boolean;
    front: boolean;
  }> = [
    {
      label: plateText,
      x: spec.frontPlate[0],
      y: spec.frontPlate[1],
      z: spec.frontPlate[2],
      w: 0.505,
      h: 0.11,
      isPlate: true,
      front: true,
    },
    {
      label: plateText,
      x: spec.rearPlate[0],
      y: spec.rearPlate[1],
      z: spec.rearPlate[2] - (id === 5 ? .008 : .019),
      w: id === 5 ? 0.43 : 0.505,
      h: 0.11,
      isPlate: true,
      front: false,
    },
    {
      label: spec.leftBadge[0],
      x: spec.leftBadge[1],
      y: spec.leftBadge[2],
      z: spec.leftBadge[3],
      w: spec.leftBadge[4],
      h: 0.036,
      isPlate: false,
      front: false,
    },
    {
      label: spec.rightBadge[0],
      x: spec.rightBadge[1],
      y: spec.rightBadge[2],
      z: spec.rightBadge[3],
      w: spec.rightBadge[4],
      h: 0.036,
      isPlate: false,
      front: false,
    },
  ];

  for (const e of entries) {
    const c = document.createElement('canvas');
    c.width = 384;
    c.height = 86;
    const ctx = c.getContext('2d')!;
    if (e.isPlate) {
      ctx.fillStyle = e.front ? '#f7f7f2' : '#ffd140';
      ctx.fillRect(0, 0, 384, 86);
      ctx.fillStyle = '#11161c';
      ctx.font = 'bold 68px Arial';
      ctx.textAlign = 'center';
      ctx.fillText(e.label, 192, 67, 368);
    } else {
      ctx.clearRect?.(0, 0, 384, 86);
      ctx.font = 'bold 60px Arial';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(12,16,22,0.82)';
      for (const [ox, oy] of [
        [-3, 0],
        [3, 0],
        [0, -2],
        [0, 3],
      ]) {
        ctx.fillText(e.label, 192 + ox, 63 + oy, 368);
      }
      const grad = ctx.createLinearGradient?.(0, 12, 0, 72);
      if (grad) {
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.5, '#cfd6dc');
        grad.addColorStop(1, '#eef3f7');
        ctx.fillStyle = grad;
      } else {
        ctx.fillStyle = '#eef3f7';
      }
      ctx.fillText(e.label, 192, 63, 368);
    }
    if (e.isPlate) {
      // Return the edge of the carrier into the bumper or tailgate well.
      const depth = e.front ? .041 : .045;
      const direction = e.front ? -1 : 1;
      const backing = part(new T.BoxGeometry(e.w+.014,e.h+.014,depth),
        '#15191e',e.x,e.y,e.z-direction*(depth*.5+.001));
      backing.material.roughness = .66;
      for (const side of [-1,1]) {
        const screw = part(new T.CylinderGeometry(.004,.004,.004,8),
          '#adb2b5',e.x+side*(e.w*.5-.009),e.y,e.z+direction*.002);
        screw.rotation.x = Math.PI*.5;
        screw.material.metalness = .8;
      }
    }
    const sign = part(
      new T.PlaneGeometry(e.w, e.h),
      e.isPlate ? (e.front ? '#fffffe' : '#fffffd') : e.x < 0 ? '#fffefe' : '#feffff',
      e.x,
      e.y,
      e.z,
    );
    sign.rotation.y = e.front ? Math.PI : 0;
    const tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    sign.material.map = tex;
    sign.material.polygonOffset = true;
    sign.material.polygonOffsetFactor = -2;
    if (!e.isPlate) {
      sign.material.transparent = true;
      sign.material.alphaTest = 0.08;
      sign.material.metalness = 0.78;
      sign.material.roughness = 0.22;
      sign.castShadow = false;
    }
  }
}
