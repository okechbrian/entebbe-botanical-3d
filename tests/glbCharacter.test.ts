import { describe, expect, it } from 'vitest';
import {
  matchAnimationClips,
  selectLocomotionState,
} from '@/lib/character/glbAnimationMatcher';

describe('GLB Skeletal Ranger Animation Matcher', () => {
  it('maps Tripo3D, Mixamo, and Blender clip names across all 5 locomotion states', () => {
    const matched = matchAnimationClips([
      'Armature|Idle_Breathing',
      'Armature|Walking_01',
      'Armature|FastRun',
      'Armature|Jump_Loop',
      'Armature|Running_Slide',
    ]);
    expect(matched.idle).toBe('Armature|Idle_Breathing');
    expect(matched.walk).toBe('Armature|Walking_01');
    expect(matched.run).toBe('Armature|FastRun');
    expect(matched.jump).toBe('Armature|Jump_Loop');
    expect(matched.slide).toBe('Armature|Running_Slide');
  });

  it('falls back gracefully when a single-clip export is loaded', () => {
    const matched = matchAnimationClips(['mixamo.com']);
    expect(matched.idle).toBe('mixamo.com');
    expect(matched.run).toBe('mixamo.com');
    expect(matched.jump).toBe('mixamo.com');
  });

  it('returns null clips cleanly when a static unrigged mesh has no animations', () => {
    const matched = matchAnimationClips([]);
    expect(matched.idle).toBeNull();
    expect(matched.walk).toBeNull();
    expect(matched.run).toBeNull();
    expect(matched.jump).toBeNull();
    expect(matched.slide).toBeNull();
  });

  it('selects accurate locomotion state from live movement physics', () => {
    expect(selectLocomotionState({ speed: 0, isJumping: false, isSliding: false })).toBe('idle');
    expect(selectLocomotionState({ speed: 0.34, isJumping: false, isSliding: false })).toBe('idle');
    expect(selectLocomotionState({ speed: 0.35, isJumping: false, isSliding: false })).toBe('walk');
    expect(selectLocomotionState({ speed: 4.5, isJumping: false, isSliding: false })).toBe('walk');
    expect(selectLocomotionState({ speed: 7.0, isJumping: false, isSliding: false })).toBe('run');
    expect(selectLocomotionState({ speed: 12, isJumping: false, isSliding: false })).toBe('run');
    expect(selectLocomotionState({ speed: 12, isJumping: true, isSliding: false })).toBe('jump');
    expect(selectLocomotionState({ speed: 12, isJumping: false, isSliding: true })).toBe('slide');
    expect(selectLocomotionState({ speed: 12, isJumping: true, isSliding: true })).toBe('slide');
  });
});
