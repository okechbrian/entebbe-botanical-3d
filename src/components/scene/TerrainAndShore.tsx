'use client';

import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { gardensGIS } from '@/lib/gis/data';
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
  const quality = useGardenStore((s) => s.quality);
  const weather = useGardenStore((s) => s.weather);
  const timeOfDay = useGardenStore((s) => s.timeOfDay);
  const textures = useMemo(() => getProceduralTextures(), []);
  const waterMatRef = useRef<THREE.MeshPhysicalMaterial | null>(null);

  // 1. Displaced terrain geometry matching real elevation + Lake Victoria shoreline drop-off
  const terrainGeometry = useMemo(() => {
    const segs = quality === 'balanced' ? 96 : 140;
    const width = 1280;
    const depth = 1420;
    const geo = new THREE.PlaneGeometry(width, depth, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const shoreXAtZ = buildShorelineEastXLookup();
    const color = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) + 120; // center around park peninsula x=120
      const z = pos.getZ(i);
      pos.setX(i, x);

      const shoreX = shoreXAtZ(z);
      const distEastOfShore = x - shoreX;
      let y = sampleElevation(x, z, gardensGIS.elevationGrid);

      if (distEastOfShore > -4) {
        // Smooth beach & lakebed transition beneath Lake Victoria (y=0)
        const sink = Math.min(4.8, (distEastOfShore + 4) * 0.14);
        y = Math.max(-3.6, y - sink);
      }

      pos.setY(i, y);

      // Biome vertex coloring
      if (distEastOfShore > -2.5) {
        color.set('#b89f74'); // wet sandy shoreline
      } else if (z < -60 && x > -50 && x < 210) {
        color.set('#284c27'); // dark humid Tarzan rainforest humus
      } else if (x >= -190 && x <= 20 && z >= -60 && z <= 130) {
        color.set('#3f6e33'); // medicinal beds
      } else if (!pointInPolygon2D(x, z, gardensGIS.parkBoundary)) {
        color.set('#35532c'); // surrounding Entebbe greenery
      } else {
        color.set('#4c7d3b'); // sunlit equatorial lawns
      }

      colors[i * 3] = color.r;
      colors[i * 3 + 1] = color.g;
      colors[i * 3 + 2] = color.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    return geo;
  }, [quality]);

  // 2. Trail ribbon geometry for every real OSM path/footway/steps in the park
  const trailMeshes = useMemo(() => {
    const halfW = 1.95; // 3.9m wide to fit 3 Temple Run lanes smoothly
    const meshes: {
      id: string;
      geo: THREE.BufferGeometry;
      isSteps: boolean;
      isBoardwalk: boolean;
    }[] = [];

    for (const edge of gardensGIS.edges) {
      const pts = edge.points;
      if (pts.length < 2) continue;

      // Resample polyline every ~3.5m so ribbon hugs elevation smoothly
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

      meshes.push({
        id: edge.id,
        geo,
        isSteps: edge.highway === 'steps',
        isBoardwalk: edge.zone === 'lakeshore' && edge.highway === 'footway',
      });
    }
    return meshes;
  }, []);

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

  // Animate Lake Victoria wave normals
  useFrame((_, delta) => {
    if (waterMatRef.current?.normalMap) {
      waterMatRef.current.normalMap.offset.x += delta * 0.015;
      waterMatRef.current.normalMap.offset.y += delta * 0.01;
    }
  });

  return (
    <group>
      {/* Displaced Botanical Gardens Peninsula */}
      <mesh geometry={terrainGeometry} receiveShadow>
        <meshStandardMaterial
          map={textures.grassMap}
          vertexColors
          roughness={0.92}
          metalness={0.02}
        />
      </mesh>

      {/* Real OSM Trails (Laterite Murram, Stone Steps, Timber Boardwalks) */}
      {trailMeshes.map((t) => (
        <mesh key={t.id} geometry={t.geo} receiveShadow>
          <meshStandardMaterial
            map={textures.murramMap}
            bumpMap={textures.murramBump}
            bumpScale={t.isSteps ? 0.14 : 0.06}
            color={t.isSteps ? '#9c8c78' : t.isBoardwalk ? '#8c6239' : '#c98863'}
            roughness={weather === 'rain' ? 0.52 : t.isBoardwalk ? 0.78 : 0.9}
          />
        </mesh>
      ))}

      {/* Lake Victoria Water Surface */}
      <mesh position={[850, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[2600, 2600]} />
        <meshPhysicalMaterial
          ref={waterMatRef}
          color={timeOfDay === 'sunset' ? '#1c465e' : weather === 'rain' ? '#174859' : '#0e5a75'}
          roughness={weather === 'rain' ? 0.24 : 0.14}
          metalness={0.12}
          clearcoat={0.9}
          clearcoatRoughness={0.12}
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
