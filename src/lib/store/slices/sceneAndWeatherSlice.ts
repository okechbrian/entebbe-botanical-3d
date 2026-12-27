import { gardensGIS, trailGraph } from '../../gis/data';
import { planGPSRoute } from '../../gis/liveNavigation';
import {
  evaluateParkHydrology,
  FALLBACK_TELEMETRY,
  type WeatherScenario,
} from '../../weather/hydrology';
import {
  hydrologyRoutingOptions,
  type GardenSliceCreator,
  type SceneAndWeatherSlice,
} from './types';

const INITIAL_HYDROLOGY = evaluateParkHydrology(FALLBACK_TELEMETRY, 'live');

export const createSceneAndWeatherSlice: GardenSliceCreator<SceneAndWeatherSlice> = (set) => ({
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
  audioEnabled: true,
  isPaused: false,
  tourSpeed: 4.5,

  togglePOV: () => set((s) => ({ pov: s.pov === 'first' ? 'third' : 'first' })),
  toggleSelfieView: () => set((s) => ({ pov: s.pov === 'selfie' ? 'third' : 'selfie' })),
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
            ? (planGPSRoute(s.currentEdgeId, s.progress, s.routeGoalNodeId, trailGraph, routingOpts)
                ?.plannedRoute ?? s.plannedRoute)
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
            ? (planGPSRoute(s.currentEdgeId, s.progress, s.routeGoalNodeId, trailGraph, routingOpts)
                ?.plannedRoute ?? s.plannedRoute)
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
            ? (planGPSRoute(s.currentEdgeId, s.progress, s.routeGoalNodeId, trailGraph, routingOpts)
                ?.plannedRoute ?? s.plannedRoute)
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
  toggleSatellite: () => set((s) => ({ satelliteEnabled: !s.satelliteEnabled })),
  toggleAudio: () => set((s) => ({ audioEnabled: !s.audioEnabled })),
  togglePause: () => set((s) => ({ isPaused: !s.isPaused })),
  setTourSpeed: (tourSpeed) => set({ tourSpeed, isPaused: false }),
});
