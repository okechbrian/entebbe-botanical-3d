'use client';

import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { gardensGIS, trailGraph } from '@/lib/gis/data';
import { sampleElevation } from '@/lib/gis/projection';
import { samplePolylineAtProgress } from '@/lib/gis/splineMath';
import { useGardenStore } from '@/lib/store/useGardenStore';
import {
  getCommunityPinTexture,
  getHazardSignTexture,
} from '@/lib/textures/spriteLabels';
import { formatRelativeAge, PIN_KIND_META } from '@/lib/world/communityPins';

interface BarricadePlacement {
  id: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  subtitle: string;
}

const MAX_PUDDLES = 56;

export function FloodHazards3D() {
  const hydrology = useGardenStore((s) => s.hydrology);
  const communityPins = useGardenStore((s) => s.communityPins);
  const navigateToWorldPoint = useGardenStore((s) => s.navigateToWorldPoint);

  const puddleMeshRef = useRef<THREE.InstancedMesh>(null);
  const beaconMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  // 1. Place 3D ranger sawhorse barricades at dry-to-flooded trail entrances
  const barricades = useMemo<BarricadePlacement[]>(() => {
    if (hydrology.closedEdgeIds.length === 0) return [];
    const closedSet = new Set(hydrology.closedEdgeIds);
    const out: BarricadePlacement[] = [];

    for (const edgeId of hydrology.closedEdgeIds) {
      const edge = trailGraph.edgesById.get(edgeId);
      if (!edge || edge.points.length < 2) continue;

      const fromHasDry = (trailGraph.adjacency.get(edge.from) ?? []).some(
        (r) => !closedSet.has(r.edge.id)
      );
      const toHasDry = (trailGraph.adjacency.get(edge.to) ?? []).some(
        (r) => !closedSet.has(r.edge.id)
      );

      const placements: { forward: boolean; prog: number }[] = [];
      if (fromHasDry) placements.push({ forward: true, prog: 0.14 });
      if (toHasDry) placements.push({ forward: false, prog: 0.14 });
      if (placements.length === 0) placements.push({ forward: true, prog: 0.5 });

      for (const p of placements) {
        const pts = trailGraph.getDirectedPoints(edge.id, p.forward);
        const s = samplePolylineAtProgress(pts, p.prog);
        const groundY = sampleElevation(s.x, s.z, gardensGIS.elevationGrid);
        const waterY = Math.max(groundY, hydrology.waterLevelY);
        const depthCm = Math.max(
          15,
          Math.round((hydrology.waterLevelY - groundY + 0.18) * 100)
        );
        out.push({
          id: `${edge.id}-${p.forward ? 'f' : 'r'}`,
          x: s.x,
          y: waterY + 0.04,
          z: s.z,
          yaw: s.heading,
          subtitle:
            hydrology.lakeSurgeCm >= 45
              ? `LAKE SURGE · ${depthCm}cm DEEP`
              : `MUDDY / FLOODED · DETOUR ACTIVE`,
        });
      }
      if (out.length >= 12) break;
    }

    return out;
  }, [hydrology.closedEdgeIds, hydrology.waterLevelY, hydrology.lakeSurgeCm]);

  // 2. Reflective rain puddle coordinates along wet & caution trails
  const puddles = useMemo(() => {
    if (hydrology.groundWetnessPct < 48) return [];
    const list: { x: number; y: number; z: number; sx: number; sz: number; rot: number }[] = [];
    const targetIds = new Set([...hydrology.cautionEdgeIds, ...hydrology.closedEdgeIds]);

    for (const edge of gardensGIS.edges) {
      if (!targetIds.has(edge.id) && hydrology.groundWetnessPct < 70) continue;
      const pts = trailGraph.getDirectedPoints(edge.id, true);
      const steps = targetIds.has(edge.id) ? [0.28, 0.55, 0.78] : [0.5];
      for (const prog of steps) {
        if (list.length >= MAX_PUDDLES) break;
        const s = samplePolylineAtProgress(pts, prog);
        const y = sampleElevation(s.x, s.z, gardensGIS.elevationGrid) + 0.135;
        if (y < hydrology.waterLevelY + 0.02) continue;
        const seed = Math.abs(Math.sin(s.x * 12.9898 + s.z * 78.233));
        const wetScale = 0.7 + (hydrology.groundWetnessPct / 100) * 0.9;
        list.push({
          x: s.x + (seed - 0.5) * 1.1,
          y,
          z: s.z + ((seed * 3.7) % 1 - 0.5) * 1.1,
          sx: (1.1 + seed * 1.35) * wetScale,
          sz: (0.85 + ((seed * 5.3) % 1) * 1.15) * wetScale,
          rot: seed * Math.PI * 2,
        });
      }
      if (list.length >= MAX_PUDDLES) break;
    }
    return list;
  }, [
    hydrology.groundWetnessPct,
    hydrology.cautionEdgeIds,
    hydrology.closedEdgeIds,
    hydrology.waterLevelY,
  ]);

  useEffect(() => {
    if (!puddleMeshRef.current) return;
    for (let i = 0; i < MAX_PUDDLES; i++) {
      if (i < puddles.length) {
        const p = puddles[i];
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(-Math.PI / 2, 0, p.rot);
        dummy.scale.set(p.sx, p.sz, 1);
      } else {
        dummy.position.set(0, -100, 0);
        dummy.scale.set(0.001, 0.001, 0.001);
      }
      dummy.updateMatrix();
      puddleMeshRef.current.setMatrixAt(i, dummy.matrix);
    }
    puddleMeshRef.current.instanceMatrix.needsUpdate = true;
  }, [puddles, dummy]);

  useFrame(({ clock }) => {
    if (beaconMatRef.current) {
      const pulse = 0.55 + Math.max(0, Math.sin(clock.elapsedTime * 5.2)) * 1.9;
      beaconMatRef.current.emissiveIntensity = pulse;
    }
  });

  const closedSignTex = useMemo(
    () =>
      getHazardSignTexture(
        'CLOSED · FLOODED',
        hydrology.lakeSurgeCm >= 45
          ? `LAKE +${(hydrology.lakeSurgeCm / 100).toFixed(2)}m · TAKE HIGH GROUND`
          : 'SATURATED TRAIL · USE DRY DETOUR'
      ),
    [hydrology.lakeSurgeCm]
  );

  return (
    <group>
      {/* Reflective Rain Puddles on Saturated & Slippery Trails (1 Instanced Draw Call) */}
      <instancedMesh
        ref={puddleMeshRef}
        args={[undefined, undefined, MAX_PUDDLES]}
        frustumCulled={false}
        visible={puddles.length > 0}
      >
        <circleGeometry args={[1, 14]} />
        <meshStandardMaterial
          color="#386475"
          roughness={0.08}
          metalness={0.48}
          transparent
          opacity={Math.min(0.76, 0.35 + (hydrology.groundWetnessPct / 100) * 0.42)}
          depthWrite={false}
        />
      </instancedMesh>

      {/* 3D Ranger Trailhead Barricades with Flashing Warning Beacons */}
      {barricades.map((b) => (
        <group key={b.id} position={[b.x, b.y, b.z]} rotation={[0, b.yaw, 0]}>
          {/* Left & Right Wooden Sawhorse A-Frame Legs */}
          {[-0.95, 0.95].map((lx, li) => (
            <group key={li} position={[lx, 0, 0]}>
              <mesh position={[0, 0.55, 0.18]} rotation={[0.26, 0, 0]}>
                <boxGeometry args={[0.1, 1.15, 0.08]} />
                <meshStandardMaterial color="#5c3d24" roughness={0.9} />
              </mesh>
              <mesh position={[0, 0.55, -0.18]} rotation={[-0.26, 0, 0]}>
                <boxGeometry args={[0.1, 1.15, 0.08]} />
                <meshStandardMaterial color="#5c3d24" roughness={0.9} />
              </mesh>
            </group>
          ))}
          {/* High-Visibility Red & White Hazard Crossbars */}
          <mesh position={[0, 0.92, 0]}>
            <boxGeometry args={[2.35, 0.22, 0.09]} />
            <meshStandardMaterial color="#dc2626" roughness={0.5} />
          </mesh>
          {[-0.65, 0, 0.65].map((sx, si) => (
            <mesh key={si} position={[sx, 0.92, 0.05]}>
              <boxGeometry args={[0.28, 0.23, 0.02]} />
              <meshStandardMaterial color="#f8fafc" roughness={0.4} />
            </mesh>
          ))}
          <mesh position={[0, 0.52, 0]}>
            <boxGeometry args={[2.25, 0.14, 0.08]} />
            <meshStandardMaterial color="#f59e0b" roughness={0.55} />
          </mesh>
          {/* Flashing Amber Beacon Lamp */}
          <mesh position={[0, 1.16, 0]}>
            <cylinderGeometry args={[0.11, 0.13, 0.2, 10]} />
            <meshStandardMaterial
              ref={beaconMatRef}
              color="#fbbf24"
              emissive="#f59e0b"
              emissiveIntensity={1.6}
            />
          </mesh>
          {/* Crisp Floating Hazard Sign Sprite */}
          <sprite position={[0, 2.25, 0]} scale={[3.4, 1.05, 1]}>
            <spriteMaterial map={closedSignTex} transparent depthWrite={false} />
          </sprite>
        </group>
      ))}

      {/* Crowd-Sourced Live "Waze for the Gardens" Community Pins */}
      {communityPins.map((pin) => {
        const meta = PIN_KIND_META[pin.kind];
        const groundY = Math.max(
          sampleElevation(pin.x, pin.z, gardensGIS.elevationGrid),
          hydrology.waterLevelY
        );
        const tex = getCommunityPinTexture(
          pin.label,
          `${pin.note.slice(0, 22)} · ${formatRelativeAge(pin.createdAt)}`,
          meta.color
        );
        return (
          <group
            key={pin.id}
            position={[pin.x, groundY + 0.08, pin.z]}
            onClick={(e) => {
              e.stopPropagation();
              navigateToWorldPoint(pin.x, pin.z, `Route to ${pin.label}`);
            }}
          >
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.05, 0]}>
              <ringGeometry args={[0.55, 0.9, 20]} />
              <meshBasicMaterial
                color={meta.color}
                transparent
                opacity={0.78}
                side={THREE.DoubleSide}
                depthWrite={false}
              />
            </mesh>
            <mesh position={[0, 1.45, 0]}>
              <cylinderGeometry args={[0.045, 0.045, 2.8, 6]} />
              <meshStandardMaterial
                color={meta.color}
                emissive={meta.color}
                emissiveIntensity={0.7}
              />
            </mesh>
            <sprite position={[0, 3.25, 0]} scale={[4.4, 1.25, 1]}>
              <spriteMaterial map={tex} transparent depthWrite={false} />
            </sprite>
          </group>
        );
      })}
    </group>
  );
}
