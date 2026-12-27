import { normalizeRoomCode, pruneStalePlayers } from '../../multiplayer/types';
import { nextCalloutId, type GardenSliceCreator, type MultiplayerSlice } from './types';

function loadPlayerName(): string {
  if (typeof window === 'undefined') return 'Explorer';
  const saved = window.localStorage.getItem('ebg_player_name');
  if (saved && saved.trim()) return saved.trim().slice(0, 20);
  const tag = Math.floor(100 + Math.random() * 900);
  const generated = `Ranger ${tag}`;
  window.localStorage.setItem('ebg_player_name', generated);
  return generated;
}

const SESSION_PLAYER_ID = `ebg-${Math.random().toString(36).slice(2, 10)}`;

export const createMultiplayerSlice: GardenSliceCreator<MultiplayerSlice> = (set) => ({
  playerId: SESSION_PLAYER_ID,
  playerName: loadPlayerName(),
  roomCode: 'PUBLIC',
  presenceTransport: 'offline',
  remotePlayers: {},
  chatMessages: [],
  localChatBubble: null,
  activeRace: null,

  setPlayerName: (rawName) => {
    const clean = rawName.trim().slice(0, 20) || 'Explorer';
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('ebg_player_name', clean);
    }
    set({ playerName: clean });
  },

  setRoomCode: (code) =>
    set({
      roomCode: normalizeRoomCode(code),
      remotePlayers: {},
      chatMessages: [],
      activeRace: null,
    }),

  setPresenceTransport: (presenceTransport) => set({ presenceTransport }),

  upsertRemotePlayer: (player) =>
    set((s) => {
      const prev = s.remotePlayers[player.id];
      const now = Date.now();
      const chatText =
        player.chatText ??
        (prev?.chatExpiresAt && prev.chatExpiresAt > now ? prev.chatText : undefined);
      const chatExpiresAt =
        player.chatExpiresAt ??
        (prev?.chatExpiresAt && prev.chatExpiresAt > now ? prev.chatExpiresAt : undefined);
      return {
        remotePlayers: {
          ...s.remotePlayers,
          [player.id]: { ...player, chatText, chatExpiresAt, lastSeenAt: now },
        },
      };
    }),

  removeRemotePlayer: (playerId) =>
    set((s) => {
      const next = { ...s.remotePlayers };
      delete next[playerId];
      return { remotePlayers: next };
    }),

  pruneRemotePlayers: () =>
    set((s) => ({
      remotePlayers: pruneStalePlayers(s.remotePlayers, Date.now(), 16000),
      localChatBubble:
        s.localChatBubble && s.localChatBubble.expiresAt <= Date.now() ? null : s.localChatBubble,
    })),

  appendChatMessage: (msg) =>
    set((s) => {
      if (s.chatMessages.some((m) => m.id === msg.id)) return s;
      const nextRemote = { ...s.remotePlayers };
      if (nextRemote[msg.playerId]) {
        nextRemote[msg.playerId] = {
          ...nextRemote[msg.playerId],
          chatText: msg.text,
          chatExpiresAt: Date.now() + 7000,
        };
      }
      return {
        chatMessages: [...s.chatMessages.slice(-17), msg],
        remotePlayers: nextRemote,
      };
    }),

  setLocalChatBubble: (text) =>
    set({ localChatBubble: { text, expiresAt: Date.now() + 7000 } }),

  joinSharedRace: (race) =>
    set({
      activeRace: race,
      mode: 'runner',
      gpsMode: 'off',
      gpsStatus: 'idle',
      currentEdgeId: race.startEdgeId,
      forward: race.startForward,
      progress: race.startForward ? 0.04 : 0.96,
      lane: 0,
      queuedTurn: null,
      runnerState: 'playing',
      runnerSpeed: 14.5,
      distanceMeters: 0,
      seedsCollected: 0,
      comboStreak: 0,
      comboMultiplier: 1,
      bonusPoints: 0,
      wildlifeDodges: 0,
      stuntsCount: 0,
      specimensCollected: 0,
      chaserRemaining: 4.5,
      cameraShake: 0,
      calloutFeed: [{ id: nextCalloutId(), text: '🐒 VERVET TROOP CHASE — GO!', tone: 'gold' }],
      score: 0,
      crashReason: null,
      isPaused: race.startAt > Date.now(),
      isSocialOpen: false,
    }),

  clearSharedRace: () => set({ activeRace: null }),
});
