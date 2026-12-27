import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import {
  PIN_KIND_META,
  PIN_TTL_MS,
  pruneAndMergePins,
  type CommunityFieldPin,
  type CommunityPinKind,
} from '@/lib/world/communityPins';
import { getSupabaseEnvConfig } from '@/lib/leaderboard/supabaseStorage';

export const dynamic = 'force-dynamic';

// In-memory fallback when Supabase credentials are not configured (local dev / offline)
const globalPinStore = globalThis as typeof globalThis & {
  __ebgCommunityPins?: CommunityFieldPin[];
};

interface CommunityPinRow {
  id: string;
  kind: CommunityPinKind;
  label: string;
  note: string;
  author: string;
  x: number;
  z: number;
  lat: number;
  lon: number;
  created_at: number;
  expires_at: number;
}

function getMemoryPins(now = Date.now()): CommunityFieldPin[] {
  const pruned = pruneAndMergePins([], globalPinStore.__ebgCommunityPins ?? [], now);
  globalPinStore.__ebgCommunityPins = pruned;
  return pruned;
}

function getSupabaseClient() {
  const config = getSupabaseEnvConfig();
  if (!config) return null;
  return createClient(config.url, config.key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function listPins(now = Date.now()): Promise<CommunityFieldPin[]> {
  const supabase = getSupabaseClient();
  if (!supabase) return getMemoryPins(now);
  try {
    const { data, error } = await supabase
      .from('community_pins')
      .select('id, kind, label, note, author, x, z, lat, lon, created_at, expires_at')
      .gt('expires_at', now)
      .order('created_at', { ascending: false })
      .limit(30);
    if (error) {
      console.error('[pins] Supabase read failed, falling back to memory:', error.message);
      return getMemoryPins(now);
    }
    const rows = (data ?? []) as CommunityPinRow[];
    const mapped: CommunityFieldPin[] = rows.map((r) => ({
      id: r.id,
      kind: r.kind,
      label: r.label,
      note: r.note,
      author: r.author,
      x: Number(r.x),
      z: Number(r.z),
      lat: Number(r.lat),
      lon: Number(r.lon),
      createdAt: Number(r.created_at),
      expiresAt: Number(r.expires_at),
    }));
    return pruneAndMergePins([], mapped, now);
  } catch (err) {
    console.error('[pins] Supabase read error, falling back to memory:', err);
    return getMemoryPins(now);
  }
}

export async function GET() {
  return NextResponse.json(
    { pins: await listPins() },
    { status: 200, headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Partial<CommunityFieldPin>;
    const kind = body.kind as CommunityPinKind;
    if (!kind || !(kind in PIN_KIND_META)) {
      return NextResponse.json({ error: 'Invalid pin kind' }, { status: 400 });
    }
    if (
      typeof body.x !== 'number' ||
      typeof body.z !== 'number' ||
      !Number.isFinite(body.x) ||
      !Number.isFinite(body.z)
    ) {
      return NextResponse.json({ error: 'Invalid coordinates' }, { status: 400 });
    }
    const now = Date.now();
    const meta = PIN_KIND_META[kind];
    const pin: CommunityFieldPin = {
      id: typeof body.id === 'string' && body.id.length > 4 ? body.id.slice(0, 48) : `pin-${now}`,
      kind,
      label: `${meta.icon} ${meta.title}`,
      note: (typeof body.note === 'string' ? body.note.trim().slice(0, 90) : '') || meta.defaultNote,
      author:
        (typeof body.author === 'string' ? body.author.trim().slice(0, 20) : '') || 'Explorer',
      x: Number(body.x.toFixed(2)),
      z: Number(body.z.toFixed(2)),
      lat: Number((Number(body.lat) || 0.06307).toFixed(6)),
      lon: Number((Number(body.lon) || 32.47772).toFixed(6)),
      createdAt: typeof body.createdAt === 'number' ? body.createdAt : now,
      expiresAt: now + PIN_TTL_MS,
    };

    const supabase = getSupabaseClient();
    if (supabase) {
      const { error } = await supabase.from('community_pins').insert({
        id: pin.id,
        kind: pin.kind,
        label: pin.label,
        note: pin.note,
        author: pin.author,
        x: pin.x,
        z: pin.z,
        lat: pin.lat,
        lon: pin.lon,
        created_at: pin.createdAt,
        expires_at: pin.expiresAt,
      });
      if (error) {
        console.error('[pins] Supabase insert failed, falling back to memory:', error.message);
      } else {
        return NextResponse.json(
          { pin, pins: await listPins(now) },
          { status: 201, headers: { 'Cache-Control': 'no-store' } }
        );
      }
    }

    const merged = pruneAndMergePins(getMemoryPins(now), [pin], now);
    globalPinStore.__ebgCommunityPins = merged;
    return NextResponse.json(
      { pin, pins: merged },
      { status: 201, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch {
    return NextResponse.json({ error: 'Malformed JSON' }, { status: 400 });
  }
}
