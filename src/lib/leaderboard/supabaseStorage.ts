import { randomUUID } from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { isStoredEntry, rankEntries, type LeaderboardEntry, type LeaderboardSubmission } from './types';

export interface SupabaseLeaderboardConfig {
  url: string;
  key: string;
}

interface LeaderboardRow {
  id: string;
  name: string;
  score: number;
  distance_meters: number;
  seeds_collected: number;
  zone: string;
  created_at: string;
}

export function getSupabaseEnvConfig(
  env: Readonly<Record<string, string | undefined>> = process.env
): SupabaseLeaderboardConfig | null {
  const url = env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = (
    env.SUPABASE_SERVICE_ROLE_KEY ||
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  )?.trim();
  if (!url || !key) return null;
  return { url, key };
}

export function resolveSupabaseLeaderboardConfig(
  env: Readonly<Record<string, string | undefined>> = process.env
): SupabaseLeaderboardConfig {
  const config = getSupabaseEnvConfig(env);
  if (!config) {
    throw new Error(
      'Supabase leaderboard storage requires NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (or NEXT_PUBLIC_SUPABASE_ANON_KEY / SUPABASE_SERVICE_ROLE_KEY).'
    );
  }
  return config;
}

function rowToEntry(row: LeaderboardRow): LeaderboardEntry {
  const entry: LeaderboardEntry = {
    id: row.id,
    name: row.name,
    score: Number(row.score),
    distanceMeters: Number(row.distance_meters),
    seedsCollected: Number(row.seeds_collected),
    zone: row.zone,
    createdAt: new Date(row.created_at).toISOString(),
  };
  if (!isStoredEntry(entry)) {
    throw new Error('Stored Supabase leaderboard record is invalid.');
  }
  return entry;
}

export class SupabaseLeaderboardStore {
  private readonly client: SupabaseClient;

  constructor(config: SupabaseLeaderboardConfig, client?: SupabaseClient) {
    this.client =
      client ??
      createClient(config.url, config.key, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
  }

  async list(): Promise<LeaderboardEntry[]> {
    const { data, error } = await this.client
      .from('leaderboard_entries')
      .select('id, name, score, distance_meters, seeds_collected, zone, created_at')
      .order('score', { ascending: false })
      .order('created_at', { ascending: true })
      .order('id', { ascending: true })
      .limit(10);

    if (error) {
      throw new Error(`Supabase leaderboard query failed: ${error.message}`);
    }
    const entries = ((data ?? []) as LeaderboardRow[]).map(rowToEntry);
    return rankEntries(entries, 10);
  }

  async add(
    submission: LeaderboardSubmission
  ): Promise<{ entry: LeaderboardEntry; entries: LeaderboardEntry[] }> {
    const entry: LeaderboardEntry = {
      ...submission,
      id: `run-${randomUUID()}`,
      createdAt: new Date().toISOString(),
    };
    if (!isStoredEntry(entry)) {
      throw new Error('Invalid leaderboard record');
    }

    const { error } = await this.client.from('leaderboard_entries').insert({
      id: entry.id,
      name: entry.name,
      score: entry.score,
      distance_meters: entry.distanceMeters,
      seeds_collected: entry.seedsCollected,
      zone: entry.zone,
      created_at: entry.createdAt,
    });

    if (error) {
      throw new Error(`Supabase leaderboard insert failed: ${error.message}`);
    }

    return { entry, entries: await this.list() };
  }
}
