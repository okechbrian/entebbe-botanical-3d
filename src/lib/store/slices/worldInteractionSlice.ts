import type { CustomFieldWaypoint } from '../../gis/types';
import { trailGraph } from '../../gis/data';
import { pruneAndMergePins, saveCachedCommunityPins } from '../../world/communityPins';
import type { GardenSliceCreator, WorldInteractionSlice } from './types';

function loadCustomWaypoints(): CustomFieldWaypoint[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem('ebg_custom_waypoints');
    return raw ? (JSON.parse(raw) as CustomFieldWaypoint[]) : [];
  } catch {
    return [];
  }
}

export const createWorldInteractionSlice: GardenSliceCreator<WorldInteractionSlice> = (
  set,
  get
) => ({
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
  poiCategoryFilter: 'all',
  poiSearchQuery: '',
  customWaypoints: loadCustomWaypoints(),
  selectedPoiId: null,
  isFullMapOpen: false,
  isZonePanelOpen: false,
  isSocialOpen: false,

  setTourControlMode: (tourControlMode) =>
    set((s) => {
      if (tourControlMode === 'free_roam') {
        if (s.gpsMode === 'live' || s.mode !== 'tour') return s;
        return {
          tourControlMode,
          isPaused: false,
          plannedRoute: [],
          targetZoneId: null,
          targetPoiId: null,
          routeLabel: null,
          routeGoalNodeId: null,
          queuedTurn: null,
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

  selectPOI: (selectedPoiId) => set({ selectedPoiId }),
  setFullMapOpen: (isFullMapOpen) => set({ isFullMapOpen }),
  setZonePanelOpen: (isZonePanelOpen) => set({ isZonePanelOpen, isSocialOpen: false }),
  setSocialOpen: (isSocialOpen) => set({ isSocialOpen, isZonePanelOpen: false }),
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
});
