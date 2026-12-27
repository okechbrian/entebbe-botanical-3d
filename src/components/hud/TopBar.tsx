'use client';

import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Clock,
  CloudRain,
  Compass,
  Eye,
  Footprints,
  LocateFixed,
  MapPin,
  RotateCcw,
  Satellite,
  Shirt,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Sunrise,
  Sunset,
  Upload,
  Users,
  Volume2,
  VolumeX,
  Waves,
  Zap,
} from 'lucide-react';
import { getZoneById } from '@/lib/gis/data';
import {
  WARDROBE_PALETTES,
  type WardrobePreset,
} from '@/lib/character/rangerExpressions';
import {
  useGardenStore,
  type QualityTier,
  type TimeOfDay,
} from '@/lib/store/useGardenStore';
import type { WeatherScenario } from '@/lib/weather/hydrology';
import { soundscape } from '@/lib/audio/soundscape';
import { GameDashDrawer } from '@/components/hud/GameDashDrawer';

const TOD_ORDER: TimeOfDay[] = ['live_entebbe', 'morning', 'noon', 'sunset'];
const TOD_LABELS: Record<TimeOfDay, string> = {
  live_entebbe: 'Live Entebbe (EAT)',
  morning: 'Morning Mist',
  noon: 'Equatorial Noon',
  sunset: 'Golden Sunset',
};

const WEATHER_ORDER: WeatherScenario[] = ['live', 'clear_dry', 'heavy_rain', 'lake_surge'];
const WEATHER_LABELS: Record<WeatherScenario, string> = {
  live: 'Live Entebbe',
  clear_dry: 'Dry Sunshine',
  heavy_rain: 'Heavy Rain (+0.56m)',
  lake_surge: 'Lake Surge (+1.28m)',
};

export function TopBar() {
  const mode = useGardenStore((s) => s.mode);
  const pov = useGardenStore((s) => s.pov);
  const wardrobe = useGardenStore((s) => s.wardrobe);
  const customGlbUrl = useGardenStore((s) => s.customGlbUrl);
  const customGlbName = useGardenStore((s) => s.customGlbName);
  const quality = useGardenStore((s) => s.quality);
  const timeOfDay = useGardenStore((s) => s.timeOfDay);
  const weatherScenario = useGardenStore((s) => s.weatherScenario);
  const satelliteEnabled = useGardenStore((s) => s.satelliteEnabled);
  const gpsMode = useGardenStore((s) => s.gpsMode);
  const audioEnabled = useGardenStore((s) => s.audioEnabled);
  const currentZoneId = useGardenStore((s) => s.currentZoneId);
  const isZonePanelOpen = useGardenStore((s) => s.isZonePanelOpen);
  const isSocialOpen = useGardenStore((s) => s.isSocialOpen);
  const remoteCount = useGardenStore((s) => Object.keys(s.remotePlayers).length);

  const setMode = useGardenStore((s) => s.setMode);
  const togglePOV = useGardenStore((s) => s.togglePOV);
  const toggleSelfieView = useGardenStore((s) => s.toggleSelfieView);
  const setWardrobe = useGardenStore((s) => s.setWardrobe);
  const setCustomGlb = useGardenStore((s) => s.setCustomGlb);
  const setQuality = useGardenStore((s) => s.setQuality);
  const setTimeOfDay = useGardenStore((s) => s.setTimeOfDay);
  const setWeatherScenario = useGardenStore((s) => s.setWeatherScenario);
  const toggleSatellite = useGardenStore((s) => s.toggleSatellite);
  const setGpsMode = useGardenStore((s) => s.setGpsMode);
  const toggleAudio = useGardenStore((s) => s.toggleAudio);
  const setZonePanelOpen = useGardenStore((s) => s.setZonePanelOpen);
  const setSocialOpen = useGardenStore((s) => s.setSocialOpen);
  const startRunner = useGardenStore((s) => s.startRunner);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const glbInputRef = useRef<HTMLInputElement>(null);

  // Auto-adapt graphics quality to 'balanced' on narrow touch-first phones for cool 60 FPS walking
  useEffect(() => {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(max-width: 768px) and (pointer: coarse)').matches
    ) {
      setQuality('balanced');
    }
  }, [setQuality]);

  const zone = getZoneById(currentZoneId);

  const handleAudioToggle = () => {
    const next = !audioEnabled;
    toggleAudio();
    soundscape.setEnabled(next);
  };

  const handleWeatherCycle = () => {
    const idx = WEATHER_ORDER.indexOf(weatherScenario);
    const nextScenario = WEATHER_ORDER[(idx + 1) % WEATHER_ORDER.length];
    setWeatherScenario(nextScenario);
    const isRain = useGardenStore.getState().hydrology.isRaining;
    soundscape.setWeather(isRain ? 'rain' : 'clear');
  };

  const cycleTimeOfDay = () => {
    const idx = TOD_ORDER.indexOf(timeOfDay);
    setTimeOfDay(TOD_ORDER[(idx + 1) % TOD_ORDER.length]);
  };

  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-30 flex items-center justify-between gap-2 px-3 py-2.5 sm:px-4">
      {/* Brand & Unified Experience Hub */}
      <div className="pointer-events-auto flex min-w-0 items-center gap-2">
        <GameDashDrawer
          activeExperience={mode === 'runner' ? 'runner' : 'tour'}
          variant="tour"
          zoneName={zone.shortName}
          onSwitchToTour={() => setMode('tour')}
          onSwitchToRunner={() => startRunner()}
        />
        <div className="flex min-w-0 items-center gap-2.5 rounded-2xl border border-emerald-400/20 bg-emerald-950/82 px-3 py-1.5 shadow-xl backdrop-blur-md">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-300">
            <Compass className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-xs font-semibold tracking-tight text-white sm:text-sm">
              Entebbe Botanical Gardens 3D
            </h1>
            <div className="flex items-center gap-1.5 text-[11px] text-emerald-200/80">
              <span
                className="inline-block h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: zone.color }}
              />
              <span className="truncate">{zone.shortName}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Primary Action Strip (Guaranteed Single Row — No Overlapping Wrap) */}
      <div className="pointer-events-auto relative flex shrink-0 items-center gap-1.5">
        <div className="flex rounded-xl border border-white/15 bg-emerald-950/85 p-0.5 shadow-lg backdrop-blur-md">
          <button
            type="button"
            onClick={() => setMode('tour')}
            className={`flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium transition sm:px-2.5 ${
              mode === 'tour'
                ? 'bg-emerald-500 text-emerald-950 shadow'
                : 'text-emerald-100/80 hover:text-white'
            }`}
          >
            <Footprints className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">3D Tour</span>
          </button>
          <button
            type="button"
            onClick={() => startRunner()}
            className={`flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium transition sm:px-2.5 ${
              mode === 'runner'
                ? 'bg-amber-400 text-amber-950 shadow'
                : 'text-emerald-100/80 hover:text-white'
            }`}
          >
            <Zap className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Runner</span>
          </button>
            {mode === 'tour' && (
              <a href="/expedition/3d" className="rounded-lg bg-amber-200 px-2 py-1.5 text-xs font-bold text-emerald-950">
                Story
              </a>
            )}
        </div>

        <button
          type="button"
          onClick={() => setGpsMode(gpsMode === 'off' ? 'live' : 'off')}
          title="Live Phone GPS On-Site Walking Navigator"
          className={`flex cursor-pointer items-center gap-1 rounded-xl border px-2.5 py-2 text-xs font-medium shadow-lg backdrop-blur-md transition ${
            gpsMode !== 'off'
              ? 'border-sky-300 bg-sky-500 font-semibold text-slate-950'
              : 'border-white/15 bg-emerald-950/85 text-emerald-100 hover:border-sky-400/50'
          }`}
        >
          <LocateFixed className="h-3.5 w-3.5" />
          <span className="hidden md:inline">{gpsMode !== 'off' ? 'GPS On' : 'Phone GPS'}</span>
        </button>

        <button
          type="button"
          onClick={() => setSocialOpen(!isSocialOpen)}
          title="Meet Explorers, Chat & Shared Trail Race"
          className={`relative flex cursor-pointer items-center gap-1 rounded-xl border px-2.5 py-2 text-xs font-medium shadow-lg backdrop-blur-md transition ${
            isSocialOpen
              ? 'border-rose-300 bg-rose-500/30 text-white'
              : 'border-white/15 bg-emerald-950/85 text-emerald-100 hover:border-rose-400/50'
          }`}
        >
          <Users className="h-3.5 w-3.5 text-rose-300" />
          <span className="hidden md:inline">Meet</span>
          <span className="rounded-full bg-rose-500/30 px-1.5 text-[10px] font-bold text-rose-100">
            {remoteCount + 1}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setZonePanelOpen(!isZonePanelOpen)}
          title="Open Zones, Entry Gates & GIS Tools"
          className={`flex cursor-pointer items-center gap-1 rounded-xl border px-2.5 py-2 text-xs font-medium shadow-lg backdrop-blur-md transition ${
            isZonePanelOpen
              ? 'border-emerald-300 bg-emerald-500/30 text-white'
              : 'border-white/15 bg-emerald-950/85 text-emerald-100 hover:border-emerald-400/40'
          }`}
        >
          <MapPin className="h-3.5 w-3.5 text-emerald-300" />
          <span className="hidden md:inline">Zones &amp; GIS</span>
        </button>

        <button
          type="button"
          onClick={togglePOV}
          title="Toggle 3rd-Person / 1st-Person POV (V)"
          className="hidden cursor-pointer items-center gap-1 rounded-xl border border-white/15 bg-emerald-950/85 px-2.5 py-2 text-xs font-medium text-emerald-100 shadow-lg backdrop-blur-md transition hover:border-emerald-400/40 lg:flex"
        >
          <Eye className="h-3.5 w-3.5 text-sky-300" />
          <span>{pov === 'third' ? '3rd Person' : '1st Person'}</span>
        </button>

        {/* Collapsible Environment & Display Settings Popover */}
        <button
          type="button"
          onClick={() => setSettingsOpen((v) => !v)}
          title="Display, Satellite, Time of Day & Weather"
          aria-label="Display and Atmosphere Settings"
          className={`flex cursor-pointer items-center gap-1 rounded-xl border px-2.5 py-2 text-xs font-medium shadow-lg backdrop-blur-md transition ${
            settingsOpen
              ? 'border-amber-300 bg-emerald-900/95 text-white'
              : 'border-white/15 bg-emerald-950/85 text-emerald-100 hover:border-emerald-400/40'
          }`}
        >
          <SlidersHorizontal className="h-3.5 w-3.5 text-amber-300" />
          <span className="hidden xl:inline">Scene</span>
        </button>

        {settingsOpen && (
          <div className="absolute right-0 top-12 z-50 w-64 space-y-2.5 rounded-2xl border border-emerald-400/30 bg-emerald-950/96 p-3.5 text-xs shadow-2xl backdrop-blur-xl">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-emerald-300/80">
              Atmosphere &amp; Display
            </div>

            <button
              type="button"
              onClick={toggleSatellite}
              className="flex w-full cursor-pointer items-center justify-between rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-emerald-100 hover:bg-white/10"
            >
              <span className="flex items-center gap-2">
                <Satellite className="h-3.5 w-3.5 text-emerald-300" />
                Satellite Imagery
              </span>
              <span className="font-semibold text-emerald-300">
                {satelliteEnabled ? 'ON' : 'OFF'}
              </span>
            </button>

            <button
              type="button"
              onClick={cycleTimeOfDay}
              className="flex w-full cursor-pointer items-center justify-between rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-emerald-100 hover:bg-white/10"
            >
              <span className="flex items-center gap-2">
                {timeOfDay === 'live_entebbe' ? (
                  <Clock className="h-3.5 w-3.5 text-emerald-300" />
                ) : timeOfDay === 'morning' ? (
                  <Sunrise className="h-3.5 w-3.5 text-amber-200" />
                ) : timeOfDay === 'sunset' ? (
                  <Sunset className="h-3.5 w-3.5 text-orange-400" />
                ) : (
                  <Sun className="h-3.5 w-3.5 text-yellow-300" />
                )}
                Sun &amp; Clock
              </span>
              <span className="font-semibold text-amber-200">{TOD_LABELS[timeOfDay]}</span>
            </button>

            <button
              type="button"
              onClick={handleWeatherCycle}
              className="flex w-full cursor-pointer items-center justify-between rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-emerald-100 hover:bg-white/10"
            >
              <span className="flex items-center gap-2">
                {weatherScenario === 'lake_surge' ? (
                  <Waves className="h-3.5 w-3.5 text-rose-300" />
                ) : (
                  <CloudRain className="h-3.5 w-3.5 text-sky-300" />
                )}
                Water &amp; Rain
              </span>
              <span className="font-semibold text-sky-200">
                {WEATHER_LABELS[weatherScenario]}
              </span>
            </button>

            <button
              type="button"
              onClick={togglePOV}
              className="flex w-full cursor-pointer items-center justify-between rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-emerald-100 hover:bg-white/10"
            >
              <span className="flex items-center gap-2">
                <Eye className="h-3.5 w-3.5 text-sky-300" />
                Camera View (V)
              </span>
              <span className="font-semibold text-white">
                {pov === 'third' ? '3rd Person' : '1st Person'}
              </span>
            </button>

            <button
              type="button"
              onClick={toggleSelfieView}
              className="flex w-full cursor-pointer items-center justify-between rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-emerald-100 hover:bg-white/10"
            >
              <span className="flex items-center gap-2">
                <Camera className="h-3.5 w-3.5 text-amber-300" />
                Selfie Inspect (C)
              </span>
              <span className="font-semibold text-amber-200">
                {pov === 'selfie' ? 'ON' : 'OFF'}
              </span>
            </button>

            <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-emerald-100">
              <span className="flex items-center gap-2">
                <Shirt className="h-3.5 w-3.5 text-emerald-300" />
                Outfit
              </span>
              <select
                aria-label="Explorer Outfit"
                value={wardrobe}
                onChange={(e) => setWardrobe(e.target.value as WardrobePreset)}
                className="cursor-pointer bg-transparent font-semibold text-emerald-200 outline-none"
              >
                {Object.values(WARDROBE_PALETTES).map((p) => (
                  <option key={p.id} value={p.id} className="bg-emerald-950">
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Instant Custom 3D .glb Ranger Model Loader (Tripo3D / Mixamo) */}
            <div className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-emerald-100">
              <button
                type="button"
                onClick={() => glbInputRef.current?.click()}
                className="flex flex-1 cursor-pointer items-center gap-2 text-left hover:text-white"
                title="Preview a Tripo3D or Mixamo rigged .glb character live"
              >
                <Upload className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                <span className="truncate font-medium">
                  {customGlbName ? `3D: ${customGlbName}` : 'Load .glb Ranger'}
                </span>
              </button>
              {customGlbUrl && (
                <button
                  type="button"
                  onClick={() => setCustomGlb(null, null)}
                  title="Reset to Built-In Ranger"
                  className="cursor-pointer rounded p-1 text-rose-300 hover:bg-white/10"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              )}
              <input
                ref={glbInputRef}
                type="file"
                accept=".glb,.gltf"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const blobUrl = URL.createObjectURL(file);
                  setCustomGlb(blobUrl, file.name);
                  e.target.value = '';
                }}
              />
            </div>

            <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-emerald-100">
              <span className="flex items-center gap-2">
                <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                Quality
              </span>
              <select
                aria-label="Graphics Quality"
                value={quality}
                onChange={(e) => setQuality(e.target.value as QualityTier)}
                className="cursor-pointer bg-transparent font-semibold text-amber-200 outline-none"
              >
                <option value="ultra" className="bg-emerald-950">
                  Ultra
                </option>
                <option value="high" className="bg-emerald-950">
                  High
                </option>
                <option value="balanced" className="bg-emerald-950">
                  Turbo (60 FPS)
                </option>
              </select>
            </div>

            <button
              type="button"
              onClick={handleAudioToggle}
              className="flex w-full cursor-pointer items-center justify-between rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-emerald-100 hover:bg-white/10"
            >
              <span className="flex items-center gap-2">
                {audioEnabled ? (
                  <Volume2 className="h-3.5 w-3.5 text-emerald-300" />
                ) : (
                  <VolumeX className="h-3.5 w-3.5 text-rose-300" />
                )}
                Spatial Audio (M)
              </span>
              <span className="font-semibold text-emerald-200">
                {audioEnabled ? 'ON' : 'MUTED'}
              </span>
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
