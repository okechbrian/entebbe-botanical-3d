import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js';
import {
  normalizeRoomCode,
  type ChatFeedItem,
  type PresenceTransport,
  type RemotePlayerState,
  type SharedRaceInvite,
} from './types';

export interface PresenceCallbacks {
  onTransportChange: (transport: PresenceTransport) => void;
  onRemoteState: (player: RemotePlayerState) => void;
  onRemoteLeave: (playerId: string) => void;
  onChatMessage: (msg: ChatFeedItem) => void;
  onRaceInvite: (race: SharedRaceInvite) => void;
}

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/**
 * Dual-Transport Realtime Presence & Broadcast Client:
 * - Uses Supabase Realtime WebSocket channels automatically when NEXT_PUBLIC_SUPABASE_URL & key exist.
 * - Falls back seamlessly to instant same-browser BroadcastChannel + lightweight /api/presence sync
 *   so multiplayer meetups, chat bubbles, and shared races work immediately with zero paid setup.
 */
export class GardenPresenceClient {
  private supabase: SupabaseClient | null = null;
  private channel: RealtimeChannel | null = null;
  private bc: BroadcastChannel | null = null;
  private pollTimer: number | null = null;
  private room = 'PUBLIC';
  private localPlayerId = '';
  private seenMsgIds = new Set<string>();
  private seenRaceIds = new Set<string>();
  private callbacks: PresenceCallbacks;
  private transport: PresenceTransport = 'offline';

  constructor(callbacks: PresenceCallbacks) {
    this.callbacks = callbacks;
  }

  connect(roomCode: string, localPlayerId: string) {
    this.disconnect();
    this.room = normalizeRoomCode(roomCode);
    this.localPlayerId = localPlayerId;

    if (typeof window === 'undefined') return;

    if (SUPABASE_URL && SUPABASE_KEY) {
      this.connectSupabase();
    } else {
      this.connectHybridFallback();
    }
  }

  private connectSupabase() {
    try {
      this.supabase = createClient(SUPABASE_URL!, SUPABASE_KEY!, {
        realtime: { params: { eventsPerSecond: 10 } },
      });
      const ch = this.supabase.channel(`entebbe-gardens:${this.room}`, {
        config: {
          broadcast: { self: false },
          presence: { key: this.localPlayerId },
        },
      });

      ch.on('broadcast', { event: 'player_state' }, ({ payload }) => {
        const p = payload as RemotePlayerState;
        if (p?.id && p.id !== this.localPlayerId) {
          this.callbacks.onRemoteState({ ...p, lastSeenAt: Date.now() });
        }
      });

      ch.on('broadcast', { event: 'chat' }, ({ payload }) => {
        const msg = payload as ChatFeedItem;
        if (msg?.id && !this.seenMsgIds.has(msg.id)) {
          this.seenMsgIds.add(msg.id);
          this.callbacks.onChatMessage(msg);
        }
      });

      ch.on('broadcast', { event: 'race_invite' }, ({ payload }) => {
        const race = payload as SharedRaceInvite;
        if (race?.id && !this.seenRaceIds.has(race.id)) {
          this.seenRaceIds.add(race.id);
          this.callbacks.onRaceInvite(race);
        }
      });

      ch.on('presence', { event: 'leave' }, ({ key }) => {
        if (key && key !== this.localPlayerId) {
          this.callbacks.onRemoteLeave(key);
        }
      });

      ch.subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          this.transport = 'supabase';
          this.callbacks.onTransportChange('supabase');
          void ch.track({ id: this.localPlayerId, joinedAt: Date.now() });
        }
      });

      this.channel = ch;
    } catch {
      this.connectHybridFallback();
    }
  }

  private connectHybridFallback() {
    this.transport = 'hybrid';
    this.callbacks.onTransportChange('hybrid');

    // 1. Instant <5ms same-browser multi-tab sync
    if (typeof BroadcastChannel !== 'undefined') {
      this.bc = new BroadcastChannel(`entebbe-gardens:${this.room}`);
      this.bc.onmessage = (ev: MessageEvent) => {
        const data = ev.data as
          | { type: 'state'; player: RemotePlayerState }
          | { type: 'leave'; playerId: string }
          | { type: 'chat'; message: ChatFeedItem }
          | { type: 'race'; race: SharedRaceInvite };
        if (!data) return;
        if (data.type === 'state' && data.player.id !== this.localPlayerId) {
          this.callbacks.onRemoteState({ ...data.player, lastSeenAt: Date.now() });
        } else if (data.type === 'leave' && data.playerId !== this.localPlayerId) {
          this.callbacks.onRemoteLeave(data.playerId);
        } else if (data.type === 'chat' && !this.seenMsgIds.has(data.message.id)) {
          this.seenMsgIds.add(data.message.id);
          this.callbacks.onChatMessage(data.message);
        } else if (data.type === 'race' && !this.seenRaceIds.has(data.race.id)) {
          this.seenRaceIds.add(data.race.id);
          this.callbacks.onRaceInvite(data.race);
        }
      };
    }

    // 2. Cross-device lightweight HTTP snapshot poll (1.5s)
    const poll = () => {
      fetch(`/api/presence?room=${encodeURIComponent(this.room)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then(
          (
            d: {
              players?: RemotePlayerState[];
              messages?: ChatFeedItem[];
              race?: SharedRaceInvite | null;
            } | null
          ) => {
            if (!d) return;
            for (const p of d.players ?? []) {
              if (p.id !== this.localPlayerId) {
                this.callbacks.onRemoteState({ ...p, lastSeenAt: Date.now() });
              }
            }
            for (const msg of d.messages ?? []) {
              if (!this.seenMsgIds.has(msg.id) && msg.playerId !== this.localPlayerId) {
                this.seenMsgIds.add(msg.id);
                this.callbacks.onChatMessage(msg);
              }
            }
            if (d.race && !this.seenRaceIds.has(d.race.id) && d.race.startAt > Date.now() - 15000) {
              this.seenRaceIds.add(d.race.id);
              this.callbacks.onRaceInvite(d.race);
            }
          }
        )
        .catch(() => {});
    };

    poll();
    this.pollTimer = window.setInterval(poll, 1600);
  }

  broadcastState(player: RemotePlayerState, sendHttp = false) {
    if (this.transport === 'supabase' && this.channel) {
      void this.channel.send({
        type: 'broadcast',
        event: 'player_state',
        payload: player,
      });
      return;
    }
    this.bc?.postMessage({ type: 'state', player });
    if (sendHttp) {
      fetch('/api/presence', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ room: this.room, type: 'state', player }),
      }).catch(() => {});
    }
  }

  sendChat(message: ChatFeedItem) {
    this.seenMsgIds.add(message.id);
    if (this.transport === 'supabase' && this.channel) {
      void this.channel.send({
        type: 'broadcast',
        event: 'chat',
        payload: message,
      });
      return;
    }
    this.bc?.postMessage({ type: 'chat', message });
    fetch('/api/presence', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ room: this.room, type: 'chat', message }),
    }).catch(() => {});
  }

  sendRaceInvite(race: SharedRaceInvite) {
    this.seenRaceIds.add(race.id);
    if (this.transport === 'supabase' && this.channel) {
      void this.channel.send({
        type: 'broadcast',
        event: 'race_invite',
        payload: race,
      });
      return;
    }
    this.bc?.postMessage({ type: 'race', race });
    fetch('/api/presence', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ room: this.room, type: 'race', race }),
    }).catch(() => {});
  }

  disconnect() {
    if (this.pollTimer) {
      window.clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    if (this.bc) {
      if (this.localPlayerId) {
        this.bc.postMessage({ type: 'leave', playerId: this.localPlayerId });
      }
      this.bc.close();
      this.bc = null;
    }
    if (this.channel && this.supabase) {
      void this.supabase.removeChannel(this.channel);
      this.channel = null;
    }
    this.transport = 'offline';
  }
}
