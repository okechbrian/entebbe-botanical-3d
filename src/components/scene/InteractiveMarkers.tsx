'use client';

import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { CycleContext } from './CycleContext';
import { useContext } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  ENTRY_GATES,
  gardensGIS,
  poiWorldPositions,
  speciesPOIs,
} from '@/lib/gis/data';
import { sampleElevation } from '@/lib/gis/projection';
import { useGardenStore } from '@/lib/store/useGardenStore';
import {
  getGateSignTexture,
  getPoiLabelTexture,
} from '@/lib/textures/spriteLabels';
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
  const mode = useGardenStore((s) => s.mode);
  const poiCategoryFilter = useGardenStore((s) => s.poiCategoryFilter);
  const poiSearchQuery = useGardenStore((s) => s.poiSearchQuery);
  const customWaypoints = useGardenStore((s) => s.customWaypoints);

  const cycle=useContext(CycleContext);
  const monkeyGroupRef = useRef<THREE.Group>(null);
  const kingfisherRef = useRef<THREE.Group>(null);

  const gateData = useMemo(() => {
    return ENTRY_GATES.map((gate) => ({
      gate,
      gy: sampleElevation(gate.x, gate.z, gardensGIS.elevationGrid),
      tex: getGateSignTexture(gate.shortLabel, gate.road),
    }));
  }, []);

  const markers = useMemo(() => {
    return speciesPOIs.map((poi) => {
      const [x, z] = poiWorldPositions[poi.id];
      const y = sampleElevation(x, z, gardensGIS.elevationGrid);
      const tex = getPoiLabelTexture(poi.title, CATEGORY_COLORS[poi.category]);
      return { poi, x, y, z, tex };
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
    const quiet=cycle && (cycle.now.night||cycle.now.rain>.55);
    if (monkeyGroupRef.current) {
      monkeyGroupRef.current.visible=!quiet;
      monkeyGroupRef.current.children.forEach((m, idx) => {
        m.position.y = 7.5 + Math.sin(t * 2.1 + idx * 1.7) * 0.9;
        m.position.x = Math.cos(t * 0.6 + idx * 2.1) * 2.8;
      });
    }
    if (kingfisherRef.current) {
      kingfisherRef.current.visible=!quiet;
      kingfisherRef.current.position.x = kingfisherPos[0] + Math.cos(t * 0.8) * 9;
      kingfisherRef.current.position.z = kingfisherPos[1] + Math.sin(t * 0.8) * 9;
      kingfisherRef.current.position.y = kingfisherBaseY + 4.8 + Math.sin(t * 3.2) * 0.6;
      kingfisherRef.current.rotation.y = -t * 0.8;
    }
  });

  const q = poiSearchQuery.trim().toLowerCase();

  return (
    <group>
      {/* Clearly Labeled 3D Entry Gate Archways with Pure GPU Sprite Signboards */}
      {gateData.map(({ gate, gy, tex }) => (
        <group
          key={gate.id}
          position={[gate.x, gy, gate.z]}
          rotation={[0, gate.headingRad, 0]}
          onClick={(e) => {
            e.stopPropagation();
            selectPOI(gate.poiId);
          }}
        >
          <mesh position={[-3.2, 2.2, 0]}>
            <boxGeometry args={[0.9, 4.4, 0.9]} />
            <meshStandardMaterial color="#8c7a62" roughness={0.9} />
          </mesh>
          <mesh position={[3.2, 2.2, 0]}>
            <boxGeometry args={[0.9, 4.4, 0.9]} />
            <meshStandardMaterial color="#8c7a62" roughness={0.9} />
          </mesh>
          <mesh position={[0, 4.5, 0]}>
            <boxGeometry args={[7.8, 0.95, 0.55]} />
            <meshStandardMaterial color="#14532d" roughness={0.72} />
          </mesh>
          <mesh position={[0, 5.18, 0]}>
            <boxGeometry args={[8.2, 0.28, 1.1]} />
            <meshStandardMaterial color="#5c3a21" roughness={0.85} />
          </mesh>
          <mesh position={[-5.1, 1.4, 0.5]}>
            <boxGeometry args={[2.4, 2.8, 2.2]} />
            <meshStandardMaterial color="#d4c3a3" roughness={0.85} />
          </mesh>
          <mesh position={[-5.1, 3.3, 0.5]}>
            <coneGeometry args={[2.1, 1.3, 4]} />
            <meshStandardMaterial color="#5c3a21" roughness={0.9} />
          </mesh>
          {/* GPU Sprite Signboard (0 DOM writes/frame!) */}
          <sprite position={[0, 6.7, 0]} scale={[8.6, 2.4, 1]}>
            <spriteMaterial map={tex} transparent depthWrite={false} />
          </sprite>
        </group>
      ))}

      {/* Interactive GIS Specimen & Landmark Beacons (Pure GPU Sprites — 0 DOM overhead) */}
      {markers.map(({ poi, x, y, z, tex }) => {
        const color = CATEGORY_COLORS[poi.category];
        const isSelected = selectedPoiId === poi.id;
        const matchesFilter =
          (poiCategoryFilter === 'all' || poi.category === poiCategoryFilter) &&
          (!q ||
            poi.title.toLowerCase().includes(q) ||
            poi.scientificName.toLowerCase().includes(q));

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
              <ringGeometry args={[0.95, 1.3, 18]} />
              <meshBasicMaterial
                color={color}
                transparent
                opacity={isSelected ? 0.95 : 0.55}
              />
            </mesh>
            <mesh position={[0, 3.6, 0]}>
              <cylinderGeometry args={[0.06, 0.18, 7.2, 6]} />
              <meshBasicMaterial
                color={color}
                transparent
                opacity={isSelected ? 0.55 : 0.22}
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
            {mode === 'tour' && poi.id !== 'poi-north-gate' && poi.id !== 'poi-south-gate' && (
              <sprite position={[0, 4.6, 0]} scale={[6.8, 1.28, 1]}>
                <spriteMaterial map={tex} transparent depthWrite={false} />
              </sprite>
            )}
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
              <sphereGeometry args={[0.42, 8, 8]} />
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
            <mesh>
              <sphereGeometry args={[0.38, 8, 8]} />
              <meshStandardMaterial color="#18181b" roughness={0.8} />
            </mesh>
            <mesh position={[0, -0.1, -0.25]}>
              <sphereGeometry args={[0.26, 8, 8]} />
              <meshStandardMaterial color="#f8fafc" roughness={0.75} />
            </mesh>
            <mesh position={[0, -0.2, -0.65]} rotation={[0.7, 0, 0]}>
              <cylinderGeometry args={[0.05, 0.08, 0.9, 5]} />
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
          <coneGeometry args={[0.18, 0.65, 5]} />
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
