import type { GISEdge } from '../gis/types';
import { getLaneWorldXZ, samplePolylineAtProgress } from '../gis/splineMath';
import { sampleElevation } from '../gis/projection';
import { gardensGIS } from '../gis/data';

export type ObstacleKind = 'root_log' | 'low_branch' | 'termite_mound';

export interface EdgeObstacle {
  id: string;
  edgeId: string;
  progress: number; // 0..1 along edge.points (forward direction)
  lanes: (-1 | 0 | 1)[]; // which lanes this obstacle blocks
  kind: ObstacleKind;
  x: number;
  y: number;
  z: number;
  heading: number;
}

export interface EdgeSeed {
  id: string;
  edgeId: string;
  progress: number;
  lane: -1 | 0 | 1;
  x: number;
  y: number;
  z: number;
}

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createRng(seed: number) {
  let s = (seed % 2147483647) || 1;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function generateEdgeFeatures(edge: GISEdge): {
  obstacles: EdgeObstacle[];
  seeds: EdgeSeed[];
} {
  const obstacles: EdgeObstacle[] = [];
  const seeds: EdgeSeed[] = [];
  const rand = createRng(hashString(edge.id) + 1898);

  // Skip short connector edges (< 26m) for obstacles so intersections stay fair
  if (edge.length >= 26) {
    const startMargin = 14 / edge.length;
    const endMargin = 1 - 14 / edge.length;
    const spacing = 28 / edge.length;
    let p = startMargin + rand() * 0.08;
    let idx = 0;

    while (p < endMargin) {
      const sample = samplePolylineAtProgress(edge.points, p);
      const roll = rand();
      const kind: ObstacleKind =
        roll < 0.36 ? 'root_log' : roll < 0.68 ? 'low_branch' : 'termite_mound';

      // Termite mound blocks 1 or 2 lanes (always leaving at least 1 lane free!).
      // Root logs and low branches span all 3 lanes so you jump or slide!
      let lanes: (-1 | 0 | 1)[] = [-1, 0, 1];
      if (kind === 'termite_mound') {
        const allLanes: (-1 | 0 | 1)[] = [-1, 0, 1];
        const openIdx = Math.floor(rand() * 3);
        lanes = allLanes.filter((_, i) => i !== openIdx);
      }

      const centerOffset = lanes.length === 2 ? (lanes[0] + lanes[1]) / 2 : 0;
      const [wx, wz] = getLaneWorldXZ(sample, centerOffset);
      const wy = sampleElevation(wx, wz, gardensGIS.elevationGrid);

      obstacles.push({
        id: `${edge.id}-obs-${idx}`,
        edgeId: edge.id,
        progress: p,
        lanes,
        kind,
        x: wx,
        y: wy,
        z: wz,
        heading: sample.heading,
      });

      // Place a rewarding seed arc over root_log or along free lane
      if (kind === 'root_log') {
        const lane = ([-1, 0, 1] as const)[Math.floor(rand() * 3)];
        const [sx, sz] = getLaneWorldXZ(sample, lane);
        seeds.push({
          id: `${edge.id}-seed-${idx}-arc`,
          edgeId: edge.id,
          progress: p,
          lane,
          x: sx,
          y: wy + 1.85,
          z: sz,
        });
      }
      idx++;
      p += spacing * (0.85 + rand() * 0.4);
    }
  }

  // Place trails of 3 botanical seeds along edges
  const seedCount = Math.max(2, Math.floor(edge.length / 22));
  const chosenLane = ([-1, 0, 1] as const)[Math.floor(rand() * 3)];
  for (let i = 0; i < seedCount; i++) {
    const p = 0.18 + (i / Math.max(1, seedCount)) * 0.64;
    const sample = samplePolylineAtProgress(edge.points, p);
    const [sx, sz] = getLaneWorldXZ(sample, chosenLane);
    const sy = sampleElevation(sx, sz, gardensGIS.elevationGrid);
    seeds.push({
      id: `${edge.id}-seed-trail-${i}`,
      edgeId: edge.id,
      progress: p,
      lane: chosenLane,
      x: sx,
      y: sy + 0.85,
      z: sz,
    });
  }

  return { obstacles, seeds };
}

const edgeCache = new Map<string, ReturnType<typeof generateEdgeFeatures>>();

export function getEdgeFeatures(edge: GISEdge) {
  let cached = edgeCache.get(edge.id);
  if (!cached) {
    cached = generateEdgeFeatures(edge);
    edgeCache.set(edge.id, cached);
  }
  return cached;
}

/**
 * Check if the runner collides with an obstacle on the active edge.
 */
export function checkObstacleCollision(params: {
  obstacle: EdgeObstacle;
  edgeLength: number;
  progress: number;
  lane: -1 | 0 | 1;
  playerJumpHeight: number;
  isSliding: boolean;
}): boolean {
  const { obstacle, edgeLength, progress, lane, playerJumpHeight, isSliding } = params;
  const distAlong = Math.abs(progress - obstacle.progress) * edgeLength;
  if (distAlong > 0.85) return false;
  if (!obstacle.lanes.includes(lane)) return false;

  if (obstacle.kind === 'root_log') {
    // Must jump > 0.65m above ground to clear
    return playerJumpHeight < 0.65;
  }
  if (obstacle.kind === 'low_branch') {
    // Must slide under (or jump high enough? No, low branches are at head height 1.1m..2.1m -> slide!)
    return !isSliding;
  }
  // termite_mound: solid obstacle in blocked lane
  return playerJumpHeight < 1.35;
}
