'use client';

import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { gardensGIS } from '@/lib/gis/data';
import { pointInPolygon2D, sampleElevation } from '@/lib/gis/projection';
import { getProceduralTextures } from '@/lib/textures/proceduralPBR';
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
  const textures = useMemo(() => getProceduralTextures(), []);

  const figTrunkRef = useRef<THREE.InstancedMesh>(null);
  const figCanopyRef = useRef<THREE.InstancedMesh>(null);
  const figCanopyUpperRef = useRef<THREE.InstancedMesh>(null);
  const lianaRef = useRef<THREE.InstancedMesh>(null);

  const palmTrunkRef = useRef<THREE.InstancedMesh>(null);
  const palmCrownRef = useRef<THREE.InstancedMesh>(null);

  const arbTrunkRef = useRef<THREE.InstancedMesh>(null);
  const arbCanopyRef = useRef<THREE.InstancedMesh>(null);

  const shrubRef = useRef<THREE.InstancedMesh>(null);
  const papyrusStemRef = useRef<THREE.InstancedMesh>(null);
  const papyrusHeadRef = useRef<THREE.InstancedMesh>(null);

  const placements = useMemo(() => {
    const rand = createRng(20261898);
    const trees: TreePlacement[] = [];
    const shrubs: { x: number; y: number; z: number; scale: number; rotY: number }[] = [];
    const papyrus: { x: number; y: number; z: number; scale: number }[] = [];

    const maxAttempts = quality === 'ultra' ? 2800 : quality === 'high' ? 1900 : 1100;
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
      if (trailDist < 3.7) continue; // Keep all 3 runner lanes completely clear!

      const y = sampleElevation(x, z, gardensGIS.elevationGrid);
      const inRainforest = z < -50 && x > -55 && x < 220;
      const inMedicinal = x >= -190 && x <= 25 && z >= -50 && z <= 135;
      const inArboretum = z > 125 && x < 230;

      if (trailDist < 7.5 && rand() < 0.55) {
        // Lush understory ferns & medicinal shrubs bordering the paths
        shrubs.push({ x, y, z, scale: 0.7 + rand() * 0.9, rotY: rand() * Math.PI * 2 });
        continue;
      }

      let kind: TreePlacement['kind'] = 'arboretum';
      if (inRainforest) kind = rand() < 0.8 ? 'rainforest_fig' : 'arboretum';
      else if (inArboretum) kind = rand() < 0.5 ? 'palm' : 'arboretum';
      else if (inMedicinal) kind = rand() < 0.45 ? 'medicinal' : 'arboretum';
      else if (x > 180) kind = rand() < 0.55 ? 'palm' : 'arboretum';

      trees.push({
        x,
        y,
        z,
        scale: (kind === 'rainforest_fig' ? 1.15 : 0.85) + rand() * 0.75,
        rotY: rand() * Math.PI * 2,
        kind,
      });
    }

    // Lakeshore Papyrus & Reeds along Lake Victoria coastline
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
      const h = 13 * t.scale;
      dummy.position.set(t.x, t.y + h * 0.45, t.z);
      dummy.rotation.set(0, t.rotY, 0);
      dummy.scale.set(t.scale * 1.1, t.scale, t.scale * 1.1);
      dummy.updateMatrix();
      figTrunkRef.current?.setMatrixAt(i, dummy.matrix);

      dummy.position.set(t.x, t.y + h * 0.92, t.z);
      dummy.scale.set(t.scale * 1.3, t.scale * 0.85, t.scale * 1.3);
      dummy.updateMatrix();
      figCanopyRef.current?.setMatrixAt(i, dummy.matrix);
      color.setHSL(0.32 + (i % 5) * 0.012, 0.56, 0.2 + (i % 4) * 0.03);
      figCanopyRef.current?.setColorAt(i, color);

      dummy.position.set(t.x + Math.sin(t.rotY) * 2.2, t.y + h * 1.1, t.z + Math.cos(t.rotY) * 2.2);
      dummy.scale.set(t.scale * 0.95, t.scale * 0.72, t.scale * 0.95);
      dummy.updateMatrix();
      figCanopyUpperRef.current?.setMatrixAt(i, dummy.matrix);

      // Hanging Tarzan Lianas
      dummy.position.set(t.x + Math.cos(t.rotY) * 3.1, t.y + h * 0.56, t.z + Math.sin(t.rotY) * 3.1);
      dummy.rotation.set(0.06, t.rotY, 0.04);
      dummy.scale.set(1, t.scale * 0.9, 1);
      dummy.updateMatrix();
      lianaRef.current?.setMatrixAt(i, dummy.matrix);
    });
    if (figTrunkRef.current) figTrunkRef.current.instanceMatrix.needsUpdate = true;
    if (figCanopyRef.current) {
      figCanopyRef.current.instanceMatrix.needsUpdate = true;
      if (figCanopyRef.current.instanceColor) figCanopyRef.current.instanceColor.needsUpdate = true;
    }
    if (figCanopyUpperRef.current) figCanopyUpperRef.current.instanceMatrix.needsUpdate = true;
    if (lianaRef.current) lianaRef.current.instanceMatrix.needsUpdate = true;

    // 2. Royal & Oil Palms
    placements.palms.forEach((t, i) => {
      const h = 11.5 * t.scale;
      dummy.position.set(t.x, t.y + h * 0.5, t.z);
      dummy.rotation.set(0.04, t.rotY, 0.03);
      dummy.scale.set(t.scale * 0.85, t.scale, t.scale * 0.85);
      dummy.updateMatrix();
      palmTrunkRef.current?.setMatrixAt(i, dummy.matrix);

      dummy.position.set(t.x, t.y + h * 0.98, t.z);
      dummy.rotation.set(0, t.rotY, 0);
      dummy.scale.set(t.scale * 1.25, t.scale * 0.65, t.scale * 1.25);
      dummy.updateMatrix();
      palmCrownRef.current?.setMatrixAt(i, dummy.matrix);
      color.setHSL(0.28 + (i % 3) * 0.015, 0.62, 0.28);
      palmCrownRef.current?.setColorAt(i, color);
    });
    if (palmTrunkRef.current) palmTrunkRef.current.instanceMatrix.needsUpdate = true;
    if (palmCrownRef.current) {
      palmCrownRef.current.instanceMatrix.needsUpdate = true;
      if (palmCrownRef.current.instanceColor) palmCrownRef.current.instanceColor.needsUpdate = true;
    }

    // 3. Arboretum & Medicinal Shade Trees
    placements.arbs.forEach((t, i) => {
      const h = 8.5 * t.scale;
      dummy.position.set(t.x, t.y + h * 0.45, t.z);
      dummy.rotation.set(0, t.rotY, 0);
      dummy.scale.set(t.scale * 0.9, t.scale, t.scale * 0.9);
      dummy.updateMatrix();
      arbTrunkRef.current?.setMatrixAt(i, dummy.matrix);

      dummy.position.set(t.x, t.y + h * 0.9, t.z);
      dummy.scale.set(t.scale * 1.15, t.scale * 0.85, t.scale * 1.15);
      dummy.updateMatrix();
      arbCanopyRef.current?.setMatrixAt(i, dummy.matrix);
      color.setHSL(0.3 + (i % 6) * 0.015, 0.54, 0.25 + (i % 4) * 0.03);
      arbCanopyRef.current?.setColorAt(i, color);
    });
    if (arbTrunkRef.current) arbTrunkRef.current.instanceMatrix.needsUpdate = true;
    if (arbCanopyRef.current) {
      arbCanopyRef.current.instanceMatrix.needsUpdate = true;
      if (arbCanopyRef.current.instanceColor) arbCanopyRef.current.instanceColor.needsUpdate = true;
    }

    // 4. Ferns & Shrubs
    placements.shrubs.forEach((s, i) => {
      dummy.position.set(s.x, s.y + 0.55 * s.scale, s.z);
      dummy.rotation.set(0, s.rotY, 0);
      dummy.scale.set(s.scale * 1.2, s.scale * 0.75, s.scale * 1.2);
      dummy.updateMatrix();
      shrubRef.current?.setMatrixAt(i, dummy.matrix);
    });
    if (shrubRef.current) shrubRef.current.instanceMatrix.needsUpdate = true;

    // 5. Papyrus Wetland Reeds
    placements.papyrus.forEach((p, i) => {
      dummy.position.set(p.x, p.y + 1.4 * p.scale, p.z);
      dummy.rotation.set(0.05, i * 0.7, 0.04);
      dummy.scale.set(p.scale, p.scale, p.scale);
      dummy.updateMatrix();
      papyrusStemRef.current?.setMatrixAt(i, dummy.matrix);

      dummy.position.set(p.x, p.y + 2.85 * p.scale, p.z);
      dummy.scale.set(p.scale * 1.1, p.scale * 0.65, p.scale * 1.1);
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

  // Subtle ambient breeze oscillation on rainforest canopies
  useFrame(({ clock }) => {
    const sway = Math.sin(clock.elapsedTime * 0.9) * 0.012;
    if (palmCrownRef.current) palmCrownRef.current.rotation.z = sway;
  });

  return (
    <group>
      {/* Giant Rainforest Figs */}
      {placements.figs.length > 0 && (
        <>
          <instancedMesh
            ref={figTrunkRef}
            args={[undefined, undefined, placements.figs.length]}
            castShadow
            receiveShadow
          >
            <cylinderGeometry args={[0.55, 1.35, 13, 8]} />
            <meshStandardMaterial
              map={textures.barkMap}
              bumpMap={textures.barkBump}
              bumpScale={0.18}
              roughness={0.94}
            />
          </instancedMesh>
          <instancedMesh
            ref={figCanopyRef}
            args={[undefined, undefined, placements.figs.length]}
            castShadow
            receiveShadow
          >
            <dodecahedronGeometry args={[5.4, 1]} />
            <meshStandardMaterial roughness={0.86} />
          </instancedMesh>
          <instancedMesh
            ref={figCanopyUpperRef}
            args={[undefined, undefined, placements.figs.length]}
            castShadow
          >
            <dodecahedronGeometry args={[3.9, 1]} />
            <meshStandardMaterial color="#275c2b" roughness={0.88} />
          </instancedMesh>
          <instancedMesh
            ref={lianaRef}
            args={[undefined, undefined, placements.figs.length]}
          >
            <cylinderGeometry args={[0.05, 0.07, 9, 5]} />
            <meshStandardMaterial color="#486332" roughness={0.9} />
          </instancedMesh>
        </>
      )}

      {/* Royal & Oil Palms */}
      {placements.palms.length > 0 && (
        <>
          <instancedMesh
            ref={palmTrunkRef}
            args={[undefined, undefined, placements.palms.length]}
            castShadow
          >
            <cylinderGeometry args={[0.24, 0.42, 11.5, 7]} />
            <meshStandardMaterial color="#7d6c58" roughness={0.92} />
          </instancedMesh>
          <instancedMesh
            ref={palmCrownRef}
            args={[undefined, undefined, placements.palms.length]}
            castShadow
          >
            <coneGeometry args={[3.6, 2.4, 7]} />
            <meshStandardMaterial roughness={0.78} />
          </instancedMesh>
        </>
      )}

      {/* Arboretum & Medicinal Shade Trees */}
      {placements.arbs.length > 0 && (
        <>
          <instancedMesh
            ref={arbTrunkRef}
            args={[undefined, undefined, placements.arbs.length]}
            castShadow
            receiveShadow
          >
            <cylinderGeometry args={[0.28, 0.56, 8.5, 7]} />
            <meshStandardMaterial
              map={textures.barkMap}
              bumpMap={textures.barkBump}
              bumpScale={0.12}
              roughness={0.92}
            />
          </instancedMesh>
          <instancedMesh
            ref={arbCanopyRef}
            args={[undefined, undefined, placements.arbs.length]}
            castShadow
            receiveShadow
          >
            <icosahedronGeometry args={[3.8, 1]} />
            <meshStandardMaterial roughness={0.84} />
          </instancedMesh>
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
            args={[undefined, undefined, placements.papyrus.length]}
          >
            <sphereGeometry args={[0.45, 6, 5]} />
            <meshStandardMaterial color="#7ba644" roughness={0.82} />
          </instancedMesh>
        </>
      )}

      {/* Rainforest Canopy Sunbeams (Ultra / High quality) */}
      {quality !== 'balanced' &&
        sunShaftPositions.map(([sx, sy, sz], idx) => (
          <mesh key={idx} position={[sx, sy, sz]} rotation={[0.18, 0, -0.22]}>
            <cylinderGeometry args={[1.8, 7.5, 28, 12, 1, true]} />
            <meshBasicMaterial
              color="#fff4c8"
              transparent
              opacity={0.075}
              depthWrite={false}
              side={THREE.DoubleSide}
            />
          </mesh>
        ))}
    </group>
  );
}
