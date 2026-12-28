import { trim, stitching, switchBank, brow } from './trim';
import { poloCabin } from './poloCabin';
import type { Climate } from './weather';
import { cabins, clusterDisplay } from './fleetCabin';
import { drawBrandEmblem } from './ugandaTrim';
import { poloId } from './race';
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mirrors } from './mirrors';
import { driver, shiftMotion } from './driver';
import { cars, Driver } from './race';

// A separate interior assembly at the driver's eye point. Dimensions are in metres.
export function cockpit(id: number, model: T.Group, scale = 1, vehicle?: T.Group) {
  if (id === poloId) return poloCabin(model, scale, vehicle);
  const root = new T.Group(),
    wheel = new T.Group(),
    cluster = new T.Group(),
    stick = new T.Group();
  const cabin = cabins[id]!;
  const black = '#14171d',
    metal = cabin.trim,
    accent = cabin.lower;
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
  const fascia = box(2.8, .21, .061, cabin.lower, 0, -.389, -.656);
  trim(fascia);
  box(2.8, .005, .014, '#c2c5c6', 0, -.281, -.626);
  // Passenger-side glovebox seam and inset latch, below the veneer.
  box(.42,.004,.008,black,-.72,-.328,-.624);
  box(.091,.023,.014,'#39393a',-.72,-.348,-.621);
  const consoleX = id === 4 ? -.32 : -.35;
  box(.226,.174,.062,'#191b20',consoleX,-.358,-.602);
  box(.176,.064,.012,'#0c161d',consoleX,-.32,-.566);
  for (const offset of [-.069,0,.069]) {
    const x = consoleX + offset;
    mesh(new T.TorusGeometry(.023,.004,8,24),'#bfc3c6',x,-.395,-.558);
    mesh(new T.CylinderGeometry(.021,.023,.026,24),black,x,-.395,-.56).rotation.x = Math.PI/2;
    box(.003,.009,.004,'#ededee',x,-.382,-.545);
  }
  const pillars: T.Mesh[] = [];
  for (const side of [-1, 1]) {
    const post = box(0.086, 1.5, 0.12, black, 0, 0.13, -0.87);
    post.rotation.z = -side * (id === 4 ? 0.18 : 0.36);
    pillars.push(post);
    switchBank(root, side);
    if (id === 2) {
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
      if (id === 3 || id === 5)
        for (const x of [-0.044, 0.044]) box(0.004, 0.071, 0.01, '#515960', x, 0, 0.029, vent);
    }
    if (side > 0) for (let n = 0; n < 3; n++) {
      const x = side * (0.25 + n * 0.055);
      box(0.041, 0.052, 0.025, black, x, -0.344, -0.628);
      box(0.019, 0.025, 0.023, n === 0 ? '#cd3728' : metal, x, -0.34, -0.603);
    }
  }
  box(2.6, 0.14, 0.18, black, 0, 0.479, -0.8);
  root.add(cluster, wheel, stick);
  cluster.position.set(0, -0.111, -0.676);
  box(0.444, 0.159, 0.112, black, 0, 0, 0, cluster);
  brow(cluster, 0.234, 0.088, [0.016, 0.022, 0.038, 0.028, 0.018, 0.032][id] ?? 0.024, 0.089);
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
  const angles = cabin.spokes === 3 ? [-.14,Math.PI+.14,-Math.PI/2] : [-.12, Math.PI+.12,-1.15,-1.99];
  for (const [i,angle] of angles.entries()) {
    const spoke = new T.Group();
    spoke.rotation.z = angle;
    wheel.add(spoke);
    box(0.137, 0.038, 0.018, metal, 0.102, 0, 0, spoke);
    box(0.051, 0.018, 0.007, black, 0.104, 0, 0.009, spoke);
    if (i < 2) {
      box(0.043, 0.064, 0.033, black, 0.134, 0, 0.006, spoke);
      for (const j of [-1, 1])
        mesh(
          new T.CylinderGeometry(0.009, 0.009, 0.009, 14),
          j === 1 ? '#747a82' : '#35393d',
          0.134,
          j * 0.014,
          0.025,
          spoke,
        ).rotation.x = Math.PI / 2;
    }
  }
  const hub = mesh(new RoundedBoxGeometry(.167,.135,.055,4,.025),'#232528',0,-.009,.02,wheel);
  trim(hub,true);
  const badge = new T.Group();
  badge.position.z = .049;
  badge.scale.setScalar(.42);
  wheel.add(badge);
  drawBrandEmblem((geo,color,x,y,z) => {
    const part = mesh(geo,color,x,y,z,badge);
    part.material.metalness = .68;
    part.material.roughness = .21;
    part.material.emissive.copy(part.material.color);
    part.material.emissiveIntensity = .21;
    return part;
  },id === 2 ? 'subaru' : 'toyota',[0,0,0],false);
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
  const drawCluster = clusterDisplay(c,id);
  function update(v: Driver, aspect: number, time: number, weather: Climate) {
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
    if (drawCluster(v,weather)) screen.needsUpdate = true;
  }
  return { root, update, views };
}
