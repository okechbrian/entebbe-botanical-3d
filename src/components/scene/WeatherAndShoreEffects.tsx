'use client';

import { CycleContext } from './CycleContext';
import { useContext, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { gardensGIS } from '@/lib/gis/data';
import { expDampFactor } from '@/lib/gis/splineMath';
import { useGardenStore } from '@/lib/store/useGardenStore';
import { computeEntebbeAtmosphere } from '@/lib/weather/entebbeSolar';

const RAIN_COUNT = 1100;
const SPLASH_COUNT = 110;
const FIREFLY_COUNT = 110;

export function WeatherAndShoreEffects() {
  const weather = useGardenStore((s) => s.weather);
  const hydrology = useGardenStore((s) => s.hydrology);
  const timeOfDay = useGardenStore((s) => s.timeOfDay);
  const { camera } = useThree();

  const rainMeshRef = useRef<THREE.Mesh>(null);
  const splashRef = useRef<THREE.InstancedMesh>(null);
  const fireflyRef = useRef<THREE.InstancedMesh>(null);
  const foamMeshRef = useRef<THREE.Mesh>(null);
  const foamMatRef = useRef<THREE.MeshBasicMaterial>(null);

  const cycle = useContext(CycleContext);
  const showRain = cycle ? cycle.now.rain > 0.02 : weather === 'rain' || hydrology.isRaining;
  const showFireflies = cycle
    ? cycle.now.daylight < 0.45
    : computeEntebbeAtmosphere(timeOfDay, new Date()).showFireflies;

  const dummy = useMemo(() => new THREE.Object3D(), []);

  // GPU-driven translucent, wind-slanted, distance-faded rain streak ribbons
  const { rainGeo, rainMat, rainUniforms, splashSeeds } = useMemo(() => {
    const verts = RAIN_COUNT * 4;
    const positions = new Float32Array(verts * 3);
    const seeds = new Float32Array(verts * 4);
    const corners = new Float32Array(verts * 2);
    const indices = new Uint32Array(RAIN_COUNT * 6);
    let state = 9187;
    const rand = () => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return state / 4294967296;
    };
    const cornerPairs: [number, number][] = [
      [-1, 0],
      [1, 0],
      [1, 1],
      [-1, 1],
    ];
    for (let i = 0; i < RAIN_COUNT; i++) {
      const sx = rand(),
        sz = rand(),
        sy = rand(),
        sw = rand();
      const vBase = i * 4;
      for (let c = 0; c < 4; c++) {
        const v = vBase + c;
        seeds[v * 4] = sx;
        seeds[v * 4 + 1] = sz;
        seeds[v * 4 + 2] = sy;
        seeds[v * 4 + 3] = sw;
        corners[v * 2] = cornerPairs[c][0];
        corners[v * 2 + 1] = cornerPairs[c][1];
      }
      const idx = i * 6;
      indices[idx] = vBase;
      indices[idx + 1] = vBase + 1;
      indices[idx + 2] = vBase + 2;
      indices[idx + 3] = vBase;
      indices[idx + 4] = vBase + 2;
      indices[idx + 5] = vBase + 3;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));
    geo.setAttribute('aCorner', new THREE.BufferAttribute(corners, 2));
    geo.setIndex(new THREE.BufferAttribute(indices, 1));

    const uniforms = {
      uCenter: { value: new THREE.Vector3() },
      uWind: { value: new THREE.Vector3(-2.1, -18.0, -1.2) },
      uTime: { value: 0 },
      uOpacity: { value: 0.38 },
      uColor: { value: new THREE.Color('#d2e4f2') },
    };

    const mat = new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader: `attribute vec4 aSeed;
attribute vec2 aCorner;
uniform vec3 uCenter, uWind;
uniform float uTime;
varying vec2 vCorner;
varying float vDist;
void main() {
  float fallSpeed = 16.0 + aSeed.w * 7.5;
  float wx = 44.0 * aSeed.x + uWind.x * uTime;
  float wz = 44.0 * aSeed.y + uWind.z * uTime;
  float wy = 24.0 * aSeed.z - fallSpeed * uTime;
  vec3 head = vec3(
    wx - 44.0 * floor((wx - uCenter.x + 22.0) / 44.0),
    wy - 24.0 * floor((wy - uCenter.y + 4.0) / 24.0),
    wz - 44.0 * floor((wz - uCenter.z + 22.0) / 44.0)
  );
  vec3 dir = normalize(vec3(uWind.x, -fallSpeed, uWind.z));
  float streakLen = 0.34 + 0.44 * aSeed.w;
  vec3 pos = head + dir * (streakLen * aCorner.y);
  vec3 toCam = normalize(cameraPosition - pos);
  vec3 side = cross(toCam, dir);
  float sLen = length(side);
  side = sLen > 0.001 ? side / sLen : vec3(1.0, 0.0, 0.0);
  float halfW = 0.01 + 0.007 * aSeed.w;
  pos += side * (aCorner.x * halfW);
  vCorner = aCorner;
  vDist = length(cameraPosition - pos);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
}`,
      fragmentShader: `uniform float uOpacity;
uniform vec3 uColor;
varying vec2 vCorner;
varying float vDist;
void main() {
  float radial = 1.0 - abs(vCorner.x);
  float tip = sin(vCorner.y * 3.14159265);
  float nearFade = smoothstep(1.2, 4.2, vDist);
  float farFade = 1.0 - smoothstep(13.0, 22.5, vDist);
  float alpha = radial * radial * tip * nearFade * farFade * uOpacity;
  if (alpha < 0.008) discard;
  gl_FragColor = vec4(uColor, alpha);
}`,
    });

    const spSeeds = Array.from({ length: SPLASH_COUNT }, () => ({
      x: (rand() - 0.5) * 30,
      z: (rand() - 0.5) * 30,
      phase: rand(),
      rate: 1.7 + rand() * 1.4,
    }));

    return { rainGeo: geo, rainMat: mat, rainUniforms: uniforms, splashSeeds: spSeeds };
  }, []);

  // Sunset fireflies clustered around the Tarzan Rainforest & garden clearings
  const fireflies = useMemo(() => {
    const arr: { x: number; y: number; z: number; phase: number }[] = [];
    for (let i = 0; i < FIREFLY_COUNT; i++) {
      arr.push({
        x: -180 + Math.random() * 480,
        y: 1.5 + Math.random() * 6.5,
        z: -320 + Math.random() * 540,
        phase: Math.random() * Math.PI * 2,
      });
    }
    return arr;
  }, []);

  // Lake Victoria shoreline foam ribbon geometry
  const foamGeometry = useMemo(() => {
    const shore = gardensGIS.shoreline;
    const positions: number[] = [];
    const indices: number[] = [];

    for (let i = 0; i < shore.length; i++) {
      const cur = shore[i];
      const prev = shore[Math.max(0, i - 1)];
      const next = shore[Math.min(shore.length - 1, i + 1)];
      const tx = next[0] - prev[0];
      const tz = next[1] - prev[1];
      const len = Math.hypot(tx, tz) || 1;
      // Normal pointing East into Lake Victoria
      let nx = -tz / len;
      let nz = tx / len;
      if (nx < 0) {
        nx = -nx;
        nz = -nz;
      }

      const x0 = cur[0] - nx * 1.2;
      const z0 = cur[1] - nz * 1.2;
      const x1 = cur[0] + nx * 4.5;
      const z1 = cur[1] + nz * 4.5;

      positions.push(x0, 0.08, z0, x1, 0.06, z1);
      if (i > 0) {
        const b = (i - 1) * 2;
        indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }, []);

  useEffect(() => {
    return () => {
      foamGeometry.dispose();
      rainGeo.dispose();
      rainMat.dispose();
    };
  }, [foamGeometry, rainGeo, rainMat]);

  useFrame(({ clock }, rawDelta) => {
    const dt = Math.min(0.05, rawDelta);
    const t = cycle?.now.seconds ?? clock.elapsedTime;
    const rainMm = hydrology.telemetry.currentRainMmHr;
    const rainStrength = cycle
      ? cycle.now.rain
      : weather === 'rain'
        ? Math.max(0.75, Math.min(1, rainMm / 16))
        : hydrology.isRaining
          ? Math.max(0.35, Math.min(1, rainMm / 16))
          : 0;
    const activeRain = rainStrength > 0.02;

    if (rainMeshRef.current) {
      rainMeshRef.current.visible = activeRain;
      if (activeRain) {
        const dayFactor = cycle
          ? cycle.now.daylight
          : computeEntebbeAtmosphere(timeOfDay, new Date()).isNight
            ? 0.15
            : 0.85;
        const windX = -2.0 - 1.25 * Math.sin(t * 0.35);
        const windZ = -1.0 - 0.75 * Math.cos(t * 0.27);
        rainUniforms.uCenter.value.copy(camera.position);
        rainUniforms.uWind.value.set(windX, -18.5, windZ);
        rainUniforms.uTime.value = t;
        rainUniforms.uOpacity.value = (0.24 + 0.24 * rainStrength) * (0.55 + 0.45 * dayFactor);
        rainUniforms.uColor.value.set('#8ca6bf').lerp(new THREE.Color('#dceaf5'), dayFactor);
        rainGeo.setDrawRange(0, Math.ceil(RAIN_COUNT * rainStrength) * 6);
      }
    }

    if (splashRef.current) {
      splashRef.current.visible = activeRain;
      if (activeRain) {
        const count = Math.ceil(SPLASH_COUNT * rainStrength);
        splashRef.current.count = count;
        const baseY = Math.max(hydrology.waterLevelY + 0.06, camera.position.y - 3.2);
        for (let i = 0; i < count; i++) {
          const sp = splashSeeds[i];
          const age = (t * sp.rate + sp.phase) % 1;
          const scale = 0.35 + age * 1.9;
          dummy.position.set(camera.position.x + sp.x, baseY, camera.position.z + sp.z);
          dummy.rotation.set(-Math.PI / 2, 0, 0);
          dummy.scale.set(scale, scale, 1);
          dummy.updateMatrix();
          splashRef.current.setMatrixAt(i, dummy.matrix);
        }
        splashRef.current.instanceMatrix.needsUpdate = true;
      }
    }

    if (fireflyRef.current) fireflyRef.current.visible = showFireflies;

    // Pulse Lake Victoria shoreline foam edge & rise with live lake level
    if (foamMatRef.current) {
      foamMatRef.current.opacity = 0.24 + Math.sin(t * 1.6) * 0.1;
    }
    if (foamMeshRef.current) {
      const targetFoamY = useGardenStore.getState().hydrology.waterLevelY + 0.02;
      foamMeshRef.current.position.y +=
        (targetFoamY - foamMeshRef.current.position.y) * expDampFactor(3.2, dt);
    }

    // Animate golden dusk & Entebbe evening fireflies
    if (showFireflies && fireflyRef.current) {
      for (let i = 0; i < FIREFLY_COUNT; i++) {
        const f = fireflies[i];
        const pulse = 0.65 + Math.sin(t * 3.1 + f.phase) * 0.45;
        dummy.position.set(
          f.x + Math.sin(t * 0.7 + f.phase) * 1.8,
          f.y + Math.cos(t * 1.1 + f.phase) * 0.6,
          f.z + Math.cos(t * 0.6 + f.phase) * 1.8,
        );
        if (cycle) {
          const wrap = (n: number) => n - 38 * Math.floor((n + 19) / 38);
          dummy.position.set(
            camera.position.x + wrap(f.x - camera.position.x) + Math.sin(t * 0.7 + f.phase),
            camera.position.y - 2 + f.y * 0.52 + Math.cos(t + f.phase) * 0.48,
            camera.position.z + wrap(f.z - camera.position.z) + Math.cos(t * 0.6 + f.phase),
          );
        }
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(cycle ? pulse * 0.41 * (1 - cycle.now.rain * 0.72) : pulse);
        dummy.updateMatrix();
        fireflyRef.current.setMatrixAt(i, dummy.matrix);
      }
      fireflyRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group>
      {/* Lake Victoria Animated Shoreline Foam */}
      <mesh ref={foamMeshRef} geometry={foamGeometry} position={[0, hydrology.waterLevelY + 0.02, 0]}>
        <meshBasicMaterial
          ref={foamMatRef}
          color="#dff6ff"
          transparent
          opacity={0.28}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Wind-Slanted, Distance-Faded Tropical Rain Ribbons */}
      {(cycle || showRain) && (
        <mesh ref={rainMeshRef} geometry={rainGeo} material={rainMat} frustumCulled={false} renderOrder={4} />
      )}

      {/* Ground & Puddle Raindrop Splash Rings */}
      {(cycle || showRain) && (
        <instancedMesh
          ref={splashRef}
          args={[undefined, undefined, SPLASH_COUNT]}
          frustumCulled={false}
          renderOrder={3}
        >
          <ringGeometry args={[0.045, 0.1, 12]} />
          <meshBasicMaterial color="#d4e4ef" transparent opacity={0.26} depthWrite={false} />
        </instancedMesh>
      )}

      {/* Rainforest Sunset & Equatorial Night Fireflies */}
      {(cycle || showFireflies) && (
        <instancedMesh
          ref={fireflyRef}
          args={[undefined, undefined, FIREFLY_COUNT]}
          frustumCulled={false}
        >
          <sphereGeometry args={[0.11, 6, 6]} />
          <meshBasicMaterial color="#fde047" transparent opacity={0.85} />
        </instancedMesh>
      )}
    </group>
  );
}
