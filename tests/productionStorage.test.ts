import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import * as runner from '@/app/api/leaderboard/route';
import * as rally from '@/app/api/rally-leaderboard/route';
import * as pins from '@/app/api/pins/route';

const url = 'http://localhost/api/';
const routes = [
  { table: 'leaderboard_entries', api: runner, list: 'entries',
    body: { name: 'Test', score: 100, distanceMeters: 50, seedsCollected: 2, zone: 'Main Gate' } },
  { table: 'rally_times', api: rally, list: 'entries',
    body: { name: 'Test', course: 'Circuit', timeSeconds: 85 } },
  { table: 'community_pins', api: pins, list: 'pins',
    body: { id: 'pin-test', kind: 'bird', x: 2, z: 3 } },
];
const post = (body: unknown) => new Request(url, { method: 'POST', body: JSON.stringify(body) });
const http = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.stubGlobal('fetch', http);
  vi.stubEnv('VERCEL', '1');
  vi.stubEnv('LEADERBOARD_STORAGE', undefined);
  for (const prefix of ['', 'NEXT_PUBLIC_']) {
    for (const key of ['URL', 'PUBLISHABLE_KEY', 'ANON_KEY', 'SECRET_KEY', 'SERVICE_ROLE_KEY']) {
      vi.stubEnv(prefix + 'SUPABASE_' + key, undefined);
    }
  }
});

afterEach(() => {
  http.mockReset();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

function configure() {
  vi.stubEnv('SUPABASE_URL', 'https://test.invalid');
  vi.stubEnv('SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_test');
}

it.each(routes)('$table refuses missing or incomplete hosted configuration', async ({ api, body }) => {
  for (const value of [undefined, 'https://test.invalid']) {
    vi.stubEnv('SUPABASE_URL', value);
    expect((await api.GET(new Request(url))).status).toBe(503);
    expect((await api.POST(post(body))).status).toBe(503);
    expect((await api.POST(post(null))).status).toBe(400);
  }
  expect(http).not.toHaveBeenCalled();
});

it.each(routes)('$table reports rejected database reads and writes', async ({ api, body }) => {
  configure();
  http.mockImplementation(async () => Response.json({ message: 'permission denied' }, { status: 403 }));
  expect((await api.POST(post(body))).status).toBe(503);
  const read = await api.GET(new Request(url));
  expect(read.status).toBe(503);
  expect(read.headers.get('cache-control')).toBe('no-store');
  expect(http).toHaveBeenCalledTimes(2);
});

it.each(routes)('$table preserves a committed write across a failed refresh', async ({ api, body, list, table }) => {
  configure();
  const records: unknown[] = [];
  http.mockImplementation(async (input, init) => {
    expect(new URL(String(input)).pathname).toBe('/rest/v1/' + table);
    if (init?.method === 'POST') {
      records.push(JSON.parse(String(init.body)));
      return new Response(null, { status: 201 });
    }
    if (http.mock.calls.length === 2) return Response.json({ message: 'offline' }, { status: 403 });
    return Response.json(records);
  });
  const saved = await api.POST(post(body));
  expect(saved.status).toBe(201);
  const receipt = await saved.json();
  expect(receipt.refreshFailed).toBe(true);
  const read = await api.GET(new Request(url));
  expect(read.status).toBe(200);
  expect((await read.json())[list]).toEqual([receipt.entry ?? receipt.pin]);
  expect(records).toHaveLength(1);
});
