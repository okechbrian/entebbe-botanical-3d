'use client';

import {
  CloudRain,
  Compass,
  Eye,
  Footprints,
  LocateFixed,
  MapPin,
  Satellite,
  Sparkles,
  Sun,
  Sunrise,
  Sunset,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { getZoneById } from '@/lib/gis/data';
import {
  useGardenStore,
  type QualityTier,
  type TimeOfDay,
} from '@/lib/store/useGardenStore';
import { soundscape } from '@/lib/audio/soundscape';

const TOD_ORDER: TimeOfDay[] = ['morning', 'noon', 'sunset'];
const TOD_LABELS: Record<TimeOfDay, string> = {
  morning: 'Morning Mist',
  noon: 'Equatorial Noon',
  sunset: 'Golden Sunset',
};

export function TopBar() {
  const mode = useGardenStore((s) => s.mode);
  const pov = useGardenStore((s) => s.pov);
  const quality = useGardenStore((s) => s.quality);
  const timeOfDay = useGardenStore((s) => s.timeOfDay);
  const weather = useGardenStore((s) => s.weather);
  const satelliteEnabled = useGardenStore((s) => s.satelliteEnabled);
  const gpsMode = useGardenStore((s) => s.gpsMode);
  const audioEnabled = useGardenStore((s) => s.audioEnabled);
  const currentZoneId = useGardenStore((s) => s.currentZoneId);
  const isZonePanelOpen = useGardenStore((s) => s.isZonePanelOpen);

  const setMode = useGardenStore((s) => s.setMode);
  const togglePOV = useGardenStore((s) => s.togglePOV);
  const setQuality = useGardenStore((s) => s.setQuality);
  const setTimeOfDay = useGardenStore((s) => s.setTimeOfDay);
  const toggleWeather = useGardenStore((s) => s.toggleWeather);
  const toggleSatellite = useGardenStore((s) => s.toggleSatellite);
  const setGpsMode = useGardenStore((s) => s.setGpsMode);
  const toggleAudio = useGardenStore((s) => s.toggleAudio);
  const setZonePanelOpen = useGardenStore((s) => s.setZonePanelOpen);
  const startRunner = useGardenStore((s) => s.startRunner);

  const zone = getZoneById(currentZoneId);

  const handleAudioToggle = () => {
    const next = !audioEnabled;
    toggleAudio();
    soundscape.setEnabled(next);
  };

  const handleWeatherToggle = () => {
    const next = weather === 'clear' ? 'rain' : 'clear';
    toggleWeather();
    soundscape.setWeather(next);
  };

  const cycleTimeOfDay = () => {
    const idx = TOD_ORDER.indexOf(timeOfDay);
    setTimeOfDay(TOD_ORDER[(idx + 1) % TOD_ORDER.length]);
  };

  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-30 flex flex-wrap items-center justify-between gap-2 p-3 sm:p-4">
      {/* Brand & Live GIS Zone */}
      <div className="pointer-events-auto flex items-center gap-3 rounded-2xl border border-emerald-400/20 bg-emerald-950/75 px-3.5 py-2 shadow-xl backdrop-blur-md">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-300">
          <Compass className="h-5 w-5" />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-sm font-semibold tracking-tight text-white sm:text-base">
              Entebbe Botanical Gardens 3D
            </h1>
            <span className="hidden rounded-full border border-emerald-400/30 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-200 xl:inline-block">
              0.063°N · 32.478°E
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-emerald-200/80">
            <span
              className="inline-block h-2 w-2 rounded-full"
              style={{ backgroundColor: zone.color }}
            />
            <span>{zone.name}</span>
          </div>
        </div>
      </div>

      {/* Mode Switcher & Utility Controls */}
      <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 sm:gap-2">
        <div className="flex rounded-xl border border-white/15 bg-emerald-950/80 p-1 shadow-lg backdrop-blur-md">
          <button
            type="button"
            onClick={() => setMode('tour')}
            className={`flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
              mode === 'tour'
                ? 'bg-emerald-500 text-emerald-950 shadow'
                : 'text-emerald-100/80 hover:text-white'
            }`}
          >
            <Footprints className="h-3.5 w-3.5" />
            <span>3D Tour</span>
          </button>
          <button
            type="button"
            onClick={() => startRunner()}
            className={`flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
              mode === 'runner'
                ? 'bg-amber-400 text-amber-950 shadow'
                : 'text-emerald-100/80 hover:text-white'
            }`}
          >
            <Zap className="h-3.5 w-3.5" />
            <span>Trail Runner</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => setGpsMode(gpsMode === 'off' ? 'live' : 'off')}
          title="Live Phone GPS On-Site Walking Navigator"
          className={`flex cursor-pointer items-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-medium shadow-lg backdrop-blur-md transition ${
            gpsMode !== 'off'
              ? 'border-sky-300 bg-sky-500 text-slate-950 font-semibold'
              : 'border-white/15 bg-emerald-950/75 text-emerald-100 hover:border-sky-400/50'
          }`}
        >
          <LocateFixed className="h-3.5 w-3.5" />
          <span>{gpsMode !== 'off' ? 'GPS On' : 'Phone GPS'}</span>
        </button>

        <button
          type="button"
          onClick={toggleSatellite}
          title="Toggle Real Esri Satellite Imagery Overlay"
          className={`flex cursor-pointer items-center gap-1 rounded-xl border px-2.5 py-2 text-xs font-medium shadow-lg backdrop-blur-md transition ${
            satelliteEnabled
              ? 'border-emerald-300 bg-emerald-900/90 text-emerald-100'
              : 'border-white/15 bg-emerald-950/75 text-emerald-100/70 hover:text-white'
          }`}
        >
          <Satellite className="h-3.5 w-3.5 text-emerald-300" />
          <span className="hidden xl:inline">Satellite</span>
        </button>

        <button
          type="button"
          onClick={() => setZonePanelOpen(!isZonePanelOpen)}
          className={`flex cursor-pointer items-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-medium shadow-lg backdrop-blur-md transition ${
            isZonePanelOpen
              ? 'border-emerald-300 bg-emerald-500/25 text-white'
              : 'border-white/15 bg-emerald-950/75 text-emerald-100 hover:border-emerald-400/40'
          }`}
        >
          <MapPin className="h-3.5 w-3.5 text-emerald-300" />
          <span className="hidden sm:inline">Zones & GIS</span>
        </button>

        {/* Time of Day Cycle */}
        <button
          type="button"
          onClick={cycleTimeOfDay}
          title="Switch Time of Day (Morning Mist / Noon / Golden Sunset)"
          className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/15 bg-emerald-950/75 px-2.5 py-2 text-xs font-medium text-emerald-100 shadow-lg backdrop-blur-md transition hover:border-amber-300/40"
        >
          {timeOfDay === 'morning' ? (
            <Sunrise className="h-3.5 w-3.5 text-amber-200" />
          ) : timeOfDay === 'sunset' ? (
            <Sunset className="h-3.5 w-3.5 text-orange-400" />
          ) : (
            <Sun className="h-3.5 w-3.5 text-yellow-300" />
          )}
          <span className="hidden lg:inline">{TOD_LABELS[timeOfDay]}</span>
        </button>

        {/* Tropical Rain Shower Toggle */}
        <button
          type="button"
          onClick={handleWeatherToggle}
          title="Toggle Equatorial Rain Shower"
          className={`flex cursor-pointer items-center gap-1 rounded-xl border px-2.5 py-2 text-xs font-medium shadow-lg backdrop-blur-md transition ${
            weather === 'rain'
              ? 'border-sky-300 bg-sky-500/25 text-sky-100'
              : 'border-white/15 bg-emerald-950/75 text-emerald-100 hover:border-sky-400/40'
          }`}
        >
          <CloudRain className="h-3.5 w-3.5 text-sky-300" />
          <span className="hidden xl:inline">{weather === 'rain' ? 'Rain' : 'Clear'}</span>
        </button>

        <button
          type="button"
          onClick={togglePOV}
          title="Toggle 3rd-Person / 1st-Person POV (V)"
          className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/15 bg-emerald-950/75 px-2.5 py-2 text-xs font-medium text-emerald-100 shadow-lg backdrop-blur-md transition hover:border-emerald-400/40"
        >
          <Eye className="h-3.5 w-3.5 text-sky-300" />
          <span className="hidden md:inline">
            {pov === 'third' ? '3rd Person' : '1st Person'}
          </span>
        </button>

        <div className="hidden items-center gap-1 rounded-xl border border-white/15 bg-emerald-950/75 px-2 py-1.5 text-xs text-emerald-100 shadow-lg backdrop-blur-md lg:flex">
          <Sparkles className="h-3.5 w-3.5 text-amber-300" />
          <select
            aria-label="Graphics Quality"
            value={quality}
            onChange={(e) => setQuality(e.target.value as QualityTier)}
            className="cursor-pointer bg-transparent text-xs font-medium text-emerald-100 outline-none"
          >
            <option value="ultra" className="bg-emerald-950">
              Ultra
            </option>
            <option value="high" className="bg-emerald-950">
              High
            </option>
            <option value="balanced" className="bg-emerald-950">
              Balanced
            </option>
          </select>
        </div>

        <button
          type="button"
          onClick={handleAudioToggle}
          title="Toggle Spatial Audio (M)"
          className="flex cursor-pointer items-center justify-center rounded-xl border border-white/15 bg-emerald-950/75 p-2 text-emerald-100 shadow-lg backdrop-blur-md transition hover:border-emerald-400/40"
        >
          {audioEnabled ? (
            <Volume2 className="h-4 w-4 text-emerald-300" />
          ) : (
            <VolumeX className="h-4 w-4 text-rose-300" />
          )}
        </button>
      </div>
    </header>
  );
}
