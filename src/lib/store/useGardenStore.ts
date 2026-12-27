import { create } from 'zustand';
import { createMultiplayerSlice } from './slices/multiplayerSlice';
import { createNavigationAndGpsSlice } from './slices/navigationAndGpsSlice';
import { createRunnerSlice } from './slices/runnerSlice';
import { createSceneAndWeatherSlice } from './slices/sceneAndWeatherSlice';
import { createWorldInteractionSlice } from './slices/worldInteractionSlice';
import type { GardenStore } from './slices/types';

export type {
  ExperienceMode,
  GPSMode,
  GPSStatus,
  GardenStore,
  LaneIndex,
  POVMode,
  PowerUpKind,
  QualityTier,
  RunnerState,
  TimeOfDay,
  TourControlMode,
  WeatherMode,
} from './slices/types';

export const useGardenStore = create<GardenStore>((...a) => ({
  ...createSceneAndWeatherSlice(...a),
  ...createWorldInteractionSlice(...a),
  ...createNavigationAndGpsSlice(...a),
  ...createMultiplayerSlice(...a),
  ...createRunnerSlice(...a),
}));
