'use client';

import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { gardensGIS } from '@/lib/gis/data';
import { latLonToENU, sampleElevation } from '@/lib/gis/projection';
import { useGardenStore } from '@/lib/store/useGardenStore';

function posAtLatLon(lat: number, lon: number): [number, number, number] {
  const [x, z] = latLonToENU(lat, lon);
  const y = sampleElevation(x, z, gardensGIS.elevationGrid);
  return [x, y, z];
}

export function ThatchedBanda({
  position,
  radius = 3.8,
}: {
  position: [number, number, number];
  radius?: number;
}) {
  const posts = 6;
  return (
    <group position={position}>
      {/* Raised Stone Plinth */}
      <mesh position={[0, 0.16, 0]} receiveShadow>
        <cylinderGeometry args={[radius * 0.96, radius * 1.02, 0.32, 14]} />
        <meshStandardMaterial color="#8c7d6b" roughness={0.92} />
      </mesh>
      {/* Eucalyptus Timber Posts */}
      {Array.from({ length: posts }).map((_, i) => {
        const a = (i / posts) * Math.PI * 2;
        return (
          <mesh
            key={i}
            position={[Math.cos(a) * radius * 0.78, 1.55, Math.sin(a) * radius * 0.78]}
          >
            <cylinderGeometry args={[0.1, 0.12, 2.6, 7]} />
            <meshStandardMaterial color="#5c3d24" roughness={0.88} />
          </mesh>
        );
      })}
      {/* Center Table */}
      <mesh position={[0, 0.85, 0]}>
        <cylinderGeometry args={[radius * 0.34, radius * 0.34, 0.08, 10]} />
        <meshStandardMaterial color="#734d2e" roughness={0.82} />
      </mesh>
      <mesh position={[0, 0.52, 0]}>
        <cylinderGeometry args={[0.12, 0.16, 0.65, 7]} />
        <meshStandardMaterial color="#5c3d24" roughness={0.88} />
      </mesh>
      {/* Warm Hanging Lantern */}
      <mesh position={[0, 2.45, 0]}>
        <sphereGeometry args={[0.2, 8, 8]} />
        <meshStandardMaterial
          color="#fef08a"
          emissive="#f59e0b"
          emissiveIntensity={1.1}
        />
      </mesh>
      {/* Multi-Tiered Golden Papyrus Thatch Roof */}
      <mesh position={[0, 3.25, 0]} castShadow>
        <coneGeometry args={[radius * 1.12, 1.55, 14]} />
        <meshStandardMaterial color="#9e7b47" roughness={0.95} />
      </mesh>
      <mesh position={[0, 3.95, 0]} castShadow>
        <coneGeometry args={[radius * 0.65, 1.1, 12]} />
        <meshStandardMaterial color="#876638" roughness={0.95} />
      </mesh>
    </group>
  );
}

/**
 * Exact georeferenced 3D architectural & natural landmarks extracted from Zoom-19 Maxar aerial imagery
 * and OpenStreetMap vectors across Entebbe Botanical Gardens (Est. 1898).
 */
export function ParkLandmarks() {
  const canoeRef = useRef<THREE.Group>(null);

  const coords = useMemo(() => {
    const nurseryMain = posAtLatLon(0.0642, 32.47821); // WAY 368630072 Entebbe Botanical Gardens Nursery
    const nurseryMedicinal = posAtLatLon(0.06436, 32.4771); // WAY 368630071 Medicinal Plants Nursery
    const curatorOffice = posAtLatLon(0.06353, 32.47684); // WAY 1593647186 Curator & Herbarium Office
    const bandaCafe1 = posAtLatLon(0.05975, 32.48208); // WAY 1074673216 Waterfront Cafe
    const bandaRest = posAtLatLon(0.05995, 32.48215); // WAY 1074673217 Lakeside Restaurant
    const bandaCafe2 = posAtLatLon(0.05947, 32.48136); // WAY 1216488477 Southern Beach Banda
    const lakePier = posAtLatLon(0.06045, 32.48208); // Lake Victoria Boat Landing & Viewing Pier
    const rockyPromontory = posAtLatLon(0.06115, 32.48235); // Zoom-19 Eastern Rocky Headland Point
    const historicRuins = posAtLatLon(0.062299, 32.480032); // NODE 11271635824 Historic Colonial Ruins
    const scenicBench = posAtLatLon(0.062236, 32.478652); // NODE 11271635855 Mapped Overlook Bench
    const heritageBench = posAtLatLon(0.06319, 32.47592); // Main Gate Heritage Lawn Mahogany Bench
    const mainGate = posAtLatLon(0.06332, 32.47528); // Real Berkeley Rd UWA/NARO Main Gate & Check-In Tent
    const lawnGazebo1 = posAtLatLon(0.06302, 32.47745); // Green-and-white octagonal park shelter on open lawn
    const lawnGazebo2 = posAtLatLon(0.06195, 32.47935); // Second open-lawn green-and-white shelter
    const lakeOverlook = posAtLatLon(0.06088, 32.48202); // White metal guardrail + dark-green bollards lake overlook
    const tarzanArch = posAtLatLon(0.06445, 32.4785); // Tarzan 1940s Rainforest Canopy Arch
    const victoriaMall = posAtLatLon(0.06615, 32.47605); // NW Perimeter Landmark (Zoom-19 Red Roof + Dome)
    const imperialHotel = posAtLatLon(0.05865, 32.48075); // SW Perimeter Landmark (Imperial Botanical Beach Hotel)

    // Granite shoreline boulder clusters along the rocky headland & beaches visible in Zoom-19 aerials
    const shoreBoulders: { pos: [number, number, number]; scale: [number, number, number]; rot: number }[] = [];
    const boulderCoords: [number, number][] = [
      [0.06128, 32.48248],
      [0.06112, 32.48258],
      [0.06098, 32.48244],
      [0.06082, 32.48231],
      [0.06152, 32.48215],
      [0.0621, 32.48135],
      [0.0631, 32.48055],
      [0.0641, 32.48015],
    ];
    boulderCoords.forEach(([lat, lon], idx) => {
      const [bx, bz] = latLonToENU(lat, lon);
      const by = Math.max(0.05, sampleElevation(bx, bz, gardensGIS.elevationGrid) - 0.15);
      shoreBoulders.push({
        pos: [bx, by, bz],
        scale: [1.4 + (idx % 3) * 0.65, 0.85 + (idx % 2) * 0.45, 1.2 + (idx % 4) * 0.5],
        rot: idx * 1.15,
      });
    });

    // Carved wooden trail directional fingerposts at major multi-way junctions
    const signposts = gardensGIS.nodes
      .filter((n) => (n.degree ?? 0) >= 3)
      .filter((_, idx) => idx % 2 === 0)
      .slice(0, 12)
      .map((n) => ({
        id: n.id,
        x: n.x + 2.45,
        y: sampleElevation(n.x + 2.45, n.z + 1.2, gardensGIS.elevationGrid),
        z: n.z + 1.2,
      }));

    return {
      nurseryMain,
      nurseryMedicinal,
      curatorOffice,
      bandaCafe1,
      bandaRest,
      bandaCafe2,
      lakePier,
      rockyPromontory,
      historicRuins,
      scenicBench,
      heritageBench,
      mainGate,
      lawnGazebo1,
      lawnGazebo2,
      lakeOverlook,
      tarzanArch,
      victoriaMall,
      imperialHotel,
      shoreBoulders,
      signposts,
    };
  }, []);

  useFrame(({ clock }) => {
    if (canoeRef.current) {
      const t = clock.elapsedTime;
      const waterY = useGardenStore.getState().hydrology.waterLevelY;
      canoeRef.current.position.y =
        waterY - (coords.lakePier[1] + 0.35) + 0.14 + Math.sin(t * 1.8) * 0.06;
      canoeRef.current.rotation.z = Math.sin(t * 1.5) * 0.055;
      canoeRef.current.rotation.x = Math.cos(t * 1.2) * 0.035;
    }
  });

  return (
    <group>
      {/* 1. Entebbe Plant Genetic Resources Nursery & Shade-Net Greenhouses (WAY 368630072 & 368630071) */}
      {[coords.nurseryMain, coords.nurseryMedicinal].map((pos, nIdx) => (
        <group key={`nursery-${nIdx}`} position={pos} rotation={[0, nIdx === 0 ? 0.28 : -0.18, 0]}>
          {[-3.6, 3.6].map((gx, gi) => (
            <group key={gi} position={[gx, 0, 0]}>
              {/* Arched Translucent Emerald Shade-House Tunnel */}
              <mesh position={[0, 1.45, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[2.5, 2.5, 12.5, 12, 1, false, 0, Math.PI]} />
                <meshStandardMaterial
                  color="#2f7a4d"
                  emissive="#123822"
                  emissiveIntensity={0.25}
                  transparent
                  opacity={0.78}
                  roughness={0.55}
                  side={THREE.DoubleSide}
                />
              </mesh>
              {/* Raised Seedling Propagation Tables inside Shade-House */}
              {[-1.1, 1.1].map((tx, ti) => (
                <mesh key={ti} position={[tx, 0.72, 0]}>
                  <boxGeometry args={[1.1, 0.14, 10.5]} />
                  <meshStandardMaterial color="#4a7c38" roughness={0.85} />
                </mesh>
              ))}
            </group>
          ))}
          {/* Blue Rainwater Harvesting Tank */}
          <mesh position={[7.4, 1.25, -4.2]}>
            <cylinderGeometry args={[1.05, 1.05, 2.5, 12]} />
            <meshStandardMaterial color="#0284c7" roughness={0.45} />
          </mesh>
        </group>
      ))}

      {/* 2. 1898 Curator Office & National Herbarium Colonial Bungalow (WAY 1593647186) */}
      <group position={coords.curatorOffice} rotation={[0, 0.42, 0]}>
        {/* Whitewashed Colonial Masonry Walls */}
        <mesh position={[0, 1.85, 0]} castShadow receiveShadow>
          <boxGeometry args={[14.5, 3.5, 8.2]} />
          <meshStandardMaterial color="#f1ead8" roughness={0.82} />
        </mesh>
        {/* Wrap-Around Veranda Deck */}
        <mesh position={[0, 0.2, 0.6]} receiveShadow>
          <boxGeometry args={[16.2, 0.4, 10.2]} />
          <meshStandardMaterial color="#9c7e63" roughness={0.9} />
        </mesh>
        {/* Terracotta Corrugated Hipped Roof (matches Zoom-19 red roof) */}
        <mesh position={[0, 4.45, 0.4]} rotation={[0, Math.PI / 4, 0]} castShadow>
          <coneGeometry args={[11.8, 2.35, 4]} />
          <meshStandardMaterial color="#a63a2b" roughness={0.74} />
        </mesh>
        {/* Front Veranda Timber Columns */}
        {[-6.2, -3.1, 0, 3.1, 6.2].map((cx, ci) => (
          <mesh key={ci} position={[cx, 1.85, 5.1]}>
            <cylinderGeometry args={[0.13, 0.15, 3.2, 8]} />
            <meshStandardMaterial color="#ffffff" roughness={0.7} />
          </mesh>
        ))}
        {/* Botanical Blocks A-M Map Display Board */}
        <group position={[5.8, 0, 6.8]} rotation={[0, -0.3, 0]}>
          <mesh position={[-0.75, 1.05, 0]}>
            <cylinderGeometry args={[0.07, 0.08, 2.1, 6]} />
            <meshStandardMaterial color="#4a321d" />
          </mesh>
          <mesh position={[0.75, 1.05, 0]}>
            <cylinderGeometry args={[0.07, 0.08, 2.1, 6]} />
            <meshStandardMaterial color="#4a321d" />
          </mesh>
          <mesh position={[0, 1.55, 0]}>
            <boxGeometry args={[1.9, 1.15, 0.12]} />
            <meshStandardMaterial color="#14532d" roughness={0.65} />
          </mesh>
        </group>
      </group>

      {/* 3. Waterfront Thatched Banda Restaurant & Lakeside Cafes (WAY 1074673216, 1074673217, 1216488477) */}
      <ThatchedBanda position={coords.bandaRest} radius={4.6} />
      <ThatchedBanda position={coords.bandaCafe1} radius={3.6} />
      <ThatchedBanda position={coords.bandaCafe2} radius={3.8} />

      {/* 4. Lake Victoria Timber Viewing Pier & Moored Ugandan Ssese Wooden Canoe */}
      <group position={[coords.lakePier[0] + 6, coords.lakePier[1] + 0.35, coords.lakePier[2]]} rotation={[0, 0.12, 0]}>
        {/* 22-Meter Elevated Timber Deck Extending East Out Over Lake Victoria */}
        <mesh position={[10.5, 0.55, 0]} castShadow receiveShadow>
          <boxGeometry args={[22.0, 0.26, 3.4]} />
          <meshStandardMaterial color="#8a5f38" roughness={0.84} />
        </mesh>
        {/* Pier Pilings & Rope Posts */}
        {[1, 5, 9, 13, 17, 20.5].map((px, pi) => (
          <group key={pi} position={[px, 0, 0]}>
            <mesh position={[0, 0.35, -1.52]}>
              <cylinderGeometry args={[0.13, 0.15, 2.8, 7]} />
              <meshStandardMaterial color="#4f351f" roughness={0.9} />
            </mesh>
            <mesh position={[0, 0.35, 1.52]}>
              <cylinderGeometry args={[0.13, 0.15, 2.8, 7]} />
              <meshStandardMaterial color="#4f351f" roughness={0.9} />
            </mesh>
          </group>
        ))}
        {/* Orange Lifebuoy Ring at Pier Head */}
        <mesh position={[20.5, 1.15, -1.55]} rotation={[0, Math.PI / 2, 0]}>
          <torusGeometry args={[0.34, 0.09, 8, 16]} />
          <meshStandardMaterial color="#f97316" emissive="#c2410c" emissiveIntensity={0.45} />
        </mesh>
        {/* Lake Victoria Hydrology Depth Staff Gauge (Graduated 0.0m -> +1.5m Bands) */}
        <group position={[4.5, -coords.lakePier[1] - 0.35, -2.05]}>
          <mesh position={[0, 1.0, 0]}>
            <boxGeometry args={[0.16, 2.2, 0.1]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.45} />
          </mesh>
          {[0.25, 0.75, 1.25, 1.75].map((gy, gi) => (
            <mesh key={gi} position={[0, gy, 0.06]}>
              <boxGeometry args={[0.17, 0.22, 0.02]} />
              <meshStandardMaterial
                color={gi >= 2 ? '#dc2626' : gi === 1 ? '#f59e0b' : '#0284c7'}
                roughness={0.4}
              />
            </mesh>
          ))}
        </group>
        {/* Moored Bobbing Ugandan Ssese Wooden Canoe */}
        <group ref={canoeRef} position={[16.5, -0.35, 3.4]} rotation={[0, 0.25, 0]}>
          <mesh scale={[2.8, 0.5, 0.75]}>
            <sphereGeometry args={[0.85, 12, 8]} />
            <meshStandardMaterial color="#0284c7" roughness={0.62} />
          </mesh>
          <mesh position={[0, 0.22, 0]} scale={[2.5, 0.26, 0.58]}>
            <sphereGeometry args={[0.82, 10, 6]} />
            <meshStandardMaterial color="#d97706" roughness={0.8} />
          </mesh>
        </group>
      </group>

      {/* 5. Eastern Rocky Headland Granite Boulders & Lakefront Outcrops (Zoom-19 Promontory) */}
      {coords.shoreBoulders.map((b, bi) => (
        <mesh
          key={`boulder-${bi}`}
          position={b.pos}
          rotation={[0.15, b.rot, 0.1]}
          scale={b.scale}
        >
          <dodecahedronGeometry args={[1.35, 1]} />
          <meshStandardMaterial color="#7a7062" roughness={0.94} />
        </mesh>
      ))}

      {/* 6. Historic Colonial Ruins Overlook & Mapped Scenic Bench (NODE 11271635824 & 11271635855) */}
      <group position={coords.historicRuins} rotation={[0, -0.35, 0]}>
        <mesh position={[-2.2, 1.15, 0]}>
          <boxGeometry args={[0.65, 2.3, 4.2]} />
          <meshStandardMaterial color="#7d4e38" roughness={0.95} />
        </mesh>
        <mesh position={[0.4, 0.65, -1.8]}>
          <boxGeometry args={[4.8, 1.3, 0.65]} />
          <meshStandardMaterial color="#6e4430" roughness={0.95} />
        </mesh>
        <mesh position={[-2.2, 2.15, 0.5]}>
          <dodecahedronGeometry args={[0.85, 0]} />
          <meshStandardMaterial color="#3b6e32" roughness={0.9} />
        </mesh>
      </group>

      <group position={coords.scenicBench} rotation={[0, Math.PI / 2, 0]}>
        <mesh position={[0, 0.45, 0]}>
          <boxGeometry args={[2.1, 0.1, 0.55]} />
          <meshStandardMaterial color="#784f2b" roughness={0.85} />
        </mesh>
        <mesh position={[0, 0.82, -0.24]} rotation={[-0.15, 0, 0]}>
          <boxGeometry args={[2.1, 0.52, 0.08]} />
          <meshStandardMaterial color="#784f2b" roughness={0.85} />
        </mesh>
      </group>

      {/* Heritage Lawn Mahogany Shade Bench near Main Gate (Sit-able in Free-Roam!) */}
      <group position={coords.heritageBench} rotation={[0, 1.25, 0]}>
        <mesh position={[0, 0.45, 0]} castShadow>
          <boxGeometry args={[2.2, 0.1, 0.58]} />
          <meshStandardMaterial color="#6e4423" roughness={0.82} />
        </mesh>
        <mesh position={[0, 0.84, -0.25]} rotation={[-0.16, 0, 0]}>
          <boxGeometry args={[2.2, 0.54, 0.08]} />
          <meshStandardMaterial color="#6e4423" roughness={0.82} />
        </mesh>
        {[-0.85, 0.85].map((bx, bi) => (
          <mesh key={bi} position={[bx, 0.22, 0]}>
            <boxGeometry args={[0.1, 0.44, 0.5]} />
            <meshStandardMaterial color="#27272a" roughness={0.7} />
          </mesh>
        ))}
      </group>

      {/* 7. Tarzan 1940s Rainforest Giant Vine-Shrouded Buttress Archway (final_step_188.png) */}
      <group position={coords.tarzanArch} rotation={[0, 0.55, 0]}>
        {[-3.4, 3.4].map((tx, ti) => (
          <group key={`tarzan-trunk-${ti}`} position={[tx, 0, 0]}>
            <mesh position={[0, 4.6, 0]} rotation={[0, 0, ti === 0 ? -0.18 : 0.18]} castShadow>
              <cylinderGeometry args={[0.48, 0.98, 10.2, 8]} />
              <meshStandardMaterial color="#4a3525" roughness={0.95} />
            </mesh>
            {/* Floor-to-canopy dense creeping green vine sleeve wrapping the giant trunk */}
            {[1.4, 3.2, 5.0, 6.8, 8.4].map((vy, vi) => (
              <mesh key={vi} position={[ti === 0 ? vy * 0.08 : -vy * 0.08, vy, 0]}>
                <dodecahedronGeometry args={[0.82 - vi * 0.06, 0]} />
                <meshStandardMaterial color={vi % 2 === 0 ? '#2b5e24' : '#3d7a31'} roughness={0.9} />
              </mesh>
            ))}
          </group>
        ))}
        <mesh position={[0, 7.6, 0]} rotation={[0, 0, Math.PI / 2]}>
          <torusGeometry args={[3.1, 0.42, 7, 16, Math.PI]} />
          <meshStandardMaterial color="#2f5e24" roughness={0.9} />
        </mesh>
        {/* Heavy braided hanging liana curtains descending into the trail frame */}
        {[-2.2, -1.3, 1.3, 2.2].map((lx, li) => (
          <mesh key={`liana-${li}`} position={[lx, 5.2 - (li % 2) * 0.5, 0.25]}>
            <cylinderGeometry args={[0.045, 0.035, 4.2, 5]} />
            <meshStandardMaterial color="#4f7a32" roughness={0.88} />
          </mesh>
        ))}
      </group>

      {/* 7b. Real Entebbe Botanical Gardens Main Gate Complex (watched in wMxhxs89tm8 & eQvJ8obqz-0):
          Cream vertical steel picket gate, white conical check-in tent + royal-blue chairs,
          octagonal shingled ticket booth, dark-green UWA board, white PGRC NARO board & solar lamp */}
      <group position={coords.mainGate} rotation={[0, 0.45, 0]}>
        {/* Plastered masonry gate pillars + cream vertical steel picket open leaves */}
        {[-3.6, 3.6].map((gx, gi) => (
          <group key={`gate-pillar-${gi}`} position={[gx, 0, 0]}>
            <mesh position={[0, 1.45, 0]} castShadow>
              <boxGeometry args={[0.62, 2.9, 0.62]} />
              <meshStandardMaterial color="#ebe5d5" roughness={0.85} />
            </mesh>
            <mesh position={[0, 2.98, 0]}>
              <boxGeometry args={[0.78, 0.16, 0.78]} />
              <meshStandardMaterial color="#c9c0ad" roughness={0.8} />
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
            <meshStandardMaterial color="#2f7d32" roughness={0.92} />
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
            <meshStandardMaterial color="#f8fafc" roughness={0.6} />
          </mesh>
          {[-0.65, 0.65].map((cx, ci) => (
            <mesh key={ci} position={[cx, 0.42, 0.1]}>
              <boxGeometry args={[0.48, 0.84, 0.48]} />
              <meshStandardMaterial color="#1d4ed8" roughness={0.55} />
            </mesh>
          ))}
        </group>
        {/* Octagonal shingled ticket kiosk behind gate */}
        <group position={[-6.2, 0, 4.2]}>
          <mesh position={[0, 1.3, 0]} castShadow>
            <cylinderGeometry args={[1.65, 1.7, 2.6, 8]} />
            <meshStandardMaterial color="#ebe2cf" roughness={0.85} />
          </mesh>
          <mesh position={[0, 3.15, 0]} castShadow>
            <coneGeometry args={[2.15, 1.25, 8]} />
            <meshStandardMaterial color="#7a5230" roughness={0.9} />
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
      </group>

      {/* 7c. Open-Lawn Green-and-White Octagonal Park Gazebos & Black Iron Benches (eQvJ8obqz-0) */}
      {[coords.lawnGazebo1, coords.lawnGazebo2].map((gpos, gi) => (
        <group key={`gazebo-${gi}`} position={gpos}>
          <mesh position={[0, 0.12, 0]} receiveShadow>
            <cylinderGeometry args={[2.45, 2.55, 0.24, 8]} />
            <meshStandardMaterial color="#94a3b8" roughness={0.88} />
          </mesh>
          {[0, 1, 2, 3, 4, 5, 6, 7].map((pi) => {
            const a = (pi / 8) * Math.PI * 2;
            return (
              <mesh key={pi} position={[Math.cos(a) * 2.1, 1.45, Math.sin(a) * 2.1]}>
                <cylinderGeometry args={[0.06, 0.07, 2.5, 6]} />
                <meshStandardMaterial color="#f8fafc" roughness={0.55} />
              </mesh>
            );
          })}
          <mesh position={[0, 3.15, 0]} castShadow>
            <coneGeometry args={[2.75, 1.15, 8]} />
            <meshStandardMaterial color="#166534" roughness={0.65} />
          </mesh>
        </group>
      ))}

      {/* 7d. Lake Victoria Elevated Viewpoint White Metal Guardrail + Dark-Green Concrete Bollards (eQvJ8obqz-0 10:51) */}
      <group position={coords.lakeOverlook} rotation={[0, -0.35, 0]}>
        {[-4, -2, 0, 2, 4].map((bx, bi) => (
          <group key={`bollard-${bi}`} position={[bx, 0, 0]}>
            <mesh position={[0, 0.45, 0]}>
              <cylinderGeometry args={[0.09, 0.11, 0.9, 8]} />
              <meshStandardMaterial color="#14532d" roughness={0.75} />
            </mesh>
            <mesh position={[0, 0.55, 0.28]}>
              <cylinderGeometry args={[0.035, 0.035, 1.1, 6]} />
              <meshStandardMaterial color="#f8fafc" roughness={0.45} metalness={0.3} />
            </mesh>
          </group>
        ))}
        <mesh position={[0, 1.05, 0.28]}>
          <boxGeometry args={[8.4, 0.06, 0.06]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.45} metalness={0.3} />
        </mesh>
      </group>

      {/* 8. Carved Wooden Directional Trail Fingerposts at Junctions */}
      {coords.signposts.map((sp) => (
        <group key={`sign-${sp.id}`} position={[sp.x, sp.y, sp.z]}>
          <mesh position={[0, 1.15, 0]}>
            <cylinderGeometry args={[0.065, 0.075, 2.3, 6]} />
            <meshStandardMaterial color="#5c3c20" roughness={0.9} />
          </mesh>
          <mesh position={[0.25, 2.0, 0]}>
            <boxGeometry args={[0.85, 0.18, 0.06]} />
            <meshStandardMaterial color="#14532d" roughness={0.7} />
          </mesh>
          <mesh position={[-0.2, 1.75, 0]} rotation={[0, 1.1, 0]}>
            <boxGeometry args={[0.8, 0.18, 0.06]} />
            <meshStandardMaterial color="#b45309" roughness={0.7} />
          </mesh>
        </group>
      ))}

      {/* 9. Zoom-19 Perimeter Architectural Context: Victoria Mall Dome (NW) & Imperial Botanical Beach Wing (SW) */}
      <group position={coords.victoriaMall} rotation={[0, 0.32, 0]}>
        <mesh position={[0, 4.5, 0]}>
          <boxGeometry args={[38, 9, 78]} />
          <meshStandardMaterial color="#ded6c8" roughness={0.85} />
        </mesh>
        <mesh position={[0, 9.3, 0]}>
          <boxGeometry args={[40, 0.7, 80]} />
          <meshStandardMaterial color="#a8382b" roughness={0.75} />
        </mesh>
        <mesh position={[0, 9.8, -12]}>
          <sphereGeometry args={[5.5, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshStandardMaterial color="#1e293b" metalness={0.5} roughness={0.25} />
        </mesh>
      </group>

      <group position={coords.imperialHotel} rotation={[0, -0.45, 0]}>
        <mesh position={[0, 4.2, 0]}>
          <boxGeometry args={[16, 8.4, 56]} />
          <meshStandardMaterial color="#efe5d5" roughness={0.82} />
        </mesh>
        <mesh position={[0, 9.8, 0]} rotation={[0, Math.PI / 4, 0]}>
          <coneGeometry args={[28, 3.2, 4]} />
          <meshStandardMaterial color="#b5442e" roughness={0.76} />
        </mesh>
      </group>
    </group>
  );
}
