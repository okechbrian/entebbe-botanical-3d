import { beforeEach, describe, expect, it, vi } from 'vitest';
import nextConfig from '../next.config';
import {
  DEFAULT_SETTINGS,
  MODE_META,
  useSettingsStore,
} from '@/lib/store/useSettingsStore';
import {
  parseRallySubmission,
  rankRallyTimes,
  type RallyTimeEntry,
} from '@/lib/leaderboard/rallyTypes';
import { GET, POST } from '@/app/api/rally-leaderboard/route';

describe('game shell settings, redirects, and rally leaderboard', () => {
  beforeEach(() => {
    useSettingsStore.setState({ ...DEFAULT_SETTINGS });
    vi.unstubAllEnvs();
  });

  it('persists and updates settings and tracks lastMode for Continue', () => {
    const store = useSettingsStore.getState();
    expect(store.lastMode).toBeNull();
    expect(store.quality).toBe('high');

    store.setSetting('quality', 'ultra');
    store.setSetting('hudScale', 1.15);
    store.setSetting('highContrastHud', true);
    store.recordLastMode('rally');

    const updated = useSettingsStore.getState();
    expect(updated.quality).toBe('ultra');
    expect(updated.hudScale).toBe(1.15);
    expect(updated.highContrastHud).toBe(true);
    expect(updated.lastMode).toBe('rally');
    expect(updated.lastPlayedAt).toBeTypeOf('number');
    expect(MODE_META[updated.lastMode!].href).toBe('/rally');

    updated.resetDefaults();
    const afterReset = useSettingsStore.getState();
    expect(afterReset.quality).toBe('high');
    expect(afterReset.hudScale).toBe(1);
    expect(afterReset.highContrastHud).toBe(false);
    // resetDefaults preserves lastMode so Continue still works
    expect(afterReset.lastMode).toBe('rally');
  });

  it('defines permanent redirects from legacy routes to clean game shell routes', async () => {
    expect(typeof nextConfig.redirects).toBe('function');
    const redirects = await nextConfig.redirects!();
    expect(redirects).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ source: '/expedition', destination: '/story', permanent: true }),
        expect.objectContaining({ source: '/expedition/3d', destination: '/story', permanent: true }),
        expect.objectContaining({ source: '/welcome', destination: '/guide', permanent: true }),
      ])
    );
  });

  it('validates and ranks rally leaderboard submissions fastest-first', () => {
    const parsed = parseRallySubmission({
      name: '  Entebbe Ace  ',
      course: 'Stage',
      car: 'VW Polo 9N3',
      conditions: 'Clear',
      timeSeconds: 92.4567,
      penaltySeconds: 5,
    });
    expect(parsed).toEqual({
      name: 'Entebbe Ace',
      course: 'Stage',
      car: 'VW Polo 9N3',
      conditions: 'Clear',
      timeSeconds: 92.457,
      penaltySeconds: 5,
    });

    expect(() => parseRallySubmission({ course: 'Invalid', timeSeconds: 50 })).toThrow();
    expect(() => parseRallySubmission({ course: 'Circuit', timeSeconds: -1 })).toThrow();
    expect(() => parseRallySubmission({ course: 'Circuit', timeSeconds: 50, penaltySeconds: -5 })).toThrow();

    const mk = (id: string, timeSeconds: number, createdAt: string): RallyTimeEntry => ({
      id,
      name: id,
      course: 'Circuit',
      car: 'Subaru Forester XT',
      conditions: 'Clear',
      timeSeconds,
      penaltySeconds: 0,
      createdAt,
    });

    const ranked = rankRallyTimes([
      mk('slow', 120.5, '2026-12-27T01:00:00.000Z'),
      mk('fast-late', 95.2, '2026-12-27T02:00:00.000Z'),
      mk('fast-early', 95.2, '2026-12-27T01:00:00.000Z'),
    ]);
    expect(ranked.map((e) => e.id)).toEqual(['fast-early', 'fast-late', 'slow']);
  });

  it('serves and accepts rally leaderboard entries via API route with memory fallback', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', '');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', '');

    const bad = await POST(
      new Request('http://localhost/api/rally-leaderboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ course: 'Nope', timeSeconds: 0 }),
      })
    );
    expect(bad.status).toBe(400);

    const created = await POST(
      new Request('http://localhost/api/rally-leaderboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Test Driver',
          course: 'Circuit',
          car: 'Subaru Forester XT',
          conditions: 'Dry',
          timeSeconds: 88.5,
          penaltySeconds: 0,
        }),
      })
    );
    expect(created.status).toBe(201);
    const body = (await created.json()) as { entry: RallyTimeEntry; entries: RallyTimeEntry[] };
    expect(body.entry.name).toBe('Test Driver');
    expect(body.entries.some((e) => e.id === body.entry.id)).toBe(true);

    const fetched = await GET(new Request('http://localhost/api/rally-leaderboard?course=Circuit'));
    expect(fetched.status).toBe(200);
    const list = (await fetched.json()) as { entries: RallyTimeEntry[] };
    expect(list.entries.some((e) => e.id === body.entry.id)).toBe(true);
  });
});
