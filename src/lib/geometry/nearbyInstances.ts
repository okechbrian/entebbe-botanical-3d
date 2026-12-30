import type { InstancedMesh } from 'three';

// The GPU sees a compact prefix. Keep the original transforms and tints
// so returning to an area restores the same plants without rebuilding them.
export function nearbyInstances(mesh: InstancedMesh, radius: number) {
  const matrices = mesh.instanceMatrix.array.slice();
  const colors = mesh.instanceColor?.array.slice();
  let lastX = Infinity, lastZ = Infinity;
  return (x: number, z: number) => {
    if ((lastX-x)**2 + (lastZ-z)**2 < 36) return;
    lastX = x;
    lastZ = z;
    let count = 0;
    for (let i = 0; i < matrices.length; i += 16) {
      if ((matrices[i+12]-x)**2 + (matrices[i+14]-z)**2 > radius*radius) continue;
      for (let j = 0; j < 16; j++) mesh.instanceMatrix.array[count*16+j] = matrices[i+j];
      if (colors && mesh.instanceColor) {
        for (let j = 0; j < 3; j++) mesh.instanceColor.array[count*3+j] = colors[i/16*3+j];
      }
      count++;
    }
    mesh.count = count;
    if (!count) return;
    for (const attr of [mesh.instanceMatrix, mesh.instanceColor]) {
      if (!attr) continue;
      attr.clearUpdateRanges();
      attr.addUpdateRange(0, count*attr.itemSize);
      attr.needsUpdate = true;
    }
  };
}
