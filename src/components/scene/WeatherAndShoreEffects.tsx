'use client';

import { CycleContext } from './CycleContext';
import { useContext, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { gardensGIS } from '@/lib/gis/data';
import { expDampFactor } from '@/lib/gis/splineMath';
import { useGardenStore } from '@/lib/store/useGardenStore';
import { computeEntebbeAtmosphere } from '@/lib/weather/entebbeSolar';

const RAIN_COUNT = 750;
const FIREFLY_COUNT = 110;

export function WeatherAndShoreEffects() {
  const weather = useGardenStore((s) => s.weather);
  const hydrology = useGardenStore((s) => s.hydrology);
  const timeOfDay = useGardenStore((s) => s.timeOfDay);
  const { camera } = useThree();

  const rainRef = useRef<THREE.InstancedMesh>(null);
  const fireflyRef = useRef<THREE.InstancedMesh>(null);
  const foamMeshRef = useRef<THREE.Mesh>(null);
  const foamMatRef = useRef<THREE.MeshBasicMaterial>(null);

  const cycle=useContext(CycleContext);
  const showRain = cycle?cycle.now.rain>.02:weather === 'rain' || hydrology.isRaining;
  const showFireflies = cycle?cycle.now.daylight<.45:computeEntebbeAtmosphere(timeOfDay, new Date()).showFireflies;

  const dummy = useMemo(() => new THREE.Object3D(), []);

  // Rain drop initial local offsets around camera
  const rainDrops = useMemo(() => {
    const arr: { dx: number; y: number; dz: number; speed: number }[] = [];
    for (let i = 0; i < RAIN_COUNT; i++) {
      arr.push({
        dx: (Math.random() - 0.5) * 44,
        y: Math.random() * 24,
        dz: (Math.random() - 0.5) * 44,
        speed: 19 + Math.random() * 8,
      });
    }
    return arr;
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
    };
  }, [foamGeometry]);

  useFrame(({ clock }, rawDelta) => {
    const dt = Math.min(0.05, rawDelta);
    const t = cycle?.now.seconds??clock.elapsedTime;
    if (rainRef.current){
      rainRef.current.visible=showRain;
      if(cycle)rainRef.current.count=Math.ceil(RAIN_COUNT*cycle.now.rain);
    }
    if(fireflyRef.current)fireflyRef.current.visible=showFireflies;

    // Pulse Lake Victoria shoreline foam edge & rise with live lake level
    if (foamMatRef.current) {
      foamMatRef.current.opacity = 0.24 + Math.sin(t * 1.6) * 0.1;
    }
    if (foamMeshRef.current) {
      const targetFoamY = useGardenStore.getState().hydrology.waterLevelY + 0.02;
      foamMeshRef.current.position.y +=
        (targetFoamY - foamMeshRef.current.position.y) * expDampFactor(3.2, dt);
    }

    // Animate tropical rain streaks around camera
    if (showRain && rainRef.current) {
      const cx = camera.position.x;
      const cz = camera.position.z;
      for (let i = 0; i < RAIN_COUNT; i++) {
        const drop = rainDrops[i];
        drop.y -= drop.speed * dt;
        if (drop.y < 0.2) drop.y = 22 + Math.random() * 4;
        dummy.position.set(cx + drop.dx, drop.y+(cycle?camera.position.y-6:0), cz + drop.dz);
        dummy.rotation.set(0.08, 0, 0.06);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        rainRef.current.setMatrixAt(i, dummy.matrix);
      }
      rainRef.current.instanceMatrix.needsUpdate = true;
    }

    // Animate golden dusk & Entebbe evening fireflies
    if (showFireflies && fireflyRef.current) {
      for (let i = 0; i < FIREFLY_COUNT; i++) {
        const f = fireflies[i];
        const pulse = 0.65 + Math.sin(t * 3.1 + f.phase) * 0.45;
        dummy.position.set(
          f.x + Math.sin(t * 0.7 + f.phase) * 1.8,
          f.y + Math.cos(t * 1.1 + f.phase) * 0.6,
          f.z + Math.cos(t * 0.6 + f.phase) * 1.8
        );
        if(cycle){
          const wrap=(n:number)=>n-38*Math.floor((n+19)/38);
          dummy.position.set(camera.position.x+wrap(f.x-camera.position.x)+Math.sin(t*.7+f.phase),
            camera.position.y-2+f.y*.52+Math.cos(t+f.phase)*.48,
            camera.position.z+wrap(f.z-camera.position.z)+Math.cos(t*.6+f.phase));
        }
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(cycle?pulse*.41*(1-cycle.now.rain*.72):pulse);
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

      {/* Tropical Rain Shower Streaks */}
      {(cycle||showRain) && (
        <instancedMesh ref={rainRef} args={[undefined, undefined, RAIN_COUNT]} frustumCulled={false}>
          <cylinderGeometry args={[0.012, 0.012, 0.9, 3]} />
          <meshBasicMaterial color="#cbd5e1" transparent opacity={0.48} depthWrite={false} />
        </instancedMesh>
      )}

      {/* Rainforest Sunset & Equatorial Night Fireflies */}
      {(cycle||showFireflies) && (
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
