'use client';

import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { gardensGIS, trailGraph } from '@/lib/gis/data';
import {
  computeWildlifeLaneOffset,
  getEdgeFeatures,
} from '@/lib/runner/edgeFeatures';
import { useGardenStore, type PowerUpKind } from '@/lib/store/useGardenStore';
import { LANE_WIDTH_METERS, samplePolylineAtProgress } from '@/lib/gis/splineMath';
import { sampleElevation } from '@/lib/gis/projection';

interface RunnerEntitiesProps {
  collectedSeedIds: React.MutableRefObject<Set<string>>;
}

const POWERUP_STYLES: Record<PowerUpKind, { color: string; emissive: string }> = {
  magnet: { color: '#38bdf8', emissive: '#0284c7' },
  shield: { color: '#34d399', emissive: '#059669' },
  liana_surge: { color: '#fb923c', emissive: '#ea580c' },
};

export function RunnerEntities({ collectedSeedIds }: RunnerEntitiesProps) {
  const mode = useGardenStore((s) => s.mode);
  const currentEdgeId = useGardenStore((s) => s.currentEdgeId);
  const forward = useGardenStore((s) => s.forward);
  const progress = useGardenStore((s) => s.progress);
  const availableTurns = useGardenStore((s) => s.availableTurns);
  const plannedRoute = useGardenStore((s) => s.plannedRoute);
  const queuedTurn = useGardenStore((s) => s.queuedTurn);

  const seedGroupRef = useRef<THREE.Group>(null);
  const powerUpGroupRef = useRef<THREE.Group>(null);
  const wildlifeGroupRef = useRef<THREE.Group>(null);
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
    const showJunction =
      (forward ? progress > 0.65 : progress < 0.35) || plannedRoute.length > 0;
    if (!showJunction || availableTurns.length === 0) return [];

    const edge = trailGraph.edgesById.get(currentEdgeId);
    if (!edge) return [];
    const nodeId = forward ? edge.to : edge.from;
    const node = trailGraph.nodesById.get(nodeId);
    if (!node) return [];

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
    if (state.mode === 'runner' && (state.isPaused || state.runnerState !== 'playing')) return;
    gameplayTimeRef.current += Math.min(0.05, rawDelta);
    const t = gameplayTimeRef.current;
    if (seedGroupRef.current) {
      for (const child of seedGroupRef.current.children) {
        child.rotation.y = t * 2.4;
      }
    }
    if (powerUpGroupRef.current) {
      for (const child of powerUpGroupRef.current.children) {
        child.rotation.y = t * 2.8;
        child.rotation.x = Math.sin(t * 2) * 0.25;
      }
    }
    if (wildlifeGroupRef.current) {
      flatWildlife.forEach((w, idx) => {
        const mesh = wildlifeGroupRef.current?.children[idx];
        if (!mesh) return;
        const laneOff = computeWildlifeLaneOffset(w, t) * LANE_WIDTH_METERS;
        mesh.position.set(
          w.sampleX + w.rx * laneOff,
          w.baseY + 0.45 + Math.abs(Math.sin(t * 7 + w.phase)) * 0.28,
          w.sampleZ + w.rz * laneOff
        );
      });
    }
  });

  return (
    <group>
      {mode === 'runner' && (
        <>
          {/* Trail Obstacles */}
          {features.map(({ obstacles }) =>
            obstacles.map((obs) => {
              if (obs.kind === 'root_log') {
                return (
                  <group
                    key={obs.id}
                    position={[obs.x, obs.y + 0.32, obs.z]}
                    rotation={[0, obs.heading, 0]}
                  >
                    <mesh rotation={[0, 0, Math.PI / 2]} castShadow receiveShadow>
                      <cylinderGeometry args={[0.28, 0.34, 4.1, 8]} />
                      <meshStandardMaterial color="#4e3522" roughness={0.94} />
                    </mesh>
                    <mesh position={[0.4, 0.22, 0]} rotation={[0, 0, Math.PI / 2]}>
                      <cylinderGeometry args={[0.16, 0.16, 1.5, 6]} />
                      <meshStandardMaterial color="#427a34" roughness={0.9} />
                    </mesh>
                  </group>
                );
              }
              if (obs.kind === 'low_branch') {
                return (
                  <group
                    key={obs.id}
                    position={[obs.x, obs.y, obs.z]}
                    rotation={[0, obs.heading, 0]}
                  >
                    <mesh position={[-2.1, 1.5, 0]} castShadow>
                      <cylinderGeometry args={[0.16, 0.22, 3.0, 6]} />
                      <meshStandardMaterial color="#4a3726" roughness={0.92} />
                    </mesh>
                    <mesh position={[2.1, 1.5, 0]} castShadow>
                      <cylinderGeometry args={[0.16, 0.22, 3.0, 6]} />
                      <meshStandardMaterial color="#4a3726" roughness={0.92} />
                    </mesh>
                    <mesh position={[0, 1.48, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
                      <cylinderGeometry args={[0.24, 0.26, 4.4, 8]} />
                      <meshStandardMaterial color="#3d2c1d" roughness={0.92} />
                    </mesh>
                    {[-1.2, -0.4, 0.4, 1.2].map((vx, vi) => (
                      <mesh key={vi} position={[vx, 1.22, 0]}>
                        <cylinderGeometry args={[0.04, 0.04, 0.55, 5]} />
                        <meshStandardMaterial color="#4c7c32" roughness={0.88} />
                      </mesh>
                    ))}
                  </group>
                );
              }
              const width = obs.lanes.length === 2 ? 2.4 : 1.15;
              return (
                <group
                  key={obs.id}
                  position={[obs.x, obs.y + 0.75, obs.z]}
                  rotation={[0, obs.heading, 0]}
                >
                  <mesh castShadow receiveShadow>
                    <coneGeometry args={[width * 0.48, 1.6, 7]} />
                    <meshStandardMaterial color="#8c4a2b" roughness={0.95} />
                  </mesh>
                </group>
              );
            })
          )}

          {/* Botanical Seed Collectibles */}
          <group ref={seedGroupRef}>
            {features.map(({ seeds }) =>
              seeds.map((seed) => {
                if (collectedSeedIds.current.has(seed.id)) return null;
                return (
                  <mesh key={seed.id} position={[seed.x, seed.y, seed.z]}>
                    <octahedronGeometry args={[0.26, 0]} />
                    <meshStandardMaterial
                      color="#facc15"
                      emissive="#eab308"
                      emissiveIntensity={0.65}
                      metalness={0.35}
                      roughness={0.25}
                    />
                  </mesh>
                );
              })
            )}
          </group>

          {/* Botanical Power-Up Totems (Magnet / Shield / Liana Surge) */}
          <group ref={powerUpGroupRef}>
            {features.map(({ powerUps }) =>
              powerUps.map((pu) => {
                if (collectedSeedIds.current.has(pu.id)) return null;
                const style = POWERUP_STYLES[pu.kind];
                return (
                  <mesh key={pu.id} position={[pu.x, pu.y, pu.z]}>
                    {pu.kind === 'liana_surge' ? (
                      <torusGeometry args={[0.38, 0.12, 8, 16]} />
                    ) : pu.kind === 'shield' ? (
                      <icosahedronGeometry args={[0.42, 0]} />
                    ) : (
                      <dodecahedronGeometry args={[0.38, 0]} />
                    )}
                    <meshStandardMaterial
                      color={style.color}
                      emissive={style.emissive}
                      emissiveIntensity={0.9}
                      metalness={0.3}
                      roughness={0.2}
                    />
                  </mesh>
                );
              })
            )}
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
                  <capsuleGeometry args={[0.18, 0.3, 6, 8]} />
                  <meshStandardMaterial color="#9ca38f" roughness={0.85} />
                </mesh>
                <mesh position={[0, 0.25, 0.16]} castShadow>
                  <sphereGeometry args={[0.14, 8, 8]} />
                  <meshStandardMaterial color="#1f2937" roughness={0.8} />
                </mesh>
                <mesh position={[0, 0.12, -0.32]} rotation={[0.9, 0, 0]}>
                  <cylinderGeometry args={[0.03, 0.04, 0.65, 5]} />
                  <meshStandardMaterial color="#878d79" roughness={0.85} />
                </mesh>
              </group>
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
