import { create } from 'zustand';
import type { CustomFieldWaypoint, POICategory, ZoneId } from '../gis/types';
import type { RangerExpression, WardrobePreset } from '../character/rangerExpressions';
import { gardensGIS, gardenZones, poiWorldPositions, trailGraph } from '../gis/data';
import type { DirectedEdgeRef, TurnOption } from '../gis/trailGraph';
import { planGPSRoute } from '../gis/liveNavigation';

export type ExperienceMode = 'tour' | 'runner';
export type POVMode = 'third' | 'first' | 'selfie';
export type QualityTier = 'ultra' | 'high' | 'balanced';
export type RunnerState = 'ready' | 'playing' | 'crashed';
export type LaneIndex = -1 | 0 | 1;
export type TimeOfDay = 'morning' | 'noon' | 'sunset';
export type WeatherMode = 'clear' | 'rain';
export type PowerUpKind = 'magnet' | 'shield' | 'liana_surge';
export type GPSMode = 'off' | 'live' | 'simulated';
export type GPSStatus =
  | 'idle'
  | 'locating'
  | 'on_site'
  | 'off_site'
  | 'off_trail'
  | 'off_route'
  | 'low_accuracy'
  | 'stale'
  | 'denied'
  | 'unsupported';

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

function loadCustomWaypoints(): CustomFieldWaypoint[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem('ebg_custom_waypoints');
    return raw ? (JSON.parse(raw) as CustomFieldWaypoint[]) : [];
  } catch {
    return [];
  }
}

const INITIAL_EDGE = findStartEdge();

interface GardenStore {
  mode: ExperienceMode;
  pov: POVMode;
  wardrobe: WardrobePreset;
  expression: RangerExpression;
  quality: QualityTier;
  timeOfDay: TimeOfDay;
  weather: WeatherMode;
  satelliteEnabled: boolean;
  gpsMode: GPSMode;
  gpsStatus: GPSStatus;
  gpsLat: number | null;
  gpsLon: number | null;
  gpsAccuracy: number | null;
  gpsDistanceToPark: number | null;
  gpsMessage: string | null;
  gpsArrived: boolean;
  audioEnabled: boolean;
  isPaused: boolean;
  tourSpeed: number;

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
  routeGoalNodeId: string | null;

  // GIS Filter & Researcher Field Data
  poiCategoryFilter: 'all' | POICategory;
  poiSearchQuery: string;
  customWaypoints: CustomFieldWaypoint[];

  // Runner Game State & Power-Ups
  runnerState: RunnerState;
  runnerSpeed: number;
  distanceMeters: number;
  seedsCollected: number;
  bonusPoints: number;
  wildlifeDodges: number;
  score: number;
  highScore: number;
  crashReason: string | null;
  availableTurns: TurnOption[];
  queuedTurn: 'left' | 'straight' | 'right' | null;
  magnetRemaining: number;
  shieldRemaining: number;
  surgeRemaining: number;
  bonusToast: string | null;

  // Input action counters
  jumpNonce: number;
  slideNonce: number;

  // UI Panels
  selectedPoiId: string | null;
  isFullMapOpen: boolean;
  isZonePanelOpen: boolean;

  // Actions
  setMode: (mode: ExperienceMode) => void;
  togglePOV: () => void;
  toggleSelfieView: () => void;
  setWardrobe: (wardrobe: WardrobePreset) => void;
  setExpression: (expression: RangerExpression) => void;
  setQuality: (q: QualityTier) => void;
  setTimeOfDay: (tod: TimeOfDay) => void;
  toggleWeather: () => void;
  toggleSatellite: () => void;
  setGpsMode: (mode: GPSMode) => void;
  updateGpsState: (partial: {
    gpsStatus?: GPSStatus;
    gpsLat?: number | null;
    gpsLon?: number | null;
    gpsAccuracy?: number | null;
    gpsDistanceToPark?: number | null;
    gpsMessage?: string | null;
  }) => void;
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
  setPoiCategoryFilter: (filter: 'all' | POICategory) => void;
  setPoiSearchQuery: (query: string) => void;
  addCustomWaypoints: (wps: CustomFieldWaypoint[]) => void;
  clearCustomWaypoints: () => void;
  startRunner: () => void;
  addSeedPickup: () => void;
  addBonus: (points: number, toast: string, isWildlifeDodge?: boolean) => void;
  activatePowerUp: (kind: PowerUpKind) => void;
  consumeShieldHit: () => void;
  tickPowerUps: (dt: number) => void;
  addRunnerDistance: (meters: number, speed: number) => void;
  crashRunner: (reason: string) => void;
}

export const useGardenStore = create<GardenStore>((set, get) => ({
  mode: 'tour',
  pov: 'third',
  wardrobe: 'park_ranger',
  expression: 'curious_smile',
  quality: 'high',
  timeOfDay: 'noon',
  weather: 'clear',
  satelliteEnabled: true,
  gpsMode: 'off',
  gpsStatus: 'idle',
  gpsLat: null,
  gpsLon: null,
  gpsAccuracy: null,
  gpsDistanceToPark: null,
  gpsMessage: null,
  gpsArrived: false,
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
  routeGoalNodeId: null,

  poiCategoryFilter: 'all',
  poiSearchQuery: '',
  customWaypoints: loadCustomWaypoints(),

  runnerState: 'ready',
  runnerSpeed: 9.5,
  distanceMeters: 0,
  seedsCollected: 0,
  bonusPoints: 0,
  wildlifeDodges: 0,
  score: 0,
  highScore:
    typeof window !== 'undefined'
      ? Number(window.localStorage.getItem('ebg_high_score') || '0')
      : 0,
  crashReason: null,
  availableTurns: [],
  queuedTurn: null,
  magnetRemaining: 0,
  shieldRemaining: 0,
  surgeRemaining: 0,
  bonusToast: null,

  jumpNonce: 0,
  slideNonce: 0,

  selectedPoiId: null,
  isFullMapOpen: false,
  isZonePanelOpen: false,

  setMode: (mode) =>
    set((s) => ({
      mode,
      gpsMode: mode === 'runner' ? 'off' : s.gpsMode,
      isPaused: false,
      lane: 0,
      queuedTurn: null,
      runnerState: mode === 'runner' ? 'playing' : s.runnerState,
      runnerSpeed: mode === 'runner' ? 9.5 : s.runnerSpeed,
      distanceMeters: mode === 'runner' ? 0 : s.distanceMeters,
      seedsCollected: mode === 'runner' ? 0 : s.seedsCollected,
      bonusPoints: mode === 'runner' ? 0 : s.bonusPoints,
      wildlifeDodges: mode === 'runner' ? 0 : s.wildlifeDodges,
      score: mode === 'runner' ? 0 : s.score,
      magnetRemaining: 0,
      shieldRemaining: 0,
      surgeRemaining: 0,
      bonusToast: null,
      crashReason: null,
    })),

  togglePOV: () =>
    set((s) => ({ pov: s.pov === 'first' ? 'third' : 'first' })),
  toggleSelfieView: () =>
    set((s) => ({ pov: s.pov === 'selfie' ? 'third' : 'selfie' })),
  setWardrobe: (wardrobe) => set({ wardrobe }),
  setExpression: (expression) => set({ expression }),
  setQuality: (quality) => set({ quality }),
  setTimeOfDay: (timeOfDay) => set({ timeOfDay }),
  toggleWeather: () => set((s) => ({ weather: s.weather === 'clear' ? 'rain' : 'clear' })),
  toggleSatellite: () => set((s) => ({ satelliteEnabled: !s.satelliteEnabled })),
  setGpsMode: (gpsMode) =>
    set((s) => ({
      gpsMode,
      gpsArrived: false,
      mode: gpsMode !== 'off' ? 'tour' : s.mode,
      gpsStatus:
        gpsMode === 'off'
          ? 'idle'
          : gpsMode === 'simulated'
            ? 'on_site'
            : 'locating',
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
  toggleAudio: () => set((s) => ({ audioEnabled: !s.audioEnabled })),
  togglePause: () => set((s) => ({ isPaused: !s.isPaused })),
  setTourSpeed: (tourSpeed) => set({ tourSpeed, isPaused: false }),

  setLane: (lane) => set({ lane }),
  shiftLane: (delta) =>
    set((s) => {
      if (s.mode === 'runner' && s.isPaused) return s;
      const next = Math.max(-1, Math.min(1, s.lane + delta)) as LaneIndex;
      return { lane: next };
    }),

  triggerJump: () => set((s) => s.mode === 'runner' && s.isPaused ? s : ({ jumpNonce: s.jumpNonce + 1 })),
  triggerSlide: () => set((s) => s.mode === 'runner' && s.isPaused ? s : ({ slideNonce: s.slideNonce + 1 })),
  queueTurn: (queuedTurn) => set((s) => s.mode === 'runner' && s.isPaused ? s : ({ queuedTurn })),

  setTraversalState: (partial) => set((s) => ({ ...s, ...partial })),

  navigateToZone: (zoneId, label, jumpImmediately = false) => {
    const state = get();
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

    const route = trailGraph.findShortestPath(currentNodeId, goalNode.id);
    const gpsRoute = state.gpsMode === 'live'
      ? planGPSRoute(state.currentEdgeId, state.progress, goalNode.id) : null;
    set({
      targetZoneId: zoneId,
      targetPoiId: null,
      plannedRoute: gpsRoute?.plannedRoute ?? route,
      forward: gpsRoute?.forward ?? state.forward,
      routeGoalNodeId: goalNode.id,
      gpsArrived: false,
      routeLabel: `Route to ${label}`,
      isPaused: state.gpsMode === 'live',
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

    if (jumpImmediately && state.gpsMode !== 'live') {
      const refs = trailGraph.adjacency.get(goalNode.id) ?? [];
      const out = refs[0];
      if (out) {
        set({
          currentEdgeId: out.edge.id,
          forward: out.forward,
          progress: out.forward ? 0.08 : 0.92,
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
    const route = trailGraph.findShortestPath(currentNodeId, goalNode.id);
    const gpsRoute = state.gpsMode === 'live'
      ? planGPSRoute(state.currentEdgeId, state.progress, goalNode.id) : null;
    set({
      targetPoiId: poiId,
      targetZoneId: goalNode.zone,
      plannedRoute: gpsRoute?.plannedRoute ?? route,
      forward: gpsRoute?.forward ?? state.forward,
      routeGoalNodeId: goalNode.id,
      gpsArrived: false,
      routeLabel: `Route to ${title}`,
      selectedPoiId: poiId,
      isPaused: state.gpsMode === 'live',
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
      routeGoalNodeId: null,
      gpsArrived: false,
    }),

  selectPOI: (selectedPoiId) => set({ selectedPoiId }),
  setFullMapOpen: (isFullMapOpen) => set({ isFullMapOpen }),
  setZonePanelOpen: (isZonePanelOpen) => set({ isZonePanelOpen }),
  setPoiCategoryFilter: (poiCategoryFilter) => set({ poiCategoryFilter }),
  setPoiSearchQuery: (poiSearchQuery) => set({ poiSearchQuery }),

  addCustomWaypoints: (wps) =>
    set((s) => {
      const merged = [...s.customWaypoints, ...wps];
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('ebg_custom_waypoints', JSON.stringify(merged));
      }
      return { customWaypoints: merged };
    }),

  clearCustomWaypoints: () => {
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem('ebg_custom_waypoints');
    }
    set({ customWaypoints: [] });
  },

  startRunner: () =>
    set((s) => ({
      mode: 'runner',
      gpsMode: 'off',
      gpsStatus: 'idle',
      gpsMessage: null,
      gpsArrived: false,
      runnerState: 'playing',
      runnerSpeed: 9.5,
      distanceMeters: 0,
      seedsCollected: 0,
      bonusPoints: 0,
      wildlifeDodges: 0,
      score: 0,
      crashReason: null,
      lane: 0,
      queuedTurn: null,
      magnetRemaining: 0,
      shieldRemaining: 0,
      surgeRemaining: 0,
      bonusToast: null,
      isPaused: false,
      progress: s.forward ? 0.04 : 0.96,
    })),

  addSeedPickup: () =>
    set((s) => {
      const seedsCollected = s.seedsCollected + 1;
      const mult = s.surgeRemaining > 0 ? 1.5 : 1;
      const bonusPoints = s.bonusPoints + (mult > 1 ? 12 : 0);
      const score = Math.floor(s.distanceMeters) + seedsCollected * 25 + bonusPoints;
      const highScore = Math.max(s.highScore, score);
      if (typeof window !== 'undefined' && highScore > s.highScore) {
        window.localStorage.setItem('ebg_high_score', String(highScore));
      }
      return { seedsCollected, bonusPoints, score, highScore };
    }),

  addBonus: (points, toast, isWildlifeDodge = false) =>
    set((s) => {
      const bonusPoints = s.bonusPoints + points;
      const wildlifeDodges = s.wildlifeDodges + (isWildlifeDodge ? 1 : 0);
      const score = Math.floor(s.distanceMeters) + s.seedsCollected * 25 + bonusPoints;
      const highScore = Math.max(s.highScore, score);
      if (typeof window !== 'undefined' && highScore > s.highScore) {
        window.localStorage.setItem('ebg_high_score', String(highScore));
      }
      return { bonusPoints, wildlifeDodges, score, highScore, bonusToast: toast };
    }),

  activatePowerUp: (kind) =>
    set((s) => {
      if (kind === 'magnet') {
        return { magnetRemaining: 8, bonusToast: 'Pollen Magnet Active (8s)!' };
      }
      if (kind === 'shield') {
        return { shieldRemaining: 10, bonusToast: 'Canopy Shield Active (10s)!' };
      }
      return { surgeRemaining: 4.5, bonusToast: 'Tarzan Liana Surge (1.5x Score)!' };
    }),

  consumeShieldHit: () =>
    set({
      shieldRemaining: 0,
      bonusToast: 'Canopy Shield Absorbed Impact!',
    }),

  tickPowerUps: (dt) =>
    set((s) => {
      if (s.magnetRemaining <= 0 && s.shieldRemaining <= 0 && s.surgeRemaining <= 0) {
        return s;
      }
      return {
        magnetRemaining: Math.max(0, s.magnetRemaining - dt),
        shieldRemaining: Math.max(0, s.shieldRemaining - dt),
        surgeRemaining: Math.max(0, s.surgeRemaining - dt),
      };
    }),

  addRunnerDistance: (meters, speed) =>
    set((s) => {
      const distanceMeters = s.distanceMeters + meters;
      const score = Math.floor(distanceMeters) + s.seedsCollected * 25 + s.bonusPoints;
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
      return {
        runnerState: 'crashed',
        crashReason,
        magnetRemaining: 0,
        shieldRemaining: 0,
        surgeRemaining: 0,
      };
    }),
}));
