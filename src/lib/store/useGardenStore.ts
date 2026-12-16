import { create } from 'zustand';
import type { ZoneId } from '../gis/types';
import { gardensGIS, gardenZones, poiWorldPositions, trailGraph } from '../gis/data';
import type { DirectedEdgeRef, TurnOption } from '../gis/trailGraph';

export type ExperienceMode = 'tour' | 'runner';
export type POVMode = 'third' | 'first';
export type QualityTier = 'ultra' | 'high' | 'balanced';
export type RunnerState = 'ready' | 'playing' | 'crashed';
export type LaneIndex = -1 | 0 | 1;

// Pick starting edge near the Main Botanical Gate (heritage_gate, west side)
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

interface GardenStore {
  mode: ExperienceMode;
  pov: POVMode;
  quality: QualityTier;
  audioEnabled: boolean;
  isPaused: boolean;
  tourSpeed: number; // meters/sec

  // Traversal & world coordinates
  currentEdgeId: string;
  forward: boolean;
  progress: number;
  lane: LaneIndex;
  worldX: number;
  worldY: number;
  worldZ: number;
  heading: number;
  currentZoneId: ZoneId;

  // Navigation / A* Auto-Routing
  targetZoneId: ZoneId | null;
  targetPoiId: string | null;
  plannedRoute: DirectedEdgeRef[];
  routeLabel: string | null;

  // Runner Game State
  runnerState: RunnerState;
  runnerSpeed: number;
  distanceMeters: number;
  seedsCollected: number;
  score: number;
  highScore: number;
  crashReason: string | null;
  availableTurns: TurnOption[];
  queuedTurn: 'left' | 'straight' | 'right' | null;

  // Input action counters (consumed by 3D character loop)
  jumpNonce: number;
  slideNonce: number;

  // UI Panels
  selectedPoiId: string | null;
  isFullMapOpen: boolean;
  isZonePanelOpen: boolean;

  // Actions
  setMode: (mode: ExperienceMode) => void;
  togglePOV: () => void;
  setQuality: (q: QualityTier) => void;
  toggleAudio: () => void;
  togglePause: () => void;
  setTourSpeed: (speed: number) => void;
  setLane: (lane: LaneIndex) => void;
  shiftLane: (delta: -1 | 1) => void;
  triggerJump: () => void;
  triggerSlide: () => void;
  queueTurn: (dir: 'left' | 'straight' | 'right' | null) => void;
  setTraversalState: (partial: {
    currentEdgeId?: string;
    forward?: boolean;
    progress?: number;
    worldX?: number;
    worldY?: number;
    worldZ?: number;
    heading?: number;
    currentZoneId?: ZoneId;
    availableTurns?: TurnOption[];
  }) => void;
  navigateToZone: (zoneId: ZoneId, label: string, jumpImmediately?: boolean) => void;
  navigateToPOI: (poiId: string, title: string, jumpImmediately?: boolean) => void;
  clearRoute: () => void;
  selectPOI: (poiId: string | null) => void;
  setFullMapOpen: (open: boolean) => void;
  setZonePanelOpen: (open: boolean) => void;
  startRunner: () => void;
  addSeedPickup: () => void;
  addRunnerDistance: (meters: number, speed: number) => void;
  crashRunner: (reason: string) => void;
}

export const useGardenStore = create<GardenStore>((set, get) => ({
  mode: 'tour',
  pov: 'third',
  quality: 'high',
  audioEnabled: true,
  isPaused: false,
  tourSpeed: 4.5,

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

  runnerState: 'ready',
  runnerSpeed: 9.5,
  distanceMeters: 0,
  seedsCollected: 0,
  score: 0,
  highScore:
    typeof window !== 'undefined'
      ? Number(window.localStorage.getItem('ebg_high_score') || '0')
      : 0,
  crashReason: null,
  availableTurns: [],
  queuedTurn: null,

  jumpNonce: 0,
  slideNonce: 0,

  selectedPoiId: null,
  isFullMapOpen: false,
  isZonePanelOpen: false,

  setMode: (mode) =>
    set((s) => ({
      mode,
      isPaused: false,
      lane: 0,
      queuedTurn: null,
      runnerState: mode === 'runner' ? 'playing' : s.runnerState,
      runnerSpeed: mode === 'runner' ? 9.5 : s.runnerSpeed,
      distanceMeters: mode === 'runner' ? 0 : s.distanceMeters,
      seedsCollected: mode === 'runner' ? 0 : s.seedsCollected,
      score: mode === 'runner' ? 0 : s.score,
      crashReason: null,
    })),

  togglePOV: () => set((s) => ({ pov: s.pov === 'third' ? 'first' : 'third' })),
  setQuality: (quality) => set({ quality }),
  toggleAudio: () => set((s) => ({ audioEnabled: !s.audioEnabled })),
  togglePause: () => set((s) => ({ isPaused: !s.isPaused })),
  setTourSpeed: (tourSpeed) => set({ tourSpeed, isPaused: false }),

  setLane: (lane) => set({ lane }),
  shiftLane: (delta) =>
    set((s) => {
      const next = Math.max(-1, Math.min(1, s.lane + delta)) as LaneIndex;
      return { lane: next };
    }),

  triggerJump: () => set((s) => ({ jumpNonce: s.jumpNonce + 1 })),
  triggerSlide: () => set((s) => ({ slideNonce: s.slideNonce + 1 })),
  queueTurn: (queuedTurn) => set({ queuedTurn }),

  setTraversalState: (partial) => set((s) => ({ ...s, ...partial })),

  navigateToZone: (zoneId, label, jumpImmediately = false) => {
    const state = get();
    const edge = trailGraph.edgesById.get(state.currentEdgeId);
    const currentNodeId = edge ? (state.forward ? edge.to : edge.from) : gardensGIS.nodes[0].id;
    const zoneMeta = gardenZones.find((z) => z.id === zoneId);
    const [cx, cz] = zoneMeta ? zoneMeta.center : [0, 0];
    const goalNode = trailGraph.findNearestNode(cx, cz, zoneId);

    if (!goalNode) return;

    if (jumpImmediately) {
      const refs = trailGraph.adjacency.get(goalNode.id) ?? [];
      const out = refs.find((r) => r.edge.zone === zoneId) ?? refs[0];
      if (out) {
        set({
          currentEdgeId: out.edge.id,
          forward: out.forward,
          progress: out.forward ? 0.08 : 0.92,
          currentZoneId: zoneId,
          targetZoneId: null,
          targetPoiId: null,
          plannedRoute: [],
          routeLabel: null,
          isPaused: false,
        });
        return;
      }
    }

    const route = trailGraph.findShortestPath(currentNodeId, goalNode.id);
    set({
      targetZoneId: zoneId,
      targetPoiId: null,
      plannedRoute: route,
      routeLabel: `Route to ${label}`,
      isPaused: false,
      mode: 'tour',
      tourSpeed: Math.max(state.tourSpeed, 5.5),
    });
  },

  navigateToPOI: (poiId, title, jumpImmediately = false) => {
    const pos = poiWorldPositions[poiId];
    if (!pos) return;
    const state = get();
    const goalNode = trailGraph.findNearestNode(pos[0], pos[1]);
    if (!goalNode) return;

    if (jumpImmediately) {
      const refs = trailGraph.adjacency.get(goalNode.id) ?? [];
      const out = refs[0];
      if (out) {
        set({
          currentEdgeId: out.edge.id,
          forward: out.forward,
          progress: 0.05,
          currentZoneId: goalNode.zone,
          selectedPoiId: poiId,
          targetPoiId: null,
          targetZoneId: null,
          plannedRoute: [],
          routeLabel: null,
          isPaused: false,
        });
        return;
      }
    }

    const edge = trailGraph.edgesById.get(state.currentEdgeId);
    const currentNodeId = edge ? (state.forward ? edge.to : edge.from) : gardensGIS.nodes[0].id;
    const route = trailGraph.findShortestPath(currentNodeId, goalNode.id);
    set({
      targetPoiId: poiId,
      targetZoneId: goalNode.zone,
      plannedRoute: route,
      routeLabel: `Route to ${title}`,
      selectedPoiId: poiId,
      isPaused: false,
      mode: 'tour',
      tourSpeed: Math.max(state.tourSpeed, 5.5),
    });
  },

  clearRoute: () =>
    set({
      targetZoneId: null,
      targetPoiId: null,
      plannedRoute: [],
      routeLabel: null,
    }),

  selectPOI: (selectedPoiId) => set({ selectedPoiId }),
  setFullMapOpen: (isFullMapOpen) => set({ isFullMapOpen }),
  setZonePanelOpen: (isZonePanelOpen) => set({ isZonePanelOpen }),

  startRunner: () =>
    set((s) => ({
      mode: 'runner',
      runnerState: 'playing',
      runnerSpeed: 9.5,
      distanceMeters: 0,
      seedsCollected: 0,
      score: 0,
      crashReason: null,
      lane: 0,
      queuedTurn: null,
      isPaused: false,
      // Reset onto the obstacle-free start margin of the current directed edge
      progress: s.forward ? 0.04 : 0.96,
    })),

  addSeedPickup: () =>
    set((s) => {
      const seedsCollected = s.seedsCollected + 1;
      const score = Math.floor(s.distanceMeters) + seedsCollected * 25;
      const highScore = Math.max(s.highScore, score);
      if (typeof window !== 'undefined' && highScore > s.highScore) {
        window.localStorage.setItem('ebg_high_score', String(highScore));
      }
      return { seedsCollected, score, highScore };
    }),

  addRunnerDistance: (meters, speed) =>
    set((s) => {
      const distanceMeters = s.distanceMeters + meters;
      const score = Math.floor(distanceMeters) + s.seedsCollected * 25;
      const highScore = Math.max(s.highScore, score);
      if (typeof window !== 'undefined' && highScore > s.highScore) {
        window.localStorage.setItem('ebg_high_score', String(highScore));
      }
      return { distanceMeters, runnerSpeed: speed, score, highScore };
    }),

  crashRunner: (crashReason) =>
    set((s) => {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('ebg_high_score', String(s.highScore));
      }
      return { runnerState: 'crashed', crashReason };
    }),
}));
