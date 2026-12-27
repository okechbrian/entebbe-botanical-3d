import * as T from 'three';
import { local, places, type Fixture, type Site } from './streetscape';

type Add = (
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  yaw: number,
  color: number,
  material?: T.Material,
  geometry?: T.BufferGeometry,
  tilt?: number,
  roll?: number,
) => void;
const signs = [
  'MOBILE MONEY',
  'ROLEX  •  CHAPATI',
  'FRESH PRODUCE',
  'HARDWARE',
  'SALOON',
  'DRUG SHOP',
  'RETAIL SHOP',
  'TAILORING',
];
const colours = [0xc93826, 0x216764, 0x426e41, 0x274575, 0x99435e, 0x22775c, 0x3e5896, 0x9c592c];
const white = 0xf4ead6,
  charcoal = 0x222428,
  glass = 0x263e48,
  steel = 0x8a8981;

// Use a single canvas atlas for lettering. No per-shop network requests or textures.
export function lettering() {
  const words = [
    ...places.map((s) => s.name),
    ...signs,
    'KITOORO  •  ENTEBBE',
    'KIWAFU ROAD',
    'BODA BODA',
    'TAXI PARK',
    'MARKET  →',
    'KAMPALA',
    'ENTEBBE',
  ];
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 2048;
  const g = c.getContext('2d')!;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '900 48px Arial, sans-serif';
  words.forEach((label, i) => {
    g.fillStyle = '#17312c';
    g.fillRect(0, i * 80, 512, 80);
    g.fillStyle = '#fff5d5';
    g.fillText(label, 256, i * 80 + 41, 470);
    g.fillStyle = '#f5b347';
    g.fillRect(8, i * 80 + 71, 496, 4);
  });
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return { map, words };
}

export function streetArt(
  fixtures: Fixture[],
  add: Add,
  sign: (s: Site, y: number, w: number, h: number, label: string) => void,
) {
  const tyre = new T.CylinderGeometry(0.5, 0.5, 1, 14).rotateZ(Math.PI / 2);
  const pipe = new T.CylinderGeometry(0.5, 0.5, 1, 7);
  const shell = new T.SphereGeometry(0.5, 8, 6);
  const roof = new T.ConeGeometry(0.5, 1, 8);
  function build(s: Site) {
    const at = (x: number, z: number) => ({ ...local(s, x, z), yaw: s.yaw });
    function part(
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      col: number,
      geo?: T.BufferGeometry,
      tilt = 0,
      roll = 0,
    ) {
      const p = at(x, z);
      add(p.x, y, p.z, w, h, d, s.yaw, col, undefined, geo, tilt, roll);
    }
    function label(z: number, y: number, w: number, h: number, text: string) {
      sign(at(0, z), y, w, h, text);
    }
    function wheel(x: number, z: number, bike: boolean) {
      const r = bike ? 0.315 : 0.34,
        width = bike ? 0.115 : 0.22;
      part(x, r, z, width, r * 2, r * 2, 0x18191a, tyre);
      part(x, r, z, width + 0.018, r * 1.42, r * 1.42, steel, tyre);
      part(x, r, z, width + 0.025, r * 1.14, r * 1.14, 0x353738, tyre);
      part(x, r, z, width + 0.04, r * 0.58, r * 0.58, 0xb5b4ac, tyre);
    }
    function goods(x: number, z: number) {
      part(x, 0.49, z, 2.65, 0.87, 0.82, 0x765136);
      for (let i = 0; i < 3; i++) {
        part(x, 0.24 + i * 0.29, z + 0.42, 2.72, 0.18, 0.05, 0xb5854e);
        for (let j = 0; j < 5; j++)
          part(
            x - 1 + j * 0.49,
            1.04,
            z + 0.23 - i * 0.24,
            0.45,
            0.32,
            0.31,
            [0xe7a32a, 0x779338, 0xb7341b][i],
            shell,
          );
      }
    }
    return { part, label, wheel, goods };
  }

  const poles: Site[] = [];
  for (const s of fixtures) {
    const { part, label, wheel, goods } = build(s);
    const k = Math.abs(s.variant),
      paint = colours[k % colours.length];
    switch (s.kind) {
      case 'drain':
        for (const v of [-0.32, 0.32]) part(0, 0.06, v, 3.96, 0.22, 0.12, 0x8a7964);
        part(0, -0.025, 0, 3.96, 0.04, 0.55, 0x342b24);
        if (k % 4 === 2)
          for (const u of [-0.55, 0, 0.55]) part(u, 0.16, 0, 0.53, 0.08, 0.95, 0xab9e88);
        break;
      case 'wall': {
        const plaster = [0xb56a46, 0xd0b999, 0x987861, 0x9b5340][k % 4];
        part(-1.8, 0.9, 0, 7.2, 1.9, 0.21, plaster);
        part(-1.8, 1.9, 0, 7.2, 0.15, 0.3, 0x74604e);
        part(-1.8, 0.16, 0.11, 7.2, 0.39, 0.04, 0x735c47);
        for (const x of [-5.3, -1.8, 1.8, 5.3]) {
          part(x, 1, 0, 0.31, 2.16, 0.32, plaster);
          part(x, 2.1, 0, 0.44, 0.15, 0.44, 0x62574b);
        }
        part(3.55, 1, 0, 3.3, 2, 0.13, paint);
        for (let j = 0; j < 11; j++) part(2.04 + j * 0.3, 1, 0.09, 0.035, 2, 0.05, charcoal);
        part(3.55, 1.35, 0.09, 3.3, 0.07, 0.06, charcoal);
        break;
      }
      case 'pole':
        poles.push(s);
        part(0, 4.45, 0, 0.26, 9.1, 0.26, 0x654738, pipe);
        part(0, 8.48, 0, 0.17, 0.14, 2.1, 0x45362c);
        for (const z of [-0.9, 0, 0.9]) part(0, 8.7, z, 0.15, 0.35, 0.15, 0xb4aca1, pipe);
        if (k % 3 === 0) part(0, 6, 0.38, 0.6, 1.1, 0.6, 0x858882, pipe);
        break;
      case 'taxi':
        // Long-wheelbase commuter van, dark divided glazing and blue chequer bands.
        part(0, 0.79, 0, 1.91, 0.95, 4.89, 0xf2eee3);
        part(0, 1.55, -0.12, 1.88, 0.86, 4.59, glass);
        part(0, 2, -0.13, 1.94, 0.17, 4.68, white);
        part(0, 1.53, 2.23, 1.84, 0.87, 0.08, glass, undefined, -0.29);
        part(0, 1.12, 2.32, 1.9, 0.16, 0.29, white);
        for (const side of [-1, 1]) {
          wheel(0.88 * side, 1.53, false);
          wheel(0.88 * side, -1.54, false);
          for (const z of [-2.34, -1.38, -0.38, 0.65, 1.25, 2.09])
            part(0.94 * side, 1.55, z, 0.07, 0.83, 0.081, white);
          part(0.966 * side, 0.89, 0, 0.022, 0.16, 4.85, 0x1d5997);
          for (let j = 0; j < 14; j++)
            part(0.982 * side, 0.93, -2.29 + j * 0.35, 0.022, 0.08, 0.16, white);
          part(0.98 * side, 1.6, 1.96, 0.19, 0.26, 0.13, charcoal);
          part(0.67 * side, 0.9, 2.46, 0.47, 0.22, 0.08, 0xffedba);
          part(0.81 * side, 0.78, -2.46, 0.17, 0.57, 0.06, 0xb72318);
          part(0, 0.38, side * 2.45, 1.95, 0.18, 0.09, charcoal);
          part(0, 0.56, side * 2.49, 0.54, 0.16, 0.04, side === 1 ? white : 0xf4be27);
        }
        part(0, 0.91, 2.46, 0.82, 0.23, 0.05, charcoal);
        label(2.315, 1.46, 1.19, 0.21, k % 2 ? 'KAMPALA' : 'ENTEBBE');
        break;
      case 'boda':
        wheel(0, -0.62, true);
        wheel(0, 0.62, true);
        part(0, 0.46, 0, 0.35, 0.38, 0.47, steel);
        part(0, 0.64, 0.16, 0.38, 0.33, 0.58, paint, shell);
        part(0, 0.82, -0.32, 0.34, 0.16, 0.92, charcoal);
        part(0, 0.74, -0.74, 0.39, 0.13, 0.36, steel);
        part(0.2, 0.32, -0.37, 0.14, 0.14, 0.86, steel);
        for (const x of [-0.096, 0.096]) {
          part(x, 0.66, 0.49, 0.05, 0.85, 0.05, steel, pipe, -0.31);
          part(x, 0.49, -0.44, 0.046, 0.54, 0.05, paint, pipe, 0.62);
          part(x * 3, 1.17, 0.38, 0.02, 0.29, 0.02, steel);
          part(x * 3, 1.31, 0.38, 0.12, 0.09, 0.07, charcoal, shell);
        }
        part(0, 1.07, 0.37, 0.78, 0.065, 0.07, charcoal);
        part(0, 0.94, 0.56, 0.24, 0.23, 0.18, 0xffe5a8, shell);
        part(0, 0.92, -0.7, 0.34, 0.34, 0.37, k % 2 ? paint : 0xfab333, shell);
        part(0, 0.6, -0.85, 0.21, 0.1, 0.06, 0xca2821);
        break;
      case 'shop':
        part(0, 1.56, 0, 7.25, 3.21, 4, 0xe2b972);
        part(0, 3.25, 0, 7.61, 0.19, 4.48, 0x8b5742);
        part(0, 1.28, 2.01, 7.28, 2.63, 0.09, paint);
        for (const x of [-1.7, 1.7]) {
          part(x, 1.14, 2.09, 2.85, 2.3, 0.1, 0x292723);
          for (let j = 0; j < 4; j++) part(x, 0.32 + j * 0.43, 2.15, 2.66, 0.07, 0.08, 0x956544);
          for (let j = 0; j < 6; j++)
            part(x - 1.07 + 0.43 * j, 0.54, 2.21, 0.27, 0.4, 0.13, colours[(k + j) % 8]);
        }
        part(0, 2.86, 2.06, 7.15, 0.78, 0.17, white);
        label(2.16, 2.86, 6.98, 0.73, signs[k % 8]);
        for (let i = 0; i < 12; i++)
          part(-3.3 + 0.6 * i, 2.39, 2.65, 0.6, 0.09, 1.3, i % 2 ? paint : white, undefined, 0.18);
        for (const x of [-3.38, 0, 3.38]) part(x, 1.12, 3.16, 0.08, 2.4, 0.08, steel);
        break;
      case 'stall':
        for (const x of [-1.7, 1.7]) {
          part(x, 1.26, 0, 0.085, 2.57, 0.085, 0x725034, pipe);
          part(x, 2.45, 0, 3.6, 0.84, 3.6, x < 0 ? paint : 0xe7b138, roof);
          goods(x, 0.36);
        }
        break;
    }
  }

  // Two gently sagging conductors per span, following the bends of Kiwafu Road.
  for (let i = 1; i < poles.length; i++) {
    const a = poles[i - 1],
      b = poles[i];
    if (Math.hypot(a.x - b.x, a.z - b.z) > 72) continue;
    for (const offset of [-0.9, 0.9]) {
      const p = local(a, 0, offset),
        q = local(b, 0, offset);
      const dx = q.x - p.x,
        dz = q.z - p.z;
      const height = (t: number) => 8.83 - 2.7 * t * (1 - t);
      for (let j = 0; j < 5; j++) {
        const t = (j + 0.5) / 5,
          y = height(j / 5),
          v = height((j + 1) / 5);
        add(
          p.x + t * dx,
          (y + v) / 2,
          p.z + t * dz,
          0.031,
          0.031,
          Math.hypot(dx / 5, dz / 5, v - y) + 0.02,
          Math.atan2(dx, dz),
          0x252829,
          undefined,
          undefined,
          Math.atan2(y - v, Math.hypot(dx / 5, dz / 5)),
        );
      }
    }
  }

  // Arcade on the southern market frontage and a covered row of produce stalls.
  for (const [x, z, yaw, word] of [
    [-25, -76, 0.51, 'MARKET  →'],
    [-80, -191, 0.42, 'TAXI PARK'],
    [-179, -375, 0.65, 'KIWAFU ROAD'],
    [-9, -39, 0.48, 'BODA BODA'],
  ] as const) {
    const stop = build({ x, z, yaw });
    stop.part(0, 1.37, 0, 0.09, 2.9, 0.09, steel, pipe);
    stop.part(0, 2.56, 0, 2.8, 0.66, 0.08, white);
    stop.label(0.048, 2.56, 2.73, 0.59, word);
  }
  const market = build({ x: 49, z: -244, yaw: 0.085 });
  market.part(0, 4.25, 0, 30, 0.28, 5, 0x9e462a);
  market.part(0, 6.9, -0.55, 30, 0.24, 4, 0xb24b31);
  for (let i = -14; i <= 14; i += 4) {
    market.part(i, 3.45, 1.48, 0.36, 7, 0.36, 0xf3d29c);
    market.part(i, 5.2, 1.44, 4, 0.12, 0.12, charcoal);
    market.goods(i, 2.3);
  }
  market.part(0, 5.86, 1.71, 19, 1.59, 0.32, white);
  market.label(1.91, 5.86, 18.65, 1.4, places[0].name);
  // Addresses are from the local extract. Set the boards on their visible road sides.
  const boards: [number, number, number, number, number][] = [
    [-70, -176, -2.06, 6.3, 12],
    [21, -118, 0.78, 7, 10],
    [-43, 54, 1.25, 3.9, 5],
    [127, 18, -2.82, 4.1, 8],
    [137, 15, -2.82, 4.1, 7],
    [216, -20, -2.55, 4.1, 6],
    [222, -25, -2.55, 4.1, 7],
  ];
  boards.forEach(([x, z, yaw, h, w], i) => {
    const b = build({ x, z, yaw });
    for (const u of [-w * 0.4, w * 0.4]) b.part(u, h / 2, 0, 0.1, h, 0.1, charcoal);
    b.part(0, h, 0, w, 1.23, 0.18, white);
    b.label(0.101, h, w - 0.18, 1.1, places[i + 1].name);
  });
}
