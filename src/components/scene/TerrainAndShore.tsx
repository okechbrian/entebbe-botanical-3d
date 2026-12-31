'use client';

import { useCoveCutout } from './useCoveCutout';
import { useGardenSurfaces } from '@/components/scene/useGardenSurfaces';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { useFrame } from '@react-three/fiber';
import { WaterSurface } from './WaterSurface';
import { useTexture } from '@react-three/drei';
import { ENTRY_GATES, gardensGIS, satelliteMeta } from '@/lib/gis/data';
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

export function TerrainAndShore({floor,adventure=false,shower=false}:{floor:THREE.DataTexture;adventure?:boolean;shower?:boolean}) {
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

  // Keep the survey UVs intact. The approach and soil use metres in both display modes.
  function surface(shader: Parameters<THREE.MeshStandardMaterial['onBeforeCompile']>[0]) {
    cut(shader);
    const [north, south] = ENTRY_GATES;
    if (satelliteEnabled) {
      shader.uniforms.groundTiles = { value: new THREE.Vector2((satelliteMeta.maxX-satelliteMeta.minX)/5,(satelliteMeta.maxZ-satelliteMeta.minZ)/5) };
      shader.vertexShader = 'uniform vec2 groundTiles;\n' + shader.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vMapUv /= groundTiles;');
    }
    shader.uniforms.forestFloor = {value:floor};
    shader.uniforms.floorBounds = {value:new THREE.Vector4(satelliteMeta.minX,satelliteMeta.minZ,
      satelliteMeta.maxX-satelliteMeta.minX,satelliteMeta.maxZ-satelliteMeta.minZ)};
    shader.uniforms.entries = { value: new THREE.Vector4(north.x,north.z,south.x,south.z) };
    shader.uniforms.laterite = { value: soil };
    shader.uniforms.turf = { value: grass };
    shader.uniforms.grainMap = { value: grit };
    shader.vertexShader = 'varying vec2 groundXZ;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n groundXZ = position.xz;');
    shader.fragmentShader = 'varying vec2 groundXZ; uniform vec4 entries, floorBounds; uniform sampler2D forestFloor, laterite, turf, grainMap;\n'
      + shader.fragmentShader.replace('#include <color_fragment>', `
        #include <color_fragment>
        vec2 p = groundXZ - entries.xy;
        vec2 q = groundXZ - entries.zw;
        float distanceToGate = min(length(p),length(q));
        float closeUp = 1. - smoothstep(18.,70.,length(vViewPosition));
        float gritValue = texture2D(grainMap,groundXZ * .61).r;
        float drift = texture2D(grainMap,groundXZ * .044).r - .5;
        vec3 lawn = texture2D(turf,groundXZ*.24).rgb;
        // The laterite texture includes two wheel tracks. Never tile them across the lane.
        float across = p.y + .47*max(p.x,0.);
        float radius = 2.5 + clamp(-p.x*.17,0.,2.2);
        float trackU = clamp(.5 + across/(radius*2.35) + drift*.034,.12,.88);
        vec3 dirt = texture2D(laterite,vec2(trackU,p.x*.25)).rgb;
        vec3 vergeColor = mix(lawn, vec3(.19,.085,.035), smoothstep(.22,.57,drift+.16*gritValue));
        #ifndef USE_COLOR
          // Subdue low-resolution imagery along the western land edge, away from the lake.
          vec2 margin = min(vMapUv,1.-vMapUv);
          float edge = 1. - smoothstep(.02,.145,min(margin.x,margin.y)+drift*.04);
          diffuseColor.rgb *= mix(vec3(1.),clamp(lawn*vec3(9.,6.,28.),.38,1.85),.58*closeUp);
          diffuseColor.rgb = mix(diffuseColor.rgb,vergeColor,edge*.86);
        #endif
        vec3 cover = texture2D(forestFloor,(groundXZ-floorBounds.xy)/floorBounds.zw).rgb;
        float flecks = texture2D(grainMap,groundXZ*vec2(.19,.27)+drift*.08).r;
        float mulch = smoothstep(.17,.79,cover.b + .36*drift + .39*(flecks-.5));
        vec3 loam = mix(vec3(.047,.026,.011),vec3(.225,.119,.037),gritValue);
        vec3 moss = lawn*vec3(.66,.76,.59)*(.61+.58*flecks+drift*.38);
        diffuseColor.rgb = mix(diffuseColor.rgb,mix(moss,loam,mulch),(.48+.35*cover.g)*closeUp);
        diffuseColor.rgb *= (1.-.62*cover.r)*(1.-cover.g*(.46-.28*flecks));
        float blend = 1.-smoothstep(12.,34.,distanceToGate+drift*6.);
        // Follow the measured trail inside the gate and flare into the outside forecourt.
        float lateral = abs(across);
        float apron = 1.-smoothstep(radius-.65,radius+.85,lateral+drift*.73+.36*gritValue);
        apron *= (1.-smoothstep(4.,10.,p.x))*(1.-smoothstep(17.,28.,-p.x));
        // Berkeley Road chip seal breaks into crushed gravel and then exposed laterite.
        float paving = smoothstep(4.5,9.,-p.x + 2.1*drift + gritValue);
        vec3 chips = vec3(.26,.235,.20)*(.32+gritValue*1.03+drift*.24);
        dirt = mix(dirt,chips,paving);
        float shade = 1.-.48*(1.-smoothstep(.36,1.65,abs(p.x-.3)))
          *smoothstep(2.9,3.7,abs(p.y))*(1.-smoothstep(12.,15.,abs(p.y)));
        shade *= .37+.63*smoothstep(1.8,2.78,length(p-vec2(4.15,6.1)));
        shade *= .64+.36*smoothstep(1.24,2.37,length(p-vec2(4.12,-6.08)));
        shade *= .42+.58*smoothstep(.28,1.1,length(vec2(p.x,abs(p.y)-3.65)));
        shade *= .45+.55*smoothstep(.38,1.17,length(vec2(abs(dot(q,vec2(.5,-.866)))-3.2,dot(q,vec2(.866,.5)))));
        vec3 finish = mix(vergeColor,dirt,apron)*shade*(.76+.42*gritValue);
        diffuseColor.rgb = mix(diffuseColor.rgb,finish,blend);
      `);
  }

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

    // Ground detail repeats every five metres. Satellite UVs are restored in the shader.
    {
      const uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * width / 5, uv.getY(i) * depth / 5);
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
            onBeforeCompile={surface}
            roughness={terrainRoughness}
            metalness={wetnessNorm * 0.08}
          />
        ) : (
          <meshStandardMaterial
            key="turf-mat" onBeforeCompile={surface}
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
