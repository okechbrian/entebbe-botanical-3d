import { trim, stitching, brow } from './trim';
import { flashes } from './poloElectrics';
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { driver, shiftMotion } from './driver';
import { mirrors } from './mirrors';
import { cars, poloId, type Driver } from './race';
import { instruments, selector } from './poloInstruments';
import type { Climate } from './weather';

export function poloCabin(model: T.Group, scale = 1, vehicle?: T.Group) {
  const root = new T.Group(),
    wheel = new T.Group(),
    stick = new T.Group(),
    consoleGroup = new T.Group(),
    cluster = new T.Group();
  root.add(wheel, consoleGroup, stick, cluster);

  const graphite = '#32353a',
    black = '#14161a',
    rubber = '#202226',
    silver = '#b4bac0';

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
        roughness: color === silver ? 0.24 : 0.72,
        metalness: color === silver ? 0.64 : 0.04,
        emissive: color,
        emissiveIntensity: 0.14,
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
    aspectW = 1,
  ) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(256 * aspectW);
    canvas.height = 256;
    paint(canvas.getContext('2d')!);
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    const m = new T.Mesh(
      new T.PlaneGeometry(size * aspectW, size),
      new T.MeshBasicMaterial({ map, transparent: true, toneMapped: false, depthWrite: false }),
    );
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  }

  // Right-hand drive 2006 Polo 9N3 dashboard slab, metallic trim accent & headliner
  trim(box(2.35, 0.43, 0.419, graphite, 0, -0.349, -0.876, root, 0.045));
  box(2.35, 0.01, 0.02, '#57595b', 0, -0.263, -0.661);
  box(2.35, 0.211, 0.054, rubber, 0, -0.38, -0.65);
  box(2.6, 0.14, 0.18, black, 0, 0.479, -0.8);

  const pillars = [-1, 1].map((s) => {
    const pillar = box(0.084, 1.5, 0.12, '#4e5054', 0, 0.13, -0.87);
    pillar.rotation.z = -s * 0.36;
    return pillar;
  });

  // Center stack (left of RHD steering wheel)
  const stack = new T.Group();
  root.add(stack);
  stack.position.set(-0.34, -0.244, -0.637);
  box(0.242, 0.34, 0.064, rubber, 0, -0.01, 0, stack, 0.018);
  box(0.226, 0.30, 0.018, black, 0, -0.005, 0.029, stack);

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

  // Hazard switch & backlit red triangle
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

  // Recessed VW RCD-200 style blue-lit radio + red push buttons + 3 rotary climate dials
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

  // Signature RHD VW Rotary Headlight Switch (outboard right of steering column)
  const lightDial = new T.Group();
  root.add(lightDial);
  lightDial.position.set(0.288, -0.275, -0.635);
  disc(0.042, 0.022, black, 0, 0, 0, lightDial);
  disc(0.036, 0.026, '#2b2e33', 0, 0, 0.003, lightDial);
  print(0.088, 0, 0, 0.016, lightDial, (c) => {
    c.strokeStyle = '#ff5442';
    c.fillStyle = '#ff5442';
    c.font = 'bold 28px Arial';
    c.textAlign = 'center';
    c.fillText('0', 84, 52);
    c.fillStyle = '#4ee87d';
    c.fillText('AUTO', 132, 34);
    c.fillStyle = '#ffd166';
    c.fillText('≡D', 194, 62);
  });
  const lightKnob = new T.Group();
  lightKnob.position.set(0, 0, 0.018);
  box(0.016, 0.056, 0.026, graphite, 0, 0, 0, lightKnob, 0.006);
  box(0.004, 0.022, 0.004, '#ff5442', 0, 0.014, 0.014, lightKnob, 0.001);
  lightDial.add(lightKnob);

  // Recessed 9N3 instrument binnacle + overhanging hood + angled indicator/wiper column stalks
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
    // Angled VW column stalks (left: wipers, right: turn indicators/beams)
    const stalk = box(0.118, 0.013, 0.02, black, s * 0.148, -0.067, 0.074, cluster, 0.005);
    stalk.rotation.z = s * 0.14;
    const tip = box(0.034, 0.021, 0.026, rubber, s * 0.198, -0.060, 0.076, cluster, 0.007);
    tip.rotation.z = s * 0.14;
  }

  // Three-spoke stitched 9N3 leather steering wheel with VW emblem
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

  // Sculpted Center Console Tunnel + Brushed-Silver 2006 9N3 Tiptronic P-R-N-D-S / +/- Gate Bezel
  box(0.22, 0.16, 0.36, graphite, 0, -0.08, 0.03, consoleGroup, 0.028);
  box(0.185, 0.018, 0.21, silver, 0, 0.004, 0.01, consoleGroup, 0.006);
  box(0.156, 0.019, 0.182, '#111317', 0, 0.008, 0.01, consoleGroup, 0.004);
  // Storage tray & cupholder rim forward of the shifter
  box(0.16, 0.024, 0.08, black, 0, -0.005, -0.14, consoleGroup, 0.008);

  const gateCanvas = document.createElement('canvas');
  gateCanvas.width = 256;
  gateCanvas.height = 256;
  const gateCtx = gateCanvas.getContext('2d')!;
  const gateMap = new T.CanvasTexture(gateCanvas);
  gateMap.colorSpace = T.SRGBColorSpace;
  const gatePlate = new T.Mesh(
    new T.PlaneGeometry(0.156, 0.182),
    new T.MeshBasicMaterial({ map: gateMap, transparent: true, toneMapped: false, depthWrite: false }),
  );
  gatePlate.position.set(0, 0.0185, 0.01);
  gatePlate.rotation.x = -Math.PI / 2;
  consoleGroup.add(gatePlate);

  let prevGateKey = '';
  function drawGatePlate(activeSlot: string, isManual: boolean, keyOn: boolean) {
    const key = `${activeSlot}:${isManual}:${keyOn}`;
    if (key === prevGateKey) return;
    prevGateKey = key;
    const c = gateCtx;
    c.clearRect(0, 0, 256, 256);
    // Brushed metallic surround
    const bg = c.createLinearGradient(0, 0, 256, 256);
    bg.addColorStop(0, '#444850');
    bg.addColorStop(0.5, '#2b2e35');
    bg.addColorStop(1, '#3d4149');
    c.fillStyle = bg;
    c.fillRect(0, 0, 256, 256);
    // Main PRNDS shutter channel + right-hand Tiptronic +/- slot
    c.fillStyle = '#090b0f';
    c.fillRect(92, 20, 44, 212);
    c.fillRect(132, 134, 62, 34);
    c.fillRect(166, 98, 28, 108);

    // P - R - N - D - S legend down the left track
    const letters = [
      ['P', 42],
      ['R', 84],
      ['N', 126],
      ['D', 168],
      ['S', 210],
    ] as const;
    c.font = 'bold 28px Arial';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (const [lbl, y] of letters) {
      const lit = keyOn && !isManual && lbl === activeSlot;
      c.fillStyle = lit ? '#ff4637' : keyOn ? '#c8ced6' : '#6b7078';
      c.fillText(lbl, 52, y);
    }
    // Right-hand Tiptronic + / - markers
    c.font = 'bold 34px Arial';
    c.fillStyle = keyOn && isManual ? '#ff4637' : keyOn ? '#c8ced6' : '#6b7078';
    c.fillText('+', 218, 114);
    c.fillText('−', 218, 194);
    gateMap.needsUpdate = true;
  }

  // 2006 VW 9N3 Tiptronic Automatic T-Bar Selector Handle (grip centered at y = 0.17 for driver hand!)
  part(new T.CylinderGeometry(0.011, 0.013, 0.145, 20), silver, 0, 0.075, 0, stick);
  part(new T.CylinderGeometry(0.022, 0.024, 0.016, 20), silver, 0, 0.145, 0, stick);
  // Leather-wrapped contoured T-bar handle + satin-silver top cap + thumb release interlock button
  box(0.092, 0.036, 0.044, rubber, 0, 0.17, 0, stick, 0.014);
  box(0.076, 0.012, 0.028, silver, 0, 0.186, -0.002, stick, 0.005);
  box(0.014, 0.018, 0.018, silver, -0.048, 0.168, 0.002, stick, 0.004);

  // Retain the driver rig and live cluster, with the Blender cabin finishes.
  for (const [color, source] of [[graphite, 'Dashboard_Grain'], [rubber, 'Helm_Hide']] as const) {
    const mesh = vehicle?.getObjectByName(source);
    const mat = finishes.get(color);
    if (mat && mesh instanceof T.Mesh && mesh.material.normalMap) {
      mat.normalMap = mesh.material.normalMap;
      mat.normalScale.setScalar(.42);
    }
  }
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
    wheel.scale.setScalar(narrow ? 0.64 * fit : 1.11);
    wheel.rotation.set(-0.18, 0, -v.lock * 8.5, 'YXZ');

    // Realistic day/night cabin lighting: dark shadowed anthracite at night, natural fill in daylight
    const cabinFill = T.MathUtils.lerp(0.025, 0.2, T.MathUtils.clamp(weather.sky.daylight, 0, 1));
    for (const mat of finishes.values()) {
      mat.emissiveIntensity = cabinFill;
    }

    // Rotate RHD VW headlight dial to match active lamp mode (0 = Off, 1 = High/Full, 2 = Low/Auto)
    lightKnob.rotation.z = weather.lamp === 0 ? 0.45 : weather.lamp === 2 ? -0.08 : -0.58;

    const next = v.reverse > 0.32 ? 0 : v.gear === 0 ? -1 : v.gear;
    if (next !== gear) {
      previous = gear;
      gear = next;
    }
    const { elapsed, reach } = motion(time, v.shiftCount, v.shiftDirection, v.shiftTime),
      slot = selector(previous, gear, elapsed, v.manual);

    const consoleScale = narrow ? 0.62 : 1;
    stick.scale.setScalar(consoleScale);
    consoleGroup.scale.setScalar(consoleScale);
    if (narrow) {
      const cx = -aspect * 0.133,
        cy = -0.238,
        cz = -0.416;
      consoleGroup.position.set(cx, cy, cz);
      stick.position.set(cx + slot.x * 0.018, cy, cz + slot.z * 0.022);
    } else {
      const cx = -Math.min(0.28, 0.202 * aspect),
        cy = -0.329,
        cz = -0.514;
      consoleGroup.position.set(cx, cy, cz);
      stick.position.set(cx + slot.x * 0.026, cy, cz + slot.z * 0.034);
    }
    stick.rotation.set(0.11 * slot.z, 0, -0.06 * slot.x);

    const activeSlot = gear === 0 ? 'R' : gear === -1 ? 'N' : 'D';
    drawGatePlate(activeSlot, v.manual, v.electric.key !== 'off');

    pilot.update(reach, time);
    views.layout(aspect);
    radio.visible = v.electric.key !== 'off';
    hazard.material.opacity = v.electric.hazard && flashes(v, 1) ? 1 : 0.48;
    gauges.update(v, weather);
  }

  return { root, update, views };
}
