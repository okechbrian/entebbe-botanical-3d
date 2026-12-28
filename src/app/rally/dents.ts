import * as T from 'three';
import type { Damage } from './damage';

// Deform the already batched body meshes only on impact. Use the same displacement
// field across trim, shell and lenses so adjacent parts stay together.
export function crumple(body: T.Group, creaseScale = 1) {
  let last = 0;
  const originals = new Map<T.BufferGeometry, Float32Array>();
  return (damage: Damage) => {
    if (last === damage.revision) return;
    last = damage.revision;
    const [fl, fr, l, r, rl, rr] = damage.panels;
    for (const node of body.children) {
      if (!(node instanceof T.Mesh) || node.material.isMeshBasicMaterial) continue;
      const geo: T.BufferGeometry = node.geometry,
        pos = geo.getAttribute('position');
      let base = originals.get(geo);
      if (!base) {
        base = new Float32Array(pos.array);
        originals.set(geo, base);
      }
      for (let i = 0; i < pos.count; i++) {
        const x = base[i * 3],
          y = base[i * 3 + 1],
          z = base[i * 3 + 2];
        const right = T.MathUtils.smoothstep(x, -0.82, 0.82);
        const front = T.MathUtils.smoothstep(-z, 0.85, 2.25) * T.MathUtils.lerp(fl, fr, right);
        const rear = T.MathUtils.smoothstep(z, 0.95, 2.16) * T.MathUtils.lerp(rl, rr, right);
        const side =
          T.MathUtils.smoothstep(Math.abs(x), 0.55, 0.93) *
          T.MathUtils.lerp(l, r, right) *
          (1 - T.MathUtils.smoothstep(Math.abs(z), 0.45, 1.65));
        const low = 1 - T.MathUtils.smoothstep(y, 0.85, 1.35);
        // Dense grilles and lettering need a gentler ripple than the low-poly shells.
        const crease = creaseScale * Math.sin(11 * x + 6 * z) * Math.cos(13 * y - z * 3);
        const crush = low * (front + rear + side);
        pos.setXYZ(
          i,
          x - Math.sign(x) * low * (side * (0.21 + 0.06 * crease) + 0.055 * (front + rear)),
          y + crush * (0.08 * crease + 0.09 * Math.sin(5 * z + 3 * x)),
          z + (front - rear) * low * (0.18 + 0.18 * creaseScale + 0.08 * crease),
        );
      }
      pos.needsUpdate = true;
      geo.computeVertexNormals();
    }
  };
}
