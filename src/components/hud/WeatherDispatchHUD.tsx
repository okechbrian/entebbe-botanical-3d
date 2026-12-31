'use client';

import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Clock,
  CloudRain,
  Droplets,
  MapPin,
  Moon,
  Navigation,
  Plus,
  RefreshCw,
  ShieldAlert,
  Sun,
  Waves,
  X,
} from 'lucide-react';
import { useGardenStore } from '@/lib/store/useGardenStore';
import { enuToLatLon } from '@/lib/gis/projection';
import {
  computeEntebbeAtmosphere,
  getEntebbeClock,
  type EntebbeClock,
} from '@/lib/weather/entebbeSolar';
import {
  fetchLiveEntebbeTelemetry,
  type WeatherScenario,
} from '@/lib/weather/hydrology';
import {
  createCommunityPin,
  formatRelativeAge,
  loadCachedCommunityPins,
  PIN_KIND_META,
  type CommunityFieldPin,
  type CommunityPinKind,
} from '@/lib/world/communityPins';
import { soundscape } from '@/lib/audio/soundscape';

const SCENARIO_OPTIONS: { id: WeatherScenario; label: string; sub: string }[] = [
  { id: 'live', label: 'Live Entebbe', sub: 'Open-Meteo' },
  { id: 'clear_dry', label: 'Dry Sun', sub: 'Firm trails' },
  { id: 'heavy_rain', label: 'Heavy Rain', sub: '+0.56m Lake' },
  { id: 'lake_surge', label: '2020 Surge', sub: '+1.28m Flood' },
];

const PIN_KINDS: CommunityPinKind[] = [
  'wildlife',
  'bird',
  'mud_hazard',
  'flood_alert',
  'shelter',
];

function formatWetnessLabel(rating: string): string {
  switch (rating) {
    case 'waterlogged':
      return 'Waterlogged';
    case 'slippery_clay':
      return 'Slippery Clay';
    case 'damp':
      return 'Damp Earth';
    default:
      return 'Firm & Dry';
  }
}

export function WeatherDispatchHUD() {
  const mode = useGardenStore((s) => s.mode);
  const hydrology = useGardenStore((s) => s.hydrology);
  const weatherScenario = useGardenStore((s) => s.weatherScenario);
  const isWeatherBriefingOpen = useGardenStore((s) => s.isWeatherBriefingOpen);
  const communityPins = useGardenStore((s) => s.communityPins);
  const playerName = useGardenStore((s) => s.playerName);
  const worldX = useGardenStore((s) => s.worldX);
  const worldZ = useGardenStore((s) => s.worldZ);
  const timeOfDay = useGardenStore((s) => s.timeOfDay);

  const setLiveTelemetry = useGardenStore((s) => s.setLiveTelemetry);
  const setWeatherScenario = useGardenStore((s) => s.setWeatherScenario);
  const setWeatherBriefingOpen = useGardenStore((s) => s.setWeatherBriefingOpen);
  const addCommunityPin = useGardenStore((s) => s.addCommunityPin);
  const mergeCommunityPins = useGardenStore((s) => s.mergeCommunityPins);
  const navigateToWorldPoint = useGardenStore((s) => s.navigateToWorldPoint);

  const [eatClock, setEatClock] = useState<EntebbeClock | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [pinKind, setPinKind] = useState<CommunityPinKind>('wildlife');
  const [pinNote, setPinNote] = useState('');
  const [pinDroppedToast, setPinDroppedToast] = useState<string | null>(null);
  const bcRef = useRef<BroadcastChannel | null>(null);

  // 1. Live Entebbe Open-Meteo Telemetry Polling (on mount + every 5 minutes)
  useEffect(() => {
    let active = true;
    const pollWeather = async () => {
      try {
        const telemetry = await fetchLiveEntebbeTelemetry();
        if (!active) return;
        setLiveTelemetry(telemetry);
        const isRain = useGardenStore.getState().hydrology.isRaining;
        soundscape.setWeather(isRain ? 'rain' : 'clear');
      } catch {
        // Resilient fallback telemetry already initialized
      }
    };
    void pollWeather();
    const interval = window.setInterval(pollWeather, 5 * 60_000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [setLiveTelemetry]);

  // 2. Live Entebbe East Africa Time (EAT) Clock Ticker (client-only mount avoids SSR #418 mismatch)
  useEffect(() => {
    setEatClock(getEntebbeClock(new Date()));
    const cached = loadCachedCommunityPins();
    if (cached.length > 0) {
      mergeCommunityPins(cached);
    }
    const id = window.setInterval(() => {
      setEatClock(getEntebbeClock(new Date()));
    }, 15_000);
    return () => window.clearInterval(id);
  }, [mergeCommunityPins]);

  // 3. Live Community Field Pins Sync (/api/pins + BroadcastChannel)
  useEffect(() => {
    let active = true;
    const fetchPins = async () => {
      try {
        const res = await fetch('/api/pins', { cache: 'no-store' });
        if (!res.ok) return;
        const data = (await res.json()) as { pins?: CommunityFieldPin[] };
        if (active && Array.isArray(data.pins)) {
          mergeCommunityPins(data.pins);
        }
      } catch {
        // Local cache remains active offline
      }
    };
    void fetchPins();
    const poll = window.setInterval(fetchPins, 30_000);

    if (typeof BroadcastChannel !== 'undefined') {
      const bc = new BroadcastChannel('ebg_pins_v1');
      bc.onmessage = (ev: MessageEvent<CommunityFieldPin>) => {
        if (ev.data && ev.data.id) {
          addCommunityPin(ev.data);
        }
      };
      bcRef.current = bc;
    }

    return () => {
      active = false;
      window.clearInterval(poll);
      bcRef.current?.close();
      bcRef.current = null;
    };
  }, [addCommunityPin, mergeCommunityPins]);

  const handleManualRefresh = async () => {
    setRefreshing(true);
    try {
      const telemetry = await fetchLiveEntebbeTelemetry();
      setLiveTelemetry(telemetry);
    } finally {
      setRefreshing(false);
    }
  };

  const handleScenarioSelect = (scenario: WeatherScenario) => {
    setWeatherScenario(scenario);
    const isRain = useGardenStore.getState().hydrology.isRaining;
    soundscape.setWeather(isRain ? 'rain' : 'clear');
  };

  const handleDropPin = async (e: React.FormEvent) => {
    e.preventDefault();
    const ll = enuToLatLon(worldX, worldZ);
    const pin = createCommunityPin({
      kind: pinKind,
      note: pinNote.trim() || PIN_KIND_META[pinKind].defaultNote,
      x: worldX,
      z: worldZ,
      lat: ll.lat,
      lon: ll.lon,
      author: playerName,
    });
    addCommunityPin(pin);
    bcRef.current?.postMessage(pin);
    setPinNote('');
    setPinDroppedToast('Sharing pin...');
    try {
      const response = await fetch('/api/pins', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(pin),
      });
      if (!response.ok || (await response.json()).pin?.id !== pin.id) throw new Error();
      setPinDroppedToast('Pinned ' + pin.label);
    } catch {
      setPinDroppedToast('Pin kept locally. Online sharing unconfirmed.');
    } finally {
      window.setTimeout(() => setPinDroppedToast(null), 3500);
    }
  };

  if (mode !== 'tour') return null;

  const solarAtm = eatClock ? computeEntebbeAtmosphere(timeOfDay, new Date()) : null;
  const solarPhaseLabel = solarAtm ? solarAtm.phaseLabel : 'Equatorial Solar Arc';
  const isNightNow = solarAtm?.isNight ?? false;
  const surgeMeters = hydrology.lakeSurgeCm / 100;

  const wetTone =
    hydrology.closedEdgeIds.length > 0 || hydrology.groundWetnessPct >= 75
      ? 'border-rose-400/50 bg-rose-950/90 text-rose-100'
      : hydrology.groundWetnessPct >= 48
        ? 'border-amber-400/45 bg-amber-950/88 text-amber-100'
        : 'border-emerald-400/30 bg-emerald-950/85 text-emerald-100';

  return (
    <div className="pointer-events-none fixed left-2.5 top-[6.8rem] z-20 flex flex-col items-start gap-2 sm:left-4 sm:top-[4.65rem]">
      {/* Compact Live Entebbe Weather, Wetness & EAT Clock Pill */}
      <button
        type="button"
        onClick={() => setWeatherBriefingOpen(!isWeatherBriefingOpen)}
        aria-label="Open Entebbe Live Wetness and Water-Level Briefing"
        className={`pointer-events-auto flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-[11px] font-medium shadow-xl backdrop-blur-md transition hover:brightness-110 ${wetTone}`}
      >
        <span className="flex items-center gap-1 font-mono font-semibold text-amber-200">
          <Clock className="h-3 w-3 shrink-0" />
          {eatClock ? eatClock.formatted : '--:-- EAT'}
        </span>
        <span className="text-white/25">·</span>
        <span className="flex items-center gap-1">
          {hydrology.isRaining ? (
            <CloudRain className="h-3.5 w-3.5 text-sky-300" />
          ) : isNightNow ? (
            <Moon className="h-3.5 w-3.5 text-sky-200" />
          ) : (
            <Sun className="h-3.5 w-3.5 text-amber-300" />
          )}
          <span>{Math.round(hydrology.telemetry.temperatureC)}°C</span>
        </span>
        <span className="text-white/25">·</span>
        <span className="flex items-center gap-1 font-semibold">
          <Droplets className="h-3 w-3 text-sky-300" />
          {hydrology.groundWetnessPct}%
        </span>
        {hydrology.closedEdgeIds.length > 0 && (
          <span className="flex items-center gap-0.5 rounded-full bg-rose-500/35 px-1.5 py-0.5 text-[10px] font-bold text-rose-100">
            <AlertTriangle className="h-2.5 w-2.5" />
            {hydrology.closedEdgeIds.length} closed
          </span>
        )}
      </button>

      {/* Expandable Navigator Wetness, Lake Victoria Water Level & Live Pin Drawer */}
      {isWeatherBriefingOpen && (
        <div className="pointer-events-auto max-h-[68vh] w-[calc(100vw-1.25rem)] max-w-sm overflow-y-auto rounded-2xl border border-emerald-400/30 bg-emerald-950/95 p-3.5 text-xs text-emerald-50 shadow-2xl backdrop-blur-xl">
          <div className="flex items-start justify-between gap-2 border-b border-white/10 pb-2.5">
            <div>
              <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                <Waves className="h-4 w-4 text-sky-300" />
                <span>Entebbe Ground &amp; Lake Briefing</span>
              </div>
              <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-emerald-200/75">
                <span>
                  {hydrology.telemetry.source === 'open_meteo_live'
                    ? 'Live Open-Meteo · 0.063°N, 32.478°E'
                    : 'Entebbe Baseline Model'}
                </span>
                <span>·</span>
                <span className="text-amber-200">{solarPhaseLabel}</span>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => void handleManualRefresh()}
                title="Refresh Live Entebbe Weather"
                className="cursor-pointer rounded-lg bg-white/10 p-1.5 text-emerald-200 hover:bg-white/20"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              </button>
              <button
                type="button"
                onClick={() => setWeatherBriefingOpen(false)}
                aria-label="Close Weather Briefing"
                className="cursor-pointer rounded-lg bg-white/10 p-1.5 text-emerald-200 hover:bg-white/20"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Scenario Switcher (Live vs Dry vs Heavy Rain vs 2020 Lake Surge) */}
          <div className="mt-2.5">
            <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-emerald-300/80">
              Hydrology &amp; Storm Preview
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {SCENARIO_OPTIONS.map((opt) => {
                const active = weatherScenario === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleScenarioSelect(opt.id)}
                    className={`cursor-pointer rounded-xl border px-2.5 py-1.5 text-left transition ${
                      active
                        ? 'border-sky-300 bg-sky-500/25 text-white shadow'
                        : 'border-white/10 bg-white/5 text-emerald-100/85 hover:bg-white/10'
                    }`}
                  >
                    <div className="text-[11px] font-semibold">{opt.label}</div>
                    <div className="text-[10px] text-emerald-200/70">{opt.sub}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Top Metrics: Wetness %, Lake Victoria Level, Rain Outlook */}
          <div className="mt-3 grid grid-cols-3 gap-1.5 rounded-xl bg-black/30 p-2 text-center">
            <div>
              <div className="text-[9px] uppercase text-emerald-300/70">Ground Wetness</div>
              <div className="mt-0.5 font-mono text-sm font-bold text-sky-200">
                {hydrology.groundWetnessPct}%
              </div>
              <div className="text-[9px] text-emerald-200/75">
                {formatWetnessLabel(hydrology.wetnessRating)}
              </div>
            </div>
            <div>
              <div className="text-[9px] uppercase text-emerald-300/70">Lake Victoria</div>
              <div className="mt-0.5 font-mono text-sm font-bold text-amber-200">
                +{surgeMeters.toFixed(2)}m
              </div>
              <div className="text-[9px] text-emerald-200/75">
                {hydrology.lakeLevelASL.toFixed(2)}m ASL
              </div>
            </div>
            <div>
              <div className="text-[9px] uppercase text-emerald-300/70">3h Rain Risk</div>
              <div className="mt-0.5 font-mono text-sm font-bold text-white">
                {hydrology.telemetry.next3hRainProbPct}%
              </div>
              <div className="text-[9px] text-emerald-200/75">
                24h: {hydrology.telemetry.rain24hMm.toFixed(1)}mm
              </div>
            </div>
          </div>

          {/* Footwear & Active High-Ground Detour Advisory */}
          <div className="mt-2.5 rounded-xl border border-white/10 bg-white/5 p-2.5">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-200">
              <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
              <span>Navigator Footwear &amp; Trail Advisory</span>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-emerald-100/90">
              {hydrology.footwearAdvisory}
            </p>
            {(hydrology.closedEdgeIds.length > 0 || hydrology.cautionEdgeIds.length > 0) && (
              <div className="mt-1.5 flex flex-wrap gap-1.5 text-[10px]">
                {hydrology.closedEdgeIds.length > 0 && (
                  <span className="rounded-md bg-rose-500/25 px-2 py-0.5 font-semibold text-rose-200">
                    ⛔ {hydrology.closedEdgeIds.length} flooded trails barricaded (Auto-Detour ON)
                  </span>
                )}
                {hydrology.cautionEdgeIds.length > 0 && (
                  <span className="rounded-md bg-amber-500/25 px-2 py-0.5 font-semibold text-amber-200">
                    ⚠️ {hydrology.cautionEdgeIds.length} slippery mud paths
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Zone-by-Zone Ground Wetness Bars */}
          <div className="mt-3">
            <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-300/80">
              Zone Wetness &amp; Passability
            </div>
            <div className="space-y-1.5">
              {hydrology.zoneWetness.map((zc) => (
                <div key={zc.zoneId} className="rounded-lg bg-black/25 px-2.5 py-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-medium text-white">{zc.label}</span>
                    <span
                      className={`font-mono text-[10px] font-bold ${
                        zc.rating === 'waterlogged'
                          ? 'text-rose-300'
                          : zc.rating === 'slippery_clay'
                            ? 'text-amber-300'
                            : 'text-emerald-300'
                      }`}
                    >
                      {zc.wetnessPct}% · {formatWetnessLabel(zc.rating)}
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className={`h-full rounded-full transition-all ${
                        zc.rating === 'waterlogged'
                          ? 'bg-rose-500'
                          : zc.rating === 'slippery_clay'
                            ? 'bg-amber-400'
                            : 'bg-emerald-400'
                      }`}
                      style={{ width: `${zc.wetnessPct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Waze-Style Live Crowd-Sourced Field Pin Dropper */}
          <div className="mt-3 border-t border-white/10 pt-3">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-amber-300">
                <MapPin className="h-3 w-3" />
                Live Visitor Field Pins ({communityPins.length})
              </span>
              <span className="text-[10px] text-emerald-200/60">3h live decay</span>
            </div>

            <form onSubmit={handleDropPin} className="mt-2 space-y-2">
              <div className="flex flex-wrap gap-1">
                {PIN_KINDS.map((k) => {
                  const meta = PIN_KIND_META[k];
                  return (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setPinKind(k)}
                      className={`cursor-pointer rounded-lg border px-2 py-1 text-[10px] font-semibold transition ${
                        pinKind === k
                          ? 'border-amber-300 bg-amber-400/25 text-amber-100'
                          : 'border-white/10 bg-white/5 text-emerald-100/80 hover:bg-white/10'
                      }`}
                    >
                      {meta.icon} {meta.title.split(' ')[0]}
                    </button>
                  );
                })}
              </div>

              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={pinNote}
                  onChange={(e) => setPinNote(e.target.value)}
                  maxLength={60}
                  placeholder={`Note (${PIN_KIND_META[pinKind].title})...`}
                  className="flex-1 rounded-xl border border-white/15 bg-black/35 px-2.5 py-1.5 text-[11px] text-white placeholder:text-emerald-200/45 focus:border-amber-300 focus:outline-none"
                />
                <button
                  type="submit"
                  className="flex cursor-pointer items-center gap-1 rounded-xl bg-amber-400 px-3 py-1.5 text-[11px] font-bold text-amber-950 shadow hover:bg-amber-300"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Pin
                </button>
              </div>
              {pinDroppedToast && (
                <div className="rounded-lg bg-emerald-500/20 px-2.5 py-1 text-[11px] font-medium text-emerald-200">
                  ✓ {pinDroppedToast}
                </div>
              )}
            </form>

            {communityPins.length > 0 && (
              <div className="mt-2 space-y-1">
                {communityPins.slice(0, 4).map((pin) => {
                  return (
                    <div
                      key={pin.id}
                      className="flex items-center justify-between gap-2 rounded-lg bg-black/25 px-2.5 py-1.5 text-[11px]"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-medium text-white">
                          {pin.label}
                        </div>
                        <div className="truncate text-[10px] text-emerald-200/65">
                          {pin.note} · {pin.author} · {formatRelativeAge(pin.createdAt)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          navigateToWorldPoint(pin.x, pin.z, `Route to ${pin.label}`);
                          setWeatherBriefingOpen(false);
                        }}
                        className="flex shrink-0 cursor-pointer items-center gap-1 rounded-lg bg-sky-500/25 px-2 py-1 text-[10px] font-semibold text-sky-200 hover:bg-sky-500/40"
                      >
                        <Navigation className="h-2.5 w-2.5" />
                        Route
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
