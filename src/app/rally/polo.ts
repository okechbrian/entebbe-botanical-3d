import * as T from 'three';
import type { Kit } from './vehicleBody';

export function poloTrim({ part, plate: customPlate }: Kit) {
  const rubber = '#0b0d11',
    chrome = '#d4d9dd';
  type P = [number, number, number];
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
  // Front V-grille VW roundel & smooth upper-tailgate VW emblem (proud of tailgate skin at z = 1.916!)
  badge(0.632, -1.992, -1, 0.072);
  badge(0.842, 1.916, 1, 0.064);

  const plateText = customPlate || 'EBB 106';
  // Ugandan RHD licence plates:
  // - White front plate on the painted V-nose plinth (y = 0.438, z = -2.019)
  // - Yellow rear plate seated low in the recessed REAR BUMPER pocket below the black rub-strip (y = 0.355)
  for (const [label, x, y, z, w, h] of [
    [plateText, 0, 0.438, -2.019, 0.505, 0.108],
    [plateText, 0, 0.355, 1.962, 0.505, 0.108],
    ['P O L O', -0.355, 0.678, 1.922, 0.172, 0.036],
    ['1.6', 0.375, 0.678, 1.922, 0.106, 0.036],
  ] as const) {
    const c = document.createElement('canvas');
    c.width = 384;
    c.height = 86;
    const ctx = c.getContext('2d')!;
    const plate = x === 0;
    if (plate) {
      ctx.fillStyle = z < 0 ? '#f7f7f2' : '#ffd140';
      ctx.fillRect(0, 0, 384, 86);
      ctx.fillStyle = '#11161c';
      ctx.font = 'bold 71px Arial';
      ctx.textAlign = 'center';
      ctx.fillText(label, 192, 68, 372);
    } else {
      // Transparent background + high-contrast dark-rimmed chrome embossed letters (legible on silver & dark paints)
      ctx.clearRect(0, 0, 384, 86);
      ctx.font = 'bold 66px Arial';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(12,16,22,0.82)';
      for (const [ox, oy] of [[-3, 0], [3, 0], [0, -2], [0, 3], [3, 3]]) {
        ctx.fillText(label, 192 + ox, 65 + oy, 370);
      }
      const grad = ctx.createLinearGradient(0, 12, 0, 72);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.45, '#cfd6dc');
      grad.addColorStop(0.55, '#8f98a2');
      grad.addColorStop(1, '#eef3f7');
      ctx.fillStyle = grad;
      ctx.fillText(label, 192, 65, 370);
    }
    const sign = part(
      new T.PlaneGeometry(w, h),
      plate ? (z < 0 ? '#fffffe' : '#fffffd') : x < 0 ? '#fffefe' : '#feffff',
      x,
      y,
      z,
    );
    sign.rotation.y = z < 0 ? Math.PI : 0;
    const tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    sign.material.map = tex;
    sign.material.polygonOffset = true;
    sign.material.polygonOffsetFactor = -2;
    if (!plate) {
      sign.material.transparent = true;
      sign.material.alphaTest = 0.08;
      sign.material.metalness = 0.78;
      sign.material.roughness = 0.22;
      sign.castShadow = false;
    }
  }
}
