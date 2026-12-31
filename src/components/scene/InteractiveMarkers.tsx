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
      {/* Clearly Labeled 3D Entry Gates (Authentic UWA/NARO Main Gate Complex at Berkeley Rd) */}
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
          {gate.id === 'gate-north-main' ? (
            <>
              {/* Real Entebbe Botanical Gardens Main Gate (watched in wMxhxs89tm8 & eQvJ8obqz-0):
                  Cream plastered pillars + swung-open cream spear-finial vertical steel picket gates */}
              {[-3.6, 3.6].map((gx, gi) => (
                <group key={`pillar-${gi}`} position={[gx, 0, 0]}>
                  <mesh position={[0, 1.45, 0]} castShadow>
                    <boxGeometry args={[0.62, 2.9, 0.62]} />
                    <meshStandardMaterial color="#ebe5d5" roughness={0.82} />
                  </mesh>
                  <mesh position={[0, 2.98, 0]}>
                    <boxGeometry args={[0.78, 0.16, 0.78]} />
                    <meshStandardMaterial color="#c9c0ad" roughness={0.78} />
                  </mesh>
                  {/* Open swung-back cream spear-finial steel picket gate leaf */}
                  <group position={[gi === 0 ? 0.35 : -0.35, 0, 1.45]} rotation={[0, gi === 0 ? 1.48 : -1.48, 0]}>
                    {[-1.1, -0.7, -0.3, 0.1, 0.5, 0.9].map((px, pi) => (
                      <mesh key={pi} position={[px, 1.15, 0]}>
                        <cylinderGeometry args={[0.025, 0.025, 2.2, 5]} />
                        <meshStandardMaterial color="#f2efe4" roughness={0.45} metalness={0.35} />
                      </mesh>
                    ))}
                    <mesh position={[-0.1, 1.9, 0]}>
                      <boxGeometry args={[2.3, 0.06, 0.05]} />
                      <meshStandardMaterial color="#f2efe4" roughness={0.45} metalness={0.35} />
                    </mesh>
                  </group>
                </group>
              ))}
              {/* Clipped bright-green perimeter hedges flanking gate */}
              {[-7.2, 7.2].map((hx, hi) => (
                <mesh key={`hedge-${hi}`} position={[hx, 0.78, -0.2]} castShadow>
                  <boxGeometry args={[6.4, 1.56, 1.15]} />
                  <meshStandardMaterial color="#2f7d32" roughness={0.9} />
                </mesh>
              ))}
              {/* White pointed conical check-in canopy tent + royal-blue molded chairs */}
              <group position={[5.6, 0, 3.8]}>
                {[-1.4, 1.4].map((tx) =>
                  [-1.4, 1.4].map((tz) => (
                    <mesh key={`${tx}-${tz}`} position={[tx, 1.2, tz]}>
                      <cylinderGeometry args={[0.04, 0.04, 2.4, 6]} />
                      <meshStandardMaterial color="#d4d8dc" metalness={0.6} roughness={0.35} />
                    </mesh>
                  )),
                )}
                <mesh position={[0, 2.95, 0]} castShadow>
                  <coneGeometry args={[2.45, 1.35, 4]} />
                  <meshStandardMaterial color="#f8fafc" roughness={0.55} />
                </mesh>
                {[-0.65, 0.65].map((cx, ci) => (
                  <mesh key={ci} position={[cx, 0.42, 0.1]}>
                    <boxGeometry args={[0.48, 0.84, 0.48]} />
                    <meshStandardMaterial color="#1d4ed8" roughness={0.55} />
                  </mesh>
                ))}
              </group>
              {/* Octagonal shingled ticket kiosk behind gate */}
              <group position={[-6.0, 0, 3.9]}>
                <mesh position={[0, 1.3, 0]} castShadow>
                  <cylinderGeometry args={[1.65, 1.7, 2.6, 8]} />
                  <meshStandardMaterial color="#ebe2cf" roughness={0.85} />
                </mesh>
                <mesh position={[0, 3.15, 0]} castShadow>
                  <coneGeometry args={[2.15, 1.25, 8]} />
                  <meshStandardMaterial color="#7a5230" roughness={0.88} />
                </mesh>
              </group>
              {/* Dark-green UWA Welcome Board & White PGRC NARO Gate Rates Board */}
              <group position={[-5.1, 0, -0.8]}>
                <mesh position={[0, 1.65, 0]}>
                  <boxGeometry args={[2.4, 1.3, 0.1]} />
                  <meshStandardMaterial color="#14532d" roughness={0.6} />
                </mesh>
                <mesh position={[1.95, 1.55, 0]}>
                  <boxGeometry args={[1.25, 1.55, 0.08]} />
                  <meshStandardMaterial color="#f8fafc" roughness={0.55} />
                </mesh>
              </group>
              {/* Tall silver galvanized dual-head solar streetlamp */}
              <group position={[4.5, 0, -1.2]}>
                <mesh position={[0, 3.6, 0]}>
                  <cylinderGeometry args={[0.07, 0.11, 7.2, 8]} />
                  <meshStandardMaterial color="#cbd5e1" metalness={0.7} roughness={0.32} />
                </mesh>
                <mesh position={[0, 7.3, 0]} rotation={[0.25, 0, 0]}>
                  <boxGeometry args={[0.95, 0.06, 0.6]} />
                  <meshStandardMaterial color="#1e3a5f" metalness={0.6} roughness={0.25} />
                </mesh>
              </group>
              <sprite position={[0, 5.2, 0]} scale={[6.6, 1.8, 1]}>
                <spriteMaterial map={tex} transparent depthWrite={false} />
              </sprite>
            </>
          ) : (
            <>
              <mesh position={[-3.2, 2.2, 0]}>
                <boxGeometry args={[0.85, 4.2, 0.85]} />
                <meshStandardMaterial color="#d8cbb4" roughness={0.85} />
              </mesh>
              <mesh position={[3.2, 2.2, 0]}>
                <boxGeometry args={[0.85, 4.2, 0.85]} />
                <meshStandardMaterial color="#d8cbb4" roughness={0.85} />
              </mesh>
              <mesh position={[0, 4.4, 0]}>
                <boxGeometry args={[7.4, 0.8, 0.48]} />
                <meshStandardMaterial color="#14532d" roughness={0.7} />
              </mesh>
              <sprite position={[0, 6.4, 0]} scale={[6.6, 1.8, 1]}>
                <spriteMaterial map={tex} transparent depthWrite={false} />
              </sprite>
            </>
          )}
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
              <sprite position={[0, 4.5, 0]} scale={[4.9, 0.95, 1]}>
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
