import { NextResponse } from 'next/server';
import {
  PIN_KIND_META,
  PIN_TTL_MS,
  pruneAndMergePins,
  type CommunityFieldPin,
  type CommunityPinKind,
} from '@/lib/world/communityPins';

export const dynamic = 'force-dynamic';

// Shared in-memory live room pin board (works identically on dev + Vercel with zero external DB setup)
const globalPinStore = globalThis as typeof globalThis & {
  __ebgCommunityPins?: CommunityFieldPin[];
};

function getPins(): CommunityFieldPin[] {
  const now = Date.now();
  const pruned = pruneAndMergePins([], globalPinStore.__ebgCommunityPins ?? [], now);
  globalPinStore.__ebgCommunityPins = pruned;
  return pruned;
}

export async function GET() {
  return NextResponse.json(
    { pins: getPins() },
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

    const merged = pruneAndMergePins(getPins(), [pin], now);
    globalPinStore.__ebgCommunityPins = merged;
    return NextResponse.json(
      { pin, pins: merged },
      { status: 201, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch {
    return NextResponse.json({ error: 'Malformed JSON' }, { status: 400 });
  }
}
