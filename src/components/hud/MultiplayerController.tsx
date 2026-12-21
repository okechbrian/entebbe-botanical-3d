'use client';

import { useEffect, useRef, useState } from 'react';
import {
  Flag,
  MessageCircle,
  Navigation,
  Radio,
  Send,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { getZoneById } from '@/lib/gis/data';
import { GardenPresenceClient } from '@/lib/multiplayer/gardenPresence';
import {
  QUICK_EMOTES,
  rankRaceParticipants,
  type ChatFeedItem,
  type SharedRaceInvite,
} from '@/lib/multiplayer/types';
import { useGardenStore } from '@/lib/store/useGardenStore';
import { soundscape } from '@/lib/audio/soundscape';

export function MultiplayerController() {
  const playerId = useGardenStore((s) => s.playerId);
  const playerName = useGardenStore((s) => s.playerName);
  const roomCode = useGardenStore((s) => s.roomCode);
  const presenceTransport = useGardenStore((s) => s.presenceTransport);
  const remotePlayers = useGardenStore((s) => s.remotePlayers);
  const chatMessages = useGardenStore((s) => s.chatMessages);
  const localChatBubble = useGardenStore((s) => s.localChatBubble);
  const isSocialOpen = useGardenStore((s) => s.isSocialOpen);
  const activeRace = useGardenStore((s) => s.activeRace);
  const worldX = useGardenStore((s) => s.worldX);
  const worldZ = useGardenStore((s) => s.worldZ);
  const distanceMeters = useGardenStore((s) => s.distanceMeters);

  const setSocialOpen = useGardenStore((s) => s.setSocialOpen);
  const setPlayerName = useGardenStore((s) => s.setPlayerName);
  const setRoomCode = useGardenStore((s) => s.setRoomCode);
  const navigateToWorldPoint = useGardenStore((s) => s.navigateToWorldPoint);
  const joinSharedRace = useGardenStore((s) => s.joinSharedRace);
  const clearSharedRace = useGardenStore((s) => s.clearSharedRace);

  const clientRef = useRef<GardenPresenceClient | null>(null);
  const [nameDraft, setNameDraft] = useState(playerName);
  const [roomDraft, setRoomDraft] = useState(roomCode);
  const [chatInput, setChatInput] = useState('');
  const [pendingRaceBanner, setPendingRaceBanner] = useState<SharedRaceInvite | null>(null);
  const [raceCountdownSec, setRaceCountdownSec] = useState<number>(0);

  // Connect & maintain live room presence
  useEffect(() => {
    const client = new GardenPresenceClient({
      onTransportChange: (t) => useGardenStore.getState().setPresenceTransport(t),
      onRemoteState: (p) => useGardenStore.getState().upsertRemotePlayer(p),
      onRemoteLeave: (pid) => useGardenStore.getState().removeRemotePlayer(pid),
      onChatMessage: (msg) => useGardenStore.getState().appendChatMessage(msg),
      onRaceInvite: (race) => {
        if (race.hostId !== useGardenStore.getState().playerId) {
          setPendingRaceBanner(race);
          soundscape.playTurn();
        }
      },
    });
    client.connect(roomCode, playerId);
    clientRef.current = client;

    let tick = 0;
    // Broadcast compact player pose at ~6 Hz over Realtime/BroadcastChannel + every ~1.6s over HTTP fallback
    const syncTimer = window.setInterval(() => {
      tick += 1;
      const s = useGardenStore.getState();
      const speed =
        s.isPaused
          ? 0
          : s.mode === 'runner'
            ? s.runnerState === 'playing'
              ? s.runnerSpeed
              : 0
            : s.tourSpeed;

      client.broadcastState(
        {
          id: s.playerId,
          name: s.playerName,
          wardrobe: s.wardrobe,
          mode: s.mode,
          x: Number(s.worldX.toFixed(2)),
          y: Number(s.worldY.toFixed(2)),
          z: Number(s.worldZ.toFixed(2)),
          heading: Number(s.heading.toFixed(3)),
          edgeId: s.currentEdgeId,
          zoneId: s.currentZoneId,
          speed: Number(speed.toFixed(1)),
          isJumping: s.expression === 'jump_thrill',
          isSliding: false,
          raceId: s.activeRace?.id ?? null,
          raceDistance: Math.floor(s.distanceMeters),
          lastSeenAt: Date.now(),
          chatText:
            s.localChatBubble && s.localChatBubble.expiresAt > Date.now()
              ? s.localChatBubble.text
              : undefined,
          chatExpiresAt: s.localChatBubble?.expiresAt,
        },
        tick % 10 === 1
      );

      if (tick % 18 === 0) {
        s.pruneRemotePlayers();
      }
    }, 160);

    return () => {
      window.clearInterval(syncTimer);
      client.disconnect();
      clientRef.current = null;
    };
  }, [roomCode, playerId]);

  // Shared Trail Race 3-2-1-GO countdown ticker
  useEffect(() => {
    if (!activeRace) {
      setRaceCountdownSec(0);
      return;
    }
    const timer = window.setInterval(() => {
      const remainingMs = activeRace.startAt - Date.now();
      if (remainingMs > 0) {
        setRaceCountdownSec(Math.ceil(remainingMs / 1000));
      } else {
        setRaceCountdownSec(0);
        const s = useGardenStore.getState();
        if (s.isPaused && s.mode === 'runner' && s.runnerState === 'playing') {
          useGardenStore.setState({ isPaused: false });
          soundscape.playPowerUp();
        }
      }
    }, 150);
    return () => window.clearInterval(timer);
  }, [activeRace]);

  const sendMessage = (text: string, isEmote = false) => {
    const clean = text.trim().slice(0, 80);
    if (!clean) return;
    const s = useGardenStore.getState();
    const msg: ChatFeedItem = {
      id: `msg-${s.playerId}-${Date.now()}`,
      playerId: s.playerId,
      playerName: s.playerName,
      text: clean,
      isEmote,
      timestamp: Date.now(),
    };
    s.appendChatMessage(msg);
    s.setLocalChatBubble(clean);
    clientRef.current?.sendChat(msg);
    soundscape.playSeedPickup();
  };

  const handleLaunchSharedRace = () => {
    const s = useGardenStore.getState();
    const race: SharedRaceInvite = {
      id: `race-${Date.now()}`,
      hostId: s.playerId,
      hostName: s.playerName,
      startAt: Date.now() + 3400,
      startEdgeId: s.currentEdgeId,
      startForward: s.forward,
    };
    clientRef.current?.sendRaceInvite(race);
    joinSharedRace(race);
    sendMessage('🏁 Started a Shared Trail Race! Join now!', true);
  };

  const remoteList = Object.values(remotePlayers).sort(
    (a, b) =>
      Math.hypot(a.x - worldX, a.z - worldZ) - Math.hypot(b.x - worldX, b.z - worldZ)
  );

  const raceRankings = activeRace
    ? rankRaceParticipants(
        { id: playerId, name: playerName, distanceMeters },
        remoteList,
        activeRace.id
      )
    : [];

  return (
    <>
      {/* Local Player Self Chat Bubble Feedback */}
      {localChatBubble && (
        <div className="pointer-events-none fixed bottom-24 left-1/2 z-30 -translate-x-1/2 rounded-full border border-sky-300/60 bg-white/95 px-4 py-1.5 text-xs font-bold text-slate-900 shadow-2xl">
          {localChatBubble.text}
        </div>
      )}

      {/* Incoming Shared Trail Race Invitation Toast */}
      {pendingRaceBanner && (!activeRace || activeRace.id !== pendingRaceBanner.id) && (
        <div className="pointer-events-auto fixed left-1/2 top-20 z-40 flex w-[92vw] max-w-sm -translate-x-1/2 items-center justify-between gap-2 rounded-2xl border border-amber-300/50 bg-emerald-950/95 px-4 py-2.5 shadow-2xl backdrop-blur-xl">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
              <Flag className="h-3.5 w-3.5" />
              Shared Trail Race!
            </div>
            <div className="truncate text-[11px] text-emerald-100">
              {pendingRaceBanner.hostName} started a live race!
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                joinSharedRace(pendingRaceBanner);
                setPendingRaceBanner(null);
              }}
              className="cursor-pointer rounded-xl bg-amber-400 px-3 py-1.5 text-xs font-bold text-amber-950 hover:bg-amber-300"
            >
              Join Race
            </button>
            <button
              type="button"
              onClick={() => setPendingRaceBanner(null)}
              className="cursor-pointer rounded-lg p-1 text-emerald-200 hover:bg-white/10"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Synchronized 3-2-1-GO! Shared Race Countdown Overlay */}
      {activeRace && raceCountdownSec > 0 && (
        <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-black/35 backdrop-blur-[2px]">
          <div className="rounded-3xl border border-amber-300/60 bg-emerald-950/90 px-10 py-6 text-center shadow-2xl">
            <div className="text-xs font-semibold uppercase tracking-widest text-amber-300">
              Shared Garden Trail Race
            </div>
            <div className="mt-1 font-mono text-6xl font-black text-white">
              {raceCountdownSec}
            </div>
            <div className="mt-1 text-xs text-emerald-200">Get ready to sprint!</div>
          </div>
        </div>
      )}

      {/* Live Shared Race Rank Pill */}
      {activeRace && raceCountdownSec === 0 && (
        <div className="pointer-events-auto fixed right-3 top-20 z-30 w-48 rounded-2xl border border-amber-300/45 bg-emerald-950/90 p-2.5 text-xs shadow-xl backdrop-blur-md sm:right-64">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-300">
              <Trophy className="h-3 w-3" /> Live Race
            </span>
            <button
              type="button"
              onClick={clearSharedRace}
              className="cursor-pointer text-emerald-200 hover:text-white"
              title="Leave Race HUD"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="mt-1.5 space-y-1">
            {raceRankings.slice(0, 4).map((r) => (
              <div
                key={r.id}
                className={`flex items-center justify-between rounded-lg px-2 py-0.5 text-[11px] ${
                  r.isLocal ? 'bg-amber-400/20 font-bold text-amber-100' : 'text-emerald-100/85'
                }`}
              >
                <span className="truncate">
                  #{r.rank} {r.isLocal ? 'You' : r.name}
                </span>
                <span className="font-mono">{r.distanceMeters}m</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Garden Social, Meet Up & Live Chat Drawer */}
      {isSocialOpen && (
        <aside className="pointer-events-auto fixed bottom-4 left-3 top-20 z-40 flex w-84 max-w-[calc(100vw-1.5rem)] flex-col overflow-hidden rounded-3xl border border-rose-300/30 bg-slate-950/94 shadow-2xl backdrop-blur-xl sm:left-4">
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-rose-400" />
              <div>
                <h2 className="text-sm font-semibold text-white">
                  Garden Explorers ({remoteList.length + 1})
                </h2>
                <div className="flex items-center gap-1.5 text-[10px] text-emerald-300">
                  <Radio className="h-2.5 w-2.5 animate-pulse" />
                  <span>
                    {presenceTransport === 'supabase'
                      ? 'Supabase Realtime WebSocket'
                      : 'Live Sync'}{' '}
                    · Room {roomCode}
                  </span>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSocialOpen(false)}
              className="cursor-pointer rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 space-y-3.5 overflow-y-auto p-3.5 text-xs">
            {/* Profile Name & Group Room Code */}
            <div className="grid grid-cols-2 gap-2">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setPlayerName(nameDraft);
                }}
              >
                <label className="text-[10px] font-semibold uppercase text-slate-400">
                  Your Name
                </label>
                <input
                  type="text"
                  value={nameDraft}
                  maxLength={20}
                  onChange={(e) => setNameDraft(e.target.value)}
                  onBlur={() => setPlayerName(nameDraft)}
                  className="mt-1 w-full rounded-xl border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs text-white focus:border-rose-400 focus:outline-none"
                />
              </form>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setRoomCode(roomDraft);
                }}
              >
                <label className="text-[10px] font-semibold uppercase text-slate-400">
                  Room Code
                </label>
                <input
                  type="text"
                  value={roomDraft}
                  maxLength={16}
                  onChange={(e) => setRoomDraft(e.target.value.toUpperCase())}
                  onBlur={() => setRoomCode(roomDraft)}
                  className="mt-1 w-full rounded-xl border border-white/15 bg-white/5 px-2.5 py-1.5 font-mono text-xs text-emerald-200 focus:border-emerald-400 focus:outline-none"
                />
              </form>
            </div>

            {/* Launch Shared Live Trail Race */}
            <button
              type="button"
              onClick={handleLaunchSharedRace}
              className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-400 py-2.5 text-xs font-bold text-slate-950 shadow-lg transition hover:brightness-110"
            >
              <Flag className="h-4 w-4" />
              Start Shared Trail Race (3-2-1-GO!)
            </button>

            {/* Quick Emotes & Meetup Presets */}
            <div>
              <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Quick Wave &amp; Meetup Signals
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {QUICK_EMOTES.map((em) => (
                  <button
                    key={em.id}
                    type="button"
                    onClick={() => sendMessage(em.text, true)}
                    className="cursor-pointer rounded-xl border border-white/10 bg-white/5 px-2.5 py-1.5 text-left text-[11px] font-medium text-emerald-100 transition hover:border-sky-400/50 hover:bg-sky-500/20"
                  >
                    {em.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Online Explorers Around the Gardens */}
            <div>
              <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Nearby Explorers ({remoteList.length})
              </div>
              {remoteList.length === 0 ? (
                <div className="rounded-2xl border border-white/10 bg-white/5 p-3 text-[11px] leading-relaxed text-slate-300">
                  No other explorers in room <strong className="text-white">{roomCode}</strong> yet.
                  Open a second tab or share this URL + Room Code with a friend to meet live in the
                  gardens!
                </div>
              ) : (
                <div className="space-y-2">
                  {remoteList.map((p) => {
                    const dist = Math.round(Math.hypot(p.x - worldX, p.z - worldZ));
                    const zoneName = getZoneById(p.zoneId).shortName;
                    return (
                      <div
                        key={p.id}
                        className="rounded-2xl border border-rose-400/25 bg-white/5 p-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="truncate font-semibold text-white">{p.name}</div>
                            <div className="text-[10px] text-emerald-200/80">
                              {dist} m away · {zoneName} ·{' '}
                              {p.mode === 'runner' ? 'Running' : 'Touring'}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              navigateToWorldPoint(p.x, p.z, p.name);
                              setSocialOpen(false);
                            }}
                            className="flex shrink-0 cursor-pointer items-center gap-1 rounded-xl bg-sky-500/25 px-2.5 py-1.5 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/40"
                          >
                            <Navigation className="h-3 w-3" />
                            Meet Up
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Live Nearby Chat Feed */}
            <div>
              <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                <MessageCircle className="h-3 w-3" />
                Live Garden Chat
              </div>
              <div className="max-h-36 space-y-1.5 overflow-y-auto rounded-2xl border border-white/10 bg-black/35 p-2.5">
                {chatMessages.length === 0 ? (
                  <p className="text-[11px] text-slate-400">
                    Say hi! Messages appear as live speech bubbles above your 3D ranger.
                  </p>
                ) : (
                  chatMessages.map((m) => (
                    <div key={m.id} className="text-[11px] leading-snug">
                      <span className="font-semibold text-rose-300">{m.playerName}: </span>
                      <span className="text-slate-100">{m.text}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Open Short Text Chat Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!chatInput.trim()) return;
              sendMessage(chatInput, false);
              setChatInput('');
            }}
            className="flex gap-2 border-t border-white/10 bg-black/30 p-3"
          >
            <input
              type="text"
              value={chatInput}
              maxLength={80}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Say hi to nearby explorers..."
              className="flex-1 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-white placeholder:text-slate-400 focus:border-sky-400 focus:outline-none"
            />
            <button
              type="submit"
              className="flex cursor-pointer items-center justify-center rounded-xl bg-sky-500 px-3 py-1.5 text-slate-950 hover:bg-sky-400"
              title="Send Chat Bubble"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        </aside>
      )}
    </>
  );
}
