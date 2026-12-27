import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getSupabaseEnvConfig } from '@/lib/leaderboard/supabaseStorage';
import {
  parseRallySubmission,
  rankRallyTimes,
  type RallyCourse,
  type RallyTimeEntry,
} from '@/lib/leaderboard/rallyTypes';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'no-store' };

interface RallyRow {
  id: string;
  name: string;
  course: RallyCourse;
  car: string;
  conditions: string;
  time_seconds: number;
  penalty_seconds: number;
  created_at: string;
}

const globalRallyMem = globalThis as typeof globalThis & {
  __ebgRallyTimes?: RallyTimeEntry[];
};

function getClient() {
  const cfg = getSupabaseEnvConfig();
  if (!cfg) return null;
  return createClient(cfg.url, cfg.key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function mapRow(r: RallyRow): RallyTimeEntry {
  return {
    id: r.id,
    name: r.name,
    course: r.course,
    car: r.car,
    conditions: r.conditions,
    timeSeconds: Number(r.time_seconds),
    penaltySeconds: Number(r.penalty_seconds),
    createdAt: new Date(r.created_at).toISOString(),
  };
}

async function listEntries(course?: RallyCourse): Promise<RallyTimeEntry[]> {
  const client = getClient();
  if (!client) {
    const all = globalRallyMem.__ebgRallyTimes ?? [];
    const filtered = course ? all.filter((e) => e.course === course) : all;
    return rankRallyTimes(filtered, 15);
  }
  let query = client
    .from('rally_times')
    .select('id, name, course, car, conditions, time_seconds, penalty_seconds, created_at')
    .order('time_seconds', { ascending: true })
    .order('created_at', { ascending: true })
    .limit(15);

  if (course) {
    query = query.eq('course', course);
  }

  const { data, error } = await query;
  if (error) {
    throw new Error(`Supabase rally leaderboard query failed: ${error.message}`);
  }
  return rankRallyTimes(((data ?? []) as RallyRow[]).map(mapRow), 15);
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const rawCourse = searchParams.get('course');
  const course =
    rawCourse === 'Circuit' || rawCourse === 'Stage' ? rawCourse : undefined;

  try {
    return NextResponse.json({ entries: await listEntries(course) }, { headers });
  } catch (error) {
    console.error('[rally-leaderboard] Unavailable:', error);
    return NextResponse.json(
      { error: 'Rally leaderboard is temporarily unavailable.' },
      { status: 503, headers }
    );
  }
}

export async function POST(request: Request) {
  let submission;
  try {
    submission = parseRallySubmission(await request.json());
  } catch {
    return NextResponse.json({ error: 'Invalid rally time payload' }, { status: 400, headers });
  }

  const entry: RallyTimeEntry = {
    ...submission,
    id: `rally-${randomUUID()}`,
    createdAt: new Date().toISOString(),
  };

  try {
    const client = getClient();
    if (!client) {
      globalRallyMem.__ebgRallyTimes = rankRallyTimes(
        [...(globalRallyMem.__ebgRallyTimes ?? []), entry],
        50
      );
      return NextResponse.json(
        { entry, entries: await listEntries(entry.course) },
        { status: 201, headers }
      );
    }

    const { error } = await client.from('rally_times').insert({
      id: entry.id,
      name: entry.name,
      course: entry.course,
      car: entry.car,
      conditions: entry.conditions,
      time_seconds: entry.timeSeconds,
      penalty_seconds: entry.penaltySeconds,
      created_at: entry.createdAt,
    });

    if (error) {
      throw new Error(`Supabase rally insert failed: ${error.message}`);
    }

    return NextResponse.json(
      { entry, entries: await listEntries(entry.course) },
      { status: 201, headers }
    );
  } catch (error) {
    console.error('[rally-leaderboard] Save failed:', error);
    return NextResponse.json(
      { error: 'Rally leaderboard is temporarily unavailable.' },
      { status: 503, headers }
    );
  }
}
