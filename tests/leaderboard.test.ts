import { randomUUID } from 'node:crypto';
import { mkdtemp, readdir, rm, unlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET, POST } from '@/app/api/leaderboard/route';
import { FileLeaderboardStore, leaderboardStore, resolveLeaderboardDirectory } from '@/lib/leaderboard/storage';
import { SupabaseLeaderboardStore } from '@/lib/leaderboard/supabaseStorage';
import { rankEntries, type LeaderboardEntry } from '@/lib/leaderboard/types';

let directory: string;
const payload = { name: 'Local Ranger', score: 100, distanceMeters: 50, seedsCollected: 2, zone: 'Main Gate' };
const post = (body: unknown) => POST(new Request('http://localhost/api/leaderboard', {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
}));

beforeEach(async () => {
  directory = await mkdtemp(path.join(os.tmpdir(), 'botanical-leaderboard-'));
  vi.stubEnv('NODE_ENV', 'production');
  vi.stubEnv('VERCEL', '');
  vi.stubEnv('AWS_LAMBDA_FUNCTION_NAME', '');
  vi.stubEnv('LEADERBOARD_STORAGE', 'file');
  vi.stubEnv('LEADERBOARD_DATA_DIR', directory);
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(async () => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  // Delete only this test's generated temporary directory, never configured storage.
  if (path.dirname(directory) !== path.resolve(os.tmpdir()) || !path.basename(directory).startsWith('botanical-leaderboard-')) {
    throw new Error('Refusing to clean a path outside the test temporary root');
  }
  await rm(directory, { recursive: true, force: true });
});

describe('persistent leaderboard API and storage', () => {
  it('starts empty, acknowledges a stored run, and reads it through a new store instance', async () => {
    const empty = await GET();
    expect(empty.status).toBe(200);
    expect(empty.headers.get('cache-control')).toBe('no-store');
    expect(await empty.json()).toEqual({ entries: [] });
    const response = await post(payload);
    expect(response.status).toBe(201);
    const saved = await response.json();
    expect(saved.entry).toMatchObject(payload);
    expect(await new FileLeaderboardStore(directory).list()).toEqual([saved.entry]);
    expect(await readdir(directory)).toEqual([`${saved.entry.id}.json`]);
  });

  it('retains concurrent submissions and returns the highest ten scores', async () => {
    const results = await Promise.all(Array.from({ length: 18 }, (_, score) =>
      new FileLeaderboardStore(directory).add({ ...payload, score })));
    expect(new Set(results.map((r) => r.entry.id)).size).toBe(18);
    expect((await readdir(directory)).filter((f) => f.endsWith('.json'))).toHaveLength(18);
    const list = await new FileLeaderboardStore(directory).list();
    expect(list.map((e) => e.score)).toEqual([17, 16, 15, 14, 13, 12, 11, 10, 9, 8]);
  });

  it('breaks score ties consistently by submission time, then record id', () => {
    const entry = (id: string, createdAt: string): LeaderboardEntry => ({ ...payload, id, createdAt });
    const a = entry('a', '2026-12-17T00:00:00.000Z');
    const b = entry('b', a.createdAt);
    const c = entry('c', '2026-12-17T00:00:01.000Z');
    expect(rankEntries([c, b, a])).toEqual([a, b, c]);
  });

  it('ignores unpublished partial writes but fails visibly on a corrupt committed record', async () => {
    const response = await post(payload);
    const saved = await response.json();
    await writeFile(path.join(directory, '.interrupted-run.pending'), '{');
    expect((await GET()).status).toBe(200);
    const corrupt = path.join(directory, `run-${randomUUID()}.json`);
    await writeFile(corrupt, '{');
    const filesBefore = await readdir(directory);
    expect((await GET()).status).toBe(503);
    expect((await post(payload)).status).toBe(503);
    expect(await readdir(directory)).toEqual(filesBefore);
    await unlink(corrupt);
    expect((await (await GET()).json()).entries).toEqual([saved.entry]);
  });

  it('reports filesystem failures as 503 and recovers without an in-memory fallback', async () => {
    const blocker = path.join(directory, 'not-a-directory');
    await writeFile(blocker, 'test fixture');
    vi.stubEnv('LEADERBOARD_DATA_DIR', blocker);
    const failed = await post(payload);
    expect(failed.status).toBe(503);
    expect(await failed.text()).not.toContain(blocker);
    expect((await GET()).status).toBe(503);
    vi.stubEnv('LEADERBOARD_DATA_DIR', path.join(directory, 'recovered'));
    expect(await (await GET()).json()).toEqual({ entries: [] });
    expect((await post(payload)).status).toBe(201);
  });

  it.each([
    null, [], {}, { ...payload, score: -1 }, { ...payload, score: 1.5 },
    { ...payload, score: '100' }, { ...payload, score: Number.MAX_SAFE_INTEGER + 1 },
    { ...payload, distanceMeters: -1 }, { ...payload, seedsCollected: null }, { ...payload, name: {} },
  ])('rejects invalid payloads without writing a run (%s)', async (body) => {
    expect((await post(body)).status).toBe(400);
    expect(await readdir(directory)).toEqual([]);
  });

  it('rejects malformed JSON separately from storage errors', async () => {
    const response = await POST(new Request('http://localhost/api/leaderboard', { method: 'POST', body: '{' }));
    expect(response.status).toBe(400);
  });

  it.each([
    { NODE_ENV: 'production' },
    { NODE_ENV: 'production', LEADERBOARD_STORAGE: 'file' },
    { NODE_ENV: 'production', LEADERBOARD_STORAGE: 'memory' },
    { NODE_ENV: 'production', LEADERBOARD_STORAGE: 'file', LEADERBOARD_DATA_DIR: 'relative/path' },
    { NODE_ENV: 'production', LEADERBOARD_STORAGE: 'file', LEADERBOARD_DATA_DIR: '' },
  ])('rejects an invalid production configuration without fallback (%s)', (env) => {
    expect(() => resolveLeaderboardDirectory(env)).toThrow();
  });

  it('rejects serverless file storage even when a directory is explicitly configured', () => {
    const env = { NODE_ENV: 'production', LEADERBOARD_STORAGE: 'file', LEADERBOARD_DATA_DIR: directory };
    expect(() => resolveLeaderboardDirectory({ ...env, VERCEL: '1' })).toThrow();
    expect(() => resolveLeaderboardDirectory({ ...env, AWS_LAMBDA_FUNCTION_NAME: 'test-function' })).toThrow();
  });

  it('returns 503 for both API methods when production storage is not configured', async () => {
    vi.stubEnv('LEADERBOARD_STORAGE', undefined);
    vi.stubEnv('LEADERBOARD_DATA_DIR', undefined);
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', '');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', '');
    expect((await GET()).status).toBe(503);
    expect((await post(payload)).status).toBe(503);
  });

  it('selects SupabaseLeaderboardStore when LEADERBOARD_STORAGE=supabase and validates config', () => {
    expect(() =>
      leaderboardStore({ LEADERBOARD_STORAGE: 'supabase', NEXT_PUBLIC_SUPABASE_URL: '', NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: '' })
    ).toThrow();
    const store = leaderboardStore({
      LEADERBOARD_STORAGE: 'supabase',
      NEXT_PUBLIC_SUPABASE_URL: 'https://example.supabase.co',
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
    });
    expect(store).toBeInstanceOf(SupabaseLeaderboardStore);
  });

  it('auto-selects SupabaseLeaderboardStore on Vercel when Supabase env vars are set', () => {
    const store = leaderboardStore({
      NODE_ENV: 'production',
      VERCEL: '1',
      NEXT_PUBLIC_SUPABASE_URL: 'https://example.supabase.co',
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
    });
    expect(store).toBeInstanceOf(SupabaseLeaderboardStore);
  });
});
