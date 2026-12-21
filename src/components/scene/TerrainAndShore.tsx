'use client';

import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { useFrame } from '@react-three/fiber';
import { useTexture } from '@react-three/drei';
import { gardensGIS, satelliteMeta } from '@/lib/gis/data';
import { pointInPolygon2D, sampleElevation } from '@/lib/gis/projection';
import { getProceduralTextures } from '@/lib/textures/proceduralPBR';
import { useGardenStore } from '@/lib/store/useGardenStore';

function buildShorelineEastXLookup(): (z: number) => number {
  const pts = gardensGIS.shoreline;
  return (z: number) => {
    let bestX = 280;
    let bestDz = Infinity;
    for (let i = 0; i < pts.length; i++) {
      const dz = Math.abs(pts[i][1] - z);
      if (dz < bestDz) {
        bestDz = dz;
        bestX = pts[i][0];
      }
    }
    return bestX;
  };
}

export function TerrainAndShore() {
  const mode = useGardenStore((s) => s.mode);
  const quality = useGardenStore((s) => s.quality);
  const weather = useGardenStore((s) => s.weather);
  const timeOfDay = useGardenStore((s) => s.timeOfDay);
  const satelliteEnabled = useGardenStore((s) => s.satelliteEnabled);

  const textures = useMemo(() => getProceduralTextures(), []);
  const satelliteTexture = useTexture('/textures/entebbe-satellite.jpg');
  const waterMatRef = useRef<THREE.MeshStandardMaterial | null>(null);

  useEffect(() => {
    satelliteTexture.colorSpace = THREE.SRGBColorSpace;
    satelliteTexture.anisotropy = 8;
    satelliteTexture.needsUpdate = true;
  }, [satelliteTexture]);

  // 1. Displaced DEM terrain geometry aligned 1:1 with the Esri World Imagery satellite mosaic bounds
  const terrainGeometry = useMemo(() => {
    const segs = quality === 'ultra' ? 128 : 84;
    const width = satelliteMeta.maxX - satelliteMeta.minX;
    const depth = satelliteMeta.maxZ - satelliteMeta.minZ;
    const centerX = (satelliteMeta.minX + satelliteMeta.maxX) / 2;
    const centerZ = (satelliteMeta.minZ + satelliteMeta.maxZ) / 2;

    const geo = new THREE.PlaneGeometry(width, depth, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const shoreXAtZ = buildShorelineEastXLookup();
    const color = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) + centerX;
      const z = pos.getZ(i) + centerZ;
      pos.setX(i, x);
      pos.setZ(i, z);

      const shoreX = shoreXAtZ(z);
      const distEastOfShore = x - shoreX;
      let y = sampleElevation(x, z, gardensGIS.elevationGrid);

      if (distEastOfShore > -4) {
        const sink = Math.min(4.8, (distEastOfShore + 4) * 0.14);
        y = Math.max(-3.6, y - sink);
      }

      pos.setY(i, y);

      if (distEastOfShore > -2.5) {
        color.set('#b89f74');
      } else if (z < -60 && x > -50 && x < 210) {
        color.set('#284c27');
      } else if (x >= -190 && x <= 20 && z >= -60 && z <= 130) {
        color.set('#3f6e33');
      } else if (!pointInPolygon2D(x, z, gardensGIS.parkBoundary)) {
        color.set('#35532c');
      } else {
        color.set('#4c7d3b');
      }

      colors[i * 3] = color.r;
      colors[i * 3 + 1] = color.g;
      colors[i * 3 + 2] = color.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    return geo;
  }, [quality]);

  useEffect(() => {
    return () => {
      terrainGeometry.dispose();
    };
  }, [terrainGeometry]);

  // 2. Material-batched trail geometry: merges 61 OSM trail segments into 3 draw calls + subtle 3-lane arcade runner dividers
  const batchedTrails = useMemo(() => {
    const halfW = 2.15;
    const murramParts: THREE.BufferGeometry[] = [];
    const stepsParts: THREE.BufferGeometry[] = [];
    const boardwalkParts: THREE.BufferGeometry[] = [];
    const laneStripeParts: THREE.BufferGeometry[] = [];

    for (const edge of gardensGIS.edges) {
      const pts = edge.points;
      if (pts.length < 2) continue;

      const sampled: [number, number][] = [];
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const steps = Math.max(1, Math.ceil(d / 3.5));
        for (let s = 0; s < steps; s++) {
          const t = s / steps;
          sampled.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
        }
      }
      sampled.push(pts[pts.length - 1]);

      const positions: number[] = [];
      const uvs: number[] = [];
      const indices: number[] = [];
      let accumDist = 0;

      for (let i = 0; i < sampled.length; i++) {
        const cur = sampled[i];
        const prev = sampled[Math.max(0, i - 1)];
        const next = sampled[Math.min(sampled.length - 1, i + 1)];
        if (i > 0) accumDist += Math.hypot(cur[0] - prev[0], cur[1] - prev[1]);

        const tx = next[0] - prev[0];
        const tz = next[1] - prev[1];
        const len = Math.hypot(tx, tz) || 1;
        const rx = -tz / len;
        const rz = tx / len;

        const lx = cur[0] - rx * halfW;
        const lz = cur[1] - rz * halfW;
        const rrx = cur[0] + rx * halfW;
        const rrz = cur[1] + rz * halfW;

        const ly = sampleElevation(lx, lz, gardensGIS.elevationGrid) + 0.11;
        const ry = sampleElevation(rrx, rrz, gardensGIS.elevationGrid) + 0.11;

        positions.push(lx, ly, lz, rrx, ry, rrz);
        uvs.push(0, accumDist * 0.25, 1, accumDist * 0.25);

        if (i > 0) {
          const base = (i - 1) * 2;
          indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      const nonIndexed = geo.toNonIndexed();
      geo.dispose();

      if (edge.highway === 'steps') stepsParts.push(nonIndexed);
      else if (edge.zone === 'lakeshore' && edge.highway === 'footway') boardwalkParts.push(nonIndexed);
      else murramParts.push(nonIndexed);

      // Build subtle 3-lane divider ribbons at ±0.675m (halfway between center lane 0 and outer lanes ±1.35m)
      for (const dividerX of [-0.675, 0.675]) {
        const sPos: number[] = [];
        const sIdx: number[] = [];
        const stripeHalf = 0.045;
        for (let i = 0; i < sampled.length; i++) {
          const cur = sampled[i];
          const prev = sampled[Math.max(0, i - 1)];
          const next = sampled[Math.min(sampled.length - 1, i + 1)];
          const tx = next[0] - prev[0];
          const tz = next[1] - prev[1];
          const len = Math.hypot(tx, tz) || 1;
          const rx = -tz / len;
          const rz = tx / len;
          const ax = cur[0] + rx * (dividerX - stripeHalf);
          const az = cur[1] + rz * (dividerX - stripeHalf);
          const bx = cur[0] + rx * (dividerX + stripeHalf);
          const bz = cur[1] + rz * (dividerX + stripeHalf);
          const ay = sampleElevation(ax, az, gardensGIS.elevationGrid) + 0.125;
          const by = sampleElevation(bx, bz, gardensGIS.elevationGrid) + 0.125;
          sPos.push(ax, ay, az, bx, by, bz);
          if (i > 0) {
            const base = (i - 1) * 2;
            sIdx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
          }
        }
        const sGeo = new THREE.BufferGeometry();
        sGeo.setAttribute('position', new THREE.Float32BufferAttribute(sPos, 3));
        sGeo.setIndex(sIdx);
        sGeo.computeVertexNormals();
        const sNonIdx = sGeo.toNonIndexed();
        sGeo.dispose();
        laneStripeParts.push(sNonIdx);
      }
    }

    const mergeGroup = (list: THREE.BufferGeometry[]) => {
      if (list.length === 0) return null;
      const merged = mergeGeometries(list, false);
      list.forEach((g) => g.dispose());
      return merged;
    };

    return {
      murram: mergeGroup(murramParts),
      steps: mergeGroup(stepsParts),
      boardwalk: mergeGroup(boardwalkParts),
      laneStripes: mergeGroup(laneStripeParts),
    };
  }, []);

  useEffect(() => {
    return () => {
      batchedTrails.murram?.dispose();
      batchedTrails.steps?.dispose();
      batchedTrails.boardwalk?.dispose();
      batchedTrails.laneStripes?.dispose();
    };
  }, [batchedTrails]);

  // 3. Real OSM Park Pavilions / Lakeside Cafes
  const buildingBlocks = useMemo(() => {
    return gardensGIS.buildings
      .map((b) => {
        const cx = b.polygon.reduce((acc, p) => acc + p[0], 0) / b.polygon.length;
        const cz = b.polygon.reduce((acc, p) => acc + p[1], 0) / b.polygon.length;
        const xs = b.polygon.map((p) => p[0]);
        const zs = b.polygon.map((p) => p[1]);
        const w = Math.max(4, Math.min(22, Math.max(...xs) - Math.min(...xs)));
        const d = Math.max(4, Math.min(22, Math.max(...zs) - Math.min(...zs)));
        const y = sampleElevation(cx, cz, gardensGIS.elevationGrid);
        return { id: b.id, name: b.name, cx, y, cz, w, d };
      })
      .slice(0, 12);
  }, []);

  useFrame((_, delta) => {
    if (waterMatRef.current?.normalMap) {
      waterMatRef.current.normalMap.offset.x += delta * 0.015;
      waterMatRef.current.normalMap.offset.y += delta * 0.01;
    }
  });

  return (
    <group>
      {/* Displaced Botanical Gardens Peninsula (Real Satellite Imagery + Crisp Micro-Relief Bump) */}
      <mesh geometry={terrainGeometry} receiveShadow>
        {satelliteEnabled ? (
          <meshStandardMaterial
            key="sat-mat"
            map={satelliteTexture}
            bumpMap={textures.murramBump}
            bumpScale={0.075}
            roughness={weather === 'rain' ? 0.65 : 0.88}
            metalness={0.02}
          />
        ) : (
          <meshStandardMaterial
            key="turf-mat"
            map={textures.grassMap}
            bumpMap={textures.murramBump}
            bumpScale={0.09}
            vertexColors
            roughness={0.9}
            metalness={0.02}
          />
        )}
      </mesh>

      {/* Batched OSM Trails (3 Draw Calls: Laterite Murram, Stone Steps, Timber Boardwalks) */}
      {batchedTrails.murram && (
        <mesh geometry={batchedTrails.murram} receiveShadow>
          <meshStandardMaterial
            map={textures.murramMap}
            bumpMap={textures.murramBump}
            bumpScale={0.11}
            color="#c87a4b"
            roughness={weather === 'rain' ? 0.52 : 0.86}
            transparent={satelliteEnabled}
            opacity={satelliteEnabled ? 0.92 : 1}
          />
        </mesh>
      )}
      {batchedTrails.steps && (
        <mesh geometry={batchedTrails.steps} receiveShadow>
          <meshStandardMaterial
            map={textures.murramMap}
            bumpMap={textures.murramBump}
            bumpScale={0.14}
            color="#9c8c78"
            roughness={weather === 'rain' ? 0.52 : 0.9}
            transparent={satelliteEnabled}
            opacity={satelliteEnabled ? 0.85 : 1}
          />
        </mesh>
      )}
      {batchedTrails.boardwalk && (
        <mesh geometry={batchedTrails.boardwalk} receiveShadow>
          <meshStandardMaterial
            map={textures.murramMap}
            bumpMap={textures.murramBump}
            bumpScale={0.08}
            color="#8c6239"
            roughness={weather === 'rain' ? 0.52 : 0.78}
            transparent={satelliteEnabled}
            opacity={satelliteEnabled ? 0.92 : 1}
          />
        </mesh>
      )}
      {mode === 'runner' && batchedTrails.laneStripes && (
        <mesh geometry={batchedTrails.laneStripes}>
          <meshBasicMaterial
            color="#fef08a"
            transparent
            opacity={0.28}
            depthWrite={false}
          />
        </mesh>
      )}

      {/* Lake Victoria Water Surface (Fast PBR Shader for 60 FPS on Modest Devices) */}
      <mesh position={[850, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[2600, 2600]} />
        <meshStandardMaterial
          ref={waterMatRef}
          color={timeOfDay === 'sunset' ? '#1c465e' : weather === 'rain' ? '#174859' : '#0e5a75'}
          roughness={weather === 'rain' ? 0.28 : 0.18}
          metalness={0.26}
          normalMap={textures.waterNormal}
          normalScale={new THREE.Vector2(0.45, 0.45)}
        />
      </mesh>

      {/* Eco-Pavilions & Lakeside Shelters */}
      {buildingBlocks.map((b) => (
        <group key={b.id} position={[b.cx, b.y, b.cz]}>
          <mesh position={[0, 1.6, 0]} castShadow receiveShadow>
            <boxGeometry args={[b.w * 0.72, 3.2, b.d * 0.72]} />
            <meshStandardMaterial color="#c9b18f" roughness={0.85} />
          </mesh>
          <mesh position={[0, 4.1, 0]} castShadow>
            <coneGeometry args={[Math.max(b.w, b.d) * 0.62, 2.2, 4]} />
            <meshStandardMaterial color="#5a3b24" roughness={0.92} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
