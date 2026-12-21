export type SwipeDirection = 'left' | 'right' | 'up' | 'down';

export const RUNNER_PHYSICS = {
  BASE_SPEED: 11.5,
  MAX_SPEED: 22.5,
  ACCEL_PER_SEC: 0.22,
  JUMP_VELOCITY: 9.8,
  GRAVITY: 29.0,
  FAST_FALL_VELOCITY: -24.0,
  JUMP_BUFFER_SEC: 0.16,
  SLIDE_DURATION_SEC: 0.62,
  LANE_DAMP_LAMBDA: 24,
} as const;

/**
 * Classify a touch drag delta immediately during onTouchMove once it crosses `thresholdPx` (22px).
 * Eliminates the 120–200ms finger-lift delay of onTouchEnd for crisp Temple Run responsiveness.
 */
export function classifySwipeGesture(
  dx: number,
  dy: number,
  thresholdPx = 22
): SwipeDirection | null {
  if (Math.hypot(dx, dy) < thresholdPx) return null;
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx < 0 ? 'left' : 'right';
  }
  return dy < 0 ? 'up' : 'down';
}
