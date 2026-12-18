export interface LeaderboardEntry {
  id: string;
  name: string;
  score: number;
  distanceMeters: number;
  seedsCollected: number;
  zone: string;
  createdAt: string;
}

export type LeaderboardSubmission = Pick<LeaderboardEntry, 'name' | 'score' | 'distanceMeters' | 'seedsCollected' | 'zone'>;

const isCounter = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;

export function parseSubmission(body: unknown): LeaderboardSubmission {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('Invalid submission');
  const value = body as Record<string, unknown>;
  if (!isCounter(value.score) || !isCounter(value.distanceMeters) || !isCounter(value.seedsCollected) ||
    (value.name !== undefined && typeof value.name !== 'string') ||
    (value.zone !== undefined && typeof value.zone !== 'string')) throw new Error('Invalid submission');
  return {
    name: String(value.name ?? 'Botanical Explorer').trim().slice(0, 24) || 'Explorer',
    zone: String(value.zone ?? 'Main Gate').trim().slice(0, 32) || 'Main Gate',
    score: value.score, distanceMeters: value.distanceMeters, seedsCollected: value.seedsCollected,
  };
}

export const ENTRY_FILE_PATTERN = /^run-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.json$/;

export function isStoredEntry(value: unknown): value is LeaderboardEntry {
  if (!value || typeof value !== 'object') return false;
  const e = value as Record<string, unknown>;
  return typeof e.id === 'string' && ENTRY_FILE_PATTERN.test(`${e.id}.json`) &&
    typeof e.name === 'string' && e.name.length > 0 && e.name.length <= 24 &&
    typeof e.zone === 'string' && e.zone.length > 0 && e.zone.length <= 32 &&
    isCounter(e.score) && isCounter(e.distanceMeters) && isCounter(e.seedsCollected) &&
    typeof e.createdAt === 'string' && Number.isFinite(Date.parse(e.createdAt)) &&
    new Date(e.createdAt).toISOString() === e.createdAt;
}

export function rankEntries(entries: LeaderboardEntry[], limit = 10): LeaderboardEntry[] {
  return [...entries].sort((a, b) => b.score - a.score ||
    a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id)).slice(0, limit);
}
