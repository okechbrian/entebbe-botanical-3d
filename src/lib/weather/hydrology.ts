import { gardensGIS } from '../gis/data';
import { sampleElevation } from '../gis/projection';
import type { ZoneId } from '../gis/types';

export type WeatherScenario = 'live' | 'clear_dry' | 'heavy_rain' | 'lake_surge';

export type WetnessRating = 'firm_dry' | 'damp' | 'slippery_clay' | 'waterlogged';

export type TrailConditionStatus = 'firm' | 'damp' | 'slippery_caution' | 'unnavigable';

export type StormAlertLevel = 'clear' | 'advisory' | 'warning' | 'lockdown';

export type SurfaceType = 'murram' | 'grass' | 'mud' | 'shallow_water' | 'deep_water';

export interface LiveEntebbeTelemetry {
  source: 'open_meteo_live' | 'offline_fallback';
  fetchedAt: string;
  temperatureC: number;
  humidityPct: number;
  windKmh: number;
  currentRainMmHr: number;
  rain24hMm: number;
  topsoilMoistureM3: number; // volumetric m³/m³ (typical Entebbe range 0.16 dry -> 0.48 saturated)
  next3hRainProbPct: number;
  weatherCode: number;
  weatherSummary: string;
}

export interface ZoneWetnessReport {
  zoneId: ZoneId;
  label: string;
  wetnessPct: number;
  rating: WetnessRating;
  note: string;
}

export interface ParkHydrologyState {
  scenario: WeatherScenario;
  telemetry: LiveEntebbeTelemetry;
  isRaining: boolean;
  groundWetnessPct: number; // 0..100
  wetnessRating: WetnessRating;
  footwearAdvisory: string;
  lakeLevelASL: number; // meters above sea level (1134.15 baseline -> 1135.40 surge)
  lakeSurgeCm: number; // +cm above seasonal baseline
  waterLevelY: number; // 3D world water plane elevation in meters (0.02 dry -> 1.32 surge)
  alertLevel: StormAlertLevel;
  advisoryHeadline: string;
  advisoryDetail: string;
  nextRainSummary: string;
  edgeStatus: Record<string, TrailConditionStatus>;
  closedEdgeIds: string[];
  cautionEdgeIds: string[];
  zoneWetness: ZoneWetnessReport[];
}

export const FALLBACK_TELEMETRY: LiveEntebbeTelemetry = {
  source: 'offline_fallback',
  fetchedAt: new Date(0).toISOString(),
  temperatureC: 25.4,
  humidityPct: 68,
  windKmh: 9.2,
  currentRainMmHr: 0,
  rain24hMm: 2.4,
  topsoilMoistureM3: 0.27,
  next3hRainProbPct: 20,
  weatherCode: 2,
  weatherSummary: 'Partly Cloudy · Lake Breeze',
};

function describeWmoCode(code: number, rainMmHr: number): string {
  if (code >= 95) return 'Lake Victoria Thunderstorm';
  if (code >= 80 || rainMmHr >= 4) return 'Heavy Equatorial Rain';
  if (code >= 61 || rainMmHr >= 0.8) return 'Tropical Rain Shower';
  if (code >= 51 || rainMmHr > 0.05) return 'Light Equatorial Drizzle';
  if (code >= 45) return 'Morning Lakeshore Mist';
  if (code >= 2) return 'Partly Cloudy · Equatorial Breeze';
  return 'Clear Equatorial Sky';
}

const OPEN_METEO_ENTEBBE_URL =
  'https://api.open-meteo.com/v1/forecast?latitude=0.0631&longitude=32.4777&current=temperature_2m,relative_humidity_2m,precipitation,rain,weather_code,wind_speed_10m&hourly=precipitation,precipitation_probability,soil_moisture_0_to_1cm,soil_moisture_1_to_3cm&past_days=1&forecast_days=1&timezone=Africa%2FKampala';

/**
 * Fetch real-time Entebbe Botanical Gardens meteorology & topsoil volumetric moisture from Open-Meteo (zero API key).
 */
export async function fetchLiveEntebbeTelemetry(
  signal?: AbortSignal
): Promise<LiveEntebbeTelemetry> {
  try {
    const res = await fetch(OPEN_METEO_ENTEBBE_URL, { signal, cache: 'no-store' });
    if (!res.ok) throw new Error(`Open-Meteo HTTP ${res.status}`);
    const data = await res.json();
    const cur = data?.current ?? {};
    const hourly = data?.hourly ?? {};
    const times: string[] = Array.isArray(hourly.time) ? hourly.time : [];
    const precips: number[] = Array.isArray(hourly.precipitation) ? hourly.precipitation : [];
    const probs: number[] = Array.isArray(hourly.precipitation_probability)
      ? hourly.precipitation_probability
      : [];
    const sm0: number[] = Array.isArray(hourly.soil_moisture_0_to_1cm)
      ? hourly.soil_moisture_0_to_1cm
      : [];
    const sm1: number[] = Array.isArray(hourly.soil_moisture_1_to_3cm)
      ? hourly.soil_moisture_1_to_3cm
      : [];

    // Locate current hour index in past_days=1 + forecast_days=1 (48h array, current sits near index 24..39)
    const curTimePrefix = typeof cur.time === 'string' ? cur.time.slice(0, 13) : '';
    let nowIdx = times.findIndex((t) => t.startsWith(curTimePrefix));
    if (nowIdx < 0) nowIdx = Math.max(0, Math.min(times.length - 1, 24));

    let rain24hMm = 0;
    for (let i = Math.max(0, nowIdx - 23); i <= nowIdx; i++) {
      const v = Number(precips[i]);
      if (Number.isFinite(v) && v > 0) rain24hMm += v;
    }

    let next3hProb = 0;
    for (let i = nowIdx + 1; i <= Math.min(probs.length - 1, nowIdx + 3); i++) {
      const p = Number(probs[i]);
      if (Number.isFinite(p)) next3hProb = Math.max(next3hProb, p);
    }

    const m0 = Number(sm0[nowIdx]);
    const m1 = Number(sm1[nowIdx]);
    const topsoilMoistureM3 =
      Number.isFinite(m0) && Number.isFinite(m1)
        ? (m0 + m1) * 0.5
        : Number.isFinite(m0)
          ? m0
          : 0.28;

    const currentRainMmHr = Math.max(
      Number(cur.rain) || 0,
      Number(cur.precipitation) || 0
    );
    const weatherCode = Number(cur.weather_code) || 0;

    return {
      source: 'open_meteo_live',
      fetchedAt: new Date().toISOString(),
      temperatureC: Number((Number(cur.temperature_2m) || 25.5).toFixed(1)),
      humidityPct: Math.round(Number(cur.relative_humidity_2m) || 68),
      windKmh: Number((Number(cur.wind_speed_10m) || 8).toFixed(1)),
      currentRainMmHr: Number(currentRainMmHr.toFixed(2)),
      rain24hMm: Number(rain24hMm.toFixed(1)),
      topsoilMoistureM3: Number(topsoilMoistureM3.toFixed(3)),
      next3hRainProbPct: Math.round(next3hProb),
      weatherCode,
      weatherSummary: describeWmoCode(weatherCode, currentRainMmHr),
    };
  } catch {
    return { ...FALLBACK_TELEMETRY, fetchedAt: new Date().toISOString() };
  }
}

function classifyWetness(pct: number): WetnessRating {
  if (pct >= 78) return 'waterlogged';
  if (pct >= 55) return 'slippery_clay';
  if (pct >= 30) return 'damp';
  return 'firm_dry';
}

// Precompute minimum DEM elevation for every OSM trail edge once for O(1) hydrology evaluation
const edgeMinElevationCache: { id: string; zone: ZoneId; highway: string; minElev: number; avgElev: number }[] =
  gardensGIS.edges.map((e) => {
    let minE = Infinity;
    let sumE = 0;
    for (const pt of e.points) {
      const h = sampleElevation(pt[0], pt[1], gardensGIS.elevationGrid);
      if (h < minE) minE = h;
      sumE += h;
    }
    return {
      id: e.id,
      zone: e.zone,
      highway: e.highway,
      minElev: minE,
      avgElev: sumE / Math.max(1, e.points.length),
    };
  });

/**
 * Evaluate full park ground wetness, Lake Victoria water level, footwear advisories,
 * and per-trail navigability from live Entebbe telemetry or an explicit storm/surge scenario preview.
 */
export function evaluateParkHydrology(
  rawTelemetry: LiveEntebbeTelemetry,
  scenario: WeatherScenario = 'live'
): ParkHydrologyState {
  // Apply manual storm/surge scenario overrides cleanly while preserving live mode accuracy
  let telemetry = rawTelemetry;
  if (scenario === 'clear_dry') {
    telemetry = {
      ...rawTelemetry,
      currentRainMmHr: 0,
      rain24hMm: 0.2,
      topsoilMoistureM3: 0.19,
      next3hRainProbPct: 5,
      windKmh: 6.5,
      weatherCode: 0,
      weatherSummary: 'Dry Season Clear Sky (Preview)',
    };
  } else if (scenario === 'heavy_rain') {
    telemetry = {
      ...rawTelemetry,
      currentRainMmHr: 8.6,
      rain24hMm: 28.5,
      topsoilMoistureM3: 0.43,
      next3hRainProbPct: 90,
      windKmh: 21.0,
      weatherCode: 65,
      weatherSummary: 'Heavy Equatorial Downpour (Preview)',
    };
  } else if (scenario === 'lake_surge') {
    telemetry = {
      ...rawTelemetry,
      currentRainMmHr: 12.4,
      rain24hMm: 62.0,
      topsoilMoistureM3: 0.49,
      next3hRainProbPct: 95,
      windKmh: 28.5,
      weatherCode: 95,
      weatherSummary: '2020-Style Lake Victoria Surge & Storm (Preview)',
    };
  }

  // Ground wetness combines topsoil volumetric moisture (0.14..0.48), 24h rain accumulation, and live rain rate
  const soilNorm = Math.max(0, Math.min(1, (telemetry.topsoilMoistureM3 - 0.14) / 0.34));
  const rain24Norm = Math.max(0, Math.min(1, telemetry.rain24hMm / 35));
  const rainNowNorm = Math.max(0, Math.min(1, telemetry.currentRainMmHr / 8));

  const groundWetnessPct = Math.round(
    Math.max(8, Math.min(100, soilNorm * 58 + rain24Norm * 28 + rainNowNorm * 22))
  );
  const wetnessRating = classifyWetness(groundWetnessPct);
  const isRaining =
    scenario === 'heavy_rain' ||
    scenario === 'lake_surge' ||
    telemetry.currentRainMmHr >= 0.1 ||
    telemetry.weatherCode >= 51;

  // Lake Victoria water level (1,134.15m seasonal norm + catchment runoff + onshore wind wave run-up)
  const baseWaterY = 0.02;
  const surgeMeters =
    scenario === 'lake_surge'
      ? 1.28
      : scenario === 'heavy_rain'
        ? 0.56
        : scenario === 'clear_dry'
          ? 0.0
          : Math.min(
              1.15,
              Math.max(
                0,
                (telemetry.rain24hMm / 48) * 0.65 +
                  Math.max(0, telemetry.topsoilMoistureM3 - 0.34) * 1.4 +
                  Math.max(0, telemetry.windKmh - 14) * 0.012
              )
            );
  const waterLevelY = Number((baseWaterY + surgeMeters).toFixed(2));
  const lakeSurgeCm = Math.round(surgeMeters * 100);
  const lakeLevelASL = Number((1134.15 + surgeMeters).toFixed(2));

  // Classify every real OSM trail edge using its actual DEM elevation, surface, and wetness
  const edgeStatus: Record<string, TrailConditionStatus> = {};
  const closedEdgeIds: string[] = [];
  const cautionEdgeIds: string[] = [];

  for (const e of edgeMinElevationCache) {
    // 1. Physically submerged by rising Lake Victoria water / wave wash
    const submerged = e.minElev < waterLevelY + 0.14 && (e.zone === 'lakeshore' || e.minElev < waterLevelY + 0.06);
    // 2. Steep unpaved laterite stone steps (WAY 368630074) become washed-out runoff channels in heavy rain
    const washedOutSteps = e.highway === 'steps' && groundWetnessPct >= 76;
    // 3. Low rainforest mud hollow impassable in extreme saturation
    const mudLockedLowland =
      e.zone === 'rainforest' && e.minElev < waterLevelY + 0.45 && groundWetnessPct >= 86;

    if (submerged || washedOutSteps || mudLockedLowland) {
      edgeStatus[e.id] = 'unnavigable';
      closedEdgeIds.push(e.id);
    } else if (
      (e.highway === 'steps' && groundWetnessPct >= 52) ||
      (e.zone === 'rainforest' && groundWetnessPct >= 54) ||
      (e.zone === 'lakeshore' && (groundWetnessPct >= 55 || surgeMeters >= 0.32)) ||
      groundWetnessPct >= 70
    ) {
      edgeStatus[e.id] = 'slippery_caution';
      cautionEdgeIds.push(e.id);
    } else if (groundWetnessPct >= 32) {
      edgeStatus[e.id] = 'damp';
    } else {
      edgeStatus[e.id] = 'firm';
    }
  }

  // Per-zone microclimate wetness breakdown for real park visitors
  const zoneOffsets: { id: ZoneId; label: string; delta: number }[] = [
    { id: 'heritage_gate', label: 'Main Gate & Lawns', delta: -10 },
    { id: 'medicinal', label: 'Medicinal Nursery', delta: 2 },
    { id: 'arboretum', label: 'Arboretum & Palms', delta: -4 },
    { id: 'rainforest', label: 'Tarzan Rainforest', delta: 14 },
    { id: 'lakeshore', label: 'Lake Victoria Shore', delta: 12 + Math.round(surgeMeters * 20) },
  ];

  const zoneWetness: ZoneWetnessReport[] = zoneOffsets.map((z) => {
    const pct = Math.max(5, Math.min(100, groundWetnessPct + z.delta));
    const rating = classifyWetness(pct);
    const note =
      rating === 'waterlogged'
        ? z.id === 'lakeshore'
          ? 'Shoreline flooded — high-ground detour active'
          : 'Standing puddles & slick mud — avoid low paths'
        : rating === 'slippery_clay'
          ? 'Slippery red laterite — wear grip footwear'
          : rating === 'damp'
            ? 'Damp canopy earth — comfortable walking'
            : 'Dry & firm footing';
    return { zoneId: z.id, label: z.label, wetnessPct: pct, rating, note };
  });

  const footwearAdvisory =
    closedEdgeIds.length > 0 || wetnessRating === 'waterlogged'
      ? 'Waterproof boots required — flooded shoreline & steep clay steps closed.'
      : wetnessRating === 'slippery_clay'
        ? 'Lugged trail shoes advised — red laterite clay & rainforest paths are slick.'
        : wetnessRating === 'damp'
          ? 'Closed walking shoes recommended — damp grass & dew under rainforest canopy.'
          : 'All footwear fine — trails and lawns are firm and dry.';

  const alertLevel: StormAlertLevel =
    closedEdgeIds.length >= 4 || surgeMeters >= 0.9
      ? 'lockdown'
      : closedEdgeIds.length >= 1 || groundWetnessPct >= 72
        ? 'warning'
        : groundWetnessPct >= 48 || isRaining
          ? 'advisory'
          : 'clear';

  const advisoryHeadline =
    alertLevel === 'lockdown'
      ? `LAKE SURGE LOCKDOWN · ${closedEdgeIds.length} Trails Flooded`
      : alertLevel === 'warning'
        ? `WET GROUND ALERT · ${closedEdgeIds.length} Closed, ${cautionEdgeIds.length} Slippery`
        : alertLevel === 'advisory'
          ? `DAMP / WET TRAILS (${groundWetnessPct}%) · Caution on Clay Steps`
          : `ALL 61 TRAILS OPEN · Ground ${groundWetnessPct}% Dry`;

  const advisoryDetail =
    closedEdgeIds.length > 0
      ? `Lake Victoria at ${lakeLevelASL.toFixed(2)} m ASL (+${lakeSurgeCm} cm). GPS & Tour routes automatically detour onto high-ground Arboretum & Heritage avenues.`
      : `Lake Victoria at ${lakeLevelASL.toFixed(2)} m ASL (${lakeSurgeCm > 5 ? `+${lakeSurgeCm} cm` : 'Normal'}). ${footwearAdvisory}`;

  const nextRainSummary =
    telemetry.currentRainMmHr >= 0.1
      ? `Rain active (${telemetry.currentRainMmHr} mm/hr · ${telemetry.rain24hMm} mm in 24h)`
      : telemetry.next3hRainProbPct >= 45
        ? `${telemetry.next3hRainProbPct}% rain chance in next 3 hrs · ${telemetry.rain24hMm} mm in 24h`
        : `Dry outlook (${telemetry.next3hRainProbPct}% chance next 3h · ${telemetry.rain24hMm} mm in 24h)`;

  return {
    scenario,
    telemetry,
    isRaining,
    groundWetnessPct,
    wetnessRating,
    footwearAdvisory,
    lakeLevelASL,
    lakeSurgeCm,
    waterLevelY,
    alertLevel,
    advisoryHeadline,
    advisoryDetail,
    nextRainSummary,
    edgeStatus,
    closedEdgeIds,
    cautionEdgeIds,
    zoneWetness,
  };
}

/**
 * Determine underfoot surface type at any free-roam world (x, z) coordinate for GTA-style off-trail movement.
 */
export function classifySurfaceAtPoint(
  x: number,
  z: number,
  hydrology: ParkHydrologyState,
  distToTrailMeters = 4
): { surface: SurfaceType; waterDepth: number; speedMultiplier: number; blocked: boolean } {
  const groundY = sampleElevation(x, z, gardensGIS.elevationGrid);
  // Check Lake Victoria shoreline eastern edge (water deepens east of shoreline)
  let bestShoreX = 280;
  let bestDz = Infinity;
  for (const pt of gardensGIS.shoreline) {
    const dz = Math.abs(pt[1] - z);
    if (dz < bestDz) {
      bestDz = dz;
      bestShoreX = pt[0];
    }
  }
  const eastOfShore = x - bestShoreX;
  const effectiveGroundY =
    eastOfShore > -4 ? Math.max(-3.6, groundY - Math.min(4.8, (eastOfShore + 4) * 0.14)) : groundY;
  const waterDepth = Math.max(0, hydrology.waterLevelY - effectiveGroundY);

  if (waterDepth >= 0.48 || eastOfShore > 2.2) {
    return { surface: 'deep_water', waterDepth, speedMultiplier: 0, blocked: true };
  }
  if (waterDepth >= 0.08) {
    return { surface: 'shallow_water', waterDepth, speedMultiplier: 0.56, blocked: false };
  }
  if (hydrology.groundWetnessPct >= 62 && distToTrailMeters < 2.6) {
    return { surface: 'mud', waterDepth: 0, speedMultiplier: 0.82, blocked: false };
  }
  if (distToTrailMeters <= 2.35) {
    return { surface: 'murram', waterDepth: 0, speedMultiplier: 1.0, blocked: false };
  }
  return {
    surface: 'grass',
    waterDepth: 0,
    speedMultiplier: hydrology.groundWetnessPct >= 60 ? 0.84 : 0.94,
    blocked: false,
  };
}
