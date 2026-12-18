import { gardensGIS, trailGraph } from './data';
import { ORIGIN_LAT, ORIGIN_LON } from './projection';
import { samplePolylineAtProgress } from './splineMath';
import type { DirectedEdgeRef } from './trailGraph';
import type { ZoneId } from './types';

const EARTH_RADIUS_M = 6371000;

/**
 * Haversine distance in meters between two WGS84 coordinates.
 */
export function haversineMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function distanceFromEntebbeGardensMeters(lat: number, lon: number): number {
  return haversineMeters(lat, lon, ORIGIN_LAT, ORIGIN_LON);
}

export interface TrailSnapResult {
  edgeId: string;
  progress: number;
  snappedX: number;
  snappedZ: number;
  distanceMeters: number;
  zone: ZoneId;
}

/**
 * Project a live phone GPS coordinate (in local ENU meters) onto the nearest mapped trail edge.
 * When `preferredEdgeId` is supplied, applies topology-aware continuity hysteresis (6m bonus on
 * current edge, 3m on adjacent connected edges) so canopy GPS jitter never flickers across forks.
 */
export function snapWorldToNearestTrail(
  x: number,
  z: number,
  preferredEdgeId?: string
): TrailSnapResult {
  const adjacentIds = new Set<string>();
  if (preferredEdgeId) {
    const pref = trailGraph.edgesById.get(preferredEdgeId);
    if (pref) {
      for (const r of trailGraph.adjacency.get(pref.from) ?? []) adjacentIds.add(r.edge.id);
      for (const r of trailGraph.adjacency.get(pref.to) ?? []) adjacentIds.add(r.edge.id);
    }
  }

  let bestScore = Infinity;
  let best: TrailSnapResult = {
    edgeId: gardensGIS.edges[0].id,
    progress: 0.1,
    snappedX: x,
    snappedZ: z,
    distanceMeters: Infinity,
    zone: gardensGIS.edges[0].zone,
  };

  for (const edge of gardensGIS.edges) {
    const pts = edge.points;
    let totalLen = 0;
    const segLens: number[] = [];
    for (let i = 1; i < pts.length; i++) {
      const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      segLens.push(l);
      totalLen += l;
    }
    if (totalLen < 1e-4) continue;

    const continuityBonus =
      preferredEdgeId && edge.id === preferredEdgeId
        ? 6.0
        : adjacentIds.has(edge.id)
          ? 2.8
          : 0;

    let accum = 0;
    for (let i = 0; i < segLens.length; i++) {
      const ax = pts[i][0];
      const az = pts[i][1];
      const bx = pts[i + 1][0];
      const bz = pts[i + 1][1];
      const vx = bx - ax;
      const vz = bz - az;
      const lenSq = vx * vx + vz * vz;
      const t = lenSq < 1e-6 ? 0 : Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / lenSq));
      const px = ax + t * vx;
      const pz = az + t * vz;
      const rawDist = Math.hypot(x - px, z - pz);
      const score = rawDist - continuityBonus;
      if (score < bestScore) {
        bestScore = score;
        best = {
          edgeId: edge.id,
          progress: Math.max(0, Math.min(1, (accum + t * segLens[i]) / totalLen)),
          snappedX: px,
          snappedZ: pz,
          distanceMeters: rawDist,
          zone: edge.zone,
        };
      }
      accum += segLens[i];
    }
  }

  return best;
}

/**
 * Compute cardinal direction (North, NE, East, SE, South, SW, West, NW) from (x1, z1) to (x2, z2).
 */
export function getCardinalDirection(
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number
): string {
  const dx = toX - fromX;
  const dz = toZ - fromZ;
  const bearing = ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360;
  const dirs = ['North', 'NE', 'East', 'SE', 'South', 'SW', 'West', 'NW'];
  return dirs[Math.round(bearing / 45) % 8];
}

export interface TurnInstruction {
  headline: string;
  subtext: string;
  direction: 'left' | 'right' | 'straight' | 'arrive';
  totalRemainingMeters: number;
  etaMinutes: number;
}

/**
 * Compute plain-English turn-by-turn walking guidance and ETA for the active A* route.
 */
export function computeNextTurnInstruction(params: {
  currentEdgeId: string;
  forward: boolean;
  progress: number;
  plannedRoute: DirectedEdgeRef[];
  destinationName: string;
  arrivalThresholdMeters?: number;
}): TurnInstruction | null {
  const { currentEdgeId, forward, progress, plannedRoute, destinationName } = params;
  const arrivalThreshold = params.arrivalThresholdMeters ?? 22;
  const curEdge = trailGraph.edgesById.get(currentEdgeId);
  if (!curEdge) return null;

  const dirProgress = forward ? progress : 1 - progress;
  const remainingOnCurrent = Math.max(0, (1 - dirProgress) * curEdge.length);
  const routeTailLen = plannedRoute.reduce((acc, s) => acc + s.edge.length, 0);
  const totalRemainingMeters = Math.round(remainingOnCurrent + routeTailLen);
  const etaMinutes = Math.max(1, Math.ceil(totalRemainingMeters / 78)); // ~1.3 m/s leisurely walk

  if (plannedRoute.length === 0) {
    return {
      headline:
        remainingOnCurrent <= arrivalThreshold
          ? `Arriving at ${destinationName}`
          : `Continue ${Math.round(remainingOnCurrent)}m to ${destinationName}`,
      subtext: `${totalRemainingMeters} m · ~${etaMinutes} min walk`,
      direction: remainingOnCurrent <= arrivalThreshold ? 'arrive' : 'straight',
      totalRemainingMeters,
      etaMinutes,
    };
  }

  const nextStep = plannedRoute[0];
  const curPts = trailGraph.getDirectedPoints(curEdge.id, forward);
  const nextPts = trailGraph.getDirectedPoints(nextStep.edge.id, nextStep.forward);
  const curEnd = samplePolylineAtProgress(curPts, 0.98);
  const nextStart = samplePolylineAtProgress(nextPts, 0.04);

  const cross = curEnd.tx * nextStart.tz - curEnd.tz * nextStart.tx;
  const dot = Math.max(-1, Math.min(1, curEnd.tx * nextStart.tx + curEnd.tz * nextStart.tz));
  const angleDeg = (Math.atan2(cross, dot) * 180) / Math.PI;

  const distToTurn = Math.max(5, Math.round(remainingOnCurrent));
  let direction: TurnInstruction['direction'] = 'straight';
  let verb = 'Continue straight';
  if (angleDeg < -26) {
    direction = 'left';
    verb = angleDeg < -70 ? 'Turn left' : 'Bear left';
  } else if (angleDeg > 26) {
    direction = 'right';
    verb = angleDeg > 70 ? 'Turn right' : 'Bear right';
  }

  return {
    headline: `In ${distToTurn}m, ${verb.toLowerCase()}`,
    subtext: `${totalRemainingMeters} m to ${destinationName} · ~${etaMinutes} min walk`,
    direction,
    totalRemainingMeters,
    etaMinutes,
  };
}
