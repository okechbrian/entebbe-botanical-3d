import { describe, expect, it } from 'vitest';
import {
  normalizeRoomCode,
  pruneStalePlayers,
  rankRaceParticipants,
  type RemotePlayerState,
} from '@/lib/multiplayer/types';
import { classifySwipeGesture, RUNNER_PHYSICS } from '@/lib/runner/inputPhysics';

const sampleRemote = (overrides: Partial<RemotePlayerState> = {}): RemotePlayerState => ({
  id: 'p2',
  name: 'Sarah',
  wardrobe: 'field_botanist',
  mode: 'tour',
  x: 10,
  y: 2,
  z: -20,
  heading: 0.5,
  edgeId: 'e0',
  zoneId: 'rainforest',
  speed: 4.5,
  isJumping: false,
  isSliding: false,
  raceId: null,
  raceDistance: 0,
  lastSeenAt: 10000,
  ...overrides,
});

describe('V6 Multiplayer Presence & Instant Temple Run Swipe Math', () => {
  it('normalizes room codes cleanly and prunes stale players & expired chat bubbles', () => {
    expect(normalizeRoomCode('  entebbe crew!! ')).toBe('ENTEBBECREW');
    expect(normalizeRoomCode('')).toBe('PUBLIC');

    const map: Record<string, RemotePlayerState> = {
      fresh: sampleRemote({
        id: 'fresh',
        lastSeenAt: 20000,
        chatText: 'Hello!',
        chatExpiresAt: 18000, // expired at now=21000
      }),
      stale: sampleRemote({ id: 'stale', lastSeenAt: 1000 }),
    };

    const pruned = pruneStalePlayers(map, 21000, 15000);
    expect(Object.keys(pruned)).toEqual(['fresh']);
    expect(pruned.fresh.chatText).toBeUndefined();
  });

  it('ranks shared trail race participants accurately by distance', () => {
    const ranks = rankRaceParticipants(
      { id: 'me', name: 'Brian', distanceMeters: 148.9 },
      [
        sampleRemote({ id: 'a', name: 'Sarah', raceId: 'r1', raceDistance: 175 }),
        sampleRemote({ id: 'b', name: 'David', raceId: 'r1', raceDistance: 92 }),
        sampleRemote({ id: 'c', name: 'Other', raceId: 'r2', raceDistance: 999 }),
      ],
      'r1'
    );
    expect(ranks).toHaveLength(3);
    expect(ranks[0]).toMatchObject({ name: 'Sarah', rank: 1, distanceMeters: 175 });
    expect(ranks[1]).toMatchObject({ name: 'Brian', rank: 2, isLocal: true, distanceMeters: 148 });
    expect(ranks[2]).toMatchObject({ name: 'David', rank: 3, distanceMeters: 92 });
  });

  it('classifies immediate touch-move swipe gestures at 22px threshold', () => {
    expect(classifySwipeGesture(10, 5, 22)).toBeNull();
    expect(classifySwipeGesture(-25, 4, 22)).toBe('left');
    expect(classifySwipeGesture(28, -6, 22)).toBe('right');
    expect(classifySwipeGesture(3, -24, 22)).toBe('up');
    expect(classifySwipeGesture(-5, 26, 22)).toBe('down');
    expect(RUNNER_PHYSICS.JUMP_BUFFER_SEC).toBeGreaterThan(0.1);
  });
});
