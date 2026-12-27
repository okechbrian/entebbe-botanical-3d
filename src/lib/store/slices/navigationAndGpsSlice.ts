import type { ZoneId } from '../../gis/types';
import { gardensGIS, gardenZones, poiWorldPositions, trailGraph } from '../../gis/data';
import { planGPSRoute } from '../../gis/liveNavigation';
import {
  hydrologyRoutingOptions,
  roamJump,
  trailOrigin,
  type GardenSliceCreator,
  type LaneIndex,
  type NavigationAndGpsSlice,
} from './types';

function findStartEdge(): { edgeId: string; forward: boolean; zone: ZoneId } {
  const gateNode = trailGraph.findNearestNode(-220, -25, 'heritage_gate') ?? gardensGIS.nodes[0];
  const refs = trailGraph.adjacency.get(gateNode.id) ?? [];
  const first = refs[0];
  if (first) {
    return { edgeId: first.edge.id, forward: first.forward, zone: first.edge.zone };
  }
  const fallback = gardensGIS.edges[0];
  return { edgeId: fallback.id, forward: true, zone: fallback.zone };
}

const INITIAL_EDGE = findStartEdge();

export const createNavigationAndGpsSlice: GardenSliceCreator<NavigationAndGpsSlice> = (
  set,
  get
) => ({
  gpsMode: 'off',
  gpsStatus: 'idle',
  gpsLat: null,
  gpsLon: null,
  gpsAccuracy: null,
  gpsDistanceToPark: null,
  gpsMessage: null,
  gpsArrived: false,

  currentEdgeId: INITIAL_EDGE.edgeId,
  forward: INITIAL_EDGE.forward,
  progress: 0.08,
  lane: 0,
  worldX: -220,
  worldY: 2.5,
  worldZ: -25,
  heading: 1.2,
  currentZoneId: INITIAL_EDGE.zone,

  targetZoneId: null,
  targetPoiId: null,
  plannedRoute: [],
  routeLabel: null,
  routeGoalNodeId: null,
  availableTurns: [],
  queuedTurn: null,
  jumpNonce: 0,
  slideNonce: 0,

  setGpsMode: (gpsMode) =>
    set((s) => ({
      gpsMode,
      ...(gpsMode === 'live'
        ? { tourControlMode: 'auto_trail' as const, isSeated: false, seatedBenchId: null }
        : {}),
      gpsArrived: false,
      mode: gpsMode !== 'off' ? 'tour' : s.mode,
      gpsStatus:
        gpsMode === 'off' ? 'idle' : gpsMode === 'simulated' ? 'on_site' : 'locating',
      gpsMessage:
        gpsMode === 'off'
          ? null
          : gpsMode === 'simulated'
            ? 'Simulated On-Site Phone GPS active (Main Entry Gate)'
            : 'Acquiring phone GPS fix...',
      gpsAccuracy: gpsMode === 'simulated' ? 4 : s.gpsAccuracy,
      isPaused: gpsMode === 'live' ? true : false,
      tourSpeed: gpsMode === 'simulated' ? 3.2 : s.tourSpeed,
    })),

  updateGpsState: (partial) => set((s) => ({ ...s, ...partial })),

  setLane: (lane) => set({ lane }),
  shiftLane: (delta) =>
    set((s) => {
      if (s.mode === 'runner' && s.isPaused) return s;
      const next = Math.max(-1, Math.min(1, s.lane + delta)) as LaneIndex;
      return { lane: next };
    }),

  triggerJump: () =>
    set((s) => (s.mode === 'runner' && s.isPaused ? s : { jumpNonce: s.jumpNonce + 1 })),
  triggerSlide: () =>
    set((s) => (s.mode === 'runner' && s.isPaused ? s : { slideNonce: s.slideNonce + 1 })),
  queueTurn: (queuedTurn) =>
    set((s) => (s.mode === 'runner' && s.isPaused ? s : { queuedTurn })),

  setTraversalState: (partial) => set((s) => ({ ...s, ...partial })),

  navigateToZone: (zoneId, label, jumpImmediately = false) => {
    const state = trailOrigin(get());
    const edge = trailGraph.edgesById.get(state.currentEdgeId);
    const currentNodeId = edge ? (state.forward ? edge.to : edge.from) : gardensGIS.nodes[0].id;
    const zoneMeta = gardenZones.find((z) => z.id === zoneId);
    const [cx, cz] = zoneMeta ? zoneMeta.center : [0, 0];
    const goalNode = trailGraph.findNearestNode(cx, cz, zoneId);

    if (!goalNode) return;

    if (jumpImmediately && state.gpsMode !== 'live') {
      const refs = trailGraph.adjacency.get(goalNode.id) ?? [];
      const out = refs.find((r) => r.edge.zone === zoneId) ?? refs[0];
      if (out) {
        set({
          ...roamJump(state, goalNode.x, goalNode.z),
          currentEdgeId: out.edge.id,
          forward: out.forward,
          progress: out.forward ? 0.08 : 0.92,
          currentZoneId: zoneId,
          targetZoneId: null,
          targetPoiId: null,
          plannedRoute: [],
          routeLabel: null,
          routeGoalNodeId: null,
          isPaused: false,
        });
        return;
      }
    }

    const routingOpts = hydrologyRoutingOptions(state.hydrology);
    const route = trailGraph.findShortestPath(currentNodeId, goalNode.id, routingOpts);
    const gpsRoute =
      state.gpsMode === 'live' || state.tourControlMode === 'free_roam'
        ? planGPSRoute(state.currentEdgeId, state.progress, goalNode.id, trailGraph, routingOpts)
        : null;
    set({
      targetZoneId: zoneId,
      targetPoiId: null,
      currentEdgeId: state.currentEdgeId,
      progress: state.progress,
      plannedRoute: gpsRoute?.plannedRoute ?? route,
      forward: gpsRoute?.forward ?? state.forward,
      routeGoalNodeId: goalNode.id,
      gpsArrived: false,
      routeLabel: `Route to ${label}`,
      isPaused: state.gpsMode === 'live',
      mode: 'tour',
      tourControlMode: 'auto_trail',
      isSeated: false,
      seatedBenchId: null,
      tourSpeed: Math.max(state.tourSpeed, 5.5),
    });
  },

  navigateToPOI: (poiId, title, jumpImmediately = false) => {
    const pos = poiWorldPositions[poiId];
    if (!pos) return;
    const state = trailOrigin(get());
    const goalNode = trailGraph.findNearestNode(pos[0], pos[1]);
    if (!goalNode) return;

    if (jumpImmediately && state.gpsMode !== 'live') {
      const refs = trailGraph.adjacency.get(goalNode.id) ?? [];
      const out = refs[0];
      if (out) {
        set({
          currentEdgeId: out.edge.id,
          forward: out.forward,
          progress: out.forward ? 0.08 : 0.92,
          ...roamJump(state, pos[0], pos[1]),
          currentZoneId: goalNode.zone,
          selectedPoiId: poiId,
          targetPoiId: null,
          targetZoneId: null,
          plannedRoute: [],
          routeLabel: null,
          routeGoalNodeId: null,
          isPaused: false,
        });
        return;
      }
    }

    const edge = trailGraph.edgesById.get(state.currentEdgeId);
    const currentNodeId = edge ? (state.forward ? edge.to : edge.from) : gardensGIS.nodes[0].id;
    const routingOpts = hydrologyRoutingOptions(state.hydrology);
    const route = trailGraph.findShortestPath(currentNodeId, goalNode.id, routingOpts);
    const gpsRoute =
      state.gpsMode === 'live' || state.tourControlMode === 'free_roam'
        ? planGPSRoute(state.currentEdgeId, state.progress, goalNode.id, trailGraph, routingOpts)
        : null;
    set({
      targetPoiId: poiId,
      targetZoneId: goalNode.zone,
      currentEdgeId: state.currentEdgeId,
      progress: state.progress,
      plannedRoute: gpsRoute?.plannedRoute ?? route,
      forward: gpsRoute?.forward ?? state.forward,
      routeGoalNodeId: goalNode.id,
      gpsArrived: false,
      routeLabel: `Route to ${title}`,
      selectedPoiId: poiId,
      isPaused: state.gpsMode === 'live',
      mode: 'tour',
      tourControlMode: 'auto_trail',
      isSeated: false,
      seatedBenchId: null,
      tourSpeed: Math.max(state.tourSpeed, 5.5),
    });
  },

  navigateToWorldPoint: (x, z, label) => {
    const state = trailOrigin(get());
    const goalNode = trailGraph.findNearestNode(x, z);
    if (!goalNode) return;
    const edge = trailGraph.edgesById.get(state.currentEdgeId);
    const currentNodeId = edge ? (state.forward ? edge.to : edge.from) : gardensGIS.nodes[0].id;
    const routingOpts = hydrologyRoutingOptions(state.hydrology);
    const route = trailGraph.findShortestPath(currentNodeId, goalNode.id, routingOpts);
    const gpsRoute =
      state.gpsMode === 'live' || state.tourControlMode === 'free_roam'
        ? planGPSRoute(state.currentEdgeId, state.progress, goalNode.id, trailGraph, routingOpts)
        : null;
    set({
      targetZoneId: goalNode.zone,
      targetPoiId: null,
      currentEdgeId: state.currentEdgeId,
      progress: state.progress,
      plannedRoute: gpsRoute?.plannedRoute ?? route,
      forward: gpsRoute?.forward ?? state.forward,
      routeGoalNodeId: goalNode.id,
      gpsArrived: false,
      routeLabel: label.startsWith('Route') ? label : `Meet ${label}`,
      isPaused: state.gpsMode === 'live',
      mode: 'tour',
      tourControlMode: 'auto_trail',
      isSeated: false,
      seatedBenchId: null,
      tourSpeed: Math.max(state.tourSpeed, 5.5),
    });
  },

  clearRoute: () =>
    set({
      targetZoneId: null,
      targetPoiId: null,
      plannedRoute: [],
      routeLabel: null,
      routeGoalNodeId: null,
      gpsArrived: false,
    }),
});
