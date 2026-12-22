export type SwipeDirection = 'left' | 'right' | 'up' | 'down';

export const RUNNER_PHYSICS = {
  BASE_SPEED: 14.5,
  MAX_SPEED: 26.5,
  ACCEL_PER_SEC: 0.38,
  JUMP_VELOCITY: 11.8,
  GRAVITY: 35.0,
  FALL_GRAVITY: 54.0,
  FAST_FALL_VELOCITY: -28.0,
  JUMP_BUFFER_SEC: 0.18,
  SLIDE_DURATION_SEC: 0.58,
  LANE_DAMP_LAMBDA: 32,
} as const;

/**
 * Shared 60 FPS traversal snapshot updated every frame by ExplorerCharacter so keyboard/touch
 * handlers read exact sub-millisecond distance-to-junction without 200ms store lag.
 */
export const liveTraversalSnapshot = {
  remainingMeters: 999,
  hasMultiFork: false,
  worldX: -220,
  worldY: 2.5,
  worldZ: -25,
  heading: 1.2,
};

/**
 * Shared 60 FPS GTA-style free-roam & corner-camera input state mutated directly by keyboard,
 * mobile thumbstick, and corner-pan buttons without triggering React re-renders.
 */
export const freeRoamInput = {
  keyForward: 0, // -1..1 from W/S or ArrowUp/ArrowDown
  keyRight: 0, // -1..1 from A/D or ArrowLeft/ArrowRight
  joyForward: 0, // -1..1 from mobile left-thumb stick
  joyRight: 0, // -1..1 from mobile left-thumb stick
  sprint: false,
  pendingPanRad: 0, // smooth 45-degree corner pan accumulator
};

export function queueCornerPan(deltaRad: number): void {
  freeRoamInput.pendingPanRad += deltaRad;
}

/**
 * Classify a touch drag delta immediately during onTouchMove once it crosses `thresholdPx` (20px).
 * Eliminates the 120–200ms finger-lift delay of onTouchEnd for crisp Temple Run responsiveness.
 */
export function classifySwipeGesture(
  dx: number,
  dy: number,
  thresholdPx = 20
): SwipeDirection | null {
  if (Math.hypot(dx, dy) < thresholdPx) return null;
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx < 0 ? 'left' : 'right';
  }
  return dy < 0 ? 'up' : 'down';
}
