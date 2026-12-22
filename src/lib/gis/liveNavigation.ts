import { trailGraph } from './data';
import { distanceFromEntebbeGardensMeters, snapWorldToNearestTrail } from './phoneGps';
import { latLonToENU } from './projection';
import { samplePolylineAtProgress } from './splineMath';
import type { DirectedEdgeRef, PathRoutingOptions, TrailGraph } from './trailGraph';

// Conservative starting limits; field testing is still needed under canopy.
export const GPS_MAX_AGE_MS = 10000;
export const GPS_MAX_ACCURACY_M = 20;
export const GPS_MAX_TRAIL_DISTANCE_M = 12;
const ARRIVAL_RADIUS_M = 8;
const MAX_WALKING_SPEED_MPS = 6.5;

export interface GPSFix {
  latitude: number;
  longitude: number;
  accuracy: number;
  timestamp: number;
  heading?: number | null;
}

export interface GPSNavigationState {
  currentEdgeId: string;
  progress: number;
  forward: boolean;
  plannedRoute: DirectedEdgeRef[];
  routeGoalNodeId: string | null;
}

export function planGPSRoute(
  edgeId: string,
  progress: number,
  goalNodeId: string,
  graph: TrailGraph = trailGraph,
  routingOptions?: PathRoutingOptions
): { forward: boolean; plannedRoute: DirectedEdgeRef[] } | null {
  const edge = graph.edgesById.get(edgeId);
  if (!edge) return null;
  const options = [true, false].flatMap((forward) => {
    const node = forward ? edge.to : edge.from;
    const plannedRoute = graph.findShortestPath(node, goalNodeId, routingOptions);
    if (node !== goalNodeId && plannedRoute.length === 0) return [];
    const cost = (forward ? 1 - progress : progress) * edge.length +
      plannedRoute.reduce((sum, step) => sum + step.edge.length, 0);
    return [{ forward, plannedRoute, cost }];
  });
  return options.sort((a, b) => a.cost - b.cost)[0] ?? null;
}

/** Match only a continuous, physically reachable prefix of the remaining route. */
export function advanceGPSRoute(
  state: GPSNavigationState,
  edgeId: string,
  progress: number,
  maxTravelMeters: number,
  graph: TrailGraph = trailGraph,
  junctionAccuracyMeters = 0
): { forward: boolean; plannedRoute: DirectedEdgeRef[] } | null {
  if (edgeId === state.currentEdgeId) {
    const edge = graph.edgesById.get(edgeId);
    return edge && Math.abs(progress - state.progress) * edge.length <= maxTravelMeters
      ? { forward: state.forward, plannedRoute: state.plannedRoute } : null;
  }
  const current = graph.edgesById.get(state.currentEdgeId);
  if (!current) return null;
  let node = state.forward ? current.to : current.from;
  let distance = (state.forward ? 1 - state.progress : state.progress) * current.length;
  for (let i = 0; i < state.plannedRoute.length; i++) {
    const step = state.plannedRoute[i];
    if (step.fromNodeId !== node) return null;
    if (step.edge.id === edgeId) {
      const onNewEdge = (step.forward ? progress : 1 - progress) * step.edge.length;
      const beyondJunction = distance - (state.forward ? 1 - state.progress : state.progress) * current.length + onNewEdge;
      distance += onNewEdge;
      return distance <= maxTravelMeters && beyondJunction > junctionAccuracyMeters
        ? { forward: step.forward, plannedRoute: state.plannedRoute.slice(i + 1) }
        : null;
    }
    distance += step.edge.length;
    node = step.toNodeId;
  }
  return null;
}

export function bearingToWorldHeading(degrees: number): number {
  const radians = degrees * Math.PI / 180;
  return Math.atan2(Math.sin(radians), -Math.cos(radians));
}

export class LiveGPSNavigator {
  private lastAccepted: { x: number; z: number; timestamp: number } | null = null;

  process(fix: GPSFix, state: GPSNavigationState, now = Date.now()) {
    const reject = (gpsStatus: 'low_accuracy' | 'stale' | 'off_site' | 'off_trail' | 'off_route', gpsMessage: string) =>
      ({ gpsStatus, gpsMessage, traversal: null });
    if (![fix.latitude, fix.longitude, fix.accuracy, fix.timestamp].every(Number.isFinite) ||
      Math.abs(fix.latitude) > 90 || Math.abs(fix.longitude) > 180 || fix.accuracy <= 0) {
      return reject('low_accuracy', 'GPS fix is invalid. Holding your last trusted position.');
    }
    if (now - fix.timestamp > GPS_MAX_AGE_MS || fix.timestamp > now + 5000 ||
      (this.lastAccepted && fix.timestamp <= this.lastAccepted.timestamp)) {
      return reject('stale', 'GPS fix is stale. Waiting for a fresh location.');
    }
    if (fix.accuracy > GPS_MAX_ACCURACY_M) {
      return reject('low_accuracy', `GPS accuracy is ±${Math.round(fix.accuracy)}m. Waiting for a clearer fix.`);
    }
    if (distanceFromEntebbeGardensMeters(fix.latitude, fix.longitude) > 1500) {
      return reject('off_site', 'You are outside the mapped garden area. Live guidance is on hold.');
    }
    const [x, z] = latLonToENU(fix.latitude, fix.longitude);
    const snap = snapWorldToNearestTrail(x, z, this.lastAccepted ? state.currentEdgeId : undefined);
    if (snap.distanceMeters > GPS_MAX_TRAIL_DISTANCE_M) {
      return reject('off_trail', 'GPS is away from the mapped trails. Holding your last trusted position.');
    }
    const elapsed = this.lastAccepted ? (fix.timestamp - this.lastAccepted.timestamp) / 1000 : 0;
    const maxTravel = MAX_WALKING_SPEED_MPS * elapsed + 10;
    if (this.lastAccepted && Math.hypot(x - this.lastAccepted.x, z - this.lastAccepted.z) > maxTravel) {
      return reject('low_accuracy', 'GPS position jumped unexpectedly. Waiting for a stable fix.');
    }

    let route = { forward: state.forward, plannedRoute: state.plannedRoute };
    if (state.routeGoalNodeId) {
      const matched = this.lastAccepted
        ? advanceGPSRoute(state, snap.edgeId, snap.progress, maxTravel, trailGraph, fix.accuracy)
        : planGPSRoute(snap.edgeId, snap.progress, state.routeGoalNodeId);
      if (!matched) {
        if (state.plannedRoute.some((step) => step.edge.id === snap.edgeId) || snap.edgeId === state.currentEdgeId) {
          return reject('low_accuracy', 'Waiting for a stable fix to confirm progress along the route.');
        }
        return reject('off_route', 'GPS is on another trail. Return to the highlighted route or choose a destination again.');
      }
      route = matched;
    } else {
      const tangent = samplePolylineAtProgress(trailGraph.edgesById.get(snap.edgeId)!.points, snap.progress);
      if (typeof fix.heading === 'number' && Number.isFinite(fix.heading)) {
        const heading = bearingToWorldHeading(fix.heading);
        route.forward = Math.sin(heading) * tangent.tx + Math.cos(heading) * tangent.tz >= 0;
      } else if (this.lastAccepted && snap.edgeId === state.currentEdgeId &&
        Math.abs(snap.progress - state.progress) * trailGraph.edgesById.get(snap.edgeId)!.length > 2) {
        route.forward = snap.progress > state.progress;
      } else if (snap.edgeId !== state.currentEdgeId) {
        route.forward = true;
      }
    }
    const goal = state.routeGoalNodeId ? trailGraph.nodesById.get(state.routeGoalNodeId) : null;
    const edge = trailGraph.edgesById.get(snap.edgeId)!;
    const endNode = route.forward ? edge.to : edge.from;
    const gpsArrived = !!goal && route.plannedRoute.length === 0 && endNode === goal.id &&
      Math.hypot(x - goal.x, z - goal.z) + fix.accuracy <= ARRIVAL_RADIUS_M;
    const tangent = samplePolylineAtProgress(trailGraph.getDirectedPoints(snap.edgeId, route.forward), route.forward ? snap.progress : 1 - snap.progress);
    this.lastAccepted = { x, z, timestamp: fix.timestamp };
    return {
      gpsStatus: 'on_site' as const,
      gpsMessage: `On mapped trail · ±${Math.round(fix.accuracy)}m`,
      traversal: {
        currentEdgeId: snap.edgeId, progress: snap.progress, forward: route.forward,
        worldX: snap.snappedX, worldZ: snap.snappedZ, currentZoneId: snap.zone,
        heading: tangent.heading, plannedRoute: route.plannedRoute, gpsArrived,
      },
    };
  }
}
