type Motion = { vx: number; vz: number; facing: number };

// Camera-relative target velocity in metres per second. A reversal plants
// the leading foot before pushing off again. Side steps stay responsive.
export function driveRanger(m: Motion, x: number, z: number, dt: number, sprint: boolean) {
  const moving = x !== 0 || z !== 0;
  const heading = Math.atan2(x, z);
  // Partial stick inputs follow the same ramp as full stride.
  const throttle = Math.min(1, Math.hypot(x, z) / (sprint ? 7 : 4));
  // Match Story's 120 Hz physics step even on a slower Explore frame.
  const steps = Math.max(1, Math.ceil(dt * 120));
  const h = dt / steps;
  for (let i = 0; i < steps; i++) {
    const speed = Math.hypot(m.vx, m.vz);
    if (!moving) {
      // Brake to a definite stop. A short tap must not become a long slide.
      const retain = speed ? Math.max(0, 1 - (24 + 2 * speed) * h / speed) : 0;
      m.vx *= retain;
      m.vz *= retain;
      if (!retain) m.vx = m.vz = 0;
      continue;
    }
    const angle = heading - m.facing;
    const turn = Math.atan2(Math.sin(angle), Math.cos(angle));
    const limit = h * (sprint ? 10 : 12);
    m.facing += Math.max(-limit, Math.min(limit, turn * (1 - Math.exp(-16 * h))));
    // Preserve momentum through bends, then shorten the stride on a reversal.
    const alignment = Math.max(0, Math.min(1, (2.6 - Math.abs(turn)) / 1.65));
    const drive = alignment * alignment * (3 - 2 * alignment);
    const dx = x * drive - m.vx, dz = z * drive - m.vz;
    const change = Math.hypot(dx, dz);
    if (!change) continue;
    const braking = dx * m.vx + dz * m.vz < 0;
    const acceleration = braking ? 42 : throttle * (sprint ? 29 : 25);
    const blend = Math.min(1 - Math.exp(-h * 19), acceleration * h / change);
    m.vx += dx * blend;
    m.vz += dz * blend;
  }
}

// Average the smooth launch over the frame so that the first obstacle is
// reached at the same distance regardless of refresh rate.
export function launchFraction(elapsed: number, dt: number) {
  const duration = .42;
  if (elapsed >= duration) return 1;
  function integral(t: number) {
    const u = Math.min(1, t / duration);
    return duration * u ** 3 * (1 - .5 * u) + Math.max(0, t - duration);
  }
  return dt > 0 ? (integral(elapsed + dt) - integral(elapsed)) / dt : 0;
}

// Radians per metre. One cycle is two steps. Lengthen the stride
// through the jog and limit turnover during Runner's arcade speed boosts.
export function strideRate(speed: number) {
  const v = Math.abs(speed);
  if (v <= 1.6) return 3.65;
  const cadence = v < 4 ? 5.84 + (v - 1.6) * 1.55
    : 9.56 + 3.7 * (1 - Math.exp(-(v - 4) / 4));
  return cadence / v;
}
