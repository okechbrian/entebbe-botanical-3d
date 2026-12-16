'use client';

import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import {
  ENTRY_GATES,
  gardensGIS,
  poiWorldPositions,
  speciesPOIs,
} from '@/lib/gis/data';
import { sampleElevation } from '@/lib/gis/projection';
import { useGardenStore } from '@/lib/store/useGardenStore';
import type { POICategory } from '@/lib/gis/types';

const CATEGORY_COLORS: Record<POICategory, string> = {
  landmark: '#f59e0b',
  flora: '#22c55e',
  medicinal: '#a3e635',
  wildlife: '#38bdf8',
};

export function InteractiveMarkers() {
  const selectedPoiId = useGardenStore((s) => s.selectedPoiId);
  const selectPOI = useGardenStore((s) => s.selectPOI);
  const worldX = useGardenStore((s) => s.worldX);
  const worldZ = useGardenStore((s) => s.worldZ);
  const mode = useGardenStore((s) => s.mode);
  const poiCategoryFilter = useGardenStore((s) => s.poiCategoryFilter);
  const poiSearchQuery = useGardenStore((s) => s.poiSearchQuery);
  const customWaypoints = useGardenStore((s) => s.customWaypoints);

  const monkeyGroupRef = useRef<THREE.Group>(null);
  const kingfisherRef = useRef<THREE.Group>(null);

  const markers = useMemo(() => {
    return speciesPOIs.map((poi) => {
      const [x, z] = poiWorldPositions[poi.id];
      const y = sampleElevation(x, z, gardensGIS.elevationGrid);
      return { poi, x, y, z };
    });
  }, []);

  const colobusPos = poiWorldPositions['poi-colobus-troop'] ?? [55, -110];
  const colobusBaseY = sampleElevation(colobusPos[0], colobusPos[1], gardensGIS.elevationGrid);
  const kingfisherPos = poiWorldPositions['poi-pied-kingfisher'] ?? [265, 100];
  const kingfisherBaseY = sampleElevation(
    kingfisherPos[0],
    kingfisherPos[1],
    gardensGIS.elevationGrid
  );

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (monkeyGroupRef.current) {
      monkeyGroupRef.current.children.forEach((m, idx) => {
        m.position.y = 7.5 + Math.sin(t * 2.1 + idx * 1.7) * 0.9;
        m.position.x = Math.cos(t * 0.6 + idx * 2.1) * 2.8;
      });
    }
    if (kingfisherRef.current) {
      kingfisherRef.current.position.x =
        kingfisherPos[0] + Math.cos(t * 0.8) * 9;
      kingfisherRef.current.position.z =
        kingfisherPos[1] + Math.sin(t * 0.8) * 9;
      kingfisherRef.current.position.y =
        kingfisherBaseY + 4.8 + Math.sin(t * 3.2) * 0.6;
      kingfisherRef.current.rotation.y = -t * 0.8;
    }
  });

  const q = poiSearchQuery.trim().toLowerCase();

  return (
    <group>
      {/* Clearly Labeled 3D Architectural Entry Gate Archways */}
      {ENTRY_GATES.map((gate) => {
        const gy = sampleElevation(gate.x, gate.z, gardensGIS.elevationGrid);
        const dist = Math.hypot(gate.x - worldX, gate.z - worldZ);
        const showGateLabel = dist < 240;
        return (
          <group
            key={gate.id}
            position={[gate.x, gy, gate.z]}
            rotation={[0, gate.headingRad, 0]}
            onClick={(e) => {
              e.stopPropagation();
              selectPOI(gate.poiId);
            }}
          >
            {/* Left & Right Stone Gate Pillars */}
            <mesh position={[-3.2, 2.2, 0]} castShadow receiveShadow>
              <boxGeometry args={[0.9, 4.4, 0.9]} />
              <meshStandardMaterial color="#8c7a62" roughness={0.9} />
            </mesh>
            <mesh position={[3.2, 2.2, 0]} castShadow receiveShadow>
              <boxGeometry args={[0.9, 4.4, 0.9]} />
              <meshStandardMaterial color="#8c7a62" roughness={0.9} />
            </mesh>
            {/* Overhead Timber Entry Archway Signboard */}
            <mesh position={[0, 4.5, 0]} castShadow>
              <boxGeometry args={[7.8, 0.95, 0.55]} />
              <meshStandardMaterial color="#14532d" roughness={0.72} />
            </mesh>
            <mesh position={[0, 5.18, 0]} castShadow>
              <boxGeometry args={[8.2, 0.28, 1.1]} />
              <meshStandardMaterial color="#5c3a21" roughness={0.85} />
            </mesh>
            {/* Ticket & Visitor Reception Kiosk */}
            <mesh position={[-5.1, 1.4, 0.5]} castShadow receiveShadow>
              <boxGeometry args={[2.4, 2.8, 2.2]} />
              <meshStandardMaterial color="#d4c3a3" roughness={0.85} />
            </mesh>
            <mesh position={[-5.1, 3.3, 0.5]} castShadow>
              <coneGeometry args={[2.1, 1.3, 4]} />
              <meshStandardMaterial color="#5c3a21" roughness={0.9} />
            </mesh>
            {/* High-Contrast Always-Readable Entry Gate Label */}
            <Html position={[0, 6.4, 0]} center distanceFactor={55} zIndexRange={[15, 0]}>
              <button
                type="button"
                onClick={() => selectPOI(gate.poiId)}
                className={`cursor-pointer whitespace-nowrap rounded-xl border-2 border-emerald-300 bg-emerald-900/95 px-3 py-1.5 text-center shadow-2xl backdrop-blur-md transition hover:scale-105 ${
                  showGateLabel
                    ? 'pointer-events-auto opacity-100'
                    : 'pointer-events-none opacity-0'
                }`}
              >
                <div className="text-[11px] font-extrabold tracking-wider text-amber-300">
                  ★ {gate.shortLabel}
                </div>
                <div className="text-[10px] font-medium text-emerald-100">{gate.road}</div>
              </button>
            </Html>
          </group>
        );
      })}

      {/* Interactive GIS Specimen & Landmark Beacons */}
      {markers.map(({ poi, x, y, z }) => {
        const color = CATEGORY_COLORS[poi.category];
        const isSelected = selectedPoiId === poi.id;
        const matchesFilter =
          (poiCategoryFilter === 'all' || poi.category === poiCategoryFilter) &&
          (!q ||
            poi.title.toLowerCase().includes(q) ||
            poi.scientificName.toLowerCase().includes(q));
        const dist = Math.hypot(x - worldX, z - worldZ);
        const showLabel = matchesFilter && mode === 'tour' && (dist < 110 || isSelected);

        return (
          <group
            key={poi.id}
            position={[x, y, z]}
            visible={matchesFilter}
            onClick={(e) => {
              e.stopPropagation();
              selectPOI(poi.id);
            }}
          >
            <mesh position={[0, 0.16, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[0.95, 1.3, 24]} />
              <meshBasicMaterial
                color={color}
                transparent
                opacity={isSelected ? 0.95 : 0.55}
              />
            </mesh>
            <mesh position={[0, 3.6, 0]}>
              <cylinderGeometry args={[0.06, 0.18, 7.2, 8]} />
              <meshBasicMaterial
                color={color}
                transparent
                opacity={isSelected ? 0.55 : 0.25}
              />
            </mesh>
            <mesh position={[0, 2.9, 0]}>
              <octahedronGeometry args={[isSelected ? 0.65 : 0.45, 0]} />
              <meshStandardMaterial
                color={color}
                emissive={color}
                emissiveIntensity={0.8}
              />
            </mesh>
            <Html
              position={[0, 4.4, 0]}
              center
              distanceFactor={42}
              zIndexRange={[10, 0]}
            >
              <button
                type="button"
                onClick={() => selectPOI(poi.id)}
                className={`cursor-pointer whitespace-nowrap rounded-full border border-white/25 bg-emerald-950/85 px-2.5 py-1 text-[11px] font-medium text-white shadow-lg backdrop-blur-md transition hover:scale-105 hover:border-emerald-300 ${
                  showLabel
                    ? 'pointer-events-auto opacity-100'
                    : 'pointer-events-none opacity-0'
                }`}
              >
                <span
                  className="mr-1.5 inline-block h-2 w-2 rounded-full"
                  style={{ backgroundColor: color }}
                />
                {poi.title}
              </button>
            </Html>
          </group>
        );
      })}

      {/* Researcher-Imported Custom GPX/GeoJSON Survey Pins */}
      {customWaypoints.map((wp) => {
        const wy = sampleElevation(wp.x, wp.z, gardensGIS.elevationGrid);
        return (
          <group key={wp.id} position={[wp.x, wy, wp.z]}>
            <mesh position={[0, 2.5, 0]}>
              <cylinderGeometry args={[0.08, 0.08, 5, 6]} />
              <meshStandardMaterial color="#e879f9" emissive="#c026d3" emissiveIntensity={0.6} />
            </mesh>
            <mesh position={[0, 5.1, 0]}>
              <sphereGeometry args={[0.42, 10, 10]} />
              <meshStandardMaterial color="#f0abfc" emissive="#d946ef" emissiveIntensity={0.9} />
            </mesh>
          </group>
        );
      })}

      {/* Animated Black-and-White Colobus Monkeys in the Tarzan Rainforest Canopy */}
      <group
        ref={monkeyGroupRef}
        position={[colobusPos[0], colobusBaseY, colobusPos[1]]}
        onClick={(e) => {
          e.stopPropagation();
          selectPOI('poi-colobus-troop');
        }}
      >
        {[0, 1, 2].map((i) => (
          <group key={i} position={[i * 2.5 - 2.5, 7.5, i * 1.4]}>
            <mesh castShadow>
              <sphereGeometry args={[0.38, 10, 10]} />
              <meshStandardMaterial color="#18181b" roughness={0.8} />
            </mesh>
            <mesh position={[0, -0.1, -0.25]}>
              <sphereGeometry args={[0.26, 8, 8]} />
              <meshStandardMaterial color="#f8fafc" roughness={0.75} />
            </mesh>
            <mesh position={[0, -0.2, -0.65]} rotation={[0.7, 0, 0]}>
              <cylinderGeometry args={[0.05, 0.08, 0.9, 6]} />
              <meshStandardMaterial color="#f8fafc" roughness={0.75} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Animated Pied Kingfisher circling Lake Victoria Shoreline */}
      <group
        ref={kingfisherRef}
        position={[kingfisherPos[0], kingfisherBaseY + 4.8, kingfisherPos[1]]}
        onClick={(e) => {
          e.stopPropagation();
          selectPOI('poi-pied-kingfisher');
        }}
      >
        <mesh>
          <coneGeometry args={[0.18, 0.65, 6]} />
          <meshStandardMaterial color="#e2e8f0" />
        </mesh>
        <mesh position={[0, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <boxGeometry args={[0.04, 1.15, 0.25]} />
          <meshStandardMaterial color="#0f172a" />
        </mesh>
      </group>
    </group>
  );
}
