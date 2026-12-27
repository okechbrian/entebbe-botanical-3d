import { conditions } from '@/lib/adventure/cycle';

export const starts = [
  { name: 'Sunset', seconds: 301 },
  { name: 'Rain', seconds: 119 },
  { name: 'Night', seconds: 449 },
  { name: 'Morning', seconds: 0 },
];
export const wipers = ['Auto', 'Fast', 'Off'] as const;
export const lamps = ['Auto', 'High', 'Low'] as const;
export function climate(start = 0) {
  const sky = conditions(starts[start].seconds);
  return { start, sky, wet: sky.rain, wiper: 0, lamp: 0, cycle: 0 };
}
export type Climate = ReturnType<typeof climate>;
export function tickWeather(w: Climate, time: number, dt: number) {
  // Three real minutes per solar day. Weather fronts repeat independently.
  w.sky = conditions(starts[w.start].seconds + Math.max(0, time) * 4);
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
