import { randomUUID } from 'node:crypto';
import { mkdir, open, readFile, readdir, rename, unlink } from 'node:fs/promises';
import path from 'node:path';
import { ENTRY_FILE_PATTERN, isStoredEntry, rankEntries, type LeaderboardEntry, type LeaderboardSubmission } from './types';
import {
  getSupabaseEnvConfig,
  resolveSupabaseLeaderboardConfig,
  SupabaseLeaderboardStore,
} from './supabaseStorage';

export interface LeaderboardStore {
  list(): Promise<LeaderboardEntry[]>;
  add(submission: LeaderboardSubmission): Promise<{ entry: LeaderboardEntry; entries: LeaderboardEntry[]; refreshFailed?: boolean }>;
}

export function resolveLeaderboardDirectory(env: Readonly<Record<string, string | undefined>> = process.env): string {
  if (env.VERCEL === '1' || env.AWS_LAMBDA_FUNCTION_NAME) {
    throw new Error('File leaderboard storage requires a persistent server volume; serverless scratch storage is unsupported.');
  }
  const driver = env.LEADERBOARD_STORAGE ?? (env.NODE_ENV === 'production' ? undefined : 'file');
  if (driver !== 'file') throw new Error('Set LEADERBOARD_STORAGE=file and LEADERBOARD_DATA_DIR on a persistent server.');
  const directory = env.LEADERBOARD_DATA_DIR;
  if (directory !== undefined && (!directory.trim() || !path.isAbsolute(directory))) {
    throw new Error('LEADERBOARD_DATA_DIR must be an absolute directory path.');
  }
  if (env.NODE_ENV === 'production' && !directory) {
    throw new Error('Production leaderboard storage requires an explicit persistent LEADERBOARD_DATA_DIR.');
  }
  return directory ?? path.join(process.cwd(), '.data', 'leaderboard');
}

/** Immutable records avoid lost updates between processes. Publish by atomic rename after syncing data. */
export class FileLeaderboardStore implements LeaderboardStore {
  constructor(private readonly directory: string) {}

  async list(): Promise<LeaderboardEntry[]> {
    await mkdir(this.directory, { recursive: true, mode: 0o700 });
    const files = await readdir(this.directory);
    let leaders: LeaderboardEntry[] = [];
    // Bound open descriptors and retained ranking memory as the history grows.
    for (const filename of files) {
      if (!ENTRY_FILE_PATTERN.test(filename)) continue;
      const stored = JSON.parse(await readFile(path.join(this.directory, filename), 'utf8'));
      if (stored?.version !== 1 || !isStoredEntry(stored.entry) || `${stored.entry.id}.json` !== filename) {
        throw new Error('A committed leaderboard record is invalid; restore or repair storage.');
      }
      leaders = rankEntries([...leaders, stored.entry]);
    }
    return leaders;
  }

  async add(submission: LeaderboardSubmission): Promise<{ entry: LeaderboardEntry; entries: LeaderboardEntry[]; refreshFailed?: boolean }> {
    // Surface a corrupt/unreadable store before accepting another write.
    await this.list();
    const entry: LeaderboardEntry = {
      ...submission, id: `run-${randomUUID()}`, createdAt: new Date().toISOString(),
    };
    if (!isStoredEntry(entry)) throw new Error('Invalid leaderboard record');
    const temporary = path.join(this.directory, `.${entry.id}.pending`);
    const destination = path.join(this.directory, `${entry.id}.json`);
    try {
      const file = await open(temporary, 'wx', 0o600);
      try {
        await file.writeFile(JSON.stringify({ version: 1, entry }), 'utf8');
        await file.sync();
      } finally {
        await file.close();
      }
      await rename(temporary, destination);
    } catch (error) {
      await unlink(temporary).catch(() => {});
      throw error;
    }
    // Once committed, a failed refresh must not prompt a second insert.
    try {
      return { entry, entries: await this.list() };
    } catch {
      return { entry, entries: [], refreshFailed: true };
    }
  }
}

export function leaderboardStore(
  env: Readonly<Record<string, string | undefined>> = process.env
): LeaderboardStore {
  if (env.LEADERBOARD_STORAGE === 'supabase') {
    return new SupabaseLeaderboardStore(resolveSupabaseLeaderboardConfig(env));
  }
  if (
    env.LEADERBOARD_STORAGE === undefined &&
    (env.NODE_ENV === 'production' || env.VERCEL === '1' || env.AWS_LAMBDA_FUNCTION_NAME) &&
    getSupabaseEnvConfig(env)
  ) {
    return new SupabaseLeaderboardStore(resolveSupabaseLeaderboardConfig(env));
  }
  return new FileLeaderboardStore(resolveLeaderboardDirectory(env));
}
