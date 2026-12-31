import type { StateCreator } from 'zustand';
import type { CustomFieldWaypoint, POICategory, ZoneId } from '../../gis/types';
import type { RangerExpression, WardrobePreset } from '../../character/rangerExpressions';
import type { DirectedEdgeRef, TurnOption } from '../../gis/trailGraph';
import { safeRoamStart } from '../../gis/freeRoam';
import { snapWorldToNearestTrail } from '../../gis/phoneGps';
import type { FieldMission, MissionMetric } from '../../runner/missions';
import type {
  ChatFeedItem,
  PresenceTransport,
  RemotePlayerState,
  SharedRaceInvite,
} from '../../multiplayer/types';
import type { TimeMode } from '../../weather/entebbeSolar';
import type {
  LiveEntebbeTelemetry,
  ParkHydrologyState,
  SurfaceType,
  WeatherScenario,
} from '../../weather/hydrology';
import type { WorldInteractable } from '../../world/interactables';
import type { CommunityFieldPin } from '../../world/communityPins';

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

let calloutSeq = 1;
export function newCallout() {
  return { id: ++calloutSeq, remaining: 2.5 };
}

export function hydrologyRoutingOptions(hydrology: ParkHydrologyState) {
  return {
    blockedEdgeIds: new Set(hydrology.closedEdgeIds),
    cautionEdgeIds: new Set(hydrology.cautionEdgeIds),
  };
}

export function roamJump(s: GardenStore, x: number, z: number) {
  if (s.tourControlMode !== 'free_roam') return {};
  const start = safeRoamStart(x, z, s.hydrology);
  return {
    worldX: start.x,
    worldZ: start.z,
    roamRevision: s.roamRevision + 1,
    isSeated: false,
    seatedBenchId: null,
    nearbyInteractable: null,
    activeInteraction: null,
  };
}

export function trailOrigin(s: GardenStore) {
  if (s.tourControlMode !== 'free_roam' || s.gpsMode === 'live') return s;
  const snap = snapWorldToNearestTrail(s.worldX, s.worldZ);
  return { ...s, currentEdgeId: snap.edgeId, progress: snap.progress };
}

export interface SceneAndWeatherSlice {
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
  audioEnabled: boolean;
  isPaused: boolean;
  tourSpeed: number;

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
  toggleSatellite: () => void;
  toggleAudio: () => void;
  togglePause: () => void;
  setTourSpeed: (speed: number) => void;
}

export interface WorldInteractionSlice {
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
  poiCategoryFilter: 'all' | POICategory;
  poiSearchQuery: string;
  customWaypoints: CustomFieldWaypoint[];
  selectedPoiId: string | null;
  isFullMapOpen: boolean;
  isZonePanelOpen: boolean;
  isSocialOpen: boolean;

  setTourControlMode: (mode: TourControlMode) => void;
  setSeated: (benchId: string | null) => void;
  setNearbyInteractable: (item: (WorldInteractable & { distance: number }) | null) => void;
  setActiveInteraction: (item: WorldInteractable | null) => void;
  triggerNearbyInteraction: () => void;
  setSurfaceTelemetry: (surface: SurfaceType, warning: string | null) => void;
  addCommunityPin: (pin: CommunityFieldPin) => void;
  mergeCommunityPins: (pins: CommunityFieldPin[]) => void;
  selectPOI: (poiId: string | null) => void;
  setFullMapOpen: (open: boolean) => void;
  setZonePanelOpen: (open: boolean) => void;
  setSocialOpen: (open: boolean) => void;
  setPoiCategoryFilter: (filter: 'all' | POICategory) => void;
  setPoiSearchQuery: (query: string) => void;
  addCustomWaypoints: (wps: CustomFieldWaypoint[]) => void;
  clearCustomWaypoints: () => void;
}

export interface NavigationAndGpsSlice {
  gpsMode: GPSMode;
  gpsStatus: GPSStatus;
  gpsLat: number | null;
  gpsLon: number | null;
  gpsAccuracy: number | null;
  gpsDistanceToPark: number | null;
  gpsMessage: string | null;
  gpsArrived: boolean;

  currentEdgeId: string;
  forward: boolean;
  progress: number;
  lane: LaneIndex;
  worldX: number;
  worldY: number;
  worldZ: number;
  heading: number;
  currentZoneId: ZoneId;

  targetZoneId: ZoneId | null;
  targetPoiId: string | null;
  plannedRoute: DirectedEdgeRef[];
  routeLabel: string | null;
  routeGoalNodeId: string | null;
  availableTurns: TurnOption[];
  queuedTurn: 'left' | 'straight' | 'right' | null;
  jumpNonce: number;
  slideNonce: number;

  setGpsMode: (mode: GPSMode) => void;
  updateGpsState: (partial: {
    gpsStatus?: GPSStatus;
    gpsLat?: number | null;
    gpsLon?: number | null;
    gpsAccuracy?: number | null;
    gpsDistanceToPark?: number | null;
    gpsMessage?: string | null;
  }) => void;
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
}

export interface MultiplayerSlice {
  playerId: string;
  playerName: string;
  roomCode: string;
  presenceTransport: PresenceTransport;
  remotePlayers: Record<string, RemotePlayerState>;
  chatMessages: ChatFeedItem[];
  localChatBubble: { text: string; expiresAt: number } | null;
  activeRace: SharedRaceInvite | null;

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
}

export interface RunnerSlice {
  mode: ExperienceMode;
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
  calloutFeed: { id: number; remaining: number; text: string; tone: 'gold' | 'emerald' | 'rose' | 'sky' }[];
  rankLevel: number;
  rankTitle: string;
  missions: FieldMission[];
  discoveredSpecimens: string[];
  score: number;
  highScore: number;
  crashReason: string | null;
  magnetRemaining: number;
  shieldRemaining: number;
  surgeRemaining: number;
  bonusToast: string | null;

  setMode: (mode: ExperienceMode) => void;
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

export type GardenStore = SceneAndWeatherSlice &
  WorldInteractionSlice &
  NavigationAndGpsSlice &
  MultiplayerSlice &
  RunnerSlice;

export type GardenSliceCreator<T> = StateCreator<GardenStore, [], [], T>;
