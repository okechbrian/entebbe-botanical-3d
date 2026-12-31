export type TimeMode = 'live_entebbe' | 'morning' | 'noon' | 'sunset';

export interface AtmosphereParams {
  sunPosition: [number, number, number];
  lightPosition: [number, number, number];
  sunColor: string;
  sunIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  fogColor: string;
  fogDensity: number;
  turbidity: number;
  rayleigh: number;
  showFireflies: boolean;
  isNight: boolean;
  phaseLabel: string;
  eatTimeLabel: string;
  solarElevationDeg: number;
}

export interface EntebbeClock {
  hours: number;
  minutes: number;
  decimalHour: number;
  formatted: string;
}

/**
 * Deterministic East Africa Time (Africa/Kampala, UTC+3, no DST) clock helper.
 */
export function getEntebbeClock(date: Date = new Date()): EntebbeClock {
  const eatMs = date.getTime() + 3 * 3600 * 1000;
  const eat = new Date(eatMs);
  const hours = eat.getUTCHours();
  const minutes = eat.getUTCMinutes();
  const seconds = eat.getUTCSeconds();
  const decimalHour = hours + minutes / 60 + seconds / 3600;
  const hh = String(hours).padStart(2, '0');
  const mm = String(minutes).padStart(2, '0');
  return { hours, minutes, decimalHour, formatted: `${hh}:${mm} EAT` };
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * Math.max(0, Math.min(1, t));
}

function lerpHex(hexA: string, hexB: string, t: number): string {
  const clamped = Math.max(0, Math.min(1, t));
  const a = parseInt(hexA.slice(1), 16);
  const b = parseInt(hexB.slice(1), 16);
  const ar = (a >> 16) & 255;
  const ag = (a >> 8) & 255;
  const ab = a & 255;
  const br = (b >> 16) & 255;
  const bg = (b >> 8) & 255;
  const bb = b & 255;
  const r = Math.round(lerp(ar, br, clamped));
  const g = Math.round(lerp(ag, bg, clamped));
  const bl = Math.round(lerp(ab, bb, clamped));
  return `#${((1 << 24) | (r << 16) | (g << 8) | bl).toString(16).slice(1)}`;
}

const PRESET_HOURS: Record<Exclude<TimeMode, 'live_entebbe'>, number> = {
  morning: 7.45, // 07:27 EAT — Golden sunrise mist over Lake Victoria (+X East)
  noon: 12.85, // 12:51 EAT — Equatorial overhead zenith
  sunset: 18.45, // 18:27 EAT — Warm sunset over western Entebbe ridge (-X West)
};

/**
 * Compute real equatorial solar arc & atmosphere for Entebbe Botanical Gardens (0.0631°N, 32.4777°E).
 * Sunrise rises due East over Lake Victoria (+X) around 06:42 EAT, crosses near zenith (~12:52 EAT),
 * and sets due West (-X) around 18:54 EAT. Nighttime maintains luminous moonlit visibility so
 * navigators browsing after dusk can still inspect terrain, landmarks, and flood barriers clearly.
 */
export function computeEntebbeAtmosphere(
  mode: TimeMode,
  date: Date = new Date()
): AtmosphereParams {
  const clock = getEntebbeClock(date);
  const hour = mode === 'live_entebbe' ? clock.decimalHour : PRESET_HOURS[mode];

  // Equatorial sunrise ~6.70h (06:42 EAT), sunset ~18.90h (18:54 EAT) -> 12.2h daylight year-round
  const sunrise = 6.7;
  const sunset = 18.9;
  const dayFraction = (hour - sunrise) / (sunset - sunrise); // 0 at sunrise, 0.5 at solar noon, 1 at sunset
  const isDay = dayFraction >= 0 && dayFraction <= 1;

  // Solar elevation angle in radians (-PI/2 to +PI/2); equatorial noon peaks near ~76°–88°
  const elevRad = isDay
    ? Math.sin(dayFraction * Math.PI) * ((80 * Math.PI) / 180)
    : -Math.sin(Math.min(1, Math.max(0, (hour < sunrise ? sunrise - hour : hour - sunset) / 6)) * Math.PI * 0.5) * 0.65;
  const solarElevationDeg = Number(((elevRad * 180) / Math.PI).toFixed(1));

  // East (+X) in morning -> Overhead at noon -> West (-X) in evening, gentle tropical north-south offset
  const azimuthAngle = dayFraction * Math.PI; // 0 = East (+X), PI/2 = Overhead, PI = West (-X)
  const radius = 310;
  const sunX = isDay ? Math.cos(azimuthAngle) * radius : -180;
  const sunY = isDay ? Math.max(12, Math.sin(elevRad) * radius) : 88; // Moon elevation at night
  const sunZ = isDay ? Math.sin(azimuthAngle) * 75 - 20 : -95;

  const lightScale = 0.72;
  const lightPosition: [number, number, number] = [
    Number((sunX * lightScale).toFixed(1)),
    Number((Math.max(36, sunY * lightScale)).toFixed(1)),
    Number((sunZ * lightScale).toFixed(1)),
  ];

  // Smooth atmosphere interpolation by time of day
  if (!isDay) {
    // Luminous Moonlit Equatorial Night / Twilight (kept navigable with crisp moonlight + golden fireflies)
    const nearDuskOrDawn =
      Math.abs(hour - sunset) < 0.75 || Math.abs(hour - sunrise) < 0.75;
    return {
      sunPosition: [sunX, nearDuskOrDawn ? 8 : -24, sunZ],
      lightPosition: [-125, 115, -65],
      sunColor: nearDuskOrDawn ? '#ffb884' : '#c7dff8',
      sunIntensity: nearDuskOrDawn ? 1.45 : 1.35,
      hemiSky: nearDuskOrDawn ? '#857096' : '#658ec4',
      hemiGround: '#244234',
      hemiIntensity: nearDuskOrDawn ? 0.88 : 0.92,
      fogColor: nearDuskOrDawn ? '#464159' : '#243c52',
      fogDensity: 0.00135,
      turbidity: 8.5,
      rayleigh: 0.45,
      showFireflies: true,
      isNight: true,
      phaseLabel: nearDuskOrDawn ? 'Equatorial Twilight' : 'Moonlit Garden',
      eatTimeLabel: clock.formatted,
      solarElevationDeg,
    };
  }

  // Morning (0..0.28), Midday (0.28..0.72), Golden Sunset (0.72..1.0)
  if (dayFraction < 0.28) {
    const t = dayFraction / 0.28;
    return {
      sunPosition: [Number(sunX.toFixed(1)), Number(sunY.toFixed(1)), Number(sunZ.toFixed(1))],
      lightPosition,
      sunColor: lerpHex('#ffd199', '#fff6e3', t),
      sunIntensity: Number(lerp(1.75, 2.32, t).toFixed(2)),
      hemiSky: lerpHex('#fde2c4', '#d8f3ff', t),
      hemiGround: lerpHex('#244024', '#2d4a26', t),
      hemiIntensity: Number(lerp(0.78, 0.84, t).toFixed(2)),
      fogColor: lerpHex('#cfe5dc', '#c6e2d8', t),
      fogDensity: Number(lerp(0.00245, 0.00155, t).toFixed(5)),
      turbidity: Number(lerp(7.2, 4.0, t).toFixed(2)),
      rayleigh: Number(lerp(1.9, 1.05, t).toFixed(2)),
      showFireflies: false,
      isNight: false,
      phaseLabel: t < 0.45 ? 'Morning Mist' : 'Equatorial Morning',
      eatTimeLabel: clock.formatted,
      solarElevationDeg,
    };
  }

  if (dayFraction <= 0.72) {
    return {
      sunPosition: [Number(sunX.toFixed(1)), Number(sunY.toFixed(1)), Number(sunZ.toFixed(1))],
      lightPosition,
      sunColor: '#fff6e3',
      sunIntensity: 2.38,
      hemiSky: '#d8f3ff',
      hemiGround: '#2d4a26',
      hemiIntensity: 0.84,
      fogColor: '#c4dfd6',
      fogDensity: 0.00145,
      turbidity: 4.0,
      rayleigh: 1.05,
      showFireflies: false,
      isNight: false,
      phaseLabel: 'Equatorial Noon',
      eatTimeLabel: clock.formatted,
      solarElevationDeg,
    };
  }

  // Late Afternoon → Golden Lake Victoria Sunset (0.72..1.0)
  const t = (dayFraction - 0.72) / 0.28;
  return {
    sunPosition: [Number(sunX.toFixed(1)), Number(sunY.toFixed(1)), Number(sunZ.toFixed(1))],
    lightPosition,
    sunColor: lerpHex('#ffdfad', '#ff7b3b', t),
    sunIntensity: Number(lerp(2.2, 1.68, t).toFixed(2)),
    hemiSky: lerpHex('#e8e4d8', '#f59c6c', t),
    hemiGround: lerpHex('#294225', '#1b2820', t),
    hemiIntensity: Number(lerp(0.8, 0.62, t).toFixed(2)),
    fogColor: lerpHex('#c4d8ce', '#5e4950', t),
    fogDensity: Number(lerp(0.00115, 0.00165, t).toFixed(5)),
    turbidity: Number(lerp(4.8, 9.8, t).toFixed(2)),
    rayleigh: Number(lerp(1.25, 2.9, t).toFixed(2)),
    showFireflies: t > 0.55,
    isNight: false,
    phaseLabel: t > 0.55 ? 'Golden Sunset' : 'Late Afternoon',
    eatTimeLabel: clock.formatted,
    solarElevationDeg,
  };
}
