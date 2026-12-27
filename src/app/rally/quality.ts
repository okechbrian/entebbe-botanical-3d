// Keep the HUD at native CSS resolution. Only the WebGL buffer scales.
export function graphicsProfile(width: number, height: number, coarse: boolean, pixelRatio: number) {
  const compact = width <= 720 || (coarse && Math.min(width, height) <= 1024);
  const maxDpr = Math.min(pixelRatio, compact ? 1.12 : 1.35);
  return {
    compact,
    maxDpr,
    minDpr: Math.min(maxDpr, compact ? 0.76 : 0.85),
    shadows: compact ? 1024 : 2048,
    probe: compact ? 64 : 128,
    rain: compact ? 850 : 1800,
    blades: compact ? 24 : 48,
    mirrorScale: compact ? 0.75 : 1,
  };
}
export type GraphicsProfile = ReturnType<typeof graphicsProfile>;

// Measure sustained frame pressure. Ignore tab switches and require two
// healthy windows before stepping back up to avoid resolution oscillation.
export function resolutionControl(profile: GraphicsProfile) {
  let seconds = 0,
    frames = 0,
    healthy = 0;
  return (delta: number, current: number, district = 0) => {
    if (delta <= 0 || delta > (district ? 1 : .5)) return current;
    seconds += delta;
    frames++;
    if (seconds < 2.25 || frames < (district ? 5 : 12)) return current;
    const fps = frames / seconds;
    seconds = frames = 0;
    healthy = fps > 48 ? healthy + 1 : 0;
    const floor = profile.minDpr - district * Math.max(0, profile.minDpr - .65);
    if (current < floor) return Math.min(floor, current + .07);
    if (fps < 28) return Math.max(floor, current - (district && fps < 18 ? .21 : .14));
    if (healthy >= 2) {
      healthy = 0;
      return Math.min(profile.maxDpr, current + 0.07);
    }
    return current;
  };
}
