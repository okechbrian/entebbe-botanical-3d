import { lane as swimLane, crossingHeight, rimDistance } from '../character/crossing';
import type { GISEdge } from '../gis/types';
import { getLaneWorldXZ, samplePolylineAtProgress } from '../gis/splineMath';
import { sampleElevation } from '../gis/projection';
import { gardensGIS } from '../gis/data';
import type { PowerUpKind } from '../store/useGardenStore';
import { RARE_SPECIMENS } from './missions';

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

export interface EdgeSpecimen {
  id: string;
  edgeId: string;
  progress: number;
  lane: -1 | 0 | 1;
  specimenId: string;
  specimenName: string;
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

export interface EdgeBoostRamp {
  id: string;
  edgeId: string;
  lane: -1 | 0 | 1;
  rampProgress: number;
  ringProgress: number;
  rampX: number;
  rampY: number;
  rampZ: number;
  rampHeading: number;
  ringX: number;
  ringY: number;
  ringZ: number;
  ringHeading: number;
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
  let s = seed % 2147483647 || 1;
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
  specimens: EdgeSpecimen[];
  wildlife: EdgeWildlife[];
  boostRamps: EdgeBoostRamp[];
} {
  const obstacles: EdgeObstacle[] = [];
  const seeds: EdgeSeed[] = [];
  const powerUps: EdgePowerUp[] = [];
  const specimens: EdgeSpecimen[] = [];
  const wildlife: EdgeWildlife[] = [];
  const boostRamps: EdgeBoostRamp[] = [];
  const rand = createRng(hashString(edge.id) + 1898);
  const ALL_LANES: (-1 | 0 | 1)[] = [-1, 0, 1];

  const pushSeedAt = (id: string, p: number, laneFloat: number, laneTag: -1 | 0 | 1, heightAboveGround: number) => {
    const clampedP = Math.max(0.03, Math.min(0.97, p));
    const s = samplePolylineAtProgress(edge.points, clampedP);
    const [sx, sz] = getLaneWorldXZ(s, laneFloat);
    const sy = sampleElevation(sx, sz, gardensGIS.elevationGrid) + heightAboveGround;
    seeds.push({
      id,
      edgeId: edge.id,
      progress: clampedP,
      lane: laneTag,
      x: sx,
      y: sy,
      z: sz,
    });
  };

  // Keep the game-only swim crossing clear of land obstacles. Float a
  // single ribbon over the water, reachable from either travel direction.
  if (edge.id === swimLane.edge) {
    for (let i=1; i<=9; i++) {
      pushSeedAt(edge.id+'-swim-'+i,i/10,0,0,1);
      const seed=seeds[seeds.length-1];
      const d=rimDistance(seed.x,seed.z);
      seed.y=crossingHeight(d,seed.y-.88)+(d>0?1.17:.95);
    }
    return { obstacles, seeds, powerUps, specimens, wildlife, boostRamps };
  }

  // Action-packed Temple Run obstacle + guided coin-arc cadence on all trails >= 15m!
  if (edge.length >= 15) {
    const marginMeters = Math.min(6.5, edge.length * 0.2);
    const startMargin = marginMeters / edge.length;
    const endMargin = 1 - marginMeters / edge.length;
    const spacing = 15.5 / edge.length;
    let p = startMargin + rand() * Math.min(0.06, spacing * 0.35);
    let idx = 0;
    let prevSafeLane: -1 | 0 | 1 = 0;

    while (p < endMargin) {
      const sample = samplePolylineAtProgress(edge.points, p);
      const roll = rand();
      const kind: ObstacleKind =
        roll < 0.36 ? 'root_log' : roll < 0.68 ? 'low_branch' : 'termite_mound';

      let lanes: (-1 | 0 | 1)[] = [-1, 0, 1];
      let guideLane: -1 | 0 | 1 = prevSafeLane;

      if (kind === 'termite_mound') {
        const openIdx = Math.floor(rand() * 3);
        guideLane = ALL_LANES[openIdx];
        // Block either 2 lanes (classic Temple Run gate) or 1 lane
        if (rand() < 0.75) {
          lanes = ALL_LANES.filter((_, i) => i !== openIdx);
        } else {
          const blockedIdx = (openIdx + 1 + Math.floor(rand() * 2)) % 3;
          lanes = [ALL_LANES[blockedIdx]];
        }
      } else {
        guideLane = ALL_LANES[Math.floor(rand() * 3)];
      }

      const centerOffset =
        lanes.length === 2
          ? (lanes[0] + lanes[1]) / 2
          : lanes.length === 1
            ? lanes[0]
            : 0;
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

      // Spawn signature 5-seed Temple Run coin ribbons matched to obstacle maneuver!
      const stepDp = 1.95 / edge.length;
      if (kind === 'root_log') {
        // 5-seed parabolic rainbow jump arc over the buttress log
        const arcHeights = [0.92, 1.68, 2.08, 1.68, 0.92];
        for (let k = -2; k <= 2; k++) {
          pushSeedAt(
            `${edge.id}-seed-${idx}-jump-${k + 2}`,
            p + k * stepDp,
            guideLane,
            guideLane,
            arcHeights[k + 2]
          );
        }
      } else if (kind === 'low_branch') {
        // 5-seed low ground streak encouraging a crisp dirt slide underneath the vine arch
        for (let k = -2; k <= 2; k++) {
          pushSeedAt(
            `${edge.id}-seed-${idx}-slide-${k + 2}`,
            p + k * stepDp,
            guideLane,
            guideLane,
            0.52
          );
        }
      } else {
        // 5-seed smooth S-curve lane-switch ribbon guiding into the open lane past the termite spires
        for (let k = -2; k <= 2; k++) {
          const blend = (k + 2) / 4;
          const laneInterp =
            k < 0 ? prevSafeLane + (guideLane - prevSafeLane) * (blend * 1.5) : guideLane;
          const clampedLane = Math.max(-1, Math.min(1, laneInterp));
          pushSeedAt(
            `${edge.id}-seed-${idx}-dodge-${k + 2}`,
            p + k * stepDp,
            clampedLane,
            guideLane,
            0.88
          );
        }
      }

      prevSafeLane = guideLane;
      idx++;
      p += spacing * (0.86 + rand() * 0.34);
    }

    // Spawn botanical power-up totems more frequently (edges >= 22m)
    if (edge.length >= 22 && rand() < 0.78) {
      const puProgress = 0.25 + rand() * 0.5;
      const sample = samplePolylineAtProgress(edge.points, puProgress);
      const lane = prevSafeLane;
      const [px, pz] = getLaneWorldXZ(sample, lane);
      const py = sampleElevation(px, pz, gardensGIS.elevationGrid) + 1.18;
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

    // Spawn Rare Botanical Specimen Relics on high-reward lanes (edges >= 26m)
    if (edge.length >= 26 && rand() < 0.58) {
      const spProgress = 0.62 + rand() * 0.22;
      const sample = samplePolylineAtProgress(edge.points, spProgress);
      const lane = ALL_LANES[Math.floor(rand() * 3)];
      const [sx, sz] = getLaneWorldXZ(sample, lane);
      const sy = sampleElevation(sx, sz, gardensGIS.elevationGrid) + 1.32;
      const meta = RARE_SPECIMENS[hashString(edge.id) % RARE_SPECIMENS.length];
      specimens.push({
        id: `${edge.id}-spec-0`,
        edgeId: edge.id,
        progress: spProgress,
        lane,
        specimenId: meta.id,
        specimenName: meta.name,
        x: sx,
        y: sy,
        z: sz,
      });
    }

    // Spawn playful darting Vervet Monkeys on edges >= 28m
    if (edge.length >= 28 && rand() < 0.72) {
      const wProgress = 0.48 + rand() * 0.26;
      const sample = samplePolylineAtProgress(edge.points, wProgress);
      const baseY = sampleElevation(sample.x, sample.z, gardensGIS.elevationGrid);
      wildlife.push({
        id: `${edge.id}-vervet-0`,
        edgeId: edge.id,
        progress: wProgress,
        phase: rand() * Math.PI * 2,
        speed: 2.15 + rand() * 0.85,
        sampleX: sample.x,
        sampleZ: sample.z,
        rx: sample.rx,
        rz: sample.rz,
        heading: sample.heading,
        baseY,
      });
    }

    // Spawn kinetic mossy fallen-log boost ramps + glowing canopy woven-vine glide portal rings on edges >= 34m
    if (edge.length >= 34) {
      const rampRand = createRng(hashString(edge.id) + 4099);
      // Search candidate positions in [0.22, 0.50] to pick the cleanest spot away from obstacles
      let bestP = 0.34;
      let bestClearance = -1;
      for (let c = 0; c < 6; c++) {
        const candP = 0.22 + (c / 5) * 0.28;
        let minDist = Infinity;
        for (const obs of obstacles) {
          const d = Math.abs(obs.progress - candP) * edge.length;
          if (d < minDist) minDist = d;
        }
        if (minDist > bestClearance) {
          bestClearance = minDist;
          bestP = candP;
        }
      }

      // Pick a lane that isn't directly blocked by a nearby termite mound
      const blockedNearRamp = new Set<number>();
      for (const obs of obstacles) {
        if (Math.abs(obs.progress - bestP) * edge.length < 4.5 && obs.kind === 'termite_mound') {
          obs.lanes.forEach((l) => blockedNearRamp.add(l));
        }
      }
      const openLanes = ALL_LANES.filter((l) => !blockedNearRamp.has(l));
      const rampLane = openLanes[Math.floor(rampRand() * openLanes.length)] ?? 0;

      const ringProgress = Math.min(0.86, bestP + 13.2 / edge.length);
      const rampSample = samplePolylineAtProgress(edge.points, bestP);
      const [rx, rz] = getLaneWorldXZ(rampSample, rampLane);
      const ry = sampleElevation(rx, rz, gardensGIS.elevationGrid);

      const ringSample = samplePolylineAtProgress(edge.points, ringProgress);
      const [gx, gz] = getLaneWorldXZ(ringSample, rampLane);
      const gy = sampleElevation(gx, gz, gardensGIS.elevationGrid) + 3.55;

      boostRamps.push({
        id: `${edge.id}-ramp-0`,
        edgeId: edge.id,
        lane: rampLane,
        rampProgress: bestP,
        ringProgress,
        rampX: rx,
        rampY: ry,
        rampZ: rz,
        rampHeading: rampSample.heading,
        ringX: gx,
        ringY: gy,
        ringZ: gz,
        ringHeading: ringSample.heading,
      });

      // Aerial 3-seed golden glide arc rising from the ramp right through the woven-vine ring
      const aerialFracs = [0.35, 0.68, 1.0];
      const aerialHeights = [2.65, 3.45, 3.55];
      for (let k = 0; k < aerialFracs.length; k++) {
        const sp = bestP + (ringProgress - bestP) * aerialFracs[k];
        pushSeedAt(`${edge.id}-glide-seed-${k}`, sp, rampLane, rampLane, aerialHeights[k]);
      }
    }
  } else {
    // Short connector trails (< 15m): crisp 4-5 seed sprint ribbon so there are zero empty stretches!
    const count = Math.max(3, Math.floor(edge.length / 2.4));
    const chosenLane = ALL_LANES[Math.floor(rand() * 3)];
    for (let i = 0; i < count; i++) {
      const p = 0.14 + (i / Math.max(1, count - 1)) * 0.72;
      pushSeedAt(`${edge.id}-seed-short-${i}`, p, chosenLane, chosenLane, 0.88);
    }
  }

  return { obstacles, seeds, powerUps, specimens, wildlife, boostRamps };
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
  if (distAlong > 0.82) return false;
  if (!obstacle.lanes.includes(lane)) return false;

  if (obstacle.kind === 'root_log') {
    return playerJumpHeight < 0.65;
  }
  if (obstacle.kind === 'low_branch') {
    return !isSliding;
  }
  return playerJumpHeight < 1.35;
}

export function checkBoostRampHit(params: {
  ramp: EdgeBoostRamp;
  edgeLength: number;
  progress: number;
  lanePos: number;
  playerJumpHeight: number;
}): boolean {
  const { ramp, edgeLength, progress, lanePos, playerJumpHeight } = params;
  const distAlong = Math.abs(progress - ramp.rampProgress) * edgeLength;
  if (distAlong > 1.45) return false;
  if (Math.abs(lanePos - ramp.lane) > 0.68) return false;
  return playerJumpHeight < 0.95;
}

export function checkVineRingHit(params: {
  ramp: EdgeBoostRamp;
  worldX: number;
  worldY: number;
  worldZ: number;
}): boolean {
  const { ramp, worldX, worldY, worldZ } = params;
  const horiz = Math.hypot(worldX - ramp.ringX, worldZ - ramp.ringZ);
  if (horiz > 2.25) return false;
  return Math.abs(worldY + 1.05 - ramp.ringY) <= 1.85;
}

// Only cull a beam intersecting the segment from the chase camera to
// the ranger. The obstacle stays active for scoring and collisions.
export function branchBlocksView(beam: { x: number; z: number }, yaw: number,
  camera: { x: number; z: number }, player: { worldX: number; worldZ: number }) {
  const dx = player.worldX - beam.x, dz = player.worldZ - beam.z;
  if (dx * dx + dz * dz > 64) return false;
  const nx = Math.sin(yaw), nz = Math.cos(yaw);
  const cx = camera.x - beam.x, cz = camera.z - beam.z;
  const end = dx * nx + dz * nz, start = cx * nx + cz * nz;
  if (start * end > 0 || start === end) return false;
  const t = start / (start - end);
  return Math.abs((cx + t * (dx - cx)) * nz - (cz + t * (dz - cz)) * nx) < 2.5;
}
