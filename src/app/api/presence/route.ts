import { NextResponse } from 'next/server';
import {
  normalizeRoomCode,
  type ChatFeedItem,
  type RemotePlayerState,
  type SharedRaceInvite,
} from '@/lib/multiplayer/types';

interface RoomBucket {
  players: Map<string, RemotePlayerState>;
  messages: ChatFeedItem[];
  race: SharedRaceInvite | null;
}

const rooms = new Map<string, RoomBucket>();
const PLAYER_TTL_MS = 18000;
const RACE_TTL_MS = 90000;

function getRoom(code: string): RoomBucket {
  const key = normalizeRoomCode(code);
  let bucket = rooms.get(key);
  if (!bucket) {
    bucket = { players: new Map(), messages: [], race: null };
    rooms.set(key, bucket);
  }
  const now = Date.now();
  for (const [pid, p] of bucket.players.entries()) {
    if (now - p.lastSeenAt > PLAYER_TTL_MS) bucket.players.delete(pid);
  }
  if (bucket.race && now - bucket.race.startAt > RACE_TTL_MS) {
    bucket.race = null;
  }
  return bucket;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const room = normalizeRoomCode(searchParams.get('room') || 'PUBLIC');
  const bucket = getRoom(room);
  return NextResponse.json({
    room,
    players: Array.from(bucket.players.values()),
    messages: bucket.messages.slice(-15),
    race: bucket.race,
  });
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      room?: string;
      type?: 'state' | 'chat' | 'race' | 'leave';
      player?: RemotePlayerState;
      message?: ChatFeedItem;
      race?: SharedRaceInvite;
      playerId?: string;
    };
    const room = normalizeRoomCode(body.room || 'PUBLIC');
    const bucket = getRoom(room);
    const now = Date.now();

    if (body.type === 'leave' && body.playerId) {
      bucket.players.delete(body.playerId);
    } else if (body.type === 'state' && body.player?.id) {
      const prev = bucket.players.get(body.player.id);
      bucket.players.set(body.player.id, {
        ...body.player,
        lastSeenAt: now,
        chatText: prev?.chatExpiresAt && prev.chatExpiresAt > now ? prev.chatText : body.player.chatText,
        chatExpiresAt:
          prev?.chatExpiresAt && prev.chatExpiresAt > now
            ? prev.chatExpiresAt
            : body.player.chatExpiresAt,
      });
    } else if (body.type === 'chat' && body.message?.id) {
      const msg: ChatFeedItem = {
        ...body.message,
        text: String(body.message.text || '').trim().slice(0, 80),
        timestamp: now,
      };
      if (msg.text) {
        bucket.messages = [...bucket.messages.filter((m) => m.id !== msg.id), msg].slice(-20);
        const existing = bucket.players.get(msg.playerId);
        if (existing) {
          bucket.players.set(msg.playerId, {
            ...existing,
            chatText: msg.text,
            chatExpiresAt: now + 7000,
          });
        }
      }
    } else if (body.type === 'race' && body.race?.id) {
      bucket.race = body.race;
    }

    return NextResponse.json({
      room,
      players: Array.from(bucket.players.values()),
      messages: bucket.messages.slice(-15),
      race: bucket.race,
    });
  } catch {
    return NextResponse.json({ error: 'Invalid presence payload' }, { status: 400 });
  }
}
