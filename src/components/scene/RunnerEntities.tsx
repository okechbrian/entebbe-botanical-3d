'use client';

import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { gardensGIS, trailGraph } from '@/lib/gis/data';
import {
  branchBlocksView,
  computeWildlifeLaneOffset,
  getEdgeFeatures,
} from '@/lib/runner/edgeFeatures';
import { crossingHeight, rimDistance, surgeLift } from '@/lib/character/crossing';
import { liveTraversalSnapshot } from '@/lib/runner/inputPhysics';
import { useGardenStore, type PowerUpKind } from '@/lib/store/useGardenStore';
import { expDampFactor, LANE_WIDTH_METERS, samplePolylineAtProgress } from '@/lib/gis/splineMath';
import { sampleElevation } from '@/lib/gis/projection';

interface RunnerEntitiesProps {
  collectedSeedIds: React.MutableRefObject<Set<string>>;
}

const POWERUP_STYLES: Record<PowerUpKind, { color: string; emissive: string }> = {
  magnet: { color: '#38bdf8', emissive: '#0284c7' },
  shield: { color: '#34d399', emissive: '#059669' },
  liana_surge: { color: '#fb923c', emissive: '#ea580c' },
};

const WIND_STREAK_OFFSETS: [number, number, number][] = [
  [-1.95, 0.35, -3.2],
  [1.95, 0.45, -4.6],
  [-2.25, -0.45, -5.8],
  [2.25, -0.35, -2.5],
  [-1.55, 1.05, -6.4],
  [1.55, 1.0, -5.1],
];

export function RunnerEntities({ collectedSeedIds }: RunnerEntitiesProps) {
  const { camera } = useThree();
  const beams = useRef(new Set<THREE.Group>());
  const mode = useGardenStore((s) => s.mode);
  const currentEdgeId = useGardenStore((s) => s.currentEdgeId);
  const forward = useGardenStore((s) => s.forward);
  const progress = useGardenStore((s) => s.progress);
  const availableTurns = useGardenStore((s) => s.availableTurns);
  const plannedRoute = useGardenStore((s) => s.plannedRoute);
  const queuedTurn = useGardenStore((s) => s.queuedTurn);

  const seedGroupRef = useRef<THREE.Group>(null);
  const powerUpGroupRef = useRef<THREE.Group>(null);
  const specimenGroupRef = useRef<THREE.Group>(null);
  const wildlifeGroupRef = useRef<THREE.Group>(null);
  const boostRampGroupRef = useRef<THREE.Group>(null);
  const vineRingGroupRef = useRef<THREE.Group>(null);
  const chaserTroopRef = useRef<THREE.Group>(null);
  const speedLinesRef = useRef<THREE.Group>(null);
  const gameplayTimeRef = useRef(0);

  const activeEdges = useMemo(() => {
    const currentEdge = trailGraph.edgesById.get(currentEdgeId);
    if (!currentEdge) return [];
    const targetNodeId = forward ? currentEdge.to : currentEdge.from;
    const neighbors = (trailGraph.adjacency.get(targetNodeId) || []).map((r) => r.edge);
    const seen = new Set<string>([currentEdge.id]);
    const list = [currentEdge];
    for (const nb of neighbors) {
      if (!seen.has(nb.id)) {
        seen.add(nb.id);
        list.push(nb);
      }
    }
    return list;
  }, [currentEdgeId, forward]);

  const features = useMemo(() => {
    return activeEdges.map((edge) => ({
      edge,
      ...getEdgeFeatures(edge),
    }));
  }, [activeEdges]);

  const flatWildlife = useMemo(
    () => features.flatMap((f) => f.wildlife),
    [features]
  );

  const junctionChevrons = useMemo(() => {
    const edge = trailGraph.edgesById.get(currentEdgeId);
    const edgeLen = edge?.length ?? 30;
    const remainingMeters = (forward ? 1 - progress : progress) * edgeLen;
    const showJunction = remainingMeters <= 22 || plannedRoute.length > 0;
    if (!showJunction || availableTurns.length === 0 || !edge) return [];

    const recommendedEdgeId = plannedRoute[0]?.edge.id;

    return availableTurns
      .filter((t) => t.slot !== 'uturn')
      .map((turn) => {
        const pts = trailGraph.getDirectedPoints(turn.edgeId, turn.forward);
        const s = samplePolylineAtProgress(
          pts,
          Math.min(
            0.35,
            6 / Math.max(8, trailGraph.edgesById.get(turn.edgeId)?.length ?? 10)
          )
        );
        const y = sampleElevation(s.x, s.z, gardensGIS.elevationGrid) + 1.8;
        const isRecommended = recommendedEdgeId === turn.edgeId;
        const isQueued = queuedTurn === turn.slot;
        return {
          ...turn,
          x: s.x,
          y,
          z: s.z,
          heading: s.heading,
          isRecommended,
          isQueued,
        };
      });
  }, [availableTurns, currentEdgeId, forward, plannedRoute, progress, queuedTurn]);

  useFrame((_, rawDelta) => {
    const state = useGardenStore.getState();
    const dt = Math.min(0.05, rawDelta);
    if (state.mode === 'runner' && (state.isPaused || state.runnerState !== 'playing')) {
      if (speedLinesRef.current) speedLinesRef.current.visible = false;
      return;
    }
    for (const beam of beams.current) {
      beam.visible = state.pov !== 'third' ||
        !branchBlocksView(beam.position, beam.rotation.y, camera.position, liveTraversalSnapshot);
    }
    gameplayTimeRef.current += dt;
    const t = gameplayTimeRef.current;

    // 0ms Instant Coin Visibility + Pollen Magnet Flying Attraction
    if (seedGroupRef.current) {
      const magnetActive = state.magnetRemaining > 0;
      const pullAlpha = expDampFactor(14, dt);
      for (const child of seedGroupRef.current.children) {
        const seedId = child.userData.id as string | undefined;
        if (seedId && collectedSeedIds.current.has(seedId)) {
          child.visible = false;
          continue;
        }
        child.visible = true;
        child.rotation.y = t * 3.1 + (child.userData.phase ?? 0);

        const bx = child.userData.baseX as number;
        const by = (child.userData.baseY as number)+surgeLift(rimDistance(child.userData.baseX,child.userData.baseZ),state.hydrology.waterLevelY);
        const bz = child.userData.baseZ as number;
        if (magnetActive && Math.hypot(bx - state.worldX, bz - state.worldZ) < 7.5) {
          child.position.x += (state.worldX - child.position.x) * pullAlpha;
          child.position.y += (state.worldY + 0.95 - child.position.y) * pullAlpha;
          child.position.z += (state.worldZ - child.position.z) * pullAlpha;
        } else {
          child.position.set(bx, by + Math.sin(t * 4.2 + (child.userData.phase ?? 0)) * 0.07, bz);
        }
      }
    }

    // 0ms Instant Power-Up Visibility & Spin
    if (powerUpGroupRef.current) {
      for (const child of powerUpGroupRef.current.children) {
        const puId = child.userData.id as string | undefined;
        if (puId && collectedSeedIds.current.has(puId)) {
          child.visible = false;
          continue;
        }
        child.visible = true;
        child.rotation.y = t * 3.0;
        child.rotation.x = Math.sin(t * 2.4) * 0.28;
      }
    }

    // 0ms Instant Rare Specimen Capsule Visibility & Orbiting Spin
    if (specimenGroupRef.current) {
      for (const child of specimenGroupRef.current.children) {
        const spId = child.userData.id as string | undefined;
        if (spId && collectedSeedIds.current.has(spId)) {
          child.visible = false;
          continue;
        }
        child.visible = true;
        child.rotation.y = t * 2.6;
        const by = (child.userData.baseY as number) ?? child.position.y;
        child.position.y = by + Math.sin(t * 3.5) * 0.12;
      }
    }

    // Pursuing Cheeky Vervet Monkey Troop Bounding Right Behind the Ranger's Heels (60 FPS 0ms sync)!
    if (chaserTroopRef.current) {
      const chasing =
        state.mode === 'runner' &&
        state.runnerState === 'playing' &&
        state.chaserRemaining > 0.05 &&
        rimDistance(liveTraversalSnapshot.worldX,liveTraversalSnapshot.worldZ)<0;
      chaserTroopRef.current.visible = chasing;
      if (chasing) {
        // Sit 1.05m - 2.15m right behind the ranger's boots so all 3 monkeys are clearly visible in mobile & desktop chase frame!
        const urgency = Math.min(1, state.chaserRemaining / 4.5);
        const followDist = 2.15 - urgency * 1.1;
        const heading = liveTraversalSnapshot.heading;
        const fx = Math.sin(heading);
        const fz = Math.cos(heading);
        const cx = liveTraversalSnapshot.worldX - fx * followDist;
        const cz = liveTraversalSnapshot.worldZ - fz * followDist;
        const baseY = crossingHeight(rimDistance(cx,cz),sampleElevation(cx, cz, gardensGIS.elevationGrid) + 0.12);
        chaserTroopRef.current.position.set(cx, baseY, cz);
        chaserTroopRef.current.rotation.set(0, heading, 0);
        chaserTroopRef.current.children.forEach((m, idx) => {
          const hop = Math.abs(Math.sin(t * 14 + idx * 1.9)) * 0.46;
          const weave = Math.sin(t * 5.5 + idx * 2.2) * 0.18;
          m.position.set((idx - 1) * 0.78 + weave, 0.34 + hop, -(idx === 1 ? 0.35 : 0));
          m.rotation.x = Math.cos(t * 14 + idx * 1.9) * 0.32;
        });
      }
    }

    if (wildlifeGroupRef.current) {
      flatWildlife.forEach((w, idx) => {
        const mesh = wildlifeGroupRef.current?.children[idx];
        if (!mesh) return;
        const laneOff = computeWildlifeLaneOffset(w, t) * LANE_WIDTH_METERS;
        mesh.position.set(
          w.sampleX + w.rx * laneOff,
          w.baseY + 0.45 + Math.abs(Math.sin(t * 8 + w.phase)) * 0.3,
          w.sampleZ + w.rz * laneOff
        );
      });
    }

    // Animated Glowing Boost Chevrons on Mossy Log Launch Ramps
    if (boostRampGroupRef.current) {
      boostRampGroupRef.current.children.forEach((rampGroup) => {
        const chevrons = rampGroup.getObjectByName('boost-chevrons');
        if (!chevrons) return;
        chevrons.children.forEach((bar, bi) => {
          const pulse = 0.5 + 0.5 * Math.sin(t * 9.5 - bi * 1.45);
          bar.scale.setScalar(0.94 + pulse * 0.14);
        });
      });
    }

    // Hovering Woven-Vine Canopy Glide Portal Rings
    if (vineRingGroupRef.current) {
      vineRingGroupRef.current.children.forEach((ringGroup, ri) => {
        const ringKey = ringGroup.userData.ringKey as string | undefined;
        const cleared = !!(ringKey && collectedSeedIds.current.has(ringKey));
        const baseY = (ringGroup.userData.baseY as number) ?? ringGroup.position.y;
        ringGroup.position.y = baseY + Math.sin(t * 2.4 + ri * 1.3) * 0.14;
        const portal = ringGroup.getObjectByName('portal-mist');
        if (portal) {
          portal.visible = !cleared;
          if (!cleared) {
            portal.rotation.z = t * 1.15;
          }
        }
        const halo = ringGroup.getObjectByName('portal-halo');
        if (halo) {
          const s = cleared ? 1.14 : 0.96 + Math.sin(t * 5.2 + ri) * 0.05;
          halo.scale.setScalar(s);
        }
      });
    }

    // Camera-attached High-Speed Arcade Wind Streaks
    if (speedLinesRef.current) {
      const effectiveSpeed =
        state.surgeRemaining > 0 ? state.runnerSpeed * 1.34 : state.runnerSpeed;
      const showLines =
        state.mode === 'runner' &&
        state.runnerState === 'playing' &&
        (effectiveSpeed >= 16.2 || state.surgeRemaining > 0 || state.comboMultiplier >= 3);
      speedLinesRef.current.visible = showLines;
      if (showLines) {
        speedLinesRef.current.position.copy(camera.position);
        speedLinesRef.current.quaternion.copy(camera.quaternion);
        speedLinesRef.current.children.forEach((line, idx) => {
          const base = WIND_STREAK_OFFSETS[idx];
          const zCycle = -1.8 - ((t * effectiveSpeed * 1.4 + idx * 1.7) % 6.5);
          line.position.set(base[0], base[1], zCycle);
        });
      }
    }
  });

  return (
    <group>
      {mode === 'runner' && (
        <>
          {/* High-Contrast Vivid Tropical Trail Obstacles */}
          {features.map(({ obstacles }) =>
            obstacles.map((obs) => {
              if (obs.kind === 'root_log') {
                return (
                  <group
                    key={obs.id}
                    position={[obs.x, obs.y + 0.36, obs.z]}
                    rotation={[0, obs.heading, 0]}
                  >
                    {/* Massive Mossy Rainforest Buttress Log */}
                    <mesh rotation={[0, 0, Math.PI / 2]} castShadow receiveShadow>
                      <cylinderGeometry args={[0.32, 0.38, 4.3, 10]} />
                      <meshStandardMaterial color="#59381f" roughness={0.88} />
                    </mesh>
                    {/* Bright Emerald Moss Strip */}
                    <mesh position={[0, 0.25, 0]} rotation={[0, 0, Math.PI / 2]}>
                      <cylinderGeometry args={[0.17, 0.17, 3.6, 7]} />
                      <meshStandardMaterial
                        color="#4ade80"
                        emissive="#15803d"
                        emissiveIntensity={0.35}
                        roughness={0.82}
                      />
                    </mesh>
                    {/* Glowing Amber Bracket Mushrooms for Instant 50m Jump Readability */}
                    {[-1.35, 0, 1.35].map((mx, mi) => (
                      <mesh key={mi} position={[mx, 0.34, 0.18]}>
                        <cylinderGeometry args={[0.2, 0.08, 0.09, 8]} />
                        <meshStandardMaterial
                          color="#fb923c"
                          emissive="#f97316"
                          emissiveIntensity={0.75}
                          roughness={0.4}
                        />
                      </mesh>
                    ))}
                  </group>
                );
              }
              if (obs.kind === 'low_branch') {
                return (
                  <group
                    ref={beam => {
                      if (!beam) return;
                      const active = beams.current;
                      active.add(beam);
                      return () => { active.delete(beam); };
                    }}
                    key={obs.id}
                    position={[obs.x, obs.y, obs.z]}
                    rotation={[0, obs.heading, 0]}
                  >
                    {/* Twin Carved Rainforest Archway Posts */}
                    <mesh position={[-2.15, 1.55, 0]} castShadow>
                      <cylinderGeometry args={[0.18, 0.24, 3.1, 7]} />
                      <meshStandardMaterial color="#4a3321" roughness={0.9} />
                    </mesh>
                    <mesh position={[2.15, 1.55, 0]} castShadow>
                      <cylinderGeometry args={[0.18, 0.24, 3.1, 7]} />
                      <meshStandardMaterial color="#4a3321" roughness={0.9} />
                    </mesh>
                    {/* Heavy Overhead Liana Crossbeam */}
                    <mesh position={[0, 1.52, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
                      <cylinderGeometry args={[0.26, 0.28, 4.55, 8]} />
                      <meshStandardMaterial color="#3d2817" roughness={0.88} />
                    </mesh>
                    {/* Hanging Vine Curtain + Bioluminescent Orchid Blossoms (Clear Slide Cue!) */}
                    {[-1.4, -0.7, 0, 0.7, 1.4].map((vx, vi) => (
                      <group key={vi} position={[vx, 1.2, 0]}>
                        <mesh>
                          <cylinderGeometry args={[0.045, 0.045, 0.58, 5]} />
                          <meshStandardMaterial
                            color="#4ade80"
                            emissive="#166534"
                            emissiveIntensity={0.35}
                          />
                        </mesh>
                        <mesh position={[0, -0.26, 0]}>
                          <octahedronGeometry args={[0.14, 0]} />
                          <meshStandardMaterial
                            color="#f472b6"
                            emissive="#ec4899"
                            emissiveIntensity={0.85}
                          />
                        </mesh>
                      </group>
                    ))}
                  </group>
                );
              }
              const width = obs.lanes.length === 2 ? 2.45 : 1.22;
              return (
                <group
                  key={obs.id}
                  position={[obs.x, obs.y + 0.85, obs.z]}
                  rotation={[0, obs.heading, 0]}
                >
                  {/* Sculpted Crimson-Terracotta Cathedral Termite Spire */}
                  <mesh castShadow receiveShadow>
                    <coneGeometry args={[width * 0.48, 1.85, 7]} />
                    <meshStandardMaterial
                      color="#b4532a"
                      emissive="#7c2d12"
                      emissiveIntensity={0.28}
                      roughness={0.88}
                    />
                  </mesh>
                  {/* Glowing Amber Base Ring for High-Speed Lane Readability */}
                  <mesh position={[0, -0.78, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                    <ringGeometry args={[width * 0.44, width * 0.56, 14]} />
                    <meshBasicMaterial color="#fbbf24" transparent opacity={0.7} side={THREE.DoubleSide} />
                  </mesh>
                </group>
              );
            })
          )}

          {/* Mossy Fallen-Log Boost Launch Ramps with Animated Glowing Chevrons (>>) */}
          <group ref={boostRampGroupRef}>
            {features.map(({ boostRamps }) =>
              (boostRamps ?? []).map((ramp) => (
                <group
                  key={ramp.id}
                  position={[ramp.rampX, ramp.rampY, ramp.rampZ]}
                  rotation={[0, ramp.rampHeading, 0]}
                >
                  {/* Angled 3-log mossy timber launch bed */}
                  <group position={[0, 0.32, 0]} rotation={[-0.24, 0, 0]}>
                    {[-0.44, 0, 0.44].map((lx, li) => (
                      <mesh key={li} position={[lx, 0, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow>
                        <cylinderGeometry args={[0.19, 0.22, 2.75, 8]} />
                        <meshStandardMaterial color="#5c3a21" roughness={0.9} />
                      </mesh>
                    ))}
                    {/* Lush emerald moss runners along both ramp edges */}
                    {[-0.58, 0.58].map((mx, mi) => (
                      <mesh key={`m-${mi}`} position={[mx, 0.11, 0]} rotation={[Math.PI / 2, 0, 0]}>
                        <cylinderGeometry args={[0.09, 0.11, 2.65, 6]} />
                        <meshStandardMaterial
                          color="#4ade80"
                          emissive="#15803d"
                          emissiveIntensity={0.45}
                          roughness={0.8}
                        />
                      </mesh>
                    ))}
                    {/* Animated Triple Neon Boost Chevrons (>>) inspired by @kolifa06 */}
                    <group name="boost-chevrons" position={[0, 0.21, 0]}>
                      {[-0.75, 0, 0.75].map((cz, ci) => (
                        <group key={ci} position={[0, 0, cz]}>
                          <mesh position={[-0.24, 0, -0.1]} rotation={[0, 0.58, 0]}>
                            <boxGeometry args={[0.56, 0.045, 0.14]} />
                            <meshStandardMaterial
                              color="#fb7185"
                              emissive="#f43f5e"
                              emissiveIntensity={1.65}
                              roughness={0.2}
                            />
                          </mesh>
                          <mesh position={[0.24, 0, -0.1]} rotation={[0, -0.58, 0]}>
                            <boxGeometry args={[0.56, 0.045, 0.14]} />
                            <meshStandardMaterial
                              color="#fde047"
                              emissive="#f59e0b"
                              emissiveIntensity={1.55}
                              roughness={0.2}
                            />
                          </mesh>
                        </group>
                      ))}
                    </group>
                  </group>
                </group>
              ))
            )}
          </group>

          {/* Giant Hovering Woven-Vine Circular Canopy Glide Portal Rings (+150 pts) */}
          <group ref={vineRingGroupRef}>
            {features.map(({ boostRamps }) =>
              (boostRamps ?? []).map((ramp) => (
                <group
                  key={`${ramp.id}-ring`}
                  position={[ramp.ringX, ramp.ringY, ramp.ringZ]}
                  rotation={[0, ramp.ringHeading, 0]}
                  userData={{ ringKey: `${ramp.id}-ring`, baseY: ramp.ringY }}
                >
                  {/* Primary braided woody liana hoop */}
                  <mesh castShadow>
                    <torusGeometry args={[1.95, 0.16, 9, 28]} />
                    <meshStandardMaterial color="#4a311c" roughness={0.9} />
                  </mesh>
                  {/* Entwined glowing living emerald vine wrap */}
                  <mesh rotation={[0, 0, 0.35]}>
                    <torusGeometry args={[1.95, 0.11, 7, 24]} />
                    <meshStandardMaterial
                      color="#4ade80"
                      emissive="#16a34a"
                      emissiveIntensity={0.8}
                      roughness={0.5}
                    />
                  </mesh>
                  {/* Protruding tropical leaf clusters around the ring */}
                  {[0, 1, 2, 3, 4, 5, 6, 7].map((li) => {
                    const ang = (li / 8) * Math.PI * 2;
                    return (
                      <mesh
                        key={li}
                        position={[Math.cos(ang) * 2.08, Math.sin(ang) * 2.08, 0]}
                        rotation={[0, 0, ang]}
                      >
                        <dodecahedronGeometry args={[0.24, 0]} />
                        <meshStandardMaterial
                          color={li % 2 === 0 ? '#22c55e' : '#84cc16'}
                          emissive="#15803d"
                          emissiveIntensity={0.35}
                          roughness={0.72}
                        />
                      </mesh>
                    );
                  })}
                  {/* Glowing inner halo ring */}
                  <mesh name="portal-halo">
                    <ringGeometry args={[1.64, 1.84, 28]} />
                    <meshBasicMaterial
                      color="#86efac"
                      transparent
                      opacity={0.75}
                      blending={THREE.AdditiveBlending}
                      depthWrite={false}
                      side={THREE.DoubleSide}
                    />
                  </mesh>
                  {/* Shimmering emerald canopy energy mist disc */}
                  <mesh name="portal-mist">
                    <circleGeometry args={[1.72, 24]} />
                    <meshBasicMaterial
                      color="#34d399"
                      transparent
                      opacity={0.22}
                      blending={THREE.AdditiveBlending}
                      depthWrite={false}
                      side={THREE.DoubleSide}
                    />
                  </mesh>
                </group>
              ))
            )}
          </group>

          {/* Golden Botanical Seed Collectibles (0ms useFrame Visibility + Magnet Flight) */}
          <group ref={seedGroupRef}>
            {features.map(({ seeds }) =>
              seeds.map((seed, sIdx) => (
                <mesh
                  key={seed.id}
                  position={[seed.x, seed.y, seed.z]}
                  userData={{
                    id: seed.id,
                    baseX: seed.x,
                    baseY: seed.y,
                    baseZ: seed.z,
                    phase: sIdx * 0.45,
                  }}
                >
                  <octahedronGeometry args={[0.29, 0]} />
                  <meshStandardMaterial
                    color="#fde047"
                    emissive="#f59e0b"
                    emissiveIntensity={0.85}
                    metalness={0.4}
                    roughness={0.2}
                  />
                </mesh>
              ))
            )}
          </group>

          {/* Botanical Power-Up Totems (Magnet / Shield / Liana Surge) */}
          <group ref={powerUpGroupRef}>
            {features.map(({ powerUps }) =>
              powerUps.map((pu) => {
                const style = POWERUP_STYLES[pu.kind];
                return (
                  <mesh
                    key={pu.id}
                    position={[pu.x, pu.y, pu.z]}
                    userData={{ id: pu.id }}
                  >
                    {pu.kind === 'liana_surge' ? (
                      <torusGeometry args={[0.42, 0.13, 8, 16]} />
                    ) : pu.kind === 'shield' ? (
                      <icosahedronGeometry args={[0.45, 0]} />
                    ) : (
                      <dodecahedronGeometry args={[0.42, 0]} />
                    )}
                    <meshStandardMaterial
                      color={style.color}
                      emissive={style.emissive}
                      emissiveIntensity={0.95}
                      metalness={0.3}
                      roughness={0.18}
                    />
                  </mesh>
                );
              })
            )}
          </group>

          {/* Rare Botanical Specimen Capsules (+200 pts & Field Mission Discovery!) */}
          <group ref={specimenGroupRef}>
            {features.map(({ specimens }) =>
              (specimens ?? []).map((sp) => (
                <group
                  key={sp.id}
                  position={[sp.x, sp.y, sp.z]}
                  userData={{ id: sp.id, baseY: sp.y }}
                >
                  <mesh>
                    <octahedronGeometry args={[0.38, 1]} />
                    <meshStandardMaterial
                      color="#34d399"
                      emissive="#10b981"
                      emissiveIntensity={0.95}
                      metalness={0.35}
                      roughness={0.15}
                    />
                  </mesh>
                  <mesh rotation={[Math.PI / 3, 0, 0]}>
                    <torusGeometry args={[0.56, 0.045, 6, 18]} />
                    <meshBasicMaterial color="#fde047" />
                  </mesh>
                </group>
              ))
            )}
          </group>

          {/* Pursuing Vervet Monkey Chaser Troop (Temple Run Heel-Chasers!) */}
          <group ref={chaserTroopRef} visible={false}>
            {[0, 1, 2].map((idx) => (
              <group key={`chaser-${idx}`} position={[(idx - 1) * 0.68, 0.36, 0]}>
                <mesh>
                  <capsuleGeometry args={[0.17, 0.28, 6, 8]} />
                  <meshStandardMaterial color="#b0a487" emissive="#3d3522" emissiveIntensity={0.35} roughness={0.8} />
                </mesh>
                <mesh position={[0, 0.24, 0.16]}>
                  <sphereGeometry args={[0.14, 8, 8]} />
                  <meshStandardMaterial color="#18181b" roughness={0.75} />
                </mesh>
                {/* Glowing Mischievous Amber Eyes */}
                <mesh position={[-0.05, 0.27, 0.28]}>
                  <sphereGeometry args={[0.026, 6, 6]} />
                  <meshBasicMaterial color="#fbbf24" />
                </mesh>
                <mesh position={[0.05, 0.27, 0.28]}>
                  <sphereGeometry args={[0.026, 6, 6]} />
                  <meshBasicMaterial color="#fbbf24" />
                </mesh>
                <mesh position={[0, 0.18, -0.34]} rotation={[-0.85, 0, 0]}>
                  <cylinderGeometry args={[0.03, 0.04, 0.66, 5]} />
                  <meshStandardMaterial color="#9c9176" roughness={0.85} />
                </mesh>
              </group>
            ))}
          </group>

          {/* Playful Vervet Monkeys Darting Across Trail */}
          <group ref={wildlifeGroupRef}>
            {flatWildlife.map((w) => (
              <group
                key={w.id}
                position={[w.sampleX, w.baseY + 0.45, w.sampleZ]}
                rotation={[0, w.heading + Math.PI / 2, 0]}
              >
                <mesh castShadow>
                  <capsuleGeometry args={[0.19, 0.32, 6, 8]} />
                  <meshStandardMaterial color="#a8b09a" roughness={0.82} />
                </mesh>
                <mesh position={[0, 0.26, 0.16]} castShadow>
                  <sphereGeometry args={[0.15, 8, 8]} />
                  <meshStandardMaterial color="#1f2937" roughness={0.8} />
                </mesh>
                <mesh position={[0, 0.12, -0.34]} rotation={[0.9, 0, 0]}>
                  <cylinderGeometry args={[0.035, 0.045, 0.68, 5]} />
                  <meshStandardMaterial color="#878d79" roughness={0.85} />
                </mesh>
              </group>
            ))}
          </group>

          {/* Peripheral Arcade Speed Wind Streaks */}
          <group ref={speedLinesRef} visible={false}>
            {WIND_STREAK_OFFSETS.map((off, idx) => (
              <mesh key={idx} position={off} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.012, 0.012, 1.9, 4]} />
                <meshBasicMaterial color="#ecfdf5" transparent opacity={0.36} depthWrite={false} />
              </mesh>
            ))}
          </group>
        </>
      )}

      {/* 3D Trail Junction Direction Chevrons */}
      {junctionChevrons.map((c) => (
        <group key={c.edgeId} position={[c.x, c.y, c.z]} rotation={[0, c.heading, 0]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <coneGeometry args={[0.42, 0.95, 4]} />
            <meshStandardMaterial
              color={c.isRecommended ? '#38bdf8' : c.isQueued ? '#facc15' : '#4ade80'}
              emissive={c.isRecommended ? '#0284c7' : c.isQueued ? '#ca8a04' : '#15803d'}
              emissiveIntensity={0.85}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
}
