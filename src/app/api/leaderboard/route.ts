import { NextResponse } from 'next/server';

export interface LeaderboardEntry {
  id: string;
  name: string;
  score: number;
  distanceMeters: number;
  seedsCollected: number;
  zone: string;
  createdAt: string;
}

const SEED_ENTRIES: LeaderboardEntry[] = [
  {
    id: 'seed-1',
    name: 'Ranger A. Whyte',
    score: 1420,
    distanceMeters: 640,
    seedsCollected: 28,
    zone: 'Tarzan Rainforest',
    createdAt: '2026-12-01T09:00:00Z',
  },
  {
    id: 'seed-2',
    name: 'Lake Victoria Guide',
    score: 980,
    distanceMeters: 480,
    seedsCollected: 18,
    zone: 'Lake Victoria Shore',
    createdAt: '2026-12-05T14:20:00Z',
  },
  {
    id: 'seed-3',
    name: 'Entebbe Birder',
    score: 645,
    distanceMeters: 315,
    seedsCollected: 12,
    zone: 'Medicinal Garden',
    createdAt: '2026-12-10T11:45:00Z',
  },
];

// In-memory store per serverless instance (merged with client localStorage on frontend)
let entries: LeaderboardEntry[] = [...SEED_ENTRIES];

export async function GET() {
  const sorted = [...entries].sort((a, b) => b.score - a.score).slice(0, 10);
  return NextResponse.json({ entries: sorted });
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Partial<LeaderboardEntry>;
    const name = String(body.name || 'Botanical Explorer').trim().slice(0, 24) || 'Explorer';
    const score = Math.max(0, Math.floor(Number(body.score) || 0));
    const distanceMeters = Math.max(0, Math.floor(Number(body.distanceMeters) || 0));
    const seedsCollected = Math.max(0, Math.floor(Number(body.seedsCollected) || 0));
    const zone = String(body.zone || 'Main Gate').slice(0, 32);

    const record: LeaderboardEntry = {
      id: `run-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name,
      score,
      distanceMeters,
      seedsCollected,
      zone,
      createdAt: new Date().toISOString(),
    };

    entries = [...entries, record].sort((a, b) => b.score - a.score).slice(0, 20);
    return NextResponse.json({ entry: record, entries: entries.slice(0, 10) }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Invalid leaderboard payload' }, { status: 400 });
  }
}
