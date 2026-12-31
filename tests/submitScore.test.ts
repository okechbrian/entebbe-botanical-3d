import { afterEach, describe, expect, it, vi } from 'vitest';
import { submitScore } from '@/lib/runner/submitScore';

const payload = { name: 'Test Ranger', score: 120, distanceMeters: 20, seedsCollected: 4, zone: 'Main Gate' };
const entry = { ...payload, id: 'test-run', createdAt: '2026-12-17T00:00:00Z' };
afterEach(() => vi.unstubAllGlobals());

describe('score submission confirmation', () => {
  it('posts the run and returns the confirmed leaderboard', async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ entry, entries: [entry] }, { status: 201 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(submitScore(payload)).resolves.toEqual([entry]);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual(payload);
  });

  it('keeps a confirmed save when the rankings cannot refresh', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({
      entry, entries: [], refreshFailed: true,
    }, { status: 201 })));
    await expect(submitScore(payload)).resolves.toBeNull();
  });

  it.each([
    [500, { entry, entries: [entry] }],
    [200, { entries: [] }],
    [201, { entry: { ...entry, score: 999 }, entries: [] }],
    [201, { entry }],
  ])('rejects HTTP %s without a matching confirmation', async (status, body) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(body, { status })));
    await expect(submitScore(payload)).rejects.toThrow();
  });

  it('allows retry after network failure and malformed JSON', async () => {
    const fetchMock = vi.fn()
      .mockRejectedValueOnce(new TypeError('offline'))
      .mockResolvedValueOnce(new Response('invalid json', { status: 201 }))
      .mockResolvedValueOnce(Response.json({ entry, entries: [entry] }, { status: 201 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(submitScore(payload)).rejects.toThrow('offline');
    await expect(submitScore(payload)).rejects.toThrow();
    await expect(submitScore(payload)).resolves.toEqual([entry]);
  });
});
