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
  return (delta: number, current: number) => {
    if (delta <= 0 || delta > 0.5) return current;
    seconds += delta;
    frames++;
    if (seconds < 2.25 || frames < 12) return current;
    const fps = frames / seconds;
    seconds = frames = 0;
    healthy = fps > 48 ? healthy + 1 : 0;
    if (fps < 28) return Math.max(profile.minDpr, current - 0.14);
    if (healthy >= 2) {
      healthy = 0;
      return Math.min(profile.maxDpr, current + 0.07);
    }
    return current;
  };
}
