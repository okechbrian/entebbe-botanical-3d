'use client';

import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { gardensGIS, trailGraph } from '@/lib/gis/data';
import { getEdgeFeatures } from '@/lib/runner/edgeFeatures';
import { useGardenStore } from '@/lib/store/useGardenStore';
import { samplePolylineAtProgress } from '@/lib/gis/splineMath';
import { sampleElevation } from '@/lib/gis/projection';

interface RunnerEntitiesProps {
  collectedSeedIds: React.MutableRefObject<Set<string>>;
}

export function RunnerEntities({ collectedSeedIds }: RunnerEntitiesProps) {
  const mode = useGardenStore((s) => s.mode);
  const currentEdgeId = useGardenStore((s) => s.currentEdgeId);
  const forward = useGardenStore((s) => s.forward);
  const progress = useGardenStore((s) => s.progress);
  const availableTurns = useGardenStore((s) => s.availableTurns);
  const plannedRoute = useGardenStore((s) => s.plannedRoute);
  const queuedTurn = useGardenStore((s) => s.queuedTurn);

  const seedGroupRef = useRef<THREE.Group>(null);

  // Only render obstacles & seeds for the active edge + immediate neighbor edges for performance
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

  // 3D Turn / Route signpost chevrons at upcoming intersection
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
        const s = samplePolylineAtProgress(pts, Math.min(0.35, 6 / Math.max(8, trailGraph.edgesById.get(turn.edgeId)?.length ?? 10)));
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

  useFrame(({ clock }) => {
    if (seedGroupRef.current) {
      const t = clock.elapsedTime;
      for (const child of seedGroupRef.current.children) {
        child.rotation.y = t * 2.4;
      }
    }
  });

  return (
    <group>
      {/* Temple Run Obstacles & Collectibles (Active in Runner Mode) */}
      {mode === 'runner' && (
        <>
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
                    {/* Moss patches */}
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
                    {/* Side support trunks */}
                    <mesh position={[-2.1, 1.5, 0]} castShadow>
                      <cylinderGeometry args={[0.16, 0.22, 3.0, 6]} />
                      <meshStandardMaterial color="#4a3726" roughness={0.92} />
                    </mesh>
                    <mesh position={[2.1, 1.5, 0]} castShadow>
                      <cylinderGeometry args={[0.16, 0.22, 3.0, 6]} />
                      <meshStandardMaterial color="#4a3726" roughness={0.92} />
                    </mesh>
                    {/* Overhead low branch to slide beneath */}
                    <mesh position={[0, 1.48, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
                      <cylinderGeometry args={[0.24, 0.26, 4.4, 8]} />
                      <meshStandardMaterial color="#3d2c1d" roughness={0.92} />
                    </mesh>
                    {/* Hanging Tarzan vines */}
                    {[-1.2, -0.4, 0.4, 1.2].map((vx, vi) => (
                      <mesh key={vi} position={[vx, 1.22, 0]}>
                        <cylinderGeometry args={[0.04, 0.04, 0.55, 5]} />
                        <meshStandardMaterial color="#4c7c32" roughness={0.88} />
                      </mesh>
                    ))}
                  </group>
                );
              }
              // Termite mound / boulder blocking specific lanes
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
        </>
      )}

      {/* 3D Trail Junction Direction Chevrons */}
      {junctionChevrons.map((c) => (
        <group
          key={c.edgeId}
          position={[c.x, c.y, c.z]}
          rotation={[0, c.heading, 0]}
        >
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
