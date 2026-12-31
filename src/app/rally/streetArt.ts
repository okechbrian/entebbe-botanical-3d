import { elevation, reliefEnd, terrainHeight } from './relief';
import * as T from 'three';
import { GARDEN_GATE, osmPois, spine } from './city';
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
] as const;

const colours = [
  0xb84326, 0x1b6b53, 0x1c6970, 0x9c2c2c, 0x0d3c8c, 0xd49412,
  0xc41a2b, 0x1a4173, 0x22385c, 0x1e6656, 0x872f3f, 0x245882,
];
const white = 0xf4ead6,
  charcoal = 0x222428,
  steel = 0x8a8981;

function brandHeaderColor(label: string, kind?: string): string {
  const l = label.toLowerCase();
  if (l.includes('botanical') || l.includes('uwec')) return '#14532d';
  if (l.includes('victoria mall')) return '#b91c1c';
  if (l.includes('best western')) return '#242c37';
  if (l.includes('carrefour') || l.includes('imperial mall')) return '#163566';
  if (l.includes('nakiwogo') || l.includes('kalangala')) return '#0c4a6e';
  if (l.includes('javas') || l.includes('java house') || l.includes('bbrood') || l.includes('coffee')) return '#5c2c18';
  if (l.includes('kfc') || l.includes('bata') || l.includes('gapco') || l.includes('airtel')) return '#b91c1c';
  if (l.includes('mtn')) return '#eab308';
  if (l.includes('stanbic') || l.includes('dfcu') || l.includes('diamond') || l.includes('bank') || l.includes('barclays')) return '#0d3b7d';
  if (l.includes('pharmacy') || l.includes('goodlife') || l.includes('aar') || kind === 'pharmacy' || kind === 'clinic') return '#136b54';
  if (l.includes('hotel') || l.includes('inn') || l.includes('motel') || kind === 'hotel') return '#2c3d59';
  if (l.includes('kitooro market')) return '#814027';
  return '#17312c';
}

// Use a single high-resolution canvas atlas for all real surveyed Entebbe business & landmark signs.
export function lettering() {
  const unique = new Map<string, string | undefined>();
  for (const p of places) unique.set(p.name, undefined);
  for (const p of osmPois) if (!unique.has(p.name)) unique.set(p.name, p.kind);
  for (const extra of [
    'KITOORO  •  ENTEBBE',
    'KIWAFU ROAD',
    'TAXI PARK',
    'MARKET  →',
    'KAMPALA',
    'ENTEBBE',
    'WELCOME TO ENTEBBE BOTANICAL GARDENS',
    'UWEC · NARO PGRC',
    'VICTORIA MALL',
    'BEST WESTERN PREMIER GARDEN HOTEL',
    'MTN MOBILE MONEY',
    'AIRTEL MONEY',
    'NAKIWOGO FERRY TERMINAL',
    'MV KALANGALA PIER',
  ]) {
    if (!unique.has(extra)) unique.set(extra, undefined);
  }
  const words = [...unique.keys()];
  const rowH = 72;
  const height = Math.max(2048, Math.pow(2, Math.ceil(Math.log2(words.length * rowH + 64))));
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = height;
  const g = c.getContext('2d')!;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  words.forEach((label, i) => {
    const kind = unique.get(label);
    const bg = brandHeaderColor(label, kind);
    const isLightBg = bg === '#eab308';
    g.fillStyle = bg;
    g.font = '900 40px Arial, sans-serif';
    g.fillRect(0, i * rowH, 512, rowH);
    g.fillStyle = isLightBg ? '#00000022' : '#120c0844';
    g.fillText(label, 258, i * rowH + rowH * 0.52, 478);
    g.fillStyle = isLightBg ? '#111827' : '#fff5d5';
    g.fillText(label, 256, i * rowH + rowH * 0.49, 478);
    g.fillStyle = isLightBg ? '#111827' : '#f5b347';
    g.fillRect(8, i * rowH + rowH - 8, 496, 4);
  });
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return { map, words, height, rowH };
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
    const baseElev = terrainHeight(s.x, s.z);
    const offset = (px: number, pz: number) =>
      'kind' in s && s.kind === 'drain' ? 0 : baseElev - terrainHeight(px, pz);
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
      add(p.x, y + offset(p.x, p.z), p.z, w, h, d, s.yaw, col, undefined, geo, tilt, roll);
    }
    function label(z: number, y: number, w: number, h: number, text: string, x = 0) {
      const p = at(x, z);
      sign(p, y + offset(p.x, p.z), w, h, text);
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
    const { part, goods } = build(s);
    const k = Math.abs(s.variant),
      paint = colours[k % colours.length];
    const central = s.z >= reliefEnd && s.z <= 8;
    function detail(name: string, x: number, y: number, z: number) {
      const geometry = pieces.get(name);
      if (!geometry) throw new Error('Missing facade ' + name);
      const p = local(s, x, z);
      add(
        p.x,
        y + terrainHeight(s.x, s.z) - terrainHeight(p.x, p.z),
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
        if (k % 2 === 0 && central) {
          // Tall galvanized steel solar street light (watched across Kitooro & Old Entebbe!)
          part(0, 4.35, 0, 0.2, 8.8, 0.2, 0xc3cbd4, pipe);
          part(0, 8.45, 0.65, 0.12, 0.12, 1.45, 0x9ca3af);
          part(0, 8.38, 1.25, 0.34, 0.12, 0.62, 0xfef3c7);
          part(0, 8.85, 0.05, 1.08, 0.06, 0.68, 0x1e3a5f, undefined, 0.24);
        } else {
          part(0, 4.45, 0, 0.26, 9.1, 0.26, 0x654738, pipe);
          part(0, 8.48, 0, 0.17, 0.14, 2.1, 0x45362c);
          for (const z of [-0.9, 0, 0.9]) part(0, 8.7, z, 0.15, 0.35, 0.15, 0xb4aca1, pipe);
          if (k % 3 === 0) part(0, 6, 0.38, 0.6, 1.1, 0.6, 0x858882, pipe);
        }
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
            'CashWindow', 'CashWindow', 'Duka', 'Glazier'][k % 8];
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
        // Clean painted architectural fascia band (no invented or repeated generic business names!)
        part(0, 2.86, 2.06, parapet ? 5.85 : 7.15, 0.56, 0.16, paint);
        part(0, 3.16, 2.08, parapet ? 5.95 : 7.25, 0.08, 0.2, white);
        break;
      }
      case 'stall': {
        const stallKind = k % 3;
        if (stallKind === 2) {
          // 20-ft converted corrugated shipping container shop (bright red or yellow — watched in Kitooro!)
          const boxCol = k % 6 === 2 ? 0xc8232c : 0xeab308;
          part(0, 1.28, -0.35, 5.9, 2.56, 2.38, boxCol);
          part(0, 2.6, -0.35, 6.02, 0.1, 2.48, 0x3b3f45);
          // Corrugated vertical corner posts + open cargo shop shutter
          for (const cx of [-2.88, 2.88]) part(cx, 1.28, 0.85, 0.14, 2.56, 0.12, charcoal);
          part(0, 1.12, 0.84, 3.8, 1.92, 0.08, 0x26292e);
          part(0, 2.28, 0.88, 4.8, 0.42, 0.12, white);
          goods(0, 1.32);
        } else {
          // Vibrant Ugandan MTN yellow / Airtel red telecom booths & parasols + blue-tarp display
          const umbrellaCol = stallKind === 0 ? 0xfacc15 : 0xdc2626;
          for (const x of [-1.7, 1.7]) {
            part(x, 1.26, 0, 0.085, 2.57, 0.085, 0x725034, pipe);
            part(x, 2.45, 0, 3.6, 0.84, 3.6, x < 0 ? umbrellaCol : paint, roof);
            goods(x, 0.36);
          }
          // Bright blue roadside vendor tarp display sheet
          part(0, 0.04, 1.35, 2.4, 0.04, 1.15, 0x1d4ed8);
        }
        break;
      }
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
  // Core Kitooro OSM landmark boards on their visible road sides.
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

  // Unique real surveyed OSM businesses across Entebbe Town, Victoria Mall, and Berkeley Road!
  const placedNames = new Set(places.map((p) => p.name));
  for (const poi of osmPois) {
    if (placedNames.has(poi.name)) continue;
    const isMajor =
      poi.name.includes('MALL') ||
      poi.name.includes('HOTEL') ||
      poi.name.includes('CARREFOUR') ||
      poi.name.includes('JAVAS') ||
      poi.name.includes('BANK') ||
      poi.kind === 'fuel';
    const w = Math.min(10.5, Math.max(4.8, poi.name.length * 0.36));
    const h = isMajor ? 4.8 : 3.9;
    const b = build({ x: poi.x, z: poi.z, yaw: poi.yaw });
    for (const u of [-w * 0.38, w * 0.38]) b.part(u, h / 2, 0, 0.11, h, 0.11, charcoal);
    b.part(0, h, 0, w, 1.18, 0.18, white);
    b.label(0.101, h, w - 0.18, 1.04, poi.name);
    // Real fuel station overhead forecourt canopy (e.g. Gapco)
    if (poi.kind === 'fuel') {
      for (const sx of [-3.4, 3.4]) b.part(sx, 2.35, -3.5, 0.36, 4.7, 0.36, white);
      b.part(0, 4.85, -3.5, 9.6, 0.72, 5.2, 0xb82226);
      b.part(0, 4.46, -3.5, 9.4, 0.12, 5.0, white);
      for (const sx of [-1.4, 1.4]) b.part(sx, 0.75, -3.5, 0.65, 1.5, 0.55, 0xe8e2d5);
    }
  }

  // 1. Real Entebbe Botanical Gardens Main Gate Complex (watched in wMxhxs89tm8 & eQvJ8obqz-0)
  //    at surveyed OSM Berkeley Road entrance node (1514.35, -880.68): cream spear-finial steel picket
  //    gates swung wide open, plastered pillars + clipped hedges, white conical check-in canopy tent with
  //    royal-blue chairs, octagonal shingled ticket kiosk, dark-green UWA welcome board & solar streetlamp!
  const gateYaw = -1.16;
  const gate = build({ x: GARDEN_GATE.x, z: GARDEN_GATE.z, yaw: gateYaw });
  for (const side of [-1, 1]) {
    // Cream plastered gate pillars with stone caps (11.6 m clear opening)
    gate.part(side * 5.8, 1.6, 0, 0.88, 3.2, 0.88, 0xebe5d5);
    gate.part(side * 5.8, 3.28, 0, 1.06, 0.18, 1.06, 0xc9c0ad);
    // Swung-back open cream vertical spear-finial steel picket gate leaf
    for (let j = 0; j < 7; j++) {
      gate.part(side * 5.25, 1.2, 0.65 + j * 0.42, 0.045, 2.35, 0.045, 0xf2efe4, pipe);
    }
    gate.part(side * 5.25, 2.15, 1.9, 0.06, 0.08, 2.75, 0xf2efe4);
    gate.part(side * 5.25, 0.55, 1.9, 0.06, 0.08, 2.75, 0xf2efe4);
    // Clipped bright-green perimeter hedges + white fence posts flanking both gate sides
    gate.part(side * 10.2, 0.85, -0.25, 7.6, 1.7, 1.2, 0x2f7d32);
    for (let p = 0; p < 4; p++) {
      gate.part(side * (7.2 + p * 2.1), 1.1, -0.9, 0.08, 2.2, 0.08, 0xe8e2d5, pipe);
    }
  }
  // White conical check-in canopy tent + royal-blue plastic chairs (clear of carriageway on left apron)
  for (const tx of [-10.2, -7.2]) {
    for (const tz of [2.9, 5.9]) {
      gate.part(tx, 1.25, tz, 0.07, 2.5, 0.07, 0xd4d8dc, pipe);
    }
  }
  gate.part(-8.7, 3.05, 4.4, 4.5, 1.45, 4.5, 0xf8fafc, roof);
  gate.part(-8.7, 0.42, 4.2, 0.55, 0.84, 0.55, 0x1d4ed8);
  gate.part(-7.8, 0.42, 4.5, 0.55, 0.84, 0.55, 0x1d4ed8);
  gate.part(-9.4, 0.58, 3.8, 1.1, 0.82, 0.65, 0x9c7e54);
  // Octagonal shingled ticket kiosk on north entrance apron (clear of carriageway)
  gate.part(8.4, 1.4, 3.6, 3.1, 2.8, 3.1, 0xebe2cf, tank);
  gate.part(8.4, 3.35, 3.6, 3.9, 1.35, 3.9, 0x7a5230, roof);
  // Official dark-green UWA Welcome Board & white PGRC NARO board flanking Berkeley Rd approach
  for (const sx of [-9.4, -6.8]) gate.part(sx, 1.35, -1.65, 0.1, 2.7, 0.1, charcoal, pipe);
  gate.part(-8.1, 2.2, -1.65, 3.6, 1.15, 0.14, 0x14532d);
  gate.label(-1.55, 2.2, 3.5, 1.02, 'WELCOME TO ENTEBBE BOTANICAL GARDENS', -8.1);
  // High double-sided overhead welcome arch banner clear above tall trucks (5.4 m clearance)
  gate.part(0, 5.45, 0, 12.2, 0.95, 0.2, 0x14532d);
  gate.label(0.12, 5.45, 11.4, 0.84, 'ENTEBBE BOTANICAL GARDENS');
  const gateInner = build({ x: GARDEN_GATE.x, z: GARDEN_GATE.z, yaw: gateYaw + Math.PI });
  gateInner.label(0.12, 5.45, 11.4, 0.84, 'ENTEBBE BOTANICAL GARDENS');
  for (const side of [-1, 1]) gate.part(side * 5.8, 4.35, 0, 0.24, 2.4, 0.24, 0xc9c0ad);
  // Tall silver galvanized dual-head solar lamp at the gate forecourt
  gate.part(7.0, 3.7, -1.5, 0.14, 7.4, 0.14, 0xcbd5e1, pipe);
  gate.part(7.0, 7.45, -1.5, 1.15, 0.08, 0.72, 0x1e3a5f, undefined, 0.25);

  // 2. Real Watched-Video VICTORIA MALL & Attached BEST WESTERN PREMIER GARDEN HOTEL (ULPBsO2I7l4)
  //    Curved 3-storey cream/beige/tan stucco mall, bold RED fascia, horizontal ribbon windows,
  //    tan interlocking-brick forecourt plaza & Best Western stone porte-cochere east of Berkeley Rd.
  const mall = build({ x: 1604, z: -1138, yaw: -1.34 });
  // Tan interlocking-brick forecourt plaza apron
  mall.part(0, 0.02, 13.5, 58, 0.08, 16, 0xc8aa80);
  // Three gently stepped curved mall wings (cream/beige/tan 3-storey stucco + horizontal glazing ribbons)
  for (const [wx, wz, ww] of [
    [-19, 1.6, 18.5],
    [0, 0, 21.5],
    [19, 1.6, 18.5],
  ]) {
    mall.part(wx, 5.5, wz, ww, 11.0, 14.5, 0xe9dec8);
    mall.part(wx, 11.35, wz + 0.2, ww + 0.8, 0.75, 15.0, 0xd1bd9c);
    // Horizontal tinted ribbon glazing across all 3 storeys
    for (const fy of [2.4, 5.6, 8.7]) {
      mall.part(wx, fy, wz + 7.32, ww - 1.4, 1.65, 0.12, 0x263e48);
    }
  }
  // Bold iconic RED VICTORIA MALL fascia band + glass central entrance atrium
  mall.part(0, 10.65, 7.65, 22.8, 1.65, 0.42, 0xb91c1c);
  mall.label(7.92, 10.65, 19.5, 1.38, 'VICTORIA MALL');
  mall.part(0, 3.1, 8.9, 11.2, 6.2, 3.4, 0x263e48);
  mall.part(0, 6.35, 9.2, 12.4, 0.34, 4.2, 0xd9c6a3);
  // Forecourt decorative planter islands
  for (const px of [-14, -5, 5, 14]) {
    mall.part(px, 0.38, 17.5, 2.4, 0.72, 2.4, 0x8f7a62);
    mall.part(px, 1.05, 17.5, 1.85, 0.8, 1.85, 0x3b7a38, shell);
  }
  // Attached Best Western Premier Garden Hotel wing (left/north side) + stone porte-cochere
  mall.part(-38.5, 5.2, 3.2, 18.5, 10.4, 13.5, 0xe4d5bc);
  for (const fy of [2.5, 5.5, 8.4]) {
    mall.part(-38.5, fy, 10.02, 16.2, 1.4, 0.12, 0x263e48);
  }
  mall.part(-38.5, 4.25, 13.4, 11.5, 0.65, 6.4, 0xc9b99b);
  for (const cx of [-43.4, -33.6]) {
    mall.part(cx, 2.1, 16.1, 0.68, 4.2, 0.68, 0xdcd0ba);
  }
  mall.part(-38.5, 4.95, 16.65, 10.8, 1.05, 0.18, 0x242c37);
  mall.label(16.78, 4.95, 10.4, 0.92, 'BEST WESTERN PREMIER GARDEN HOTEL', -38.5);

  // 3. Real Watched-Video NAKIWOGO FERRY TERMINAL & MV KALANGALA PIER (Y1tlgJMPW_o)
  //    at the exact northern terminus of Nakiwogo Road (spine.at(-1))!
  const [fPrevX, fPrevZ] = spine.at(-2)!;
  const [fEndX, fEndZ] = spine.at(-1)!;
  const ferryYaw = Math.atan2(fEndX - fPrevX, fEndZ - fPrevZ);
  const ferry = build({ x: fEndX, z: fEndZ, yaw: ferryYaw });
  // Approach right-side white concrete perimeter wall + black vertical steel palisade fence
  ferry.part(-5.8, 0.72, -16, 0.35, 1.44, 28, 0xf2eee4);
  for (let j = 0; j < 22; j++) {
    ferry.part(-5.8, 1.95, -29 + j * 1.25, 0.06, 1.05, 0.06, charcoal);
  }
  ferry.part(-5.8, 2.42, -16, 0.08, 0.08, 28, charcoal);
  // Approach left-side long corrugated-roof passenger waiting shelter on slim steel columns
  ferry.part(6.6, 3.05, -16, 4.4, 0.16, 19.5, 0xbec4be, undefined, 0, -0.09);
  for (const sz of [-24.5, -19.0, -13.5, -7.5]) {
    ferry.part(4.8, 1.5, sz, 0.12, 3.0, 0.12, 0x525860, pipe);
    ferry.part(8.4, 1.42, sz, 0.12, 2.85, 0.12, 0x525860, pipe);
  }
  ferry.part(6.8, 0.45, -16, 0.75, 0.42, 16.5, 0x6b7280);
  ferry.part(6.6, 3.65, -6.2, 5.2, 0.96, 0.16, 0x0c4a6e);
  ferry.label(-6.08, 3.65, 5.0, 0.84, 'NAKIWOGO FERRY TERMINAL', 6.6);
  // Concrete MV Kalangala Ferry Landing Pier jutting onto Lake Victoria
  ferry.part(0, 0.18, 16.5, 9.2, 0.85, 32, 0x9b958b);
  for (const bx of [-4.1, 4.1]) {
    for (const bz of [6, 14, 22, 30]) {
      ferry.part(bx, 0.82, bz, 0.34, 0.52, 0.34, 0x1f2937, pipe);
    }
  }
  ferry.part(0, 3.6, 3.5, 7.2, 0.95, 0.16, 0x0c4a6e);
  ferry.label(3.62, 3.6, 6.9, 0.82, 'MV KALANGALA PIER');
  // Docked White Double-Deck MV Kalangala Catamaran Ferry beside the pier!
  ferry.part(-12.5, 0.65, 22, 8.6, 2.1, 24.5, 0xf8fafc);
  ferry.part(-12.5, 0.15, 22, 8.85, 0.55, 24.8, 0x0369a1);
  ferry.part(-12.5, 2.55, 21.5, 7.8, 1.85, 19.5, 0xf1f5f9);
  ferry.part(-12.5, 2.75, 21.5, 7.95, 0.92, 17.5, 0x263e48);
  ferry.part(-12.5, 4.15, 25.5, 5.4, 1.35, 6.2, 0xf8fafc);
  ferry.part(-12.5, 4.3, 28.65, 4.6, 0.72, 0.15, 0x1e293b);
  // Two traditional Ugandan wooden canopy commuter boats moored off the right jetty
  for (const [bx, bz, bcol] of [
    [10.2, 15.5, 0x0f766e],
    [14.8, 24.5, 0xb45309],
  ]) {
    ferry.part(bx, 0.15, bz, 2.1, 0.95, 7.6, bcol);
    ferry.part(bx, 1.42, bz - 0.4, 2.0, 0.08, 4.8, 0x2563eb);
    for (const px of [-0.85, 0.85]) {
      for (const pz of [-2.4, 1.6]) ferry.part(bx + px, 0.82, bz + pz, 0.06, 1.15, 0.06, 0x78350f, pipe);
    }
  }
}
