'use client';

import { useRef } from 'react';
import {
  Camera,
  Clock,
  CloudRain,
  Eye,
  Footprints,
  LocateFixed,
  MapPin,
  RotateCcw,
  Satellite,
  Shirt,
  Upload,
  Users,
  Waves,
} from 'lucide-react';
import {
  WARDROBE_PALETTES,
  type WardrobePreset,
} from '@/lib/character/rangerExpressions';
import {
  useGardenStore,
  type TimeOfDay,
} from '@/lib/store/useGardenStore';
import type { WeatherScenario } from '@/lib/weather/hydrology';
import { soundscape } from '@/lib/audio/soundscape';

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
  heavy_rain: 'Heavy Rain',
  lake_surge: 'Lake Surge',
};

export function ExplorePauseTools({ onClosePause }: { onClosePause: () => void }) {
  const pov = useGardenStore((s) => s.pov);
  const wardrobe = useGardenStore((s) => s.wardrobe);
  const customGlbUrl = useGardenStore((s) => s.customGlbUrl);
  const customGlbName = useGardenStore((s) => s.customGlbName);
  const timeOfDay = useGardenStore((s) => s.timeOfDay);
  const weatherScenario = useGardenStore((s) => s.weatherScenario);
  const satelliteEnabled = useGardenStore((s) => s.satelliteEnabled);
  const gpsMode = useGardenStore((s) => s.gpsMode);
  const tourControlMode = useGardenStore((s) => s.tourControlMode);
  const remoteCount = useGardenStore((s) => Object.keys(s.remotePlayers).length);

  const togglePOV = useGardenStore((s) => s.togglePOV);
  const toggleSelfieView = useGardenStore((s) => s.toggleSelfieView);
  const setWardrobe = useGardenStore((s) => s.setWardrobe);
  const setCustomGlb = useGardenStore((s) => s.setCustomGlb);
  const setTimeOfDay = useGardenStore((s) => s.setTimeOfDay);
  const setWeatherScenario = useGardenStore((s) => s.setWeatherScenario);
  const toggleSatellite = useGardenStore((s) => s.toggleSatellite);
  const setGpsMode = useGardenStore((s) => s.setGpsMode);
  const setTourControlMode = useGardenStore((s) => s.setTourControlMode);
  const setZonePanelOpen = useGardenStore((s) => s.setZonePanelOpen);
  const setSocialOpen = useGardenStore((s) => s.setSocialOpen);
  const setWeatherBriefingOpen = useGardenStore((s) => s.setWeatherBriefingOpen);

  const glbInputRef = useRef<HTMLInputElement>(null);

  const cycleTime = () => {
    const idx = TOD_ORDER.indexOf(timeOfDay);
    setTimeOfDay(TOD_ORDER[(idx + 1) % TOD_ORDER.length]);
  };

  const cycleWeather = () => {
    const idx = WEATHER_ORDER.indexOf(weatherScenario);
    const next = WEATHER_ORDER[(idx + 1) % WEATHER_ORDER.length];
    setWeatherScenario(next);
    const isRain = useGardenStore.getState().hydrology.isRaining;
    soundscape.setWeather(isRain ? 'rain' : 'clear');
  };

  return (
    <div className="space-y-3 text-xs">
      <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-emerald-300/80">
        Park Tools &amp; Scene
      </div>

      {/* Primary Park Tool Actions */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => {
            setZonePanelOpen(true);
            onClosePause();
          }}
          className="flex cursor-pointer items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-white/5 px-3 py-2.5 font-semibold text-white hover:border-emerald-300/60 hover:bg-white/10"
        >
          <MapPin className="h-4 w-4 text-emerald-300" />
          Zones &amp; GIS
        </button>

        <button
          type="button"
          onClick={() => {
            setGpsMode(gpsMode === 'off' ? 'live' : 'off');
            onClosePause();
          }}
          className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2.5 font-semibold transition ${
            gpsMode !== 'off'
              ? 'border-sky-300 bg-sky-500/20 text-sky-100'
              : 'border-[var(--border-subtle)] bg-white/5 text-white hover:border-sky-300/60 hover:bg-white/10'
          }`}
        >
          <LocateFixed className="h-4 w-4 text-sky-300" />
          {gpsMode !== 'off' ? 'Phone GPS: ON' : 'Phone GPS'}
        </button>

        <button
          type="button"
          onClick={() => {
            setSocialOpen(true);
            onClosePause();
          }}
          className="flex cursor-pointer items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-white/5 px-3 py-2.5 font-semibold text-white hover:border-rose-300/60 hover:bg-white/10"
        >
          <span className="flex items-center gap-2">
            <Users className="h-4 w-4 text-rose-300" />
            Meet
          </span>
          <span className="rounded-full bg-rose-500/30 px-1.5 text-[10px] text-rose-100">
            {remoteCount + 1}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setWeatherBriefingOpen(true);
            onClosePause();
          }}
          className="flex cursor-pointer items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-white/5 px-3 py-2.5 font-semibold text-white hover:border-amber-300/60 hover:bg-white/10"
        >
          <Waves className="h-4 w-4 text-amber-300" />
          Hydrology Brief
        </button>
      </div>

      {/* Environment & Avatar Controls */}
      <div className="space-y-1.5">
        <button
          type="button"
          onClick={() =>
            setTourControlMode(tourControlMode === 'free_roam' ? 'auto_trail' : 'free_roam')
          }
          className="flex w-full cursor-pointer items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-white/[0.03] px-3 py-2 text-emerald-100 hover:bg-white/10"
        >
          <span className="flex items-center gap-2">
            <Footprints className="h-3.5 w-3.5 text-emerald-300" />
            Walk Style
          </span>
          <span className="font-semibold text-[#ffba40]">
            {tourControlMode === 'free_roam' ? 'Free Roam (WASD)' : 'Guided Trails'}
          </span>
        </button>

        <button
          type="button"
          onClick={cycleTime}
          className="flex w-full cursor-pointer items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-white/[0.03] px-3 py-2 text-emerald-100 hover:bg-white/10"
        >
          <span className="flex items-center gap-2">
            <Clock className="h-3.5 w-3.5 text-amber-300" />
            Sun &amp; Clock
          </span>
          <span className="font-semibold text-amber-200">{TOD_LABELS[timeOfDay]}</span>
        </button>

        <button
          type="button"
          onClick={cycleWeather}
          className="flex w-full cursor-pointer items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-white/[0.03] px-3 py-2 text-emerald-100 hover:bg-white/10"
        >
          <span className="flex items-center gap-2">
            <CloudRain className="h-3.5 w-3.5 text-sky-300" />
            Weather &amp; Water
          </span>
          <span className="font-semibold text-sky-200">{WEATHER_LABELS[weatherScenario]}</span>
        </button>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={togglePOV}
            className="flex cursor-pointer items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-white/[0.03] px-3 py-2 text-emerald-100 hover:bg-white/10"
          >
            <span className="flex items-center gap-1.5">
              <Eye className="h-3.5 w-3.5 text-sky-300" />
              POV
            </span>
            <span className="font-semibold text-white">
              {pov === 'first' ? '1st' : '3rd'}
            </span>
          </button>

          <button
            type="button"
            onClick={toggleSelfieView}
            className="flex cursor-pointer items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-white/[0.03] px-3 py-2 text-emerald-100 hover:bg-white/10"
          >
            <span className="flex items-center gap-1.5">
              <Camera className="h-3.5 w-3.5 text-amber-300" />
              Selfie
            </span>
            <span className="font-semibold text-amber-200">{pov === 'selfie' ? 'ON' : 'OFF'}</span>
          </button>
        </div>

        <button
          type="button"
          onClick={toggleSatellite}
          className="flex w-full cursor-pointer items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-white/[0.03] px-3 py-2 text-emerald-100 hover:bg-white/10"
        >
          <span className="flex items-center gap-2">
            <Satellite className="h-3.5 w-3.5 text-emerald-300" />
            Satellite Mosaic
          </span>
          <span className="font-semibold text-emerald-300">{satelliteEnabled ? 'ON' : 'OFF'}</span>
        </button>

        <div className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-white/[0.03] px-3 py-2 text-emerald-100">
          <span className="flex items-center gap-2">
            <Shirt className="h-3.5 w-3.5 text-emerald-300" />
            Ranger Outfit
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

        <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-white/[0.03] px-3 py-2 text-emerald-100">
          <button
            type="button"
            onClick={() => glbInputRef.current?.click()}
            className="flex flex-1 cursor-pointer items-center gap-2 text-left hover:text-white"
          >
            <Upload className="h-3.5 w-3.5 shrink-0 text-amber-300" />
            <span className="truncate font-medium">
              {customGlbName ? `3D: ${customGlbName}` : 'Load Custom .glb Ranger'}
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
      </div>
    </div>
  );
}
