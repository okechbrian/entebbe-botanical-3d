import { trim, stitching, switchBank, brow } from './trim';
import { poloCabin } from './poloCabin';
import type { Climate } from './weather';
import { chassis, poloId } from './race';
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mirrors } from './mirrors';
import { driver, shiftMotion } from './driver';
import { cars, Driver } from './race';

// A separate interior assembly at the driver's eye point. Dimensions are in metres.
export function cockpit(id: number, model: T.Group, scale = 1) {
  if (id === poloId) return poloCabin(model, scale);
  const root = new T.Group(),
    wheel = new T.Group(),
    cluster = new T.Group(),
    stick = new T.Group();
  const black = '#14171d',
    metal = '#696e79',
    accent = cars[id].stripe;
  function mesh(
    geo: T.BufferGeometry,
    color: string,
    x: number,
    y: number,
    z: number,
    parent: T.Object3D = root,
  ) {
    const obj = new T.Mesh(
      geo,
      new T.MeshStandardMaterial({
        color,
        roughness: color === metal ? 0.29 : 0.76,
        metalness: color === metal ? 0.7 : 0.07,
      }),
    );
    obj.position.set(x, y, z);
    parent.add(obj);
    return obj;
  }
  function box(
    w: number,
    h: number,
    l: number,
    col: string,
    x: number,
    y: number,
    z: number,
    parent: T.Object3D = root,
  ) {
    return mesh(new RoundedBoxGeometry(w, h, l, 1, 0.012), col, x, y, z, parent);
  }
  const dash = box(2.8, 0.38, 0.44, '#262b34', 0, -0.348, -0.87);
  trim(dash);
  dash.rotation.x = -0.09;
  box(2.8, 0.022, 0.028, metal, 0, -0.267, -0.641);
  box(2.8, 0.009, 0.028, accent, 0, -0.286, -0.642);
  const pillars: T.Mesh[] = [];
  for (const side of [-1, 1]) {
    const post = box(0.086, 1.5, 0.12, black, 0, 0.13, -0.87);
    post.rotation.z = -side * 0.36;
    pillars.push(post);
    const cage = mesh(
      new T.CylinderGeometry(0.023, 0.023, 1.37, 12),
      cars[id].paint,
      -side * 0.04,
      0,
      0.054,
      post,
    );
    mesh(new T.CylinderGeometry(0.026, 0.026, 0.29, 12), '#292d33', 0, 0.195, 0, cage);
    switchBank(root, side);
    if (id === 1) {
      const vent = mesh(
        new T.CylinderGeometry(0.047, 0.047, 0.04, 32),
        black,
        side * 0.35,
        -0.212,
        -0.636,
      );
      vent.rotation.x = Math.PI / 2;
      mesh(new T.TorusGeometry(0.044, 0.003, 6, 32), metal, side * 0.35, -0.212, -0.614);
      for (let n = -2; n <= 2; n++)
        box(0.082 - 0.005 * n * n, 0.004, 0.009, '#515860', side * 0.35, -0.212 + 0.014 * n, -0.613);
    } else {
      const vent = box(0.17, 0.085, 0.04, black, side * 0.35, -0.212, -0.638);
      for (let n = -2; n <= 2; n++) box(0.146, 0.003, 0.012, metal, 0, 0.012 * n, 0.024, vent);
      if (id === 2)
        for (const x of [-0.044, 0.044]) box(0.004, 0.071, 0.01, '#515960', x, 0, 0.029, vent);
    }
    for (let n = 0; n < 3; n++) {
      const x = side * (0.25 + n * 0.055);
      box(0.041, 0.052, 0.025, black, x, -0.344, -0.628);
      box(0.019, 0.025, 0.023, n === 0 ? '#cd3728' : metal, x, -0.34, -0.603);
    }
  }
  box(2.6, 0.14, 0.18, black, 0, 0.479, -0.8);
  root.add(cluster, wheel, stick);
  cluster.position.set(0, -0.111, -0.676);
  box(0.444, 0.159, 0.112, black, 0, 0, 0, cluster);
  brow(cluster, 0.234, 0.088, [0.012, 0.048, 0.028][id], 0.089);
  box(0.16, 0.067, 0.092, black, 0, -0.102, 0.042, cluster);
  for (const side of [-1, 1]) {
    box(0.115, 0.015, 0.019, black, side * 0.119, -0.104, 0.066, cluster).rotation.z = side * 0.13;
    box(0.047, 0.024, 0.026, '#373b42', side * 0.177, -0.096, 0.066, cluster);
  }
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 306;
  const c = canvas.getContext('2d')!;
  const screen = new T.CanvasTexture(canvas);
  screen.colorSpace = T.SRGBColorSpace;
  screen.generateMipmaps = false;
  screen.minFilter = T.LinearFilter;
  const panel = new T.Mesh(
    new T.PlaneGeometry(0.413, 0.132),
    new T.MeshBasicMaterial({ map: screen, toneMapped: false }),
  );
  panel.position.z = 0.057;
  cluster.add(panel);
  const ring = mesh(new T.TorusGeometry(0.172, 0.019, 12, 72), '#17191b', 0, 0, 0, wheel);
  trim(ring, true);
  stitching(wheel, 0.019, accent);
  for (const side of [-1, 1]) {
    box(0.028, 0.008, 0.009, metal, side * 0.35, -0.212, -0.608);
    for (const sign of [-1, 1]) {
      const screw = mesh(
        new T.CylinderGeometry(0.004, 0.004, 0.004, 8),
        metal,
        side * 0.214,
        sign * 0.057,
        0.057,
        cluster,
      );
      screw.rotation.x = Math.PI / 2;
    }
  }
  const marker = mesh(new T.TorusGeometry(0.172, 0.0198, 10, 8, 0.14), accent, 0, 0, 0, wheel);
  marker.rotation.z = Math.PI / 2 - 0.07;
  for (let i = 0; i < 3; i++) {
    const spoke = new T.Group();
    spoke.rotation.z = [-0.21, Math.PI + 0.21, -Math.PI / 2][i];
    wheel.add(spoke);
    box(0.137, 0.038, 0.018, metal, 0.102, 0, 0, spoke);
    box(0.051, 0.018, 0.007, black, 0.104, 0, 0.009, spoke);
    if (i < 2) {
      box(0.043, 0.064, 0.033, black, 0.134, 0, 0.006, spoke);
      for (const j of [-1, 1])
        mesh(
          new T.CylinderGeometry(0.009, 0.009, 0.009, 14),
          j === 1 ? '#f44026' : accent,
          0.134,
          j * 0.014,
          0.025,
          spoke,
        ).rotation.x = Math.PI / 2;
    }
  }
  mesh(new T.CylinderGeometry(0.054, 0.055, 0.045, 32), black, 0, 0, 0.014, wheel).rotation.x =
    Math.PI / 2;
  for (let i = 0; i < 6; i++)
    mesh(
      new T.CylinderGeometry(0.004, 0.004, 0.012, 6),
      metal,
      0.039 * Math.cos((i * Math.PI) / 3),
      0.039 * Math.sin((i * Math.PI) / 3),
      0.036,
      wheel,
    ).rotation.x = Math.PI / 2;
  box(0.044, 0.009, 0.009, accent, 0, 0, 0.04, wheel);
  stick.position.set(-0.231, -0.331, -0.508);
  mesh(new T.CylinderGeometry(0.009, 0.015, 0.16, 18), metal, 0, 0.08, 0, stick);
  mesh(
    new T.LatheGeometry(
      [
        [0.05, 0],
        [0.033, 0.017],
        [0.045, 0.023],
        [0.025, 0.041],
        [0.032, 0.05],
        [0.013, 0.073],
      ].map(([x, y]) => new T.Vector2(x, y)),
      18,
    ),
    black,
    0,
    0,
    0,
    stick,
  );
  mesh(new T.CylinderGeometry(0.014, 0.012, 0.013, 18), accent, 0, 0.133, 0, stick);
  mesh(
    new T.LatheGeometry(
      [
        [0.011, 0.138],
        [0.023, 0.151],
        [0.027, 0.17],
        [0.026, 0.182],
        [0.02, 0.192],
        [0, 0.194],
      ].map(([x, y]) => new T.Vector2(x, y)),
      24,
    ),
    black,
    0,
    0,
    0,
    stick,
  );
  mesh(new T.CylinderGeometry(0.019, 0.021, 0.004, 24), metal, 0, 0.193, 0, stick);
  mesh(new T.CylinderGeometry(0.0268, 0.0272, 0.004, 24), accent, 0, 0.179, 0, stick);
  const views = mirrors(root, cars[id].paint, scale);
  const pilot = driver(root, wheel, stick, accent, model);
  const motion = shiftMotion();
  let last = '';
  function update(v: Driver, aspect: number, time: number, _weather: Climate) {
    const fit = Math.min(1, aspect * 1.24);
    for (let i = 0; i < 2; i++) pillars[i].position.x = (i ? 1 : -1) * (0.477 * aspect + 0.026);
    cluster.scale.set(fit * 0.81, fit * 0.72, 1);
    wheel.position.set(0, -0.26, -0.53);
    wheel.scale.setScalar(Math.min(0.73, 0.49 + fit * 0.24));
    wheel.rotation.set(-0.2, 0, -v.lock * 8.5, 'YXZ');
    const { reach, pull } = motion(time, v.shiftCount, v.shiftDirection, v.shiftTime);
    stick.position.x = -Math.min(0.231, 0.224 * aspect);
    stick.rotation.x = pull * 0.305;
    stick.rotation.z = -0.052 * pull;
    stick.scale.setScalar(0.76 + 0.24 * fit);
    stick.position.y = -0.331 + 0.05 * (1 - fit);
    pilot.update(reach, time);
    views.layout(aspect);
    const gear = v.reverse > 0.32 || v.forward < -0.65 ? 'R' : String(v.gear);
    const speed = Math.round(v.speed * 3.6),
      rpm = Math.round(v.rpm / 50) * 50;
    const key = [gear, speed, rpm, v.manual].join('/');
    if (key === last) return;
    last = key;
    const bg = c.createLinearGradient(0, 0, 0, 306);
    bg.addColorStop(0, '#1b3542');
    bg.addColorStop(0.55, '#08161c');
    bg.addColorStop(1, '#050d12');
    c.fillStyle = bg;
    c.fillRect(0, 0, 960, 306);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    function label(str: string, x: number, y: number, size: number, color: string) {
      c.fillStyle = color;
      c.font = 'bold ' + size + 'px monospace';
      c.fillText(str, x, y);
    }
    for (let i = 0; i < 20; i++) {
      c.fillStyle = i * 350 < rpm ? (i < 13 ? '#73e4a3' : i < 17 ? '#ffcc4e' : '#ff493d') : '#2a3941';
      c.fillRect(24 + 46 * i, 15, 38, 23);
    }
    label(String(speed), 194, 144, 145, '#f9ffff');
    label('KM/H', 194, 246, 49, '#a4bec4');
    c.fillStyle = rpm >= chassis(v.id).shiftAt ? '#ff492e' : '#ffc245';
    c.fillRect(388, 60, 184, 158);
    label(gear === 'R' ? 'R' : (v.manual ? 'M' : 'A') + gear, 480, 144, 125, '#12171c');

    label(String(rpm), 762, 148, 115, '#f9ffff');
    label('RPM', 762, 246, 49, '#a4bec4');
    screen.needsUpdate = true;
  }
  return { root, update, views };
}
