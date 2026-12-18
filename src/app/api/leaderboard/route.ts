import { NextResponse } from 'next/server';
import { leaderboardStore } from '@/lib/leaderboard/storage';
import { parseSubmission } from '@/lib/leaderboard/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'no-store' };

function unavailable(error: unknown) {
  console.error('[leaderboard] Persistent storage unavailable:', error);
  return NextResponse.json(
    { error: 'Leaderboard storage is unavailable. Please try again later.' },
    { status: 503, headers }
  );
}

export async function GET() {
  try {
    return NextResponse.json({ entries: await leaderboardStore().list() }, { headers });
  } catch (error) {
    return unavailable(error);
  }
}

export async function POST(request: Request) {
  let submission;
  try {
    submission = parseSubmission(await request.json());
  } catch {
    return NextResponse.json({ error: 'Invalid leaderboard payload' }, { status: 400, headers });
  }
  try {
    return NextResponse.json(await leaderboardStore().add(submission), { status: 201, headers });
  } catch (error) {
    return unavailable(error);
  }
}
