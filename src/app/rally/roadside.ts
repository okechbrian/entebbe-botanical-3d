import * as T from 'three';
import type { Track } from './race';

type Place = (
  g: T.BufferGeometry,
  p: T.Vector3,
  w: number,
  h: number,
  l: number,
  color: string,
  yaw?: number,
  tilt?: number,
) => void;

// A folded midrib, split blade tips and a hanging outer edge on each leaf.
export function bananaLeaf() {
  const g = new T.PlaneGeometry(1, 1, 18, 4);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = p.getX(i) + 0.5,
      v = p.getY(i) * 2;
    const tear = (i % 19 === 11 || i % 19 === 15 || i % 19 === 7) && Math.abs(v) > 0.9 ? 0.2 : 1;
    const width = Math.pow(Math.max(0, Math.sin(t * Math.PI)), 0.59);
    p.setXYZ(
      i,
      t,
      0.36 * Math.sin(t * 2.84) -
        0.16 * t -
        0.087 * Math.abs(v) * width +
        0.022 * v * Math.sin(21 * t),
      v * width * tear,
    );
  }
  g.computeVertexNormals();
  return g;
}

export function roadside(
  t: Track,
  place: Place,
  cube: T.BufferGeometry,
  blade: T.BufferGeometry,
  clear: (p: T.Vector3) => boolean,
  lantern?: T.BufferGeometry,
) {
  let seed = 4203;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  // Irregular clusters of dry leaves stay close to the edges of the dirt.
  const litter = new T.OctahedronGeometry(1);
  litter.userData.fine = true;
  const stone = new T.DodecahedronGeometry(1, 0);
  const pole = new T.CylinderGeometry(0.72, 1, 1, 7);
  const canopy = new T.ConeGeometry(1, 1, 12);
  const hip = new T.ConeGeometry(1, 1, 4);
  const timber = new T.BoxGeometry();
  timber.userData.timber = true;
  for (const roof of [canopy, hip]) {
    roof.userData.thatch = true;
    const uv = roof.getAttribute('uv');
    for (let j = 0; j < uv.count; j++) uv.setX(j, uv.getX(j) * 5);
  }
  const flower = new T.IcosahedronGeometry(1, 0);
  for (const g of [stone, pole, flower]) g.userData.fine = true;
  const colors = ['#e06827', '#fdb733', '#cf4247', '#f8db8f'];
  const boulders = ['#795848', '#b7966c', '#735e4c', '#ab8058'];

  // Fallen tropical leaves near the road shoulders
  for (let d = 0; d < t.length; d += 5) {
    const yaw = t.heading(d);
    const side = Math.sin(d * 87.11) > 0 ? 1 : -1;
    for (let j = 1; j <= 7; j++) {
      const along = Math.sin(j * 4.32 + d) * 1.74;
      const across = side * (5.58 + 0.61 * Math.cos(j * 1.81 + d));
      const point = t.at(d + along);
      point.x -= Math.cos(yaw) * across;
      point.z += Math.sin(yaw) * across;
      point.y += 0.014;
      place(
        litter,
        point,
        0.055,
        0.012,
        0.123,
        ['#dd9844', '#8e5325', '#aaa133', '#bb7337'][j % 4],
        j * d + across,
      );
    }
  }

  // Fast O(1) spatial grid of road points so guardrail/kerb clearance checks stay instant on 2 km stages
  const roadGrid = new Map<string, T.Vector3[]>();
  const cellOf = (x: number, z: number) => `${Math.floor(x / 8)},${Math.floor(z / 8)}`;
  for (let i = 0; i < t.road.length; i += 2) {
    const pt = t.road[i];
    const k = cellOf(pt.x, pt.z);
    const bucket = roadGrid.get(k);
    if (bucket) bucket.push(pt);
    else roadGrid.set(k, [pt]);
  }
  function awayFromRoad(pt: T.Vector3, minDistSq: number): boolean {
    const cx = Math.floor(pt.x / 8),
      cz = Math.floor(pt.z / 8);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const bucket = roadGrid.get(`${cx + dx},${cz + dz}`);
        if (!bucket) continue;
        for (const q of bucket) {
          if ((q.x - pt.x) ** 2 + (q.z - pt.z) ** 2 < minDistSq) return false;
        }
      }
    }
    return true;
  }

  let lastTurn = -32;
  for (let d = 0; d < t.length; d += 3) {
    const p = t.at(d),
      yaw = t.heading(d);
    const pos = (x: number, y: number, z = 0) =>
      new T.Vector3(
        p.x - Math.cos(yaw) * x + Math.sin(yaw) * z,
        p.y + y,
        p.z + Math.sin(yaw) * x + Math.cos(yaw) * z,
      );
    const turn = t.turn(d, 14);

    // High Pass-style continuous metallic W-beam guardrails along outside of medium/sharp bends
    if (Math.abs(turn) > 0.24) {
      const outSide = -Math.sign(turn);
      const railPos = pos(outSide * 7.42, 0.56);
      if (awayFromRoad(railPos, 7.05 ** 2)) {
        // Steel post + upper/lower W-beam metallic rail flanges
        place(cube, pos(outSide * 7.52, 0.36), 0.11, 0.78, 0.11, '#788088', yaw);
        place(cube, railPos, 0.09, 0.28, 3.15, '#c8d0d6', yaw);
        place(cube, pos(outSide * 7.36, 0.56), 0.04, 0.09, 3.15, '#9ea6ae', yaw);
      }
      // Stacked laterite-stone drainage kerb along the inside embankment of corners
      const inSide = Math.sign(turn);
      const kerbPos = pos(inSide * 7.35, 0.24);
      if (awayFromRoad(kerbPos, 7.05 ** 2)) {
        place(cube, kerbPos, 0.42, 0.48, 3.05, '#735645', yaw);
        place(cube, pos(inSide * 7.35, 0.51), 0.48, 0.08, 3.08, '#957a64', yaw);
      }
    }

    if (Math.abs(turn) > 0.36 && d - lastTurn > 25) {
      // Face oncoming traffic from the outside of each bend.
      const sign = Math.sign(turn);
      for (const shift of [6, 10, 14]) {
        const distance = d + shift;
        if (!t.loop && distance > t.length) continue;
        const tangent = t.heading(distance);
        const offset = (y: number, recess = 0) =>
          t
            .at(distance)
            .add(
              new T.Vector3(
                sign * 7.57 * Math.cos(tangent) - recess * Math.sin(tangent),
                y,
                -sign * 7.57 * Math.sin(tangent) - recess * Math.cos(tangent),
              ),
            );
        const board = offset(1.52);
        if (t.road.some((q) => (q.x - board.x) ** 2 + (q.z - board.z) ** 2 < 7.1 ** 2)) continue;
        const facing = tangent + sign * 0.22;
        place(cube, offset(0.83), 0.085, 1.99, 0.09, '#958470', facing);
        place(cube, board, 0.77, 0.8, 0.073, '#ffc01b', facing);
        for (const h of [-1, 1])
          place(
            cube,
            offset(1.52 + h * 0.14, 0.062),
            0.45,
            0.138,
            0.03,
            '#162022',
            facing,
            h * sign * 0.72,
          );
      }
      lastTurn = d;
    }

    for (const s of [-1, 1]) {
      // Embedded roadside laterite boulders & rock outcrops along road cuts
      if (random() < 0.72) {
        for (let k = 0; k < 3; k++) {
          const r = 0.055 + random() ** 2 * 0.28;
          place(
            stone,
            pos(s * (6.35 + random() * 1.45), r * 0.22 - 0.036, random() * 2),
            r,
            r * 0.58,
            r * 0.84,
            boulders[k],
            random() * 6,
            random() * 0.26,
          );
        }
      }
      if (random() < 0.3) {
        const offset = 8.54 + random() * 1.25;
        const bloom = colors[Math.floor(random() * 4)];
        for (let k = 0; k < 9; k++) {
          const x = s * (offset + random() * 0.68),
            z = random() * 2.2;
          const h = 0.43 + random() * 0.48;
          place(pole, pos(x, h * 0.5 - 0.04, z), 0.015, h, 0.015, '#617137');
          place(flower, pos(x, h - 0.05, z), 0.092, 0.116, 0.09, bloom, k * 0.7, k * 0.42);
        }
      }
      if (random() < 0.36) {
        const base = pos(s * (9.8 + random() * 6), -0.27);
        if (clear(base)) {
          const h = 1.12 + random() * 2.16;
          place(pole, base.clone().add(new T.Vector3(0, h * 0.5, 0)), 0.155, h, 0.155, '#7e8a44');
          for (let j = 0; j < 11; j++) {
            const length = 1.3 + random() * 1.43;
            place(
              blade,
              base.clone().add(new T.Vector3(0, h - 0.2 + j * 0.019, 0)),
              length,
              length,
              0.26 + random() * 0.24,
              ['#487434', '#729735', '#96af48', '#305e30'][j % 4],
              j * 2.4 + d,
              j * 0.159 - 0.36,
            );
          }
        }
      }
    }

    // Small open-sided Ugandan botanical bandhas / shelters sit beyond the barriers in clearings.
    if (d % 111 === 24) {
      for (const x of [17, -17]) {
        if (!clear(pos(x, 0))) continue;
        const lookout = Math.floor(d / 111) % 2 === 1;
        const roof = lookout ? hip : canopy;
        const rotation = yaw + (lookout ? Math.PI / 4 : Math.PI / 12);
        place(cube, pos(x, -0.62), 5.1, 1.9, 5.1, '#89664b', yaw);
        for (const i of [-2, 2])
          for (const j of [-2, 2]) {
            place(timber, pos(x + i, 1.77, j), 0.23, 3, 0.23, '#d7af82', yaw);
            place(
              timber,
              pos(x + i * 0.86, 2.78, j),
              0.14,
              0.96,
              0.15,
              '#caa175',
              yaw,
              Math.sign(i) * 0.78,
            );
          }
        if (lantern) {
          place(lantern, pos(x, 2.68), 1.64, 1.57, 1.64, '#ffde95', yaw);
          place(cube, pos(x, 3.005), 0.52, 0.17, 0.52, '#37261f', yaw);
        }
        for (const side of [-1, 1]) {
          if (lookout)
            for (let k = 0; k < 5; k++)
              place(timber, pos(x, 2.15 + 0.15 * k, side * 2), 3.89, 0.095, 0.13, '#edcd9d', yaw);
          place(cube, pos(x, 1.33, side * 2), 4.1, 0.1, 0.12, '#885d40', yaw);
          for (let i = -3; i <= 3; i++)
            place(cube, pos(x + i * 0.48, 0.86, side * 2), 0.068, 0.91, 0.065, '#bb8456', yaw);
          for (const z of [-1.2, 1.2])
            place(cube, pos(x + side * 1.5, 0.54, z), 0.14, 0.56, 0.29, '#583726', yaw);
          place(cube, pos(x + side * 1.82, 1.17), 0.13, 0.36, 3.56, '#b78047', yaw);
        }
        place(cube, pos(x - Math.sign(x) * 2.72, 0.128), 0.59, 0.24, 2.25, '#967053', yaw);
        place(cube, pos(x, 3.19), 5.36, 0.22, 5.36, '#58382c', yaw);
        const radius = lookout ? 4.4 : 4.04;
        const rise = lookout ? 1.54 : 2.18;
        for (let j = 0; j < 4; j++) {
          const r = radius * (1 - j * 0.219);
          const h = rise * (1 - j * 0.25);
          place(
            roof,
            pos(x, 3.21 + j * 0.25 * rise + h * 0.5),
            r,
            h,
            r,
            ['#d8a765', '#e4b985', '#d09c5e', '#f0d294'][j],
            rotation,
          );
        }
        place(timber, pos(x, 3.26 + rise), 0.19, 0.55, 0.19, '#edd7aa', yaw);
        for (const i of [-1, 1])
          place(cube, pos(x + i * 1.5, 0.78), 0.59, 0.18, 3.56, '#c5995a', yaw);
        break;
      }
    }
  }
}
