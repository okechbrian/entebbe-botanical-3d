export type CharacterLocomotionState = 'idle' | 'walk' | 'run' | 'jump' | 'slide';

export interface MatchedClipMap {
  idle: string | null;
  walk: string | null;
  run: string | null;
  jump: string | null;
  slide: string | null;
}

/**
 * Inspect GLB animation clip names from Tripo3D, Mixamo, ReadyPlayerMe, or Blender exports
 * and map them cleanly to our 5 gameplay locomotion states.
 */
export function matchAnimationClips(clipNames: string[]): MatchedClipMap {
  const findMatch = (patterns: RegExp[]): string | null => {
    for (const pat of patterns) {
      const hit = clipNames.find((n) => pat.test(n));
      if (hit) return hit;
    }
    return null;
  };

  const idle = findMatch([/idle/i, /stand/i, /breath/i, /wait/i]);
  const walk = findMatch([/walk/i, /stroll/i, /march/i]);
  const run = findMatch([/run/i, /sprint/i, /jog/i, /dash/i]);
  const jump = findMatch([/jump/i, /vault/i, /leap/i, /hop/i, /fall/i]);
  const slide = findMatch([/slide/i, /roll/i, /crouch/i, /duck/i, /sneak/i]);

  // Sensible fallbacks when a free Tripo3D/Mixamo export only packs 1–2 clips
  const fallbackFirst = clipNames[0] ?? null;
  return {
    idle: idle ?? walk ?? fallbackFirst,
    walk: walk ?? run ?? idle ?? fallbackFirst,
    run: run ?? walk ?? fallbackFirst,
    jump: jump ?? run ?? walk ?? fallbackFirst,
    slide: slide ?? crouchOrRunFallback(run, walk, fallbackFirst),
  };
}

function crouchOrRunFallback(
  run: string | null,
  walk: string | null,
  fallbackFirst: string | null
): string | null {
  return run ?? walk ?? fallbackFirst;
}

/**
 * Select the desired skeletal locomotion state from live physics/traversal parameters.
 */
export function selectLocomotionState(params: {
  speed: number;
  isJumping: boolean;
  isSliding: boolean;
}): CharacterLocomotionState {
  if (params.isSliding) return 'slide';
  if (params.isJumping) return 'jump';
  if (params.speed >= 7.0) return 'run';
  if (params.speed >= 0.35) return 'walk';
  return 'idle';
}
