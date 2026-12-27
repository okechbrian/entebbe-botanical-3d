import { conditions, type Conditions } from '@/lib/adventure/cycle';

export interface WeatherPreset {
  name: string;
  seconds: number;
  rate: number;
  locked?: Conditions;
}

export const starts: readonly WeatherPreset[] = [
  {
    name: 'Dynamic',
    seconds: 301,
    rate: 4,
  },
  {
    name: 'Storm',
    seconds: 119,
    rate: 0,
    locked: {
      ...conditions(119),
      daylight: 0.56,
      twilight: 0.08,
      night: false,
      phase: 'Day',
      weather: 'Rain',
      clouds: 1,
      mist: 0.36,
      rain: 0.94,
    },
  },
  {
    name: 'Night',
    seconds: 449,
    rate: 0,
    locked: {
      ...conditions(449),
      daylight: 0,
      twilight: 0.04,
      night: true,
      phase: 'Night',
      weather: 'Clear',
      clouds: 0.16,
      mist: 0.08,
      rain: 0,
    },
  },
  {
    name: 'Clear',
    seconds: 0,
    rate: 0,
    locked: {
      ...conditions(0),
      daylight: 1,
      twilight: 0,
      night: false,
      phase: 'Day',
      weather: 'Clear',
      clouds: 0.12,
      mist: 0,
      rain: 0,
    },
  },
  {
    name: 'Sunset',
    seconds: 301,
    rate: 0,
    locked: {
      ...conditions(301),
      daylight: 0.36,
      twilight: 0.92,
      night: false,
      phase: 'Dusk',
      weather: 'Clear',
      clouds: 0.28,
      mist: 0.12,
      rain: 0,
    },
  },
];

export const wipers = ['Auto', 'Fast', 'Off'] as const;
export const lamps = ['Auto', 'High', 'Low'] as const;

function samplePreset(preset: WeatherPreset, time: number): Conditions {
  if (!preset.locked) {
    return conditions(preset.seconds + Math.max(0, time) * preset.rate);
  }
  const base = preset.locked;
  if (base.rain <= 0) return { ...base };
  // Gentle natural tropical squall intensity breathing (±5%) without flipping weather or daylight
  const gust = 0.05 * Math.sin(Math.max(0, time) * 0.17);
  return {
    ...base,
    rain: Math.max(0.78, Math.min(1, base.rain + gust)),
    mist: Math.max(0.24, Math.min(0.48, base.mist + gust * 0.6)),
  };
}

export function climate(start = 0) {
  const preset = starts[start] ?? starts[0];
  const sky = samplePreset(preset, 0);
  return { start, sky, wet: sky.rain, wiper: 0, lamp: 0, cycle: 0 };
}

export type Climate = ReturnType<typeof climate>;

export function tickWeather(w: Climate, time: number, dt: number) {
  const preset = starts[w.start] ?? starts[0];
  w.sky = samplePreset(preset, time);
  w.wet += (w.sky.rain - w.wet) * (1 - Math.exp(-dt / (w.sky.rain > w.wet ? 2.5 : 18)));
  const rate = w.wiper === 1 ? 1.36 : w.wiper === 2 || w.sky.rain < 0.06 ? 0 : 0.42 + w.sky.rain * 0.77;
  if (rate) w.cycle += dt * rate;
  else if (w.cycle % 1) w.cycle = Math.min(Math.ceil(w.cycle), w.cycle + dt);
}

export function beamLevel(w: Climate) {
  if (w.lamp === 1) return 1;
  if (w.lamp === 2) return 0.52;
  return Math.min(
    0.67,
    Math.max((1 - w.sky.daylight) * 0.73, w.sky.rain * 0.5, w.sky.mist * 0.29, w.sky.twilight * 0.36),
  );
}

export const sweep = (cycle: number) => 0.5 - 0.5 * Math.cos(2 * Math.PI * cycle);
