import type { WardrobePreset } from '@/lib/character/rangerExpressions';
import type { ZoneId } from '@/lib/gis/types';

export type PresenceTransport = 'supabase' | 'hybrid' | 'offline';

export interface RemotePlayerState {
  id: string;
  name: string;
  wardrobe: WardrobePreset;
  mode: 'tour' | 'runner';
  x: number;
  y: number;
  z: number;
  heading: number;
  edgeId: string;
  zoneId: ZoneId;
  speed: number;
  isJumping: boolean;
  isSliding: boolean;
  raceId: string | null;
  raceDistance: number;
  lastSeenAt: number;
  chatText?: string;
  chatExpiresAt?: number;
}

export interface ChatFeedItem {
  id: string;
  playerId: string;
  playerName: string;
  text: string;
  isEmote: boolean;
  timestamp: number;
}

export interface SharedRaceInvite {
  id: string;
  hostId: string;
  hostName: string;
  startAt: number; // Unix epoch ms when 3-2-1-GO finishes
  startEdgeId: string;
  startForward: boolean;
}

export interface RaceRankingRow {
  id: string;
  name: string;
  distanceMeters: number;
  isLocal: boolean;
  rank: number;
}

export const QUICK_EMOTES = [
  { id: 'wave', label: '👋 Wave', text: '👋 Hey there, fellow explorer!' },
  { id: 'monkeys', label: '🐒 Monkeys!', text: '🐒 Colobus monkeys right here!' },
  { id: 'lake', label: '🌊 Lake Shore', text: '🌊 Meet up at Lake Victoria Shore!' },
  { id: 'gate', label: '🚪 Main Gate', text: '🚪 Waiting at the Main Entry Gate!' },
] as const;

export function normalizeRoomCode(raw: string): string {
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 16);
  return cleaned || 'PUBLIC';
}

export function pruneStalePlayers(
  players: Record<string, RemotePlayerState>,
  nowMs: number,
  ttlMs = 15000
): Record<string, RemotePlayerState> {
  const next: Record<string, RemotePlayerState> = {};
  for (const [id, p] of Object.entries(players)) {
    if (nowMs - p.lastSeenAt <= ttlMs) {
      const chatExpired = p.chatExpiresAt !== undefined && nowMs > p.chatExpiresAt;
      next[id] = chatExpired ? { ...p, chatText: undefined, chatExpiresAt: undefined } : p;
    }
  }
  return next;
}

export function rankRaceParticipants(
  local: { id: string; name: string; distanceMeters: number },
  remotes: RemotePlayerState[],
  raceId: string
): RaceRankingRow[] {
  const list: Omit<RaceRankingRow, 'rank'>[] = [
    {
      id: local.id,
      name: local.name,
      distanceMeters: Math.floor(local.distanceMeters),
      isLocal: true,
    },
  ];
  for (const r of remotes) {
    if (r.raceId === raceId) {
      list.push({
        id: r.id,
        name: r.name,
        distanceMeters: Math.floor(r.raceDistance),
        isLocal: false,
      });
    }
  }
  list.sort((a, b) => b.distanceMeters - a.distanceMeters);
  return list.map((row, idx) => ({ ...row, rank: idx + 1 }));
}
