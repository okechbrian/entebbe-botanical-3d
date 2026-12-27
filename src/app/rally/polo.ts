import * as T from 'three';
import type { Kit } from './vehicleBody';

export function poloTrim({ part, paint }: Kit) {
  const rubber = '#0b0d11',
    chrome = '#d4d9dd';
  function bar(a: P, b: P, width: number, color: string) {
    const d = new T.Vector3(...b).sub(new T.Vector3(...a));
    const p = new T.Vector3(...a).addScaledVector(d, 0.5);
    part(
      new T.CylinderGeometry(width, width, d.length(), 8),
      color,
      p.x,
      p.y,
      p.z,
    ).quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize());
  }
  type P = [number, number, number];
  function disk(x: number, y: number, z: number, r: number, color: string) {
    const m = part(new T.CylinderGeometry(r, r, 0.012, 32), color, x, y, z);
    m.rotation.x = Math.PI / 2;
    return m;
  }
  function badge(y: number, z: number, dir: number, r: number) {
    disk(0, y, z, r, rubber);
    part(new T.TorusGeometry(r, 0.006, 6, 36), chrome, 0, y, z + dir * 0.008);
    const point = (u: number, v: number): P => [r * u, y + r * v, z + dir * 0.009];
    for (const s of [-1, 1]) {
      bar(point(0.47 * s, 0.86), point(0, 0.07), r * 0.081, chrome);
      bar(point(0.89 * s, 0.36), point(0.38 * s, -0.86), r * 0.08, chrome);
      bar(point(0.38 * s, -0.86), point(0, -0.13), r * 0.08, chrome);
    }
  }
  badge(0.649, -1.995, -1, 0.079);
  badge(0.837, 1.966, 1, 0.063);
  for (const [label, x, y, z, w, h] of [
    ['EBB 106', 0, 0.474, -2.009, 0.509, 0.111],
    ['EBB 106', 0, 0.647, 1.971, 0.51, 0.11],
    ['P O L O', -0.36, 0.643, 1.963, 0.166, 0.037],
    ['1.6', 0.405, 0.644, 1.968, 0.102, 0.038],
  ] as const) {
    const c = document.createElement('canvas');
    c.width = 384;
    c.height = 86;
    const ctx = c.getContext('2d')!;
    const plate = x === 0;
    ctx.fillStyle = plate ? (z < 0 ? '#f7f7f2' : '#ffd140') : paint;
    ctx.fillRect(0, 0, 384, 86);
    ctx.fillStyle = plate ? '#11161c' : '#f8faff';
    ctx.font = 'bold 71px Arial';
    ctx.textAlign = 'center';
    ctx.fillText(label, 192, 68, 372);
    const sign = part(
      new T.PlaneGeometry(w, h),
      plate ? (z < 0 ? '#fffffe' : '#fffffd') : x < 0 ? '#fffefe' : '#feffff',
      x,
      y,
      z,
    );
    sign.rotation.y = z < 0 ? Math.PI : 0;
    sign.material.map = new T.CanvasTexture(c);
    sign.material.map.colorSpace = T.SRGBColorSpace;
  }
}
