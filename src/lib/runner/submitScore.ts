import type { LeaderboardEntry } from '@/lib/leaderboard/types';

export type ScorePayload = Pick<LeaderboardEntry, 'name' | 'score' | 'distanceMeters' | 'seedsCollected' | 'zone'>;

export async function submitScore(payload: ScorePayload, signal?: AbortSignal): Promise<LeaderboardEntry[] | null> {
  const response = await fetch('/api/leaderboard', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal,
  });
  if (!response.ok) throw new Error('Score submission failed');
  const data = await response.json();
  // A successful HTTP response alone does not confirm that this run was saved.
  if (
    !data?.entry || typeof data.entry.id !== 'string' || !data.entry.id ||
    data.entry.name !== payload.name || data.entry.score !== payload.score ||
    data.entry.distanceMeters !== payload.distanceMeters ||
    data.entry.seedsCollected !== payload.seedsCollected || data.entry.zone !== payload.zone ||
    !Array.isArray(data.entries)
  ) throw new Error('Server did not confirm this score');
  return data.refreshFailed === true ? null : data.entries;
}
