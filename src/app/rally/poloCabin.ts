import { trim, stitching, brow } from './trim';
import { flashes } from './poloElectrics';
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { driver, shiftMotion } from './driver';
import { mirrors } from './mirrors';
import { cars, poloId, type Driver } from './race';
import { instruments, selector } from './poloInstruments';
import type { Climate } from './weather';

export function poloCabin(model: T.Group, scale = 1) {
  const root = new T.Group(),
    wheel = new T.Group(),
    stick = new T.Group(),
    cluster = new T.Group();
  root.add(wheel, stick, cluster);
  const graphite = '#35383d',
    black = '#15171a',
    rubber = '#222326',
    silver = '#abb0b5';
  const finishes = new Map<string, T.MeshStandardMaterial>();
  function part(
    geometry: T.BufferGeometry,
    color: string,
    x: number,
    y: number,
    z: number,
    parent = root,
  ) {
    let mat = finishes.get(color);
    if (!mat) {
      mat = new T.MeshStandardMaterial({
        color,
        roughness: color === silver ? 0.245 : 0.71,
        metalness: color === silver ? 0.61 : 0.03,
        emissive: color,
        emissiveIntensity: 0.24,
      });
      finishes.set(color, mat);
    }
    const mesh = new T.Mesh(geometry, mat);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }
  function box(
    w: number,
    h: number,
    d: number,
    col: string,
    x: number,
    y: number,
    z: number,
    parent = root,
    r = 0.009,
  ) {
    return part(new RoundedBoxGeometry(w, h, d, 2, r), col, x, y, z, parent);
  }
  function disc(
    radius: number,
    depth: number,
    col: string,
    x: number,
    y: number,
    z: number,
    parent = root,
  ) {
    const m = part(new T.CylinderGeometry(radius, radius, depth, 40), col, x, y, z, parent);
    m.rotation.x = Math.PI / 2;
    return m;
  }
  function print(
    size: number,
    x: number,
    y: number,
    z: number,
    parent: T.Group,
    paint: (c: CanvasRenderingContext2D) => void,
  ) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    paint(canvas.getContext('2d')!);
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    const m = new T.Mesh(
      new T.PlaneGeometry(size, size),
      new T.MeshBasicMaterial({ map, transparent: true, toneMapped: false, depthWrite: false }),
    );
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  }
  // Right-hand drive. Centre stack sits to the left of the instrument binnacle.
  trim(box(2.35, 0.43, 0.419, graphite, 0, -0.349, -0.876, root, 0.045));
  box(2.35, 0.01, 0.02, '#57595b', 0, -0.263, -0.661);
  box(2.35, 0.211, 0.054, rubber, 0, -0.38, -0.65);
  box(2.6, 0.14, 0.18, black, 0, 0.479, -0.8);
  const pillars = [-1, 1].map((s) => {
    const pillar = box(0.084, 1.5, 0.12, '#545456', 0, 0.13, -0.87);
    pillar.rotation.z = -s * 0.36;
    return pillar;
  });
  const stack = new T.Group();
  root.add(stack);
  stack.position.set(-0.34, -0.244, -0.637);
  box(0.239, 0.317, 0.06, rubber, 0, 0, 0, stack, 0.018);
  box(0.224, 0.285, 0.017, black, 0, 0, 0.029, stack);
  function vent(x: number, y: number, z: number, parent: T.Group) {
    box(0.093, 0.064, 0.017, '#44464b', x, y, z, parent);
    box(0.086, 0.058, 0.018, '#090a0d', x, y, z + 0.002, parent);
    for (let n = -2; n <= 2; n++)
      box(0.08, 0.003, 0.006, '#55565a', x, y + n * 0.009, z + 0.013, parent);
    box(0.026, 0.006, 0.008, silver, x, y, z + 0.016, parent);
  }
  for (const s of [-1, 1]) {
    vent(s * 0.052, 0.108, 0.036, stack);
    disc(0.014, 0.01, silver, s * 0.087, -0.004, 0.049, stack);
    disc(0.012, 0.012, black, s * 0.087, -0.004, 0.052, stack);
  }
  vent(0.307, -0.183, -0.655, root);
  box(0.192, 0.02, 0.008, '#303136', 0, 0.061, 0.041, stack);
  const hazard = print(0.021, 0, 0.061, 0.047, stack, (c) => {
    c.strokeStyle = '#ff453a';
    c.lineWidth = 22;
    c.beginPath();
    c.moveTo(128, 34);
    c.lineTo(224, 212);
    c.lineTo(32, 212);
    c.closePath();
    c.stroke();
  });
  // Recessed radio, push buttons, red legends and three rotary climate controls.
  box(0.208, 0.075, 0.012, '#26272a', 0, 0.009, 0.04, stack);
  const radio = print(0.137, 0, 0.014, 0.047, stack, (c) => {
    c.fillStyle = '#172e5a';
    c.fillRect(0, 101, 256, 54);
    c.fillStyle = '#afcaff';
    c.font = 'bold 26px monospace';
    c.fillText('FM   98.6', 32, 137);
    c.fillStyle = '#060708';
    c.fillRect(4, 77, 248, 9);
    for (let i = 0; i < 6; i++) {
      c.fillStyle = '#151519';
      c.fillRect(i * 43, 163, 38, 30);
      c.fillStyle = '#f66050';
      c.font = '16px Arial';
      c.fillText(String(i + 1), 14 + 43 * i, 184);
    }
  });
  for (let i = -1; i <= 1; i++) {
    const x = i * 0.065;
    disc(0.029, 0.009, '#55565b', x, -0.074, 0.042, stack);
    disc(0.025, 0.022, black, x, -0.074, 0.05, stack);
    print(0.064, x, -0.074, 0.062, stack, (c) => {
      c.lineWidth = 9;
      for (let tick = 0; tick <= 12; tick++) {
        const angle = Math.PI * (0.75 + (1.5 * tick) / 12);
        c.strokeStyle = i === -1 ? (tick < 6 ? '#5ba8ff' : '#ff5542') : '#d4d2be';
        c.beginPath();
        c.moveTo(128 + 108 * Math.cos(angle), 128 + 108 * Math.sin(angle));
        c.lineTo(128 + 123 * Math.cos(angle), 128 + 123 * Math.sin(angle));
        c.stroke();
      }
    });
    box(0.006, 0.014, 0.004, '#e6e6e1', x, -0.058, 0.063, stack);
  }
  disc(0.04, 0.024, black, 0.287, -0.277, -0.637);
  box(0.018, 0.054, 0.027, graphite, 0.287, -0.277, -0.617);
  // Recessed cluster with an overhanging moulded hood.
  const gauges = instruments();
  box(0.183, 0.063, 0.111, rubber, 0, -0.126, 0.035, cluster, 0.021);
  box(0.352, 0.149, 0.09, black, 0, 0, -0.045, cluster, 0.028);
  brow(cluster, 0.184, 0.073, 0.042, 0.035);
  for (const s of [-1, 1]) {
    const collar = part(
      new T.CylinderGeometry(0.013, 0.013, 0.005, 16),
      silver,
      s * 0.166,
      -0.066,
      0.072,
      cluster,
    );
    collar.rotation.z = Math.PI / 2 + s * 0.12;
    for (let i = 0; i < 3; i++)
      box(0.0018, 0.009, 0.002, silver, s * (0.176 + 0.005 * i), -0.064, 0.087, cluster);
  }
  const face = new T.Mesh(
    new T.PlaneGeometry(0.322, 0.118),
    new T.MeshBasicMaterial({ map: gauges.map, toneMapped: false }),
  );
  face.position.z = 0.003;
  cluster.add(face);
  for (const s of [-1, 1]) {
    part(new T.TorusGeometry(0.0547, 0.0016, 8, 64), silver, s * 0.102, 0, 0.004, cluster);
    box(0.094, 0.013, 0.022, black, s * 0.14, -0.069, 0.072, cluster).rotation.z = s * 0.12;
    box(0.031, 0.023, 0.03, rubber, s * 0.182, -0.064, 0.072, cluster);
  }
  // Three spokes, padded airbag cover, chrome roundel and embossed lower seam.
  trim(part(new T.TorusGeometry(0.172, 0.0175, 16, 86), '#29282a', 0, 0, 0, wheel), true);
  stitching(wheel, 0.0175, '#948a80');
  for (const s of [-1, 1]) {
    box(0.119, 0.053, 0.032, rubber, s * 0.103, -0.014, 0, wheel, 0.016).rotation.z = s * 0.13;
    box(0.062, 0.009, 0.011, '#414347', s * 0.106, -0.029, 0.014, wheel).rotation.z = s * 0.13;
  }
  box(0.059, 0.111, 0.033, rubber, 0, -0.109, 0, wheel, 0.018);
  box(0.04, 0.072, 0.012, '#43464b', 0, -0.116, 0.014, wheel);
  box(0.163, 0.12, 0.058, black, 0, -0.007, 0.013, wheel, 0.028);
  box(0.155, 0.113, 0.052, '#2c2d30', 0, -0.005, 0.02, wheel, 0.025);
  for (const s of [-1, 1]) {
    const grip = part(new T.SphereGeometry(1, 16, 12), rubber, s * 0.15, 0.035, 0, wheel);
    grip.scale.set(0.016, 0.036, 0.016);
    grip.rotation.z = s * 0.4;
  }
  disc(0.031, 0.005, silver, 0, 0.002, 0.048, wheel);
  disc(0.028, 0.006, '#0d1018', 0, 0.002, 0.05, wheel);
  print(0.056, 0, 0.002, 0.0535, wheel, (c) => {
    const shine = c.createLinearGradient(0, 0, 0, 256);
    shine.addColorStop(0, '#ffffff');
    shine.addColorStop(0.63, '#949ea6');
    shine.addColorStop(1, '#ffffff');
    c.strokeStyle = shine;
    c.lineWidth = 19;
    c.beginPath();
    c.arc(128, 128, 117, 0, Math.PI * 2);
    c.moveTo(74, 27);
    c.lineTo(128, 115);
    c.lineTo(182, 27);
    c.moveTo(22, 79);
    c.lineTo(81, 230);
    c.lineTo(128, 146);
    c.lineTo(175, 230);
    c.lineTo(234, 79);
    c.stroke();
  });
  // Five-speed knob and pleated gaiter pivot around the base of the lever.
  const boot = new T.LatheGeometry(
    [
      [0.057, 0],
      [0.045, 0.019],
      [0.051, 0.03],
      [0.029, 0.054],
      [0.034, 0.061],
      [0.018, 0.092],
      [0.014, 0.137],
    ].map(([x, y]) => new T.Vector2(x, y)),
    24,
  );
  part(boot, black, 0, 0, 0, stick);
  part(new T.CylinderGeometry(0.014, 0.015, 0.017, 24), silver, 0, 0.137, 0, stick);
  part(new T.SphereGeometry(0.032, 28, 18), rubber, 0, 0.17, 0, stick);
  const cap = print(0.055, 0, 0.1935, 0.0237, stick, (c) => {
    c.fillStyle = '#16181c';
    c.strokeStyle = '#c6cbd1';
    c.lineWidth = 9;
    c.beginPath();
    c.arc(128, 128, 119, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.fillStyle = 'white';
    c.lineWidth = 6;
    c.font = 'bold 35px Arial';
    c.textAlign = 'center';
    c.beginPath();
    c.moveTo(38, 128);
    c.lineTo(210, 128);
    for (const [i, label] of ['R', '1', '3', '5'].entries()) {
      const x = 38 + i * 57;
      c.fillText(label, x, 88);
      c.moveTo(x, 95);
      c.lineTo(x, i === 1 || i === 2 ? 160 : 128);
      if (i === 1 || i === 2) c.fillText(String(i * 2), x, 195);
    }
    c.stroke();
  });
  cap.rotation.x = -0.78;
  const views = mirrors(root, cars[poloId].paint, scale),
    pilot = driver(root, wheel, stick, silver, model);
  const motion = shiftMotion();
  let gear = 1,
    previous = 1;
  function update(v: Driver, aspect: number, time: number, weather: Climate) {
    const fit = Math.min(1, aspect * 1.36);
    pillars.forEach((p, i) => (p.position.x = (i ? 1 : -1) * (0.477 * aspect + 0.026)));
    cluster.scale.setScalar(fit);
    cluster.position.set(0, -0.107, -0.655);
    const narrow = aspect < 0.94;
    wheel.position.set(0, narrow ? -0.246 : -0.182, -0.53);
    wheel.scale.setScalar(narrow ? 0.52 * fit : 1.11);
    wheel.rotation.set(-0.18, 0, -v.lock * 8.5, 'YXZ');
    const next = v.reverse > 0.32 ? 0 : v.gear === 0 ? -1 : v.gear;
    if (next !== gear) {
      previous = gear;
      gear = next;
    }
    const { elapsed, reach } = motion(time, v.shiftCount, v.shiftDirection, v.shiftTime),
      slot = selector(previous, gear, elapsed);
    stick.scale.setScalar(narrow ? 0.62 : 1);
    if (narrow) stick.position.set(-aspect * 0.133, -0.238, -0.416);
    else stick.position.set(-Math.min(0.28, 0.202 * aspect), -0.329, -0.514);
    stick.rotation.set(0.136 * slot.z, 0, -0.144 * slot.x);
    pilot.update(reach, time);
    views.layout(aspect);
    radio.visible = v.electric.key !== 'off';
    hazard.material.opacity = v.electric.hazard && flashes(v, 1) ? 1 : 0.48;
    gauges.update(v, weather);
  }
  return { root, update, views };
}
