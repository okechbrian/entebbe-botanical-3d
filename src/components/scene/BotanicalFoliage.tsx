'use client';

import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { gardensGIS } from '@/lib/gis/data';
import { pointInPolygon2D, sampleElevation } from '@/lib/gis/projection';
import { getProceduralTextures } from '@/lib/textures/proceduralPBR';
import {
  applyWindSwayShader,
  createButtressTrunkGeometry,
  createCurvedPalmTrunkGeometry,
  createHardwoodCanopyGeometry,
  createHardwoodTrunkGeometry,
  createMultiLobeCanopyGeometry,
  createPalmCrownGeometry,
  createPapyrusUmbelGeometry,
  windUniforms,
} from '@/lib/geometry/botanicalGeometries';
import { useGardenStore } from '@/lib/store/useGardenStore';

function createRng(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function minDistToTrails(x: number, z: number): number {
  let minD = Infinity;
  for (const edge of gardensGIS.edges) {
    const pts = edge.points;
    for (let i = 0; i < pts.length - 1; i++) {
      const ax = pts[i][0];
      const az = pts[i][1];
      const bx = pts[i + 1][0];
      const bz = pts[i + 1][1];
      const vx = bx - ax;
      const vz = bz - az;
      const lenSq = vx * vx + vz * vz;
      const t = lenSq < 1e-6 ? 0 : Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / lenSq));
      const d = Math.hypot(x - (ax + t * vx), z - (az + t * vz));
      if (d < minD) minD = d;
    }
  }
  return minD;
}

interface TreePlacement {
  x: number;
  y: number;
  z: number;
  scale: number;
  rotY: number;
  kind: 'rainforest_fig' | 'palm' | 'arboretum' | 'medicinal';
}

export function BotanicalFoliage() {
  const quality = useGardenStore((s) => s.quality);
  const timeOfDay = useGardenStore((s) => s.timeOfDay);
  const textures = useMemo(() => getProceduralTextures(), []);

  const figTrunkRef = useRef<THREE.InstancedMesh>(null);
  const figCanopyRef = useRef<THREE.InstancedMesh>(null);
  const lianaRef = useRef<THREE.InstancedMesh>(null);

  const palmTrunkRef = useRef<THREE.InstancedMesh>(null);
  const palmCrownRef = useRef<THREE.InstancedMesh>(null);

  const arbTrunkRef = useRef<THREE.InstancedMesh>(null);
  const arbCanopyRef = useRef<THREE.InstancedMesh>(null);

  const shrubRef = useRef<THREE.InstancedMesh>(null);
  const papyrusStemRef = useRef<THREE.InstancedMesh>(null);
  const papyrusHeadRef = useRef<THREE.InstancedMesh>(null);

  // Sculpted organic botanical geometries + GPU wind-sway materials
  const assets = useMemo(() => {
    const figTrunkGeo = createButtressTrunkGeometry();
    const figCanopyGeo = createMultiLobeCanopyGeometry();
    const palmTrunkGeo = createCurvedPalmTrunkGeometry();
    const palmCrownGeo = createPalmCrownGeometry();
    const arbTrunkGeo = createHardwoodTrunkGeometry();
    const arbCanopyGeo = createHardwoodCanopyGeometry();
    const papyrusHeadGeo = createPapyrusUmbelGeometry();

    const figCanopyMat = new THREE.MeshStandardMaterial({ roughness: 0.84 });
    applyWindSwayShader(figCanopyMat, 0.24);

    const palmCrownMat = new THREE.MeshStandardMaterial({
      roughness: 0.72,
      side: THREE.DoubleSide,
    });
    applyWindSwayShader(palmCrownMat, 0.34);

    const arbCanopyMat = new THREE.MeshStandardMaterial({ roughness: 0.82 });
    applyWindSwayShader(arbCanopyMat, 0.2);

    const papyrusMat = new THREE.MeshStandardMaterial({
      color: '#7ba644',
      roughness: 0.8,
    });
    applyWindSwayShader(papyrusMat, 0.28);

    const lianaMat = new THREE.MeshStandardMaterial({
      color: '#486332',
      roughness: 0.9,
    });
    applyWindSwayShader(lianaMat, 0.18);

    return {
      figTrunkGeo,
      figCanopyGeo,
      palmTrunkGeo,
      palmCrownGeo,
      arbTrunkGeo,
      arbCanopyGeo,
      papyrusHeadGeo,
      figCanopyMat,
      palmCrownMat,
      arbCanopyMat,
      papyrusMat,
      lianaMat,
    };
  }, []);

  useEffect(() => {
    return () => {
      assets.figTrunkGeo.dispose();
      assets.figCanopyGeo.dispose();
      assets.palmTrunkGeo.dispose();
      assets.palmCrownGeo.dispose();
      assets.arbTrunkGeo.dispose();
      assets.arbCanopyGeo.dispose();
      assets.papyrusHeadGeo.dispose();
      assets.figCanopyMat.dispose();
      assets.palmCrownMat.dispose();
      assets.arbCanopyMat.dispose();
      assets.papyrusMat.dispose();
      assets.lianaMat.dispose();
    };
  }, [assets]);

  const placements = useMemo(() => {
    const rand = createRng(20261898);
    const trees: TreePlacement[] = [];
    const shrubs: { x: number; y: number; z: number; scale: number; rotY: number }[] = [];
    const papyrus: { x: number; y: number; z: number; scale: number }[] = [];

    const maxAttempts = quality === 'ultra' ? 2100 : quality === 'high' ? 1250 : 680;
    const minShoreDist = 4.2;

    const shoreXAtZ = (z: number) => {
      let bestX = 280;
      let bestDz = Infinity;
      for (const p of gardensGIS.shoreline) {
        const dz = Math.abs(p[1] - z);
        if (dz < bestDz) {
          bestDz = dz;
          bestX = p[0];
        }
      }
      return bestX;
    };

    for (let i = 0; i < maxAttempts; i++) {
      const x = -280 + rand() * 820;
      const z = -540 + rand() * 1080;
      if (!pointInPolygon2D(x, z, gardensGIS.parkBoundary)) continue;
      if (x > shoreXAtZ(z) - minShoreDist) continue;

      const trailDist = minDistToTrails(x, z);
      if (trailDist < 3.7) continue;

      const y = sampleElevation(x, z, gardensGIS.elevationGrid);
      const inRainforest = z < -50 && x > -55 && x < 220;
      const inMedicinal = x >= -190 && x <= 25 && z >= -50 && z <= 135;
      const inArboretum = z > 125 && x < 230;

      if (trailDist < 7.5 && rand() < 0.55) {
        shrubs.push({ x, y, z, scale: 0.7 + rand() * 0.9, rotY: rand() * Math.PI * 2 });
        continue;
      }

      let kind: TreePlacement['kind'] = 'arboretum';
      if (inRainforest) kind = rand() < 0.8 ? 'rainforest_fig' : 'arboretum';
      else if (inArboretum) kind = rand() < 0.52 ? 'palm' : 'arboretum';
      else if (inMedicinal) kind = rand() < 0.45 ? 'medicinal' : 'arboretum';
      else if (x > 180) kind = rand() < 0.58 ? 'palm' : 'arboretum';

      trees.push({
        x,
        y,
        z,
        scale: (kind === 'rainforest_fig' ? 1.12 : 0.88) + rand() * 0.72,
        rotY: rand() * Math.PI * 2,
        kind,
      });
    }

    const reedStep = quality === 'balanced' ? 3 : 1;
    for (let i = 0; i < gardensGIS.shoreline.length; i += reedStep) {
      const p = gardensGIS.shoreline[i];
      if (p[1] < -550 || p[1] > 560) continue;
      const clusterCount = quality === 'ultra' ? 6 : 3;
      for (let c = 0; c < clusterCount; c++) {
        const px = p[0] - 2 + (rand() - 0.5) * 9;
        const pz = p[1] + (rand() - 0.5) * 9;
        const py = Math.max(0.05, sampleElevation(px, pz, gardensGIS.elevationGrid) - 0.2);
        papyrus.push({ x: px, y: py, z: pz, scale: 0.8 + rand() * 0.75 });
      }
    }

    return {
      figs: trees.filter((t) => t.kind === 'rainforest_fig'),
      palms: trees.filter((t) => t.kind === 'palm'),
      arbs: trees.filter((t) => t.kind === 'arboretum' || t.kind === 'medicinal'),
      shrubs,
      papyrus,
    };
  }, [quality]);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    // 1. Giant Rainforest Buttress Figs + Hanging Lianas
    placements.figs.forEach((t, i) => {
      dummy.position.set(t.x, t.y - 0.25, t.z);
      dummy.rotation.set(0, t.rotY, 0);
      dummy.scale.set(t.scale, t.scale, t.scale);
      dummy.updateMatrix();
      figTrunkRef.current?.setMatrixAt(i, dummy.matrix);

      dummy.position.set(t.x, t.y + 11.8 * t.scale, t.z);
      dummy.scale.set(t.scale * 1.1, t.scale * 0.95, t.scale * 1.1);
      dummy.updateMatrix();
      figCanopyRef.current?.setMatrixAt(i, dummy.matrix);
      color.setHSL(0.32 + (i % 5) * 0.012, 0.56, 0.2 + (i % 4) * 0.032);
      figCanopyRef.current?.setColorAt(i, color);

      dummy.position.set(
        t.x + Math.cos(t.rotY) * 2.8 * t.scale,
        t.y + 7.2 * t.scale,
        t.z + Math.sin(t.rotY) * 2.8 * t.scale
      );
      dummy.rotation.set(0.05, t.rotY, 0.04);
      dummy.scale.set(1, t.scale * 0.9, 1);
      dummy.updateMatrix();
      lianaRef.current?.setMatrixAt(i, dummy.matrix);
    });
    if (figTrunkRef.current) figTrunkRef.current.instanceMatrix.needsUpdate = true;
    if (figCanopyRef.current) {
      figCanopyRef.current.instanceMatrix.needsUpdate = true;
      if (figCanopyRef.current.instanceColor) figCanopyRef.current.instanceColor.needsUpdate = true;
    }
    if (lianaRef.current) lianaRef.current.instanceMatrix.needsUpdate = true;

    // 2. Curved Royal & Oil Palms with Arched Fronds
    placements.palms.forEach((t, i) => {
      dummy.position.set(t.x, t.y - 0.15, t.z);
      dummy.rotation.set(0, t.rotY, 0);
      dummy.scale.set(t.scale, t.scale, t.scale);
      dummy.updateMatrix();
      palmTrunkRef.current?.setMatrixAt(i, dummy.matrix);

      // Crown sits at tip of curved palm trunk (0.15, 11.2, 0.1) rotated by rotY
      const cosR = Math.cos(t.rotY);
      const sinR = Math.sin(t.rotY);
      const tipX = (0.15 * cosR + 0.1 * sinR) * t.scale;
      const tipZ = (-0.15 * sinR + 0.1 * cosR) * t.scale;
      dummy.position.set(t.x + tipX, t.y + 11.0 * t.scale, t.z + tipZ);
      dummy.rotation.set(0, t.rotY, 0);
      dummy.scale.set(t.scale, t.scale, t.scale);
      dummy.updateMatrix();
      palmCrownRef.current?.setMatrixAt(i, dummy.matrix);
      color.setHSL(0.28 + (i % 4) * 0.015, 0.62, 0.27 + (i % 3) * 0.03);
      palmCrownRef.current?.setColorAt(i, color);
    });
    if (palmTrunkRef.current) palmTrunkRef.current.instanceMatrix.needsUpdate = true;
    if (palmCrownRef.current) {
      palmCrownRef.current.instanceMatrix.needsUpdate = true;
      if (palmCrownRef.current.instanceColor) palmCrownRef.current.instanceColor.needsUpdate = true;
    }

    // 3. Forked Arboretum & Medicinal Shade Trees
    placements.arbs.forEach((t, i) => {
      dummy.position.set(t.x, t.y - 0.15, t.z);
      dummy.rotation.set(0, t.rotY, 0);
      dummy.scale.set(t.scale, t.scale, t.scale);
      dummy.updateMatrix();
      arbTrunkRef.current?.setMatrixAt(i, dummy.matrix);

      dummy.position.set(t.x, t.y + 8.3 * t.scale, t.z);
      dummy.scale.set(t.scale, t.scale, t.scale);
      dummy.updateMatrix();
      arbCanopyRef.current?.setMatrixAt(i, dummy.matrix);
      color.setHSL(0.3 + (i % 6) * 0.015, 0.54, 0.24 + (i % 4) * 0.03);
      arbCanopyRef.current?.setColorAt(i, color);
    });
    if (arbTrunkRef.current) arbTrunkRef.current.instanceMatrix.needsUpdate = true;
    if (arbCanopyRef.current) {
      arbCanopyRef.current.instanceMatrix.needsUpdate = true;
      if (arbCanopyRef.current.instanceColor) arbCanopyRef.current.instanceColor.needsUpdate = true;
    }

    // 4. Ferns & Medicinal Shrubs
    placements.shrubs.forEach((s, i) => {
      dummy.position.set(s.x, s.y + 0.45 * s.scale, s.z);
      dummy.rotation.set(0, s.rotY, 0);
      dummy.scale.set(s.scale * 1.2, s.scale * 0.68, s.scale * 1.2);
      dummy.updateMatrix();
      shrubRef.current?.setMatrixAt(i, dummy.matrix);
    });
    if (shrubRef.current) shrubRef.current.instanceMatrix.needsUpdate = true;

    // 5. Papyrus Wetland Reeds with Umbel Tufts
    placements.papyrus.forEach((p, i) => {
      dummy.position.set(p.x, p.y + 1.4 * p.scale, p.z);
      dummy.rotation.set(0.05, i * 0.7, 0.04);
      dummy.scale.set(p.scale, p.scale, p.scale);
      dummy.updateMatrix();
      papyrusStemRef.current?.setMatrixAt(i, dummy.matrix);

      dummy.position.set(p.x, p.y + 2.85 * p.scale, p.z);
      dummy.rotation.set(0, i * 1.1, 0);
      dummy.scale.set(p.scale, p.scale, p.scale);
      dummy.updateMatrix();
      papyrusHeadRef.current?.setMatrixAt(i, dummy.matrix);
    });
    if (papyrusStemRef.current) papyrusStemRef.current.instanceMatrix.needsUpdate = true;
    if (papyrusHeadRef.current) papyrusHeadRef.current.instanceMatrix.needsUpdate = true;
  }, [placements]);

  const sunShaftPositions = useMemo(
    () => [
      [35, 16, -110],
      [75, 16, -150],
      [15, 16, -180],
      [105, 16, -95],
    ],
    []
  );

  // Advance shared GPU wind-sway clock uniform
  useFrame(({ clock }) => {
    windUniforms.uTime.value = clock.elapsedTime;
  });

  const shaftColor =
    timeOfDay === 'sunset' ? '#ffb870' : timeOfDay === 'morning' ? '#ffe8c2' : '#fff4c8';

  return (
    <group>
      {/* Giant Rainforest Buttress Figs */}
      {placements.figs.length > 0 && (
        <>
          <instancedMesh
            ref={figTrunkRef}
            args={[assets.figTrunkGeo, undefined, placements.figs.length]}
            castShadow={quality === 'ultra'}
            receiveShadow={quality === 'ultra'}
          >
            <meshStandardMaterial
              map={textures.barkMap}
              bumpMap={textures.barkBump}
              bumpScale={0.18}
              roughness={0.94}
            />
          </instancedMesh>
          <instancedMesh
            ref={figCanopyRef}
            args={[assets.figCanopyGeo, assets.figCanopyMat, placements.figs.length]}
            castShadow={quality === 'ultra'}
            receiveShadow={quality === 'ultra'}
          />
          <instancedMesh
            ref={lianaRef}
            args={[undefined, assets.lianaMat, placements.figs.length]}
          >
            <cylinderGeometry args={[0.045, 0.065, 9, 5]} />
          </instancedMesh>
        </>
      )}

      {/* Curved Royal & Oil Palms with Arched Fronds */}
      {placements.palms.length > 0 && (
        <>
          <instancedMesh
            ref={palmTrunkRef}
            args={[assets.palmTrunkGeo, undefined, placements.palms.length]}
            castShadow={quality === 'ultra'}
          >
            <meshStandardMaterial color="#85715c" roughness={0.92} />
          </instancedMesh>
          <instancedMesh
            ref={palmCrownRef}
            args={[assets.palmCrownGeo, assets.palmCrownMat, placements.palms.length]}
            castShadow={quality === 'ultra'}
          />
        </>
      )}

      {/* Forked Arboretum & Medicinal Shade Trees */}
      {placements.arbs.length > 0 && (
        <>
          <instancedMesh
            ref={arbTrunkRef}
            args={[assets.arbTrunkGeo, undefined, placements.arbs.length]}
            castShadow={quality === 'ultra'}
            receiveShadow={quality === 'ultra'}
          >
            <meshStandardMaterial
              map={textures.barkMap}
              bumpMap={textures.barkBump}
              bumpScale={0.12}
              roughness={0.92}
            />
          </instancedMesh>
          <instancedMesh
            ref={arbCanopyRef}
            args={[assets.arbCanopyGeo, assets.arbCanopyMat, placements.arbs.length]}
            castShadow={quality === 'ultra'}
            receiveShadow={quality === 'ultra'}
          />
        </>
      )}

      {/* Ferns & Medicinal Shrubs */}
      {placements.shrubs.length > 0 && (
        <instancedMesh
          ref={shrubRef}
          args={[undefined, undefined, placements.shrubs.length]}
          receiveShadow
        >
          <dodecahedronGeometry args={[1.05, 1]} />
          <meshStandardMaterial color="#3c7a38" roughness={0.88} />
        </instancedMesh>
      )}

      {/* Lake Victoria Papyrus Wetland Reeds */}
      {placements.papyrus.length > 0 && (
        <>
          <instancedMesh
            ref={papyrusStemRef}
            args={[undefined, undefined, placements.papyrus.length]}
          >
            <cylinderGeometry args={[0.04, 0.07, 2.8, 5]} />
            <meshStandardMaterial color="#588c3b" roughness={0.85} />
          </instancedMesh>
          <instancedMesh
            ref={papyrusHeadRef}
            args={[assets.papyrusHeadGeo, assets.papyrusMat, placements.papyrus.length]}
          />
        </>
      )}

      {/* Rainforest Canopy Sunbeams */}
      {quality !== 'balanced' &&
        sunShaftPositions.map(([sx, sy, sz], idx) => (
          <mesh key={idx} position={[sx, sy, sz]} rotation={[0.18, 0, -0.22]}>
            <cylinderGeometry args={[1.8, 7.5, 28, 12, 1, true]} />
            <meshBasicMaterial
              color={shaftColor}
              transparent
              opacity={timeOfDay === 'sunset' ? 0.11 : 0.075}
              depthWrite={false}
              side={THREE.DoubleSide}
            />
          </mesh>
        ))}
    </group>
  );
}
