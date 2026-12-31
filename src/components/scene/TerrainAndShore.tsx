'use client';

import { useCoveCutout } from './useCoveCutout';
import { useGardenSurfaces } from '@/components/scene/useGardenSurfaces';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { useFrame } from '@react-three/fiber';
import { WaterSurface } from './WaterSurface';
import { useTexture } from '@react-three/drei';
import { gardensGIS, satelliteMeta } from '@/lib/gis/data';
import { pointInPolygon2D, sampleElevation } from '@/lib/gis/projection';
import { getProceduralTextures } from '@/lib/textures/proceduralPBR';
import { useGardenStore } from '@/lib/store/useGardenStore';
import { expDampFactor } from '@/lib/gis/splineMath';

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

export function TerrainAndShore({adventure=false,shower=false}:{adventure?:boolean;shower?:boolean}) {
  const cut=useCoveCutout();
  const mode = useGardenStore((s) => s.mode);
  const quality = useGardenStore((s) => s.quality);
  const weather = useGardenStore((s) => s.weather);
  const hydrology = useGardenStore((s) => s.hydrology);
  const timeOfDay = useGardenStore((s) => s.timeOfDay);
  const satelliteEnabled = useGardenStore((s) => s.satelliteEnabled);

  const textures = useMemo(() => getProceduralTextures(), []);
  const { soil, grit, grass } = useGardenSurfaces();
  const satelliteTexture = useTexture('/textures/entebbe-satellite.jpg');
  const waterMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const waterMeshRef = useRef<THREE.Mesh | null>(null);

  useEffect(() => {
    satelliteTexture.colorSpace = THREE.SRGBColorSpace;
    satelliteTexture.anisotropy = 16;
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

    // The satellite overlay needs the original, unscaled UV coordinates.
    if (!satelliteEnabled) {
      const uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * width / 5, uv.getY(i) * depth / 5);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    return geo;
  }, [quality, satelliteEnabled]);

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

  // 3. Real OSM Park Pavilions / Research Buildings Oriented Along Their Exact Polygon Footprints
  const buildingBlocks = useMemo(() => {
    return gardensGIS.buildings
      .map((b) => {
        const ring = b.polygon.length > 1 ? b.polygon.slice(0, -1) : b.polygon;
        const cx = ring.reduce((acc, p) => acc + p[0], 0) / ring.length;
        const cz = ring.reduce((acc, p) => acc + p[1], 0) / ring.length;
        // Measure longest edge orientation so 3D building aligns 1:1 with Zoom-19 roof footprint!
        let bestLen = 0;
        let yaw = 0;
        for (let i = 0; i < b.polygon.length - 1; i++) {
          const dx = b.polygon[i + 1][0] - b.polygon[i][0];
          const dz = b.polygon[i + 1][1] - b.polygon[i][1];
          const len = Math.hypot(dx, dz);
          if (len > bestLen) {
            bestLen = len;
            yaw = Math.atan2(dx, dz);
          }
        }
        const cosY = Math.cos(-yaw);
        const sinY = Math.sin(-yaw);
        let minU = Infinity,
          maxU = -Infinity,
          minV = Infinity,
          maxV = -Infinity;
        for (const p of ring) {
          const rx = p[0] - cx;
          const rz = p[1] - cz;
          const u = rx * cosY - rz * sinY;
          const v = rx * sinY + rz * cosY;
          if (u < minU) minU = u;
          if (u > maxU) maxU = u;
          if (v < minV) minV = v;
          if (v > maxV) maxV = v;
        }
        const w = Math.max(4, Math.min(26, maxU - minU));
        const d = Math.max(4, Math.min(26, maxV - minV));
        const y = sampleElevation(cx, cz, gardensGIS.elevationGrid);
        const isCafe = b.amenity === 'cafe' || b.amenity === 'restaurant';
        return { id: b.id, name: b.name, cx, y, cz, w, d, yaw, isCafe };
      })
      .slice(0, 16);
  }, []);

  useFrame((_, delta) => {
    if (waterMatRef.current?.normalMap) {
      waterMatRef.current.normalMap.offset.x += delta * 0.015;
      waterMatRef.current.normalMap.offset.y += delta * 0.01;
    }
    if (waterMeshRef.current) {
      const targetY = useGardenStore.getState().hydrology.waterLevelY;
      waterMeshRef.current.position.y +=
        (targetY - waterMeshRef.current.position.y) * expDampFactor(3.2, Math.min(0.05, delta));
    }
  });

  const wetnessNorm = Math.max(
    shower || weather === 'rain' ? 0.88 : 0,
    Math.min(1, hydrology.groundWetnessPct / 100),
  );
  const terrainRoughness = 0.89 - wetnessNorm * 0.42;
  const murramRoughness = 0.88 - wetnessNorm * 0.56;
  const murramTint = new THREE.Color().setScalar(1.12 - .56 * wetnessNorm);

  return (
    <group>
      {/* Displaced Botanical Gardens Peninsula (Real Satellite Imagery + Crisp Micro-Relief Bump) */}
      <mesh geometry={terrainGeometry} receiveShadow>
        {satelliteEnabled ? (
          <meshStandardMaterial
            key="sat-mat"
            map={satelliteTexture}
            bumpMap={grass}
            bumpScale={0.045}
            onBeforeCompile={shader => {
              cut(shader);
              // Keep the GIS mosaic at world scale, adding texture only near the camera.
              shader.uniforms.tileCount = { value: new THREE.Vector2(
                (satelliteMeta.maxX - satelliteMeta.minX) / 5,
                (satelliteMeta.maxZ - satelliteMeta.minZ) / 5
              ) };
              shader.vertexShader = 'uniform vec2 tileCount;\n' + shader.vertexShader.replace(
                '#include <uv_vertex>', '#include <uv_vertex>\nvBumpMapUv *= tileCount;');
              shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
                #include <map_fragment>
                vec3 detail = texture2D(bumpMap, vBumpMapUv).rgb;
                float nearby = 1.0 - smoothstep(12.0, 52.0, length(vViewPosition));
                diffuseColor.rgb *= mix(vec3(1.), clamp(detail * vec3(9.,6.,28.), .38, 1.85), .65 * nearby);
              `);
            }}
            roughness={terrainRoughness}
            metalness={wetnessNorm * 0.08}
          />
        ) : (
          <meshStandardMaterial
            key="turf-mat" onBeforeCompile={cut}
            map={grass}
            color={new THREE.Color(4, 3.4, 6)}
            bumpMap={grass}
            bumpScale={0.09}
            vertexColors
            roughness={terrainRoughness}
            metalness={wetnessNorm * 0.06}
          />
        )}
      </mesh>

      {/* Batched OSM Trails (3 Draw Calls: Laterite Murram, Stone Steps, Timber Boardwalks) */}
      {batchedTrails.murram && (
        <mesh geometry={batchedTrails.murram} receiveShadow>
          <meshStandardMaterial
            map={soil}
            bumpMap={grit}
            bumpScale={0.055}
            onBeforeCompile={shader => {
              cut(shader);
              // Break up the cut edge of the trail with granular, irregular shoulders.
              shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
                #include <map_fragment>
                float grain = texture2D(bumpMap, vBumpMapUv * 2.7).r;
                float edgeDist = min(vMapUv.x, 1.0 - vMapUv.x);
                float shoulder = smoothstep(0.0, .12, edgeDist + .13 * (grain - .65));
                diffuseColor.rgb *= mix(vec3(.61,.81,.52), vec3(1.), shoulder) * (.7 + .6 * grain);
                diffuseColor.a *= smoothstep(0.0, .06, edgeDist + .1 * (grain - .66));
              `);
            }}
            color={murramTint}
            roughness={murramRoughness}
            metalness={wetnessNorm * 0.14}
            transparent
            alphaTest={.05}
            opacity={satelliteEnabled ? 0.92 : 1}
          />
        </mesh>
      )}
      {batchedTrails.steps && (
        <mesh geometry={batchedTrails.steps} receiveShadow>
          <meshStandardMaterial
            onBeforeCompile={cut} map={textures.murramMap}
            bumpMap={textures.murramBump}
            bumpScale={0.14}
            color="#9c8c78"
            roughness={Math.max(0.35, murramRoughness + 0.06)}
            transparent={satelliteEnabled}
            opacity={satelliteEnabled ? 0.85 : 1}
          />
        </mesh>
      )}
      {batchedTrails.boardwalk && (
        <mesh geometry={batchedTrails.boardwalk} receiveShadow>
          <meshStandardMaterial
            onBeforeCompile={cut} map={textures.murramMap}
            bumpMap={textures.murramBump}
            bumpScale={0.08}
            color="#8c6239"
            roughness={Math.max(0.32, murramRoughness)}
            transparent={satelliteEnabled}
            opacity={satelliteEnabled ? 0.92 : 1}
          />
        </mesh>
      )}
      {mode === 'runner' && batchedTrails.laneStripes && (
        <mesh geometry={batchedTrails.laneStripes}>
          <meshBasicMaterial
            onBeforeCompile={cut} color="#fef08a"
            transparent
            opacity={0.28}
            depthWrite={false}
          />
        </mesh>
      )}

      {/* Lake Victoria Water Surface (Dynamically Rises & Falls with Live Hydrology / Surge Level) */}
      <mesh ref={waterMeshRef} position={[850, hydrology.waterLevelY, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[2600, 2600]} />
        {adventure?<WaterSurface kind="lake"/>:<meshStandardMaterial
          ref={waterMatRef} onBeforeCompile={cut}
          color={
            hydrology.lakeSurgeCm >= 45
              ? '#11475c'
              : timeOfDay === 'sunset'
                ? '#1c465e'
                : weather === 'rain'
                  ? '#174859'
                  : '#0e5a75'
          }
          roughness={weather === 'rain' ? 0.28 : 0.16}
          metalness={0.28}
          transparent
          opacity={0.94}
          normalMap={textures.waterNormal}
          normalScale={new THREE.Vector2(0.45, 0.45)}
        />}
      </mesh>

      {/* Real Polygon-Aligned OSM Park Buildings & Terracotta/Thatch Roofs */}
      {buildingBlocks.map((b) => (
        <group key={b.id} position={[b.cx, b.y, b.cz]} rotation={[0, b.yaw, 0]}>
          <mesh position={[0, 1.65, 0]} castShadow receiveShadow>
            <boxGeometry args={[b.w * 0.88, 3.3, b.d * 0.88]} />
            <meshStandardMaterial color={b.isCafe ? '#d8c3a2' : '#ece3d0'} roughness={0.84} />
          </mesh>
          <mesh position={[0, 3.95, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
            <coneGeometry args={[Math.max(b.w, b.d) * 0.68, 1.75, 4]} />
            <meshStandardMaterial color={b.isCafe ? '#8c693e' : '#a33b2c'} roughness={0.8} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
