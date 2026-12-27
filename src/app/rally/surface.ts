import type { Track } from './race';

// One irregular depression per stretch. Match the road shader's lane and cell coordinates.
export function depth(t: Track, d: number, lane: number, wet: number) {
  if (wet <= 0.25 || (!t.loop && (d < 0 || d > t.length))) return 0;
  const u =
    ((t.loop ? d - Math.floor(d / t.length) * t.length : d) / t.length) * Math.round(t.length / 19);
  const i = Math.floor(u);
  const cell = ((i % 7) + 7) % 7;
  const x = lane - (((cell * 5 + 4) % 7) - 3);
  const y = (u - i - 0.5) * 19;
  const basin =
    1 -
    (x / (1.4 + (cell % 3) * 0.45)) ** 2 -
    (y / (3 + (cell % 4) * 0.6)) ** 2 +
    0.14 * Math.sin(4 * x + y) +
    0.09 * Math.cos(3 * y - 2 * x);
  return Math.min(1, Math.max(0, (basin + wet - 1.25) * 2.5));
}
