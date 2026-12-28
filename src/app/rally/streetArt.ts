import { elevation, reliefEnd } from './relief';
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
// Place the whole board on the verge, including its near corner.
// The market turn is onto Nyondo Road, so give notice before the junction.
export const directionSigns = [
  [-12.4, -54, 0.34, 'MARKET  →'],
  [-78, -192, 0.42, 'TAXI PARK'],
  [-179, -375, 0.65, 'KIWAFU ROAD'],
  [237, -38.5, 1.57, 'BOTANICAL GARDENS →'],
  [352, -59.5, -1.57, '← BERKELEY RD / KITOORO'],
] as const;

// Real Entebbe & Kitooro businesses (zero generic labels like "HARDWARE" or "SALOON")
const signs = [
  'UPLAND SUPERMARKET',
  'SAINT PHARMACEUTICALS',
  'ROYAL PHARMACEUTICALS',
  'PANDOS BAR & GRILL',
  'STANBIC BANK AGENT',
  'MTN SERVICE CENTRE',
  'AIRTEL MONEY AGENT',
  'CENTENARY BANK',
  'DFCU BANK ENTEBBE',
  'BANK OF AFRICA',
  'S&S SUPERMARKET',
  'AAR ENTEBBE CLINIC',
];
const colours = [
  0xb84326, 0x1b6b53, 0x1c6970, 0x9c2c2c, 0x0d3c8c, 0xd49412,
  0xc41a2b, 0x1a4173, 0x22385c, 0x1e6656, 0x872f3f, 0x245882,
];
const white = 0xf4ead6,
  charcoal = 0x222428,
  steel = 0x8a8981;

// Use a single canvas atlas for lettering. No per-shop network requests or textures.
export function lettering() {
  const words = [
    ...places.map((s) => s.name),
    ...signs,
    'KITOORO  •  ENTEBBE',
    'KIWAFU ROAD',
    'TAXI PARK',
    'MARKET  →',
    'BOTANICAL GARDENS →',
    '← BERKELEY RD / KITOORO',
    'KAMPALA',
    'ENTEBBE',
  ];
  const height = 4096;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = height;
  const g = c.getContext('2d')!;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '900 44px Arial, sans-serif';
  const shopInk = [
    '#a83c1f', '#17664e', '#1a6168', '#8f2727', '#0a3a8c', '#c78908',
    '#b81426', '#163d73', '#1f365c', '#185e4f', '#7d293a', '#1d527d',
  ];
  words.forEach((label, i) => {
    const shop = i >= places.length && i < places.length + signs.length;
    const isGarden = label === 'ENTEBBE BOTANICAL GARDENS' || label === 'BOTANICAL GARDENS →';
    g.fillStyle = shop
      ? shopInk[(i - places.length) % shopInk.length]
      : isGarden
        ? '#144c31'
        : i === 0
          ? '#814027'
          : '#17312c';
    g.font = shop && i % 2 ? 'italic 900 42px Georgia, serif' : '900 44px Arial, sans-serif';
    g.fillRect(0, i * 80, 512, 80);
    g.fillStyle = '#120c0844';
    g.fillText(label, 258, i * 80 + 43, 476);
    g.fillStyle = '#fff5d5';
    g.fillText(label, 256, i * 80 + 41, 476);
    g.fillStyle = '#f5b347';
    g.fillRect(8, i * 80 + 71, 496, 4);
  });
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return { map, words, height };
}

export function streetArt(
  fixtures: Fixture[],
  marketFront: (Site & { width: number; roof: number })[],
  add: Add,
  kit: T.Object3D,
  sign: (s: Site, y: number, w: number, h: number, label: string) => void,
) {
  const finish = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.62,
    metalness: 0.13,
  });
  const pieces = new Map<string, T.BufferGeometry>();
  kit.traverse((obj) => {
    if (obj instanceof T.Mesh) {
      const geometry = obj.geometry.clone();
      geometry.name = obj.name;
      pieces.set(obj.name, geometry);
    }
  });
  const tank = new T.CylinderGeometry(0.46, 0.49, 1, 18);
  const pipe = new T.CylinderGeometry(0.5, 0.5, 1, 7);
  const shell = new T.SphereGeometry(0.5, 8, 6);
  const roof = new T.ConeGeometry(0.5, 1, 8);
  function build(s: Site) {
    // Keep each shop level on a stepped foundation. Drains follow the verge.
    const offset = (z: number) =>
      'kind' in s && s.kind === 'drain' ? 0 : elevation(s.z) - elevation(z);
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
      add(p.x, y + offset(p.z), p.z, w, h, d, s.yaw, col, undefined, geo, tilt, roll);
    }
    function label(z: number, y: number, w: number, h: number, text: string) {
      sign(at(0, z), y + offset(at(0, z).z), w, h, text);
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
    return { part, label, goods };
  }

  const poles: Site[] = [];
  for (const s of fixtures) {
    const { part, label, goods } = build(s);
    const k = Math.abs(s.variant),
      paint = colours[k % colours.length];
    const central = s.z >= reliefEnd && s.z <= 8;
    function detail(name: string, x: number, y: number, z: number) {
      const geometry = pieces.get(name);
      if (!geometry) throw new Error('Missing facade ' + name);
      const p = local(s, x, z);
      add(
        p.x,
        y + elevation(s.z) - elevation(p.z),
        p.z,
        1,
        1,
        1,
        s.yaw,
        [0xffffff, 0xe7ded0, 0xcddadc, 0xe7ceb4][k % 4],
        finish,
        geometry,
      );
    }
    switch (s.kind) {
      case 'drain':
        for (const v of [-0.32, 0.32]) part(0, 0.06, v, 3.96, 0.22, 0.12, 0x8a7964);
        part(0, -0.025, 0, 3.96, 0.04, 0.55, 0x342b24);
        if (k % 4 === 0) detail('Inlet', 0, 0, 0);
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
        if (central) {
          detail('CompoundGate', 3.55, 0, 0);
          for (const x of [-3.55, 0]) {
            part(x, 1.49, .115, 2.94, .38, .036, 0x45382b);
            for (let n = -5; n <= 5; n++)
              part(x + n * .27, 1.49, .155, .094, .39, .12, plaster);
          }
          break;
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
      case 'shop': {
        const style = k % 5;
        const parapet = style === 0 || style === 3;
        const arcade = style === 1 || style === 4;
        const facade = [0xe3c9a0, 0xd6c9b6, 0x869d94, 0xc38460, 0xdec49b][k % 5];
        const rise = 0.24 + 0.09 * (k % 4),
          upper = style === 3 || k % 7 === 0;
        const eaves = upper ? 6.34 : 3.22;
        if (upper) {
          part(0, 4.76, 0, 7.18, 3, 4, facade);
          for (const side of [-1, 1]) {
            part(side * 3.51, 4.86, 3.05, 0.185, 3.17, 0.2, 0xbeb29b);
            part(side * 3.49, 6.31, 2.47, 0.25, 0.22, 1.46, 0xb7aa95);
          }
          part(0, 6.31, 2.82, 7.65, 0.19, 0.87, 0xcfc6af);
          part(0, 6.19, 3.2, 7.68, 0.065, 0.13, 0x665645);
          part(0, 3.29, 0.51, 7.63, 0.19, 5.46, 0xab9d87);
          for (const x of [-2.4, 0, 2.4]) {
            detail('Casement', x, 4.86, 2);
          }
          if (style === 3) {
            part(0, 3.78, 3.11, 7.38, 0.89, 0.17, facade);
            for (let n = -3; n <= 3; n++) part(n, 3.8, 3.21, 0.76, 0.52, 0.046, 0x91503a);
          } else
            for (let j = 0; j < 19; j++)
              part(-3.6 + j * 0.4, 3.86, 3.11, 0.042, 1.03, 0.045, charcoal);
          part(0, 4.39, 3.11, 7.45, 0.065, 0.07, charcoal);
        }
        if (parapet) {
          part(0, eaves, 0.03, 7.58, 0.23, 4.46, 0x9e9486);
          for (const side of [-1, 1]) {
            part(side * 3.51, eaves + 0.34, 0, 0.21, 0.77, 4.18, facade);
            part(side * 3.51, eaves + 0.76, 0, 0.3, 0.09, 4.24, 0xc3baab);
            part(0, eaves + 0.36, side * 2, 7.24, 0.73, 0.19, facade);
            part(0, eaves + 0.76, side * 2, 7.43, 0.1, 0.32, 0xe5dbc8);
          }
          if (style === 0) {
            part(0, eaves + 0.91, 2, 3.64, 0.32, 0.2, facade);
            part(0, eaves + 1.1, 2, 3.79, 0.085, 0.34, 0xefe0c8);
            for (let j = -5; j <= 5; j++)
              part(j * 0.54, eaves + 0.39, 2.105, 0.34, 0.18, 0.02, 0x473f33);
          } else {
            // Ribbed rooftop water tank on a concrete plinth.
            part(1.89, eaves + 0.22, -0.48, 1.91, 0.27, 1.89, 0x968674);
            part(1.89, eaves + 1.19, -0.48, 1.62, 1.71, 1.62, 0x282b28, tank);
            for (let j = 0; j < 6; j++)
              part(
                1.89,
                eaves + 0.5 + j * 0.286,
                -0.48,
                1.69 - 0.017 * j,
                0.079,
                1.69 - 0.017 * j,
                0x41423c,
                tank,
              );
            part(1.89, eaves + 2.09, -0.48, 0.78, 0.103, 0.78, 0x171a18, tank);
          }
        } else {
          const pitch = Math.atan2(rise, 2.4);
          for (const side of [-1, 1]) {
            part(
              0,
              eaves + rise * 0.5,
              side * 1.18,
              7.77,
              0.115,
              2.48,
              k % 3 === 0 ? 0xe59a74 : 0xd1d4c5,
              undefined,
              side * pitch,
            );
            part(0, eaves, side * 2.38, 7.79, 0.16, 0.098, 0x665843);
          }
          part(0, eaves + rise, 0, 7.8, 0.18, 0.23, 0x84634b);
          // Close the gable behind the sloping sheet metal.
          for (let j = -5; j <= 5; j++) {
            const h = 0.08 + rise * (1 - Math.abs(j) / 6);
            part(0, eaves + h * 0.5 - 0.07, j * 0.36, 7.24, h, 0.36, facade);
          }
        }
        for (const side of [-1, 1]) part(side * 3.49, 1.55, 2.07, 0.14, 3.11, 0.17, 0x9b8d7d);
        part(0, -0.16, 2.46, 7.6, 0.64, 1.44, 0xa79783);
        part(0, -0.17, 3.28, 7.78, 0.5, 0.36, 0x847160);
        part(0, 1.39, 0, 7.25, 3.56, 4, style === 2 || style === 4 ? 0xa86247 : facade);
        // Side elevations visible on approach: barred windows, pipework and render bands.
        for (const side of [-1, 1]) {
          const x = side * 3.64;
          part(x, 0.29, 0, 0.08, 0.68, 4.05, 0x796552);
          part(x, 3.04, 0, 0.15, 0.16, 4.08, 0xd3bf99);
          part(x + side * 0.066, 1.52, 1.74, 0.093, 3.13, 0.093, 0x605e54, pipe);
          for (const y of upper ? [1.74, 4.85] : [1.74]) {
            part(x, y, -0.24, 0.09, 1.34, 1.63, 0x403b32);
            part(x + side * 0.046, y, -0.24, 0.04, 1.21, 1.48, 0x263e48);
            part(x + side * 0.16, y + 0.74, -0.24, 0.52, 0.096, 1.98, 0xd8c8a4);
            part(x + side * 0.08, y - 0.7, -0.24, 0.21, 0.12, 1.86, 0x988772);
            for (let j = -3; j <= 3; j++)
              part(x + side * 0.096, y, -0.24 + j * 0.207, 0.033, 1.26, 0.033, 0x3b3935);
          }
          if (arcade || upper) part(side * 3.43, 1.29, 3.08, 0.19, 2.48, 0.18, 0xcac0a9);
        }
        if (arcade) {
          for (const x of [-3.32, 0, 3.32]) part(x, 1.28, 3.12, 0.072, 2.29, 0.072, 0x50443b, pipe);
          part(0, 2.31, 3.31, 7.27, 0.19, 0.11, paint);
          if (style === 4) {
            for (let j = 0; j < 16; j++) {
              const x = (j - 7.5) * 0.453;
              const tone = j % 2 ? 0xcfbd96 : paint;
              part(x, 2.52, 2.8, 0.455, 0.054, 1.47, tone, undefined, 0.19);
              part(x, 2.27, 3.52, 0.455, 0.245, 0.05, tone);
            }
          }
        }

        part(0, 1.28, 2.01, 7.28, 2.63, 0.09, paint);
        if (central) {
          const trade = ['Duka', 'Glazier', 'Glazier', 'Produce',
            'CashWindow', 'CashWindow', 'CashWindow', 'CashWindow',
            'CashWindow', 'CashWindow', 'Duka', 'Glazier'][k % signs.length];
          const side = k % 3 === 1 ? 1 : -1;
          detail(trade, side * 1.7, 0, 2.055);
          detail(k % 3 === 0 ? 'Shutter' : 'Glazier', -side * 1.7, 0, 2.055);
          if (trade !== 'Glazier') {
            if (!arcade && k % 3 !== 0) detail('Sunshade', side * 1.7, 0, 2.055);
            else part(side * 1.7, 2.45, 2.64, 3.3, .092, 1.27, paint, undefined, .13);
          }
        } else {
          detail(k % 3 === 0 ? 'Kiosk' : 'Glazier', -1.7, 0, 2.055);
          detail(k % 4 === 1 ? 'Glazier' : k % 4 === 3 ? 'Kiosk' : 'Shutter', 1.7, 0, 2.055);
        }
        part(0, 2.86, 2.06, parapet ? 5.85 : 7.15, 0.78, 0.17, white);
        label(2.16, 2.86, parapet ? 5.73 : 6.98, 0.73, signs[k % signs.length]);
        break;
      }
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
      const height = (t: number) =>
        8.83 + elevation(a.z) * (1 - t) + elevation(b.z) * t - 2.7 * t * (1 - t);
      for (let j = 0; j < 5; j++) {
        const t = (j + 0.5) / 5,
          y = height(j / 5),
          v = height((j + 1) / 5);
        add(
          p.x + t * dx,
          (y + v) / 2 - elevation(p.z + t * dz),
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

  for (const [x, z, yaw, word] of directionSigns) {
    const stop = build({ x, z, yaw });
    stop.part(0, 1.37, 0, 0.09, 2.9, 0.09, steel, pipe);
    stop.part(0, 2.56, 0, 2.8, 0.66, 0.08, white);
    stop.label(0.048, 2.56, 2.73, 0.59, word);
  }
  // Step the counters with the street but keep the roofline level. The
  // land rises behind the market, so the apron extends down to the verge.
  for (const edge of marketFront) {
    const count = Math.max(1, Math.round(edge.width / 3.6));
    const span = edge.width / count;
    const front = build(edge);
    const entrance = edge.x > 34 && edge.x < 49;
    const base = elevation(edge.z);
    const top = edge.roof - .55;
    for (let j = 0; j < count; j++) {
      const x = (j + .5) * span - edge.width / 2;
      const p = local(edge, x, .015);
      const height = top - elevation(p.z);
      const portal = entrance && j === Math.floor(count / 2);
      const fill = portal ? 'MarketEntry' : ['Produce', 'Shutter', 'Workshop', 'Duka', 'CashWindow'][j % 5];
      add(p.x, 0, p.z, span / 3.6, height / 7.31, 1, edge.yaw, 0xffffff,
        finish, pieces.get('MarketGallery')!);
      const soffit = height * 3.51 / 7.31;
      add(p.x, 0, p.z, span / 3.55, portal ? soffit / 3.5 : 1.16, 1,
        edge.yaw, 0xffffff, finish, pieces.get(fill)!);
      if (!portal) {
        const vent = elevation(p.z) - base + (soffit + 3.02) / 2;
        front.part(x, vent, .09, span * .78, soffit - 3.02, .12, charcoal);
        for (let n = -4; n <= 4; n++)
          front.part(x + span * n * .085, vent, .19, .09, soffit - 3, .17, 0xd9ba94);
      }
      front.part(x, elevation(p.z) - base - .12, .95, span, .55, 2.24, 0x948678);
    }
    if (entrance) {
      const h = top - base - 1.55;
      front.part(0, h, 1.76, edge.width * .92, 1.52, .2, white);
      front.label(1.88, h, edge.width * .9, 1.38, places[0].name);
    }
  }
  // Addresses are from the local extract + real Berkeley Road landmarks. Set boards on visible road sides.
  const boards: [number, number, number, number, number][] = [
    [-70, -176, -2.06, 6.3, 12],
    [21, -118, 0.78, 7, 10],
    [-43, 54, 1.25, 3.9, 5],
    [127, 18, -2.82, 4.1, 8],
    [137, 15, -2.82, 4.1, 7],
    [216, -20, -2.55, 4.1, 6],
    [222, -25, -2.55, 4.1, 7],
    // Berkeley Road real landmarks facing the road (z ≈ -45.3)
    [260, -34.5, Math.PI, 5.2, 11], // VICTORIA MALL • CARREFOUR
    [286, -34.5, Math.PI, 4.6, 8.5], // CAFE JAVAS ENTEBBE
    [299, -34.5, Math.PI, 4.2, 7.5], // GOODLIFE PHARMACY
    [262, -57.5, 0, 4.6, 8.5], // DIAMOND TRUST BANK
    [289, -57.5, 0, 3.8, 8.5], // ENTEBBE CRAFT VILLAGE
    [319, -57.5, 0, 5.4, 11], // BEST WESTERN GARDEN HOTEL
  ];
  boards.forEach(([x, z, yaw, h, w], i) => {
    const b = build({ x, z, yaw });
    for (const u of [-w * 0.4, w * 0.4]) b.part(u, h / 2, 0, 0.1, h, 0.1, charcoal);
    b.part(0, h, 0, w, 1.23, 0.18, white);
    b.label(0.101, h, w - 0.18, 1.1, places[i + 1].name);
  });

  // Iconic drive-through Entebbe Botanical Gardens Main Entrance Archway & Gatehouse at (341, -45.54)
  // Wide 10.6 m clear opening between twin laterite-stone pillars so vehicles drive seamlessly in & out!
  const gate = build({ x: 341, z: -45.54, yaw: -Math.PI / 2 });
  for (const side of [-1, 1]) {
    gate.part(side * 5.65, 2.35, 0, 0.95, 4.7, 0.95, 0x8f563c);
    gate.part(side * 5.65, 4.82, 0, 1.18, 0.24, 1.18, 0xd8c8a4);
  }
  // Overhead timber & botanical-green fascia beam (4.4 m headroom)
  gate.part(0, 4.72, 0, 12.6, 0.44, 1.25, 0x164a30);
  gate.part(0, 5.18, 0, 13.0, 0.32, 1.65, 0x5c3a24);
  // Double-sided ENTEBBE BOTANICAL GARDENS overhead board (visible from Berkeley Rd AND inside Gardens)
  gate.part(0, 4.72, 0.66, 9.8, 1.12, 0.12, white);
  gate.label(0.74, 4.72, 9.5, 0.98, 'ENTEBBE BOTANICAL GARDENS');
  const gateInner = build({ x: 341, z: -45.54, yaw: Math.PI / 2 });
  gateInner.part(0, 4.72, 0.66, 9.8, 1.12, 0.12, white);
  gateInner.label(0.74, 4.72, 9.5, 0.98, 'ENTEBBE BOTANICAL GARDENS');
  // Roadside ticket kiosk beside north gate pillar (outside carriageway)
  gate.part(7.7, 1.55, 0.4, 2.8, 3.1, 2.6, 0xd8c8a4);
  gate.part(7.7, 3.25, 0.4, 3.3, 0.34, 3.1, 0x164a30);
}
