import { create } from 'zustand';
import type { CustomFieldWaypoint, POICategory, ZoneId } from '../gis/types';
import type { RangerExpression, WardrobePreset } from '../character/rangerExpressions';
import { gardensGIS, gardenZones, poiWorldPositions, trailGraph } from '../gis/data';
import type { DirectedEdgeRef, TurnOption } from '../gis/trailGraph';
import { safeRoamStart } from '../gis/freeRoam';
import { snapWorldToNearestTrail } from '../gis/phoneGps';
import { planGPSRoute } from '../gis/liveNavigation';
import {
  advanceMissions,
  loadMissionProgress,
  saveMissionProgress,
  type FieldMission,
  type MissionMetric,
} from '../runner/missions';
import {
  normalizeRoomCode,
  pruneStalePlayers,
  type ChatFeedItem,
  type PresenceTransport,
  type RemotePlayerState,
  type SharedRaceInvite,
} from '../multiplayer/types';
import type { TimeMode } from '../weather/entebbeSolar';
import {
  evaluateParkHydrology,
  FALLBACK_TELEMETRY,
  type LiveEntebbeTelemetry,
  type ParkHydrologyState,
  type SurfaceType,
  type WeatherScenario,
} from '../weather/hydrology';
import type { WorldInteractable } from '../world/interactables';
import {
  pruneAndMergePins,
  saveCachedCommunityPins,
  type CommunityFieldPin,
} from '../world/communityPins';

export type ExperienceMode = 'tour' | 'runner';
export type TourControlMode = 'auto_trail' | 'free_roam';
export type POVMode = 'third' | 'first' | 'selfie';
export type QualityTier = 'ultra' | 'high' | 'balanced';
export type RunnerState = 'ready' | 'playing' | 'crashed';
export type LaneIndex = -1 | 0 | 1;
export type TimeOfDay = TimeMode;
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

function loadPlayerName(): string {
  if (typeof window === 'undefined') return 'Explorer';
  const saved = window.localStorage.getItem('ebg_player_name');
  if (saved && saved.trim()) return saved.trim().slice(0, 20);
  const tag = Math.floor(100 + Math.random() * 900);
  const generated = `Ranger ${tag}`;
  window.localStorage.setItem('ebg_player_name', generated);
  return generated;
}

const SESSION_PLAYER_ID = `ebg-${Math.random().toString(36).slice(2, 10)}`;
const INITIAL_EDGE = findStartEdge();
const INITIAL_MISSIONS = loadMissionProgress();
const INITIAL_HYDROLOGY = evaluateParkHydrology(FALLBACK_TELEMETRY, 'live');
let calloutSeq = 1;

function hydrologyRoutingOptions(hydrology: ParkHydrologyState) {
  return {
    blockedEdgeIds: new Set(hydrology.closedEdgeIds),
    cautionEdgeIds: new Set(hydrology.cautionEdgeIds),
  };
}

interface GardenStore {
  mode: ExperienceMode;
  pov: POVMode;
  wardrobe: WardrobePreset;
  expression: RangerExpression;
  customGlbUrl: string | null;
  customGlbName: string | null;
  quality: QualityTier;
  timeOfDay: TimeOfDay;
  weather: WeatherMode;
  weatherScenario: WeatherScenario;
  liveTelemetry: LiveEntebbeTelemetry;
  hydrology: ParkHydrologyState;
  isWeatherBriefingOpen: boolean;
  satelliteEnabled: boolean;
  tourControlMode: TourControlMode;
  roamRevision: number;
  isSeated: boolean;
  seatedBenchId: string | null;
  nearbyInteractable: (WorldInteractable & { distance: number }) | null;
  activeInteraction: WorldInteractable | null;
  visitedInteractables: string[];
  currentSurface: SurfaceType;
  waterWarning: string | null;
  communityPins: CommunityFieldPin[];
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

  // Runner Game State, Stunts, Monkey Chasers & Field Missions
  runnerState: RunnerState;
  runnerSpeed: number;
  distanceMeters: number;
  seedsCollected: number;
  comboStreak: number;
  comboMultiplier: number;
  bonusPoints: number;
  wildlifeDodges: number;
  stuntsCount: number;
  specimensCollected: number;
  chaserRemaining: number;
  cameraShake: number;
  calloutFeed: { id: number; text: string; tone: 'gold' | 'emerald' | 'rose' | 'sky' }[];
  rankLevel: number;
  rankTitle: string;
  missions: FieldMission[];
  discoveredSpecimens: string[];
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
  isSocialOpen: boolean;

  // Multiplayer Social Presence & Shared Live Trail Race
  playerId: string;
  playerName: string;
  roomCode: string;
  presenceTransport: PresenceTransport;
  remotePlayers: Record<string, RemotePlayerState>;
  chatMessages: ChatFeedItem[];
  localChatBubble: { text: string; expiresAt: number } | null;
  activeRace: SharedRaceInvite | null;

  // Actions
  setMode: (mode: ExperienceMode) => void;
  togglePOV: () => void;
  toggleSelfieView: () => void;
  setWardrobe: (wardrobe: WardrobePreset) => void;
  setExpression: (expression: RangerExpression) => void;
  setCustomGlb: (url: string | null, name?: string | null) => void;
  setQuality: (q: QualityTier) => void;
  setTimeOfDay: (tod: TimeOfDay) => void;
  toggleWeather: () => void;
  setLiveTelemetry: (telemetry: LiveEntebbeTelemetry) => void;
  setWeatherScenario: (scenario: WeatherScenario) => void;
  setWeatherBriefingOpen: (open: boolean) => void;
  setTourControlMode: (mode: TourControlMode) => void;
  setSeated: (benchId: string | null) => void;
  setNearbyInteractable: (item: (WorldInteractable & { distance: number }) | null) => void;
  setActiveInteraction: (item: WorldInteractable | null) => void;
  triggerNearbyInteraction: () => void;
  setSurfaceTelemetry: (surface: SurfaceType, warning: string | null) => void;
  addCommunityPin: (pin: CommunityFieldPin) => void;
  mergeCommunityPins: (pins: CommunityFieldPin[]) => void;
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
  navigateToWorldPoint: (x: number, z: number, label: string) => void;
  clearRoute: () => void;
  selectPOI: (poiId: string | null) => void;
  setFullMapOpen: (open: boolean) => void;
  setZonePanelOpen: (open: boolean) => void;
  setSocialOpen: (open: boolean) => void;
  setPlayerName: (name: string) => void;
  setRoomCode: (code: string) => void;
  setPresenceTransport: (t: PresenceTransport) => void;
  upsertRemotePlayer: (player: RemotePlayerState) => void;
  removeRemotePlayer: (playerId: string) => void;
  pruneRemotePlayers: () => void;
  appendChatMessage: (msg: ChatFeedItem) => void;
  setLocalChatBubble: (text: string) => void;
  joinSharedRace: (race: SharedRaceInvite) => void;
  clearSharedRace: () => void;
  setPoiCategoryFilter: (filter: 'all' | POICategory) => void;
  setPoiSearchQuery: (query: string) => void;
  addCustomWaypoints: (wps: CustomFieldWaypoint[]) => void;
  clearCustomWaypoints: () => void;
  startRunner: () => void;
  addSeedPickup: () => void;
  addBonus: (points: number, toast: string, isWildlifeDodge?: boolean) => void;
  recordStunt: (points: number, label: string) => void;
  collectRareSpecimen: (specimenId: string, specimenName: string) => void;
  triggerStumble: (warningText: string) => 'stumbled' | 'caught';
  pushCallout: (text: string, tone?: 'gold' | 'emerald' | 'rose' | 'sky') => void;
  reportMissionProgress: (metric: MissionMetric, amount: number, isAbsoluteMax?: boolean) => void;
  activatePowerUp: (kind: PowerUpKind) => void;
  consumeShieldHit: () => void;
  tickPowerUps: (dt: number) => void;
  addRunnerDistance: (meters: number, speed: number) => void;
  crashRunner: (reason: string) => void;
}

function roamJump(s: GardenStore, x: number, z: number) {
  if (s.tourControlMode !== 'free_roam') return {};
  const start = safeRoamStart(x, z, s.hydrology);
  return {
    worldX: start.x, worldZ: start.z, roamRevision: s.roamRevision + 1,
    isSeated: false, seatedBenchId: null, nearbyInteractable: null, activeInteraction: null,
  };
}

function trailOrigin(s: GardenStore) {
  if (s.tourControlMode !== 'free_roam' || s.gpsMode === 'live') return s;
  const snap = snapWorldToNearestTrail(s.worldX, s.worldZ);
  return { ...s, currentEdgeId: snap.edgeId, progress: snap.progress };
}

export const useGardenStore = create<GardenStore>((set, get) => ({
  mode: 'tour',
  pov: 'third',
  wardrobe: 'park_ranger',
  expression: 'curious_smile',
  customGlbUrl: null,
  customGlbName: null,
  quality: 'high',
  timeOfDay: 'live_entebbe',
  weather: INITIAL_HYDROLOGY.isRaining ? 'rain' : 'clear',
  weatherScenario: 'live',
  liveTelemetry: FALLBACK_TELEMETRY,
  hydrology: INITIAL_HYDROLOGY,
  isWeatherBriefingOpen: false,
  satelliteEnabled: true,
  tourControlMode: 'auto_trail',
  roamRevision: 0,
  isSeated: false,
  seatedBenchId: null,
  nearbyInteractable: null,
  activeInteraction: null,
  visitedInteractables: [],
  currentSurface: 'murram',
  waterWarning: null,
  communityPins: [],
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
  runnerSpeed: 14.5,
  distanceMeters: 0,
  seedsCollected: 0,
  comboStreak: 0,
  comboMultiplier: 1,
  bonusPoints: 0,
  wildlifeDodges: 0,
  stuntsCount: 0,
  specimensCollected: 0,
  chaserRemaining: 0,
  cameraShake: 0,
  calloutFeed: [],
  rankLevel: INITIAL_MISSIONS.rankLevel,
  rankTitle: INITIAL_MISSIONS.rankTitle,
  missions: INITIAL_MISSIONS.missions,
  discoveredSpecimens: INITIAL_MISSIONS.discoveredSpecimens,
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
  isSocialOpen: false,

  playerId: SESSION_PLAYER_ID,
  playerName: loadPlayerName(),
  roomCode: 'PUBLIC',
  presenceTransport: 'offline',
  remotePlayers: {},
  chatMessages: [],
  localChatBubble: null,
  activeRace: null,

  setMode: (mode) =>
    set((s) => ({
      mode,
      tourControlMode: mode === 'runner' ? 'auto_trail' : s.tourControlMode,
      isSeated: mode === 'runner' ? false : s.isSeated,
      seatedBenchId: mode === 'runner' ? null : s.seatedBenchId,
      activeInteraction: mode === 'runner' ? null : s.activeInteraction,
      gpsMode: mode === 'runner' ? 'off' : s.gpsMode,
      isPaused: false,
      lane: 0,
      queuedTurn: null,
      runnerState: mode === 'runner' ? 'playing' : s.runnerState,
      runnerSpeed: mode === 'runner' ? 14.5 : s.runnerSpeed,
      distanceMeters: mode === 'runner' ? 0 : s.distanceMeters,
      seedsCollected: mode === 'runner' ? 0 : s.seedsCollected,
      comboStreak: mode === 'runner' ? 0 : s.comboStreak,
      comboMultiplier: mode === 'runner' ? 1 : s.comboMultiplier,
      bonusPoints: mode === 'runner' ? 0 : s.bonusPoints,
      wildlifeDodges: mode === 'runner' ? 0 : s.wildlifeDodges,
      stuntsCount: mode === 'runner' ? 0 : s.stuntsCount,
      specimensCollected: mode === 'runner' ? 0 : s.specimensCollected,
      chaserRemaining: mode === 'runner' ? 4.5 : 0,
      cameraShake: 0,
      calloutFeed: mode === 'runner' ? [{ id: ++calloutSeq, text: '🐒 VERVET TROOP ON YOUR HEELS — SPRINT!', tone: 'gold' }] : [],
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
  setCustomGlb: (url, name = null) =>
    set((s) => {
      if (s.customGlbUrl && s.customGlbUrl.startsWith('blob:') && s.customGlbUrl !== url) {
        URL.revokeObjectURL(s.customGlbUrl);
      }
      return { customGlbUrl: url, customGlbName: name };
    }),
  setQuality: (quality) => set({ quality }),
  setTimeOfDay: (timeOfDay) => set({ timeOfDay }),
  toggleWeather: () =>
    set((s) => {
      const nextScenario: WeatherScenario = s.weather === 'clear' ? 'heavy_rain' : 'clear_dry';
      const hydrology = evaluateParkHydrology(s.liveTelemetry, nextScenario);
      const routingOpts = hydrologyRoutingOptions(hydrology);
      let plannedRoute = s.plannedRoute;
      if (s.routeGoalNodeId) {
        const edge = trailGraph.edgesById.get(s.currentEdgeId);
        const currentNodeId = edge ? (s.forward ? edge.to : edge.from) : gardensGIS.nodes[0].id;
        plannedRoute =
          s.gpsMode === 'live'
            ? (planGPSRoute(s.currentEdgeId, s.progress, s.routeGoalNodeId, trailGraph, routingOpts)?.plannedRoute ?? s.plannedRoute)
            : trailGraph.findShortestPath(currentNodeId, s.routeGoalNodeId, routingOpts);
      }
      return {
        weather: hydrology.isRaining ? 'rain' : 'clear',
        weatherScenario: nextScenario,
        hydrology,
        plannedRoute,
      };
    }),
  setLiveTelemetry: (liveTelemetry) =>
    set((s) => {
      const hydrology = evaluateParkHydrology(liveTelemetry, s.weatherScenario);
      const routingOpts = hydrologyRoutingOptions(hydrology);
      let plannedRoute = s.plannedRoute;
      if (s.routeGoalNodeId) {
        const edge = trailGraph.edgesById.get(s.currentEdgeId);
        const currentNodeId = edge ? (s.forward ? edge.to : edge.from) : gardensGIS.nodes[0].id;
        plannedRoute =
          s.gpsMode === 'live'
            ? (planGPSRoute(s.currentEdgeId, s.progress, s.routeGoalNodeId, trailGraph, routingOpts)?.plannedRoute ?? s.plannedRoute)
            : trailGraph.findShortestPath(currentNodeId, s.routeGoalNodeId, routingOpts);
      }
      return {
        liveTelemetry,
        hydrology,
        weather: hydrology.isRaining ? 'rain' : 'clear',
        plannedRoute,
      };
    }),
  setWeatherScenario: (weatherScenario) =>
    set((s) => {
      const hydrology = evaluateParkHydrology(s.liveTelemetry, weatherScenario);
      const routingOpts = hydrologyRoutingOptions(hydrology);
      let plannedRoute = s.plannedRoute;
      if (s.routeGoalNodeId) {
        const edge = trailGraph.edgesById.get(s.currentEdgeId);
        const currentNodeId = edge ? (s.forward ? edge.to : edge.from) : gardensGIS.nodes[0].id;
        plannedRoute =
          s.gpsMode === 'live'
            ? (planGPSRoute(s.currentEdgeId, s.progress, s.routeGoalNodeId, trailGraph, routingOpts)?.plannedRoute ?? s.plannedRoute)
            : trailGraph.findShortestPath(currentNodeId, s.routeGoalNodeId, routingOpts);
      }
      return {
        weatherScenario,
        hydrology,
        weather: hydrology.isRaining ? 'rain' : 'clear',
        plannedRoute,
      };
    }),
  setWeatherBriefingOpen: (isWeatherBriefingOpen) =>
    set({ isWeatherBriefingOpen, isZonePanelOpen: false, isSocialOpen: false }),
  setTourControlMode: (tourControlMode) =>
    set((s) => {
      if (tourControlMode === 'free_roam') {
        if (s.gpsMode === 'live' || s.mode !== 'tour') return s;
        return {
          tourControlMode, isPaused: false, plannedRoute: [], targetZoneId: null,
          targetPoiId: null, routeLabel: null, routeGoalNodeId: null, queuedTurn: null,
        };
      }
      if (tourControlMode === 'auto_trail' && s.tourControlMode === 'free_roam') {
        const nearest = trailGraph.findNearestNode(s.worldX, s.worldZ);
        const refs = nearest ? trailGraph.adjacency.get(nearest.id) ?? [] : [];
        const dryRef =
          refs.find((r) => !s.hydrology.closedEdgeIds.includes(r.edge.id)) ?? refs[0];
        if (dryRef) {
          return {
            tourControlMode,
            isSeated: false,
            seatedBenchId: null,
            currentEdgeId: dryRef.edge.id,
            forward: dryRef.forward,
            progress: dryRef.forward ? 0.05 : 0.95,
            currentZoneId: dryRef.edge.zone,
            isPaused: false,
          };
        }
      }
      return {
        tourControlMode,
        isSeated: tourControlMode === 'auto_trail' ? false : s.isSeated,
        seatedBenchId: tourControlMode === 'auto_trail' ? null : s.seatedBenchId,
      };
    }),
  setSeated: (benchId) =>
    set((s) => ({
      isSeated: Boolean(benchId),
      seatedBenchId: benchId,
      tourControlMode: benchId ? 'free_roam' : s.tourControlMode,
    })),
  setNearbyInteractable: (nearbyInteractable) =>
    set((s) => {
      if (
        s.nearbyInteractable?.id === nearbyInteractable?.id &&
        Math.round(s.nearbyInteractable?.distance ?? -1) ===
          Math.round(nearbyInteractable?.distance ?? -1)
      ) {
        return s;
      }
      return { nearbyInteractable };
    }),
  setActiveInteraction: (activeInteraction) =>
    set((s) => ({
      activeInteraction,
      visitedInteractables:
        activeInteraction && !s.visitedInteractables.includes(activeInteraction.id)
          ? [...s.visitedInteractables, activeInteraction.id]
          : s.visitedInteractables,
    })),
  triggerNearbyInteraction: () => {
    const s = get();
    if (s.isSeated) {
      set({ isSeated: false, seatedBenchId: null });
      return;
    }
    const item = s.nearbyInteractable;
    if (!item) return;
    if (item.kind === 'bench') {
      set({
        isSeated: true,
        seatedBenchId: item.id,
        tourControlMode: 'free_roam',
        activeInteraction: null,
        visitedInteractables: s.visitedInteractables.includes(item.id)
          ? s.visitedInteractables
          : [...s.visitedInteractables, item.id],
      });
      return;
    }
    set({
      activeInteraction: item,
      visitedInteractables: s.visitedInteractables.includes(item.id)
        ? s.visitedInteractables
        : [...s.visitedInteractables, item.id],
    });
  },
  setSurfaceTelemetry: (currentSurface, waterWarning) =>
    set((s) => {
      if (s.currentSurface === currentSurface && s.waterWarning === waterWarning) return s;
      return { currentSurface, waterWarning };
    }),
  addCommunityPin: (pin) =>
    set((s) => {
      const merged = pruneAndMergePins(s.communityPins, [pin]);
      saveCachedCommunityPins(merged);
      return { communityPins: merged };
    }),
  mergeCommunityPins: (pins) =>
    set((s) => {
      const merged = pruneAndMergePins(s.communityPins, pins);
      saveCachedCommunityPins(merged);
      return { communityPins: merged };
    }),
  toggleSatellite: () => set((s) => ({ satelliteEnabled: !s.satelliteEnabled })),
  setGpsMode: (gpsMode) =>
    set((s) => ({
      gpsMode,
      ...(gpsMode === 'live' ? { tourControlMode: 'auto_trail' as const, isSeated: false, seatedBenchId: null } : {}),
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
    const gpsRoute = (state.gpsMode === 'live' || state.tourControlMode === 'free_roam')
      ? planGPSRoute(state.currentEdgeId, state.progress, goalNode.id, trailGraph, routingOpts) : null;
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
    const gpsRoute = (state.gpsMode === 'live' || state.tourControlMode === 'free_roam')
      ? planGPSRoute(state.currentEdgeId, state.progress, goalNode.id, trailGraph, routingOpts) : null;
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
  setZonePanelOpen: (isZonePanelOpen) => set({ isZonePanelOpen, isSocialOpen: false }),
  setSocialOpen: (isSocialOpen) => set({ isSocialOpen, isZonePanelOpen: false }),

  navigateToWorldPoint: (x, z, label) => {
    const state = trailOrigin(get());
    const goalNode = trailGraph.findNearestNode(x, z);
    if (!goalNode) return;
    const edge = trailGraph.edgesById.get(state.currentEdgeId);
    const currentNodeId = edge ? (state.forward ? edge.to : edge.from) : gardensGIS.nodes[0].id;
    const routingOpts = hydrologyRoutingOptions(state.hydrology);
    const route = trailGraph.findShortestPath(currentNodeId, goalNode.id, routingOpts);
    const gpsRoute =
      (state.gpsMode === 'live' || state.tourControlMode === 'free_roam')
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

  setPlayerName: (rawName) => {
    const clean = rawName.trim().slice(0, 20) || 'Explorer';
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('ebg_player_name', clean);
    }
    set({ playerName: clean });
  },

  setRoomCode: (code) =>
    set({
      roomCode: normalizeRoomCode(code),
      remotePlayers: {},
      chatMessages: [],
      activeRace: null,
    }),

  setPresenceTransport: (presenceTransport) => set({ presenceTransport }),

  upsertRemotePlayer: (player) =>
    set((s) => {
      const prev = s.remotePlayers[player.id];
      const now = Date.now();
      const chatText =
        player.chatText ??
        (prev?.chatExpiresAt && prev.chatExpiresAt > now ? prev.chatText : undefined);
      const chatExpiresAt =
        player.chatExpiresAt ??
        (prev?.chatExpiresAt && prev.chatExpiresAt > now ? prev.chatExpiresAt : undefined);
      return {
        remotePlayers: {
          ...s.remotePlayers,
          [player.id]: { ...player, chatText, chatExpiresAt, lastSeenAt: now },
        },
      };
    }),

  removeRemotePlayer: (playerId) =>
    set((s) => {
      const next = { ...s.remotePlayers };
      delete next[playerId];
      return { remotePlayers: next };
    }),

  pruneRemotePlayers: () =>
    set((s) => ({
      remotePlayers: pruneStalePlayers(s.remotePlayers, Date.now(), 16000),
      localChatBubble:
        s.localChatBubble && s.localChatBubble.expiresAt <= Date.now()
          ? null
          : s.localChatBubble,
    })),

  appendChatMessage: (msg) =>
    set((s) => {
      if (s.chatMessages.some((m) => m.id === msg.id)) return s;
      const nextRemote = { ...s.remotePlayers };
      if (nextRemote[msg.playerId]) {
        nextRemote[msg.playerId] = {
          ...nextRemote[msg.playerId],
          chatText: msg.text,
          chatExpiresAt: Date.now() + 7000,
        };
      }
      return {
        chatMessages: [...s.chatMessages.slice(-17), msg],
        remotePlayers: nextRemote,
      };
    }),

  setLocalChatBubble: (text) =>
    set({ localChatBubble: { text, expiresAt: Date.now() + 7000 } }),

  joinSharedRace: (race) =>
    set({
      activeRace: race,
      mode: 'runner',
      gpsMode: 'off',
      gpsStatus: 'idle',
      currentEdgeId: race.startEdgeId,
      forward: race.startForward,
      progress: race.startForward ? 0.04 : 0.96,
      lane: 0,
      queuedTurn: null,
      runnerState: 'playing',
      runnerSpeed: 14.5,
      distanceMeters: 0,
      seedsCollected: 0,
      comboStreak: 0,
      comboMultiplier: 1,
      bonusPoints: 0,
      wildlifeDodges: 0,
      stuntsCount: 0,
      specimensCollected: 0,
      chaserRemaining: 4.5,
      cameraShake: 0,
      calloutFeed: [{ id: ++calloutSeq, text: '🐒 VERVET TROOP CHASE — GO!', tone: 'gold' }],
      score: 0,
      crashReason: null,
      isPaused: race.startAt > Date.now(),
      isSocialOpen: false,
    }),

  clearSharedRace: () => set({ activeRace: null }),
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
      runnerSpeed: 14.5,
      distanceMeters: 0,
      seedsCollected: 0,
      comboStreak: 0,
      comboMultiplier: 1,
      bonusPoints: 0,
      wildlifeDodges: 0,
      stuntsCount: 0,
      specimensCollected: 0,
      chaserRemaining: 4.5,
      cameraShake: 0,
      calloutFeed: [{ id: ++calloutSeq, text: '🐒 VERVET TROOP CHASE — GO!', tone: 'gold' }],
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

  pushCallout: (text, tone = 'gold') =>
    set((s) => ({
      calloutFeed: [...s.calloutFeed.slice(-3), { id: ++calloutSeq, text, tone }],
    })),

  reportMissionProgress: (metric, amount, isAbsoluteMax = false) =>
    set((s) => {
      const { next, justCompleted, rankedUp } = advanceMissions(
        {
          completedCount: (s.rankLevel - 1) * 3,
          rankLevel: s.rankLevel,
          rankTitle: s.rankTitle,
          missions: s.missions,
          discoveredSpecimens: s.discoveredSpecimens,
        },
        metric,
        amount,
        isAbsoluteMax
      );
      if (justCompleted.length === 0) {
        return { missions: next.missions };
      }
      const rewardSum = justCompleted.reduce((acc, m) => acc + m.rewardPoints, 0);
      const bonusPoints = s.bonusPoints + rewardSum;
      const score = Math.floor(s.distanceMeters) + s.seedsCollected * 25 + bonusPoints;
      const highScore = Math.max(s.highScore, score);
      const label = rankedUp
        ? `🏆 RANK UP: ${next.rankTitle}! +${rewardSum}`
        : `🏆 MISSION COMPLETE! +${rewardSum}`;
      return {
        rankLevel: next.rankLevel,
        rankTitle: next.rankTitle,
        missions: next.missions,
        bonusPoints,
        score,
        highScore,
        bonusToast: label,
        calloutFeed: [...s.calloutFeed.slice(-3), { id: ++calloutSeq, text: label, tone: 'emerald' }],
      };
    }),

  recordStunt: (points, label) => {
    set((s) => {
      const comboStreak = s.comboStreak + 1;
      const comboMultiplier = Math.min(5, 1 + Math.floor(comboStreak / 6));
      const rankBonus = 1 + (s.rankLevel - 1) * 0.15;
      const gained = Math.round(points * comboMultiplier * rankBonus);
      const bonusPoints = s.bonusPoints + gained;
      const stuntsCount = s.stuntsCount + 1;
      const score = Math.floor(s.distanceMeters) + s.seedsCollected * 25 + bonusPoints;
      const highScore = Math.max(s.highScore, score);
      if (typeof window !== 'undefined' && highScore > s.highScore) {
        window.localStorage.setItem('ebg_high_score', String(highScore));
      }
      return {
        comboStreak,
        comboMultiplier,
        bonusPoints,
        stuntsCount,
        score,
        highScore,
        calloutFeed: [
          ...s.calloutFeed.slice(-3),
          { id: ++calloutSeq, text: `${label} +${gained}`, tone: 'sky' },
        ],
      };
    });
    get().reportMissionProgress('stunts', 1);
    get().reportMissionProgress('streak', get().comboMultiplier, true);
  },

  collectRareSpecimen: (specimenId, specimenName) => {
    set((s) => {
      const comboStreak = s.comboStreak + 3;
      const comboMultiplier = Math.min(5, 1 + Math.floor(comboStreak / 6));
      const gained = 200 * comboMultiplier;
      const bonusPoints = s.bonusPoints + gained;
      const specimensCollected = s.specimensCollected + 1;
      const discovered = s.discoveredSpecimens.includes(specimenId)
        ? s.discoveredSpecimens
        : [...s.discoveredSpecimens, specimenId];
      saveMissionProgress({
        completedCount: (s.rankLevel - 1) * 3,
        rankLevel: s.rankLevel,
        rankTitle: s.rankTitle,
        missions: s.missions,
        discoveredSpecimens: discovered,
      });
      const score = Math.floor(s.distanceMeters) + s.seedsCollected * 25 + bonusPoints;
      const highScore = Math.max(s.highScore, score);
      const text = `💎 ${specimenName} +${gained}!`;
      return {
        comboStreak,
        comboMultiplier,
        bonusPoints,
        specimensCollected,
        discoveredSpecimens: discovered,
        score,
        highScore,
        bonusToast: text,
        calloutFeed: [...s.calloutFeed.slice(-3), { id: ++calloutSeq, text, tone: 'emerald' }],
      };
    });
    get().reportMissionProgress('specimens', 1);
    get().reportMissionProgress('streak', get().comboMultiplier, true);
  },

  triggerStumble: (warningText) => {
    const s = get();
    if (s.chaserRemaining > 0.4) {
      get().crashRunner(
        'Stumbled twice while the cheeky Vervet Monkey troop was right on your heels!'
      );
      return 'caught';
    }
    set({
      chaserRemaining: 6.5,
      cameraShake: 0.65,
      comboStreak: 0,
      comboMultiplier: 1,
      bonusToast: warningText,
      calloutFeed: [
        ...s.calloutFeed.slice(-3),
        { id: ++calloutSeq, text: '⚠️ STUMBLED! VERVET TROOP CLOSING IN!', tone: 'rose' },
      ],
    });
    return 'stumbled';
  },

  addSeedPickup: () => {
    set((s) => {
      const seedsCollected = s.seedsCollected + 1;
      const comboStreak = s.comboStreak + 1;
      const comboMultiplier = Math.min(5, 1 + Math.floor(comboStreak / 6));
      const surgeMult = s.surgeRemaining > 0 ? 1.5 : 1;
      const rankMult = 1 + (s.rankLevel - 1) * 0.1;
      const seedValue = Math.round(25 * comboMultiplier * surgeMult * rankMult);
      const extraBonus = seedValue - 25;
      const bonusPoints = s.bonusPoints + extraBonus;
      const score = Math.floor(s.distanceMeters) + seedsCollected * 25 + bonusPoints;
      const highScore = Math.max(s.highScore, score);
      if (typeof window !== 'undefined' && highScore > s.highScore) {
        window.localStorage.setItem('ebg_high_score', String(highScore));
      }
      const isMilestone = comboStreak > 0 && comboStreak % 6 === 0 && comboMultiplier <= 5;
      const milestoneToast = isMilestone ? `${comboMultiplier}x Combo Streak!` : s.bonusToast;
      const nextFeed = isMilestone
        ? [
            ...s.calloutFeed.slice(-3),
            { id: ++calloutSeq, text: `🔥 ${comboMultiplier}x COMBO STREAK!`, tone: 'gold' as const },
          ]
        : s.calloutFeed;
      return {
        seedsCollected,
        comboStreak,
        comboMultiplier,
        bonusPoints,
        score,
        highScore,
        bonusToast: milestoneToast,
        calloutFeed: nextFeed,
      };
    });
    get().reportMissionProgress('seeds', 1);
    get().reportMissionProgress('streak', get().comboMultiplier, true);
  },

  addBonus: (points, toast, isWildlifeDodge = false) =>
    set((s) => {
      const comboStreak = s.comboStreak + 2;
      const comboMultiplier = Math.min(5, 1 + Math.floor(comboStreak / 6));
      const scaledPoints = Math.round(points * comboMultiplier);
      const bonusPoints = s.bonusPoints + scaledPoints;
      const wildlifeDodges = s.wildlifeDodges + (isWildlifeDodge ? 1 : 0);
      const score = Math.floor(s.distanceMeters) + s.seedsCollected * 25 + bonusPoints;
      const highScore = Math.max(s.highScore, score);
      if (typeof window !== 'undefined' && highScore > s.highScore) {
        window.localStorage.setItem('ebg_high_score', String(highScore));
      }
      return {
        comboStreak,
        comboMultiplier,
        bonusPoints,
        wildlifeDodges,
        score,
        highScore,
        bonusToast: comboMultiplier > 1 ? `${toast} (${comboMultiplier}x)` : toast,
      };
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
      comboStreak: 0,
      comboMultiplier: 1,
      bonusToast: 'Canopy Shield Absorbed Impact!',
    }),

  tickPowerUps: (dt) =>
    set((s) => {
      if (
        s.magnetRemaining <= 0 &&
        s.shieldRemaining <= 0 &&
        s.surgeRemaining <= 0 &&
        s.chaserRemaining <= 0 &&
        s.cameraShake <= 0
      ) {
        return s;
      }
      const prevChaser = s.chaserRemaining;
      const nextChaser = Math.max(0, s.chaserRemaining - dt);
      const outran = prevChaser > 0 && nextChaser === 0 && s.distanceMeters > 55;
      return {
        magnetRemaining: Math.max(0, s.magnetRemaining - dt),
        shieldRemaining: Math.max(0, s.shieldRemaining - dt),
        surgeRemaining: Math.max(0, s.surgeRemaining - dt),
        chaserRemaining: nextChaser,
        cameraShake: Math.max(0, s.cameraShake - dt * 1.8),
        ...(outran
          ? {
              bonusPoints: s.bonusPoints + 100,
              score: s.score + 100,
              calloutFeed: [
                ...s.calloutFeed.slice(-3),
                { id: ++calloutSeq, text: '🐒 OUTRAN VERVET TROOP! +100', tone: 'emerald' as const },
              ],
            }
          : {}),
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
        comboStreak: 0,
        comboMultiplier: 1,
        chaserRemaining: 0,
        cameraShake: 0.75,
        magnetRemaining: 0,
        shieldRemaining: 0,
        surgeRemaining: 0,
      };
    }),
}));
