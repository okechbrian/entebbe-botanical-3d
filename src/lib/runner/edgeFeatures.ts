import type { GISEdge } from '../gis/types';
import { getLaneWorldXZ, samplePolylineAtProgress } from '../gis/splineMath';
import { sampleElevation } from '../gis/projection';
import { gardensGIS } from '../gis/data';
import type { PowerUpKind } from '../store/useGardenStore';

export type ObstacleKind = 'root_log' | 'low_branch' | 'termite_mound';

export interface EdgeObstacle {
  id: string;
  edgeId: string;
  progress: number;
  lanes: (-1 | 0 | 1)[];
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

export interface EdgePowerUp {
  id: string;
  edgeId: string;
  progress: number;
  lane: -1 | 0 | 1;
  kind: PowerUpKind;
  x: number;
  y: number;
  z: number;
}

export interface EdgeWildlife {
  id: string;
  edgeId: string;
  progress: number;
  phase: number;
  speed: number;
  sampleX: number;
  sampleZ: number;
  rx: number;
  rz: number;
  heading: number;
  baseY: number;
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

export function computeWildlifeLaneOffset(wildlife: EdgeWildlife, elapsedSec: number): number {
  // Smoothly darts across lanes [-1.1, +1.1]
  return Math.sin(elapsedSec * wildlife.speed + wildlife.phase) * 1.1;
}

export function generateEdgeFeatures(edge: GISEdge): {
  obstacles: EdgeObstacle[];
  seeds: EdgeSeed[];
  powerUps: EdgePowerUp[];
  wildlife: EdgeWildlife[];
} {
  const obstacles: EdgeObstacle[] = [];
  const seeds: EdgeSeed[] = [];
  const powerUps: EdgePowerUp[] = [];
  const wildlife: EdgeWildlife[] = [];
  const rand = createRng(hashString(edge.id) + 1898);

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

    // Spawn 1 botanical power-up on edges >= 34m
    if (edge.length >= 34 && rand() < 0.68) {
      const puProgress = 0.28 + rand() * 0.44;
      const sample = samplePolylineAtProgress(edge.points, puProgress);
      const lane = ([-1, 0, 1] as const)[Math.floor(rand() * 3)];
      const [px, pz] = getLaneWorldXZ(sample, lane);
      const py = sampleElevation(px, pz, gardensGIS.elevationGrid) + 1.15;
      const kinds: PowerUpKind[] = ['magnet', 'shield', 'liana_surge'];
      const kind = kinds[Math.floor(rand() * kinds.length)];
      powerUps.push({
        id: `${edge.id}-pu-0`,
        edgeId: edge.id,
        progress: puProgress,
        lane,
        kind,
        x: px,
        y: py,
        z: pz,
      });
    }

    // Spawn a playful darting Vervet Monkey on edges >= 44m
    if (edge.length >= 44 && rand() < 0.58) {
      const wProgress = 0.52 + rand() * 0.22;
      const sample = samplePolylineAtProgress(edge.points, wProgress);
      const baseY = sampleElevation(sample.x, sample.z, gardensGIS.elevationGrid);
      wildlife.push({
        id: `${edge.id}-vervet-0`,
        edgeId: edge.id,
        progress: wProgress,
        phase: rand() * Math.PI * 2,
        speed: 1.85 + rand() * 0.7,
        sampleX: sample.x,
        sampleZ: sample.z,
        rx: sample.rx,
        rz: sample.rz,
        heading: sample.heading,
        baseY,
      });
    }
  }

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

  return { obstacles, seeds, powerUps, wildlife };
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

export function checkObstacleCollision(params: {
  obstacle: EdgeObstacle;
  edgeLength: number;
  progress: number;
  lane: -1 | 0 | 1;
  playerJumpHeight: number;
  isSliding: boolean;
  hasLianaSurge?: boolean;
}): boolean {
  const { obstacle, edgeLength, progress, lane, playerJumpHeight, isSliding, hasLianaSurge } = params;
  if (hasLianaSurge) return false;
  const distAlong = Math.abs(progress - obstacle.progress) * edgeLength;
  if (distAlong > 0.85) return false;
  if (!obstacle.lanes.includes(lane)) return false;

  if (obstacle.kind === 'root_log') {
    return playerJumpHeight < 0.65;
  }
  if (obstacle.kind === 'low_branch') {
    return !isSliding;
  }
  return playerJumpHeight < 1.35;
}
