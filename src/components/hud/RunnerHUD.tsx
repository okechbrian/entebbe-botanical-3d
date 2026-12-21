'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Coins,
  Flame,
  Footprints,
  Gauge,
  Magnet,
  Pause,
  Play,
  RotateCcw,
  Send,
  Shield,
  Trophy,
} from 'lucide-react';
import { getZoneById, trailGraph } from '@/lib/gis/data';
import { useGardenStore } from '@/lib/store/useGardenStore';
import type { LeaderboardEntry } from '@/lib/leaderboard/types';
import { submitScore } from '@/lib/runner/submitScore';

export function RunnerHUD() {
  const mode = useGardenStore((s) => s.mode);
  const isPaused = useGardenStore((s) => s.isPaused);
  const tourSpeed = useGardenStore((s) => s.tourSpeed);
  const plannedRoute = useGardenStore((s) => s.plannedRoute);
  const currentZoneId = useGardenStore((s) => s.currentZoneId);

  const runnerState = useGardenStore((s) => s.runnerState);
  const runnerSpeed = useGardenStore((s) => s.runnerSpeed);
  const distanceMeters = useGardenStore((s) => s.distanceMeters);
  const seedsCollected = useGardenStore((s) => s.seedsCollected);
  const comboStreak = useGardenStore((s) => s.comboStreak);
  const comboMultiplier = useGardenStore((s) => s.comboMultiplier);
  const score = useGardenStore((s) => s.score);
  const highScore = useGardenStore((s) => s.highScore);
  const crashReason = useGardenStore((s) => s.crashReason);
  const availableTurns = useGardenStore((s) => s.availableTurns);
  const queuedTurn = useGardenStore((s) => s.queuedTurn);
  const currentEdgeId = useGardenStore((s) => s.currentEdgeId);
  const progress = useGardenStore((s) => s.progress);
  const forward = useGardenStore((s) => s.forward);

  const magnetRemaining = useGardenStore((s) => s.magnetRemaining);
  const shieldRemaining = useGardenStore((s) => s.shieldRemaining);
  const surgeRemaining = useGardenStore((s) => s.surgeRemaining);
  const bonusToast = useGardenStore((s) => s.bonusToast);

  const togglePause = useGardenStore((s) => s.togglePause);
  const setTourSpeed = useGardenStore((s) => s.setTourSpeed);
  const queueTurn = useGardenStore((s) => s.queueTurn);
  const shiftLane = useGardenStore((s) => s.shiftLane);
  const triggerJump = useGardenStore((s) => s.triggerJump);
  const triggerSlide = useGardenStore((s) => s.triggerSlide);
  const startRunner = useGardenStore((s) => s.startRunner);
  const setMode = useGardenStore((s) => s.setMode);

  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [playerName, setPlayerName] = useState('');
  const [submissionStatus, setSubmissionStatus] = useState<'idle' | 'pending' | 'success' | 'error'>('idle');
  const submissionRef = useRef<AbortController | null>(null);
  const leaderboardRequestRef = useRef<AbortController | null>(null);
  const [leaderboardStatus, setLeaderboardStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');

  const refreshLeaderboard = useCallback(async () => {
    leaderboardRequestRef.current?.abort();
    const controller = new AbortController();
    leaderboardRequestRef.current = controller;
    setLeaderboardStatus('loading');
    const timeout = window.setTimeout(() => controller.abort(), 12000);
    try {
      const response = await fetch('/api/leaderboard', { cache: 'no-store', signal: controller.signal });
      if (!response.ok) throw new Error('Leaderboard unavailable');
      const data = await response.json();
      if (!Array.isArray(data.entries)) throw new Error('Invalid leaderboard');
      if (leaderboardRequestRef.current !== controller) return;
      setLeaderboard(data.entries);
      setLeaderboardStatus('ready');
    } catch {
      if (leaderboardRequestRef.current === controller) setLeaderboardStatus('error');
    } finally {
      window.clearTimeout(timeout);
      if (leaderboardRequestRef.current === controller) leaderboardRequestRef.current = null;
    }
  }, []);

  // Fetch leaderboard whenever crash modal opens
  useEffect(() => {
    setSubmissionStatus('idle');
    setLeaderboard([]);
    setLeaderboardStatus('idle');
    if (mode === 'runner' && runnerState === 'crashed') {
      void refreshLeaderboard();
    }
    return () => {
      submissionRef.current?.abort();
      submissionRef.current = null;
      leaderboardRequestRef.current?.abort();
      leaderboardRequestRef.current = null;
    };
  }, [mode, runnerState, refreshLeaderboard]);

  const handleSubmitScore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submissionRef.current || submissionStatus === 'success') return;
    const controller = new AbortController();
    submissionRef.current = controller;
    setSubmissionStatus('pending');
    const timeout = window.setTimeout(() => controller.abort(), 12000);
    const zone = getZoneById(currentZoneId).shortName;
    try {
      const entries = await submitScore(
        {
          name: playerName.trim() || 'Entebbe Explorer',
          score,
          distanceMeters: Math.floor(distanceMeters),
          seedsCollected,
          zone,
        },
        controller.signal
      );
      if (submissionRef.current !== controller) return;
      leaderboardRequestRef.current?.abort();
      leaderboardRequestRef.current = null;
      setLeaderboard(entries);
      setLeaderboardStatus('ready');
      setSubmissionStatus('success');
    } catch {
      if (submissionRef.current === controller) setSubmissionStatus('error');
    } finally {
      window.clearTimeout(timeout);
      if (submissionRef.current === controller) submissionRef.current = null;
    }
  };

  const activeEdgeLen = trailGraph.edgesById.get(currentEdgeId)?.length ?? 30;
  const remainingToJunction = (forward ? 1 - progress : progress) * activeEdgeLen;
  const nearJunction = remainingToJunction <= 20;
  const nonUturns = availableTurns.filter((t) => t.slot !== 'uturn');
  const hasFork = nearJunction && nonUturns.length >= 2 && plannedRoute.length === 0;

  return (
    <>
      {/* Approaching Trail Fork Prompt */}
      {hasFork && (
        <div className="pointer-events-auto fixed left-1/2 top-24 z-20 -translate-x-1/2 rounded-2xl border border-amber-300/35 bg-emerald-950/85 px-4 py-2 text-center shadow-xl backdrop-blur-md">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-300">
            Trail Junction Ahead — Choose Branch
          </div>
          <div className="mt-1.5 flex items-center justify-center gap-2">
            {(['left', 'straight', 'right'] as const).map((slot) => {
              const exists = nonUturns.some((t) => t.slot === slot);
              if (!exists) return null;
              const active = queuedTurn === slot;
              return (
                <button
                  key={slot}
                  type="button"
                  onClick={() => queueTurn(slot)}
                  className={`flex cursor-pointer items-center gap-1 rounded-xl px-3 py-1 text-xs font-semibold capitalize transition ${
                    active
                      ? 'bg-amber-400 text-amber-950 shadow'
                      : 'bg-white/10 text-emerald-100 hover:bg-white/20'
                  }`}
                >
                  {slot === 'left' && <ArrowLeft className="h-3.5 w-3.5" />}
                  {slot === 'straight' && <ArrowUp className="h-3.5 w-3.5" />}
                  {slot === 'right' && <ArrowRight className="h-3.5 w-3.5" />}
                  {slot}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Temple Run Arcade HUD */}
      {mode === 'runner' && (
        <>
          <div className="pointer-events-none fixed left-3 top-20 z-20 flex flex-col gap-2 sm:left-4">
            <div className="flex items-center gap-3 rounded-2xl border border-amber-400/30 bg-emerald-950/85 px-4 py-2.5 shadow-xl backdrop-blur-md">
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-amber-300">
                    Score
                  </span>
                  {comboMultiplier > 1 && (
                    <span className="rounded-md bg-amber-400 px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-amber-950 shadow">
                      {comboMultiplier}x
                    </span>
                  )}
                </div>
                <div className="font-mono text-xl font-bold text-white">{score}</div>
                {comboStreak > 0 && (
                  <div className="text-[10px] font-medium text-amber-200/90">
                    Streak {comboStreak}
                  </div>
                )}
              </div>
              <div className="h-8 w-px bg-white/15" />
              <div className="space-y-0.5 text-xs text-emerald-100">
                <div className="flex items-center gap-1.5">
                  <Footprints className="h-3.5 w-3.5 text-emerald-300" />
                  <span>{Math.floor(distanceMeters)} m</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Coins className="h-3.5 w-3.5 text-yellow-300" />
                  <span>{seedsCollected} seeds</span>
                </div>
              </div>
              <div className="h-8 w-px bg-white/15" />
              <div className="space-y-0.5 text-xs text-emerald-100">
                <div className="flex items-center gap-1">
                  <Trophy className="h-3.5 w-3.5 text-amber-300" />
                  <span>Best {highScore}</span>
                </div>
                <div className="flex items-center gap-1 text-[11px] text-emerald-300">
                  <Gauge className="h-3 w-3" />
                  <span>{runnerSpeed.toFixed(1)} m/s</span>
                </div>
              </div>
            </div>

            {/* Active Botanical Power-Up Timers */}
            <div className="flex flex-wrap gap-1.5">
              {magnetRemaining > 0 && (
                <div className="flex items-center gap-1.5 rounded-full border border-sky-300/40 bg-sky-950/85 px-3 py-1 text-xs font-semibold text-sky-200 shadow">
                  <Magnet className="h-3.5 w-3.5" />
                  <span>Magnet {magnetRemaining.toFixed(1)}s</span>
                </div>
              )}
              {shieldRemaining > 0 && (
                <div className="flex items-center gap-1.5 rounded-full border border-emerald-300/40 bg-emerald-950/85 px-3 py-1 text-xs font-semibold text-emerald-200 shadow">
                  <Shield className="h-3.5 w-3.5" />
                  <span>Shield {shieldRemaining.toFixed(1)}s</span>
                </div>
              )}
              {surgeRemaining > 0 && (
                <div className="flex items-center gap-1.5 rounded-full border border-orange-300/40 bg-orange-950/85 px-3 py-1 text-xs font-semibold text-orange-200 shadow">
                  <Flame className="h-3.5 w-3.5" />
                  <span>Liana Surge {surgeRemaining.toFixed(1)}s</span>
                </div>
              )}
            </div>

            {bonusToast && runnerState === 'playing' && (
              <div className="w-fit rounded-xl border border-amber-300/35 bg-amber-500/20 px-3 py-1 text-xs font-semibold text-amber-200 backdrop-blur-md">
                {bonusToast}
              </div>
            )}
          </div>

          {/* Mobile / On-Screen Arcade D-Pad */}
          <div className="pointer-events-auto fixed bottom-4 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-2xl border border-white/15 bg-emerald-950/80 px-3 py-2 shadow-xl backdrop-blur-md">
            <button
              type="button"
              onClick={() => {
                if (nearJunction) queueTurn('left');
                shiftLane(-1);
              }}
              className="cursor-pointer rounded-xl bg-white/10 p-2.5 text-white active:scale-95 hover:bg-white/20"
              title="Lane Left / Turn Left (A / ←)"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={triggerJump}
              className="cursor-pointer rounded-xl bg-emerald-500/30 px-3.5 py-2.5 text-xs font-semibold text-emerald-100 active:scale-95 hover:bg-emerald-500/45"
              title="Jump (W / Space / ↑)"
            >
              <span className="flex items-center gap-1">
                <ArrowUp className="h-4 w-4" /> Jump
              </span>
            </button>
            <button
              type="button"
              onClick={triggerSlide}
              className="cursor-pointer rounded-xl bg-amber-500/25 px-3.5 py-2.5 text-xs font-semibold text-amber-100 active:scale-95 hover:bg-amber-500/40"
              title="Slide (S / ↓)"
            >
              <span className="flex items-center gap-1">
                <ArrowDown className="h-4 w-4" /> Slide
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (nearJunction) queueTurn('right');
                shiftLane(1);
              }}
              className="cursor-pointer rounded-xl bg-white/10 p-2.5 text-white active:scale-95 hover:bg-white/20"
              title="Lane Right / Turn Right (D / →)"
            >
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          {/* Runner Crash & Ranger Leaderboard Modal */}
          {runnerState === 'crashed' && (
            <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
              <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-3xl border border-amber-400/35 bg-emerald-950/95 p-5 text-center shadow-2xl">
                <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-400/20 text-amber-300">
                  <Trophy className="h-6 w-6" />
                </div>
                <h2 className="mt-2.5 text-lg font-bold text-white">Trail Run Complete!</h2>
                <p className="mt-1 text-xs text-emerald-200/80">{crashReason}</p>

                <div className="mt-3.5 grid grid-cols-3 gap-2 rounded-2xl bg-black/30 p-3 text-center">
                  <div>
                    <div className="text-[10px] uppercase text-emerald-300/75">Score</div>
                    <div className="font-mono text-lg font-bold text-white">{score}</div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase text-emerald-300/75">Distance</div>
                    <div className="font-mono text-lg font-bold text-emerald-300">
                      {Math.floor(distanceMeters)}m
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase text-emerald-300/75">Seeds</div>
                    <div className="font-mono text-lg font-bold text-amber-300">
                      {seedsCollected}
                    </div>
                  </div>
                </div>

                {/* Submit Score to Ranger Leaderboard */}
                {submissionStatus !== 'success' ? (
                  <form onSubmit={handleSubmitScore} className="mt-3 flex gap-2">
                    <input
                      type="text"
                      value={playerName}
                      onChange={(e) => setPlayerName(e.target.value)}
                      placeholder="Ranger name for leaderboard..."
                      maxLength={24}
                      disabled={submissionStatus === 'pending'}
                      aria-label="Ranger name"
                      className="flex-1 rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-xs text-white placeholder:text-emerald-200/50 focus:border-amber-300 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={submissionStatus === 'pending'}
                      className="flex cursor-pointer items-center gap-1 rounded-xl bg-emerald-500/25 px-3 py-2 text-xs font-semibold text-emerald-100 hover:bg-emerald-500/40"
                    >
                      <Send className="h-3.5 w-3.5" />
                      {submissionStatus === 'pending' ? 'Posting…' : submissionStatus === 'error' ? 'Retry' : 'Post'}
                    </button>
                  </form>
                ) : (
                  <div role="status" className="mt-3 rounded-xl bg-emerald-500/15 py-1.5 text-xs font-medium text-emerald-200">
                    Score posted to Entebbe Ranger Leaderboard!
                  </div>
                )}
                {submissionStatus === 'error' && (
                  <p role="alert" className="mt-2 text-xs text-amber-200">
                    Could not confirm your score was posted. Check your connection and retry.
                  </p>
                )}

                {/* Top Ranger Runs */}
                {leaderboardStatus === 'loading' && (
                  <p role="status" className="mt-3 text-xs text-emerald-200">Loading leaderboard…</p>
                )}
                {leaderboardStatus === 'error' && (
                  <div role="alert" className="mt-3 rounded-xl bg-amber-500/10 p-2 text-xs text-amber-200">
                    Leaderboard unavailable. Your run is still shown above.
                    <button type="button" onClick={() => void refreshLeaderboard()} className="ml-2 cursor-pointer underline">
                      Retry leaderboard
                    </button>
                  </div>
                )}
                {leaderboard.length > 0 && (
                  <div className="mt-3 rounded-2xl border border-white/10 bg-black/25 p-2.5 text-left">
                    <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-amber-300">
                      Entebbe Trail Leaderboard
                    </div>
                    <div className="space-y-1">
                      {leaderboard.slice(0, 5).map((entry, idx) => (
                        <div
                          key={entry.id}
                          className="flex items-center justify-between rounded-lg bg-white/5 px-2.5 py-1 text-[11px]"
                        >
                          <div className="flex items-center gap-2 truncate">
                            <span className="font-mono text-amber-300">#{idx + 1}</span>
                            <span className="truncate font-medium text-white">{entry.name}</span>
                            <span className="hidden text-[10px] text-emerald-200/60 sm:inline">
                              · {entry.zone}
                            </span>
                          </div>
                          <span className="font-mono font-bold text-emerald-300">
                            {entry.score}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="mt-4 flex gap-2.5">
                  <button
                    type="button"
                    onClick={() => setMode('tour')}
                    className="flex-1 cursor-pointer rounded-xl border border-white/15 bg-white/5 py-2.5 text-xs font-medium text-emerald-100 hover:bg-white/10"
                  >
                    Explore in 3D Tour
                  </button>
                  <button
                    type="button"
                    onClick={startRunner}
                    className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-amber-400 py-2.5 text-xs font-bold text-amber-950 shadow hover:bg-amber-300"
                  >
                    <RotateCcw className="h-4 w-4" />
                    Run Again
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* Explorer 3D Tour Bottom Control Bar */}
      {mode === 'tour' && (
        <div className="pointer-events-auto fixed bottom-4 left-1/2 z-20 flex -translate-x-1/2 flex-wrap items-center justify-center gap-2 rounded-2xl border border-emerald-400/25 bg-emerald-950/85 px-3.5 py-2 shadow-2xl backdrop-blur-md">
          <button
            type="button"
            onClick={togglePause}
            className="flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-emerald-950 transition hover:bg-emerald-400"
          >
            {isPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
            <span>{isPaused ? 'Resume' : 'Pause'}</span>
          </button>

          <div className="flex items-center rounded-xl bg-black/30 p-0.5 text-xs">
            {[
              { label: 'Stroll', speed: 3.2 },
              { label: 'Walk', speed: 5.2 },
              { label: 'Jog', speed: 8.8 },
            ].map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => setTourSpeed(preset.speed)}
                className={`cursor-pointer rounded-lg px-2.5 py-1 font-medium transition ${
                  !isPaused && Math.abs(tourSpeed - preset.speed) < 0.5
                    ? 'bg-emerald-500/30 text-emerald-200'
                    : 'text-emerald-100/70 hover:text-white'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <span className="hidden text-[11px] text-emerald-200/70 lg:inline">
            Drag to look · Click beacons for species info · A/D choose fork · V switch POV
          </span>
        </div>
      )}
    </>
  );
}
