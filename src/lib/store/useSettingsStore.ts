import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { QualityTier } from './useGardenStore';

export type GameModeRoute = 'explore' | 'run' | 'story' | 'rally';

export interface GameSettingsData {
  // Graphics
  quality: QualityTier;
  resolutionScale: number; // 0.75 | 1 | 1.25
  shadows: boolean;

  // Audio
  muted: boolean;
  masterVolume: number; // 0..1
  ambienceVolume: number; // 0..1
  effectsVolume: number; // 0..1
  engineVolume: number; // 0..1

  // Controls
  lookSensitivity: number; // 0.4..2.0
  invertY: boolean;
  leftHandedTouch: boolean;
  balanceAssist: boolean;

  // Accessibility
  reducedCameraMotion: boolean;
  hudScale: number; // 0.85..1.25
  audioCaptions: boolean;
  highContrastHud: boolean;

  // Session Continue
  lastMode: GameModeRoute | null;
  lastPlayedAt: number | null;
}

export interface SettingsStore extends GameSettingsData {
  setSetting: <K extends keyof GameSettingsData>(key: K, value: GameSettingsData[K]) => void;
  recordLastMode: (mode: GameModeRoute) => void;
  resetDefaults: () => void;
}

export const SETTINGS_STORAGE_KEY = 'entebbe.settings.v1';

export const DEFAULT_SETTINGS: GameSettingsData = {
  quality: 'high',
  resolutionScale: 1,
  shadows: true,

  muted: false,
  masterVolume: 0.85,
  ambienceVolume: 0.8,
  effectsVolume: 0.9,
  engineVolume: 0.85,

  lookSensitivity: 1,
  invertY: false,
  leftHandedTouch: false,
  balanceAssist: false,

  reducedCameraMotion: false,
  hudScale: 1,
  audioCaptions: true,
  highContrastHud: false,

  lastMode: null,
  lastPlayedAt: null,
};

export const MODE_META: Record<
  GameModeRoute,
  { href: string; title: string; subtitle: string; badge: string }
> = {
  explore: {
    href: '/explore',
    title: 'Explore the Gardens',
    subtitle: 'Free-roam 3D walk, live phone GPS, real OpenStreetMap trails & multiplayer.',
    badge: '5 Zones',
  },
  run: {
    href: '/run',
    title: 'Trail Runner',
    subtitle: '3-lane rainforest sprint, vervet monkey chases, botanical seeds & leaderboard.',
    badge: 'Arcade',
  },
  story: {
    href: '/story',
    title: 'The White Flash',
    subtitle: '5-zone story adventure, colobus photography, canopy flight & Skykeeper finale.',
    badge: 'Story',
  },
  rally: {
    href: '/rally',
    title: 'Red Earth Rally',
    subtitle: 'Circuit race & 1.98 km garden time trial with 4 cars including VW Polo 9N3.',
    badge: 'Rally',
  },
};

const safeStorage = createJSONStorage(() => {
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage;
  }
  const mem = new Map<string, string>();
  return {
    getItem: (name: string) => mem.get(name) ?? null,
    setItem: (name: string, value: string) => {
      mem.set(name, value);
    },
    removeItem: (name: string) => {
      mem.delete(name);
    },
  };
});

export const useSettingsStore = create<SettingsStore>()(
  persist(
    (set) => ({
      ...DEFAULT_SETTINGS,
      setSetting: (key, value) => set({ [key]: value } as Partial<SettingsStore>),
      recordLastMode: (mode) => set({ lastMode: mode, lastPlayedAt: Date.now() }),
      resetDefaults: () =>
        set((s) => ({
          ...DEFAULT_SETTINGS,
          lastMode: s.lastMode,
          lastPlayedAt: s.lastPlayedAt,
        })),
    }),
    {
      name: SETTINGS_STORAGE_KEY,
      version: 1,
      storage: safeStorage,
      migrate: (persistedState: unknown) => {
        if (!persistedState || typeof persistedState !== 'object') {
          return DEFAULT_SETTINGS;
        }
        return { ...DEFAULT_SETTINGS, ...(persistedState as Partial<GameSettingsData>) };
      },
    }
  )
);

export function applyDocumentAccessibility(settings: Pick<GameSettingsData, 'hudScale' | 'highContrastHud'>) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.style.setProperty('--hud-scale', String(settings.hudScale));
  root.dataset.highContrast = settings.highContrastHud ? 'true' : 'false';
}
