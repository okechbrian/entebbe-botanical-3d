import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const windUniforms = {
  uTime: { value: 0 },
};

function normalizeGeo(raw: THREE.BufferGeometry): THREE.BufferGeometry {
  const geo = raw.index ? raw.toNonIndexed() : raw.clone();
  if (!geo.attributes.normal) geo.computeVertexNormals();
  if (!geo.attributes.uv) {
    const count = geo.attributes.position.count;
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  // Keep only position, normal, uv so mergeGeometries never fails on mismatched attributes
  for (const key of Object.keys(geo.attributes)) {
    if (key !== 'position' && key !== 'normal' && key !== 'uv') {
      geo.deleteAttribute(key);
    }
  }
  return geo;
}

function safeMerge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const normalized = parts.map(normalizeGeo);
  const merged = mergeGeometries(normalized, false);
  normalized.forEach((g) => g.dispose());
  parts.forEach((g) => g.dispose());
  if (!merged) {
    return new THREE.BoxGeometry(1, 1, 1);
  }
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Giant Rainforest Buttress Fig trunk with flared radial root fins and forked upper limbs.
 * Base sits at y = 0, top reaches y = 12.5.
 */
export function createButtressTrunkGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // Main ribbed trunk
  const main = new THREE.CylinderGeometry(0.58, 1.05, 11.5, 9, 3);
  main.translate(0, 5.75, 0);
  parts.push(main);

  // 5 flared buttress roots around base (wider at ground, tapering into trunk)
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2;
    const fin = new THREE.BoxGeometry(0.26, 3.8, 1.65);
    fin.rotateX(-0.34);
    fin.translate(0, 1.45, 0.85);
    fin.rotateY(angle);
    parts.push(fin);
  }

  // 3 forked upper primary limbs
  for (let i = 0; i < 3; i++) {
    const angle = (i / 3) * Math.PI * 2 + 0.4;
    const limb = new THREE.CylinderGeometry(0.22, 0.42, 4.2, 6);
    limb.rotateZ(0.55);
    limb.translate(1.25, 10.6, 0);
    limb.rotateY(angle);
    parts.push(limb);
  }

  return safeMerge(parts);
}

/**
 * Multi-lobe organic tropical rainforest canopy cluster.
 * Centered around y = 0 (placed at top of trunk).
 */
export function createMultiLobeCanopyGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const lobes: [number, number, number, number, number][] = [
    [0, 0.8, 0, 4.6, 0.65],
    [2.9, -0.2, 1.4, 3.3, 0.62],
    [-2.8, 0.1, 1.6, 3.4, 0.66],
    [0.6, -0.3, -3.0, 3.5, 0.64],
    [-1.8, 1.6, -1.6, 2.8, 0.72],
  ];

  for (const [x, y, z, r, squashY] of lobes) {
    const g = new THREE.IcosahedronGeometry(r, 1);
    g.scale(1.05, squashY, 1.0);
    g.translate(x, y, z);
    parts.push(g);
  }

  return safeMerge(parts);
}

/**
 * Curved, tapered Royal/Oil Palm trunk. Base at y = 0, crown at y = 11.2.
 */
export function createCurvedPalmTrunkGeometry(): THREE.BufferGeometry {
  const curve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.55, 5.8, 0.25),
    new THREE.Vector3(0.15, 11.2, 0.1)
  );
  const tube = new THREE.TubeGeometry(curve, 12, 0.3, 7, false);
  const pos = tube.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const t = Math.max(0, Math.min(1, y / 11.2));
    // Taper trunk from base (1.35x) to crown (0.65x) with subtle ring ridges
    const ring = 1 + Math.sin(t * 42) * 0.04;
    const scale = (1.35 - t * 0.68) * ring;
    const cx = curve.getPoint(t).x;
    const cz = curve.getPoint(t).z;
    pos.setX(i, cx + (pos.getX(i) - cx) * scale);
    pos.setZ(i, cz + (pos.getZ(i) - cz) * scale);
  }
  tube.computeVertexNormals();
  return tube;
}

/**
 * 11 arched, drooping pinnate palm fronds radiating from the crown shaft.
 */
export function createPalmCrownGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const frondCount = 11;

  for (let i = 0; i < frondCount; i++) {
    const angle = (i / frondCount) * Math.PI * 2;
    const tierPitch = i % 2 === 0 ? 0.18 : -0.14;
    const length = i % 2 === 0 ? 4.4 : 3.8;

    // Build an arched, tapered palm frond blade with 5 segments
    const segs = 5;
    const frond = new THREE.PlaneGeometry(1.15, length, 2, segs);
    const pos = frond.attributes.position;
    for (let v = 0; v < pos.count; v++) {
      const lx = pos.getX(v);
      const ly = pos.getY(v) + length * 0.5; // 0 at stem base -> length at tip
      const t = Math.max(0, Math.min(1, ly / length));
      // Taper width toward tip & base
      const widthProfile = Math.sin(Math.pow(t, 0.72) * Math.PI);
      const archY = Math.sin(t * Math.PI * 0.85) * 1.1 - t * t * 1.65;
      // V-fold leaf cross section
      const foldY = -Math.abs(lx) * 0.18;
      pos.setX(v, lx * widthProfile);
      pos.setY(v, archY + foldY);
      pos.setZ(v, ly);
    }
    frond.rotateX(tierPitch);
    frond.rotateY(angle);
    frond.computeVertexNormals();
    parts.push(frond);
  }

  return safeMerge(parts);
}

/**
 * Forked arboretum / medicinal hardwood trunk. Base at y = 0, top at y = 8.4.
 */
export function createHardwoodTrunkGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const main = new THREE.CylinderGeometry(0.28, 0.54, 6.8, 7);
  main.translate(0, 3.4, 0);
  parts.push(main);

  for (let i = 0; i < 3; i++) {
    const angle = (i / 3) * Math.PI * 2;
    const branch = new THREE.CylinderGeometry(0.14, 0.24, 3.0, 6);
    branch.rotateZ(0.48);
    branch.translate(0.75, 7.2, 0);
    branch.rotateY(angle);
    parts.push(branch);
  }
  return safeMerge(parts);
}

/**
 * Layered arboretum hardwood canopy clusters.
 */
export function createHardwoodCanopyGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const lobes: [number, number, number, number][] = [
    [0, 0.7, 0, 3.2],
    [2.1, -0.1, 0.9, 2.3],
    [-1.9, 0.1, 1.3, 2.4],
    [0.1, 0.2, -2.1, 2.3],
  ];
  for (const [x, y, z, r] of lobes) {
    const g = new THREE.IcosahedronGeometry(r, 1);
    g.scale(1.05, 0.76, 1.05);
    g.translate(x, y, z);
    parts.push(g);
  }
  return safeMerge(parts);
}

/**
 * Radiating Cyperus papyrus wetland umbel tuft.
 */
export function createPapyrusUmbelGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 7; i++) {
    const angle = (i / 7) * Math.PI * 2;
    const bract = new THREE.ConeGeometry(0.08, 0.85, 4);
    bract.rotateZ(1.05);
    bract.translate(0.32, 0.08, 0);
    bract.rotateY(angle);
    parts.push(bract);
  }
  return safeMerge(parts);
}

/**
 * Inject lightweight GPU vertex wind-sway into any MeshStandardMaterial used on InstancedMesh foliage.
 */
export function applyWindSwayShader(
  material: THREE.MeshStandardMaterial,
  strength = 0.22
): void {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = windUniforms.uTime;
    shader.uniforms.uWindStrength = { value: strength };
    shader.vertexShader = shader.vertexShader.replace(
      '#include <common>',
      `#include <common>
      uniform float uTime;
      uniform float uWindStrength;`
    );
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec3 instPos = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
      #else
        vec3 instPos = vec3(0.0);
      #endif
      float windPhase = uTime * 1.45 + instPos.x * 0.07 + instPos.z * 0.05;
      float swayFactor = clamp((position.y + 1.5) * 0.22, 0.0, 1.6);
      transformed.x += sin(windPhase + position.z * 0.4) * uWindStrength * swayFactor;
      transformed.z += cos(windPhase * 0.85 + position.x * 0.4) * uWindStrength * 0.7 * swayFactor;`
    );
  };
  material.customProgramCacheKey = () => `ebg-wind-sway-${strength.toFixed(2)}`;
  material.needsUpdate = true;
}
