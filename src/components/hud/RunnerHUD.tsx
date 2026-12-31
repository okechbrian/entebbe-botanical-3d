'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Award,
  CheckCircle2,
  Coins,
  Compass,
  Flame,
  Footprints,
  Gauge,
  Magnet,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Send,
  Shield,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { getZoneById, trailGraph } from '@/lib/gis/data';
import { useGardenStore } from '@/lib/store/useGardenStore';
import { freeRoamInput, queueCornerPan } from '@/lib/runner/inputPhysics';
import type { LeaderboardEntry } from '@/lib/leaderboard/types';
import { submitScore } from '@/lib/runner/submitScore';

export function RunnerHUD() {
  const mode = useGardenStore((s) => s.mode);
  const isPaused = useGardenStore((s) => s.isPaused);
  const tourSpeed = useGardenStore((s) => s.tourSpeed);
  const liveGPS = useGardenStore((s) => s.gpsMode === 'live');
  const tourControlMode = useGardenStore((s) => s.tourControlMode);
  const currentSurface = useGardenStore((s) => s.currentSurface);
  const plannedRoute = useGardenStore((s) => s.plannedRoute);
  const currentZoneId = useGardenStore((s) => s.currentZoneId);

  const runnerState = useGardenStore((s) => s.runnerState);
  const runnerSpeed = useGardenStore((s) => s.runnerSpeed);
  const distanceMeters = useGardenStore((s) => s.distanceMeters);
  const seedsCollected = useGardenStore((s) => s.seedsCollected);
  const comboStreak = useGardenStore((s) => s.comboStreak);
  const comboMultiplier = useGardenStore((s) => s.comboMultiplier);
  const stuntsCount = useGardenStore((s) => s.stuntsCount);
  const specimensCollected = useGardenStore((s) => s.specimensCollected);
  const chaserRemaining = useGardenStore((s) => s.chaserRemaining);
  const cameraShake = useGardenStore((s) => s.cameraShake);
  const calloutFeed = useGardenStore((s) => s.calloutFeed);
  const rankLevel = useGardenStore((s) => s.rankLevel);
  const rankTitle = useGardenStore((s) => s.rankTitle);
  const missions = useGardenStore((s) => s.missions);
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

  const togglePause = useGardenStore((s) => s.togglePause);
  const setTourSpeed = useGardenStore((s) => s.setTourSpeed);
  const setTourControlMode = useGardenStore((s) => s.setTourControlMode);
  const setSeated = useGardenStore((s) => s.setSeated);
  const queueTurn = useGardenStore((s) => s.queueTurn);
  const shiftLane = useGardenStore((s) => s.shiftLane);
  const triggerJump = useGardenStore((s) => s.triggerJump);
  const triggerSlide = useGardenStore((s) => s.triggerSlide);
  const startRunner = useGardenStore((s) => s.startRunner);

  const [missionsExpanded, setMissionsExpanded] = useState(false);
  const [joyKnob, setJoyKnob] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const joyOriginRef = useRef<{ x: number; y: number; pointerId: number } | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [playerName, setPlayerName] = useState('');
  const [submissionStatus, setSubmissionStatus] = useState<
    'idle' | 'pending' | 'success' | 'error'
  >('idle');
  const submissionRef = useRef<AbortController | null>(null);
  const leaderboardRequestRef = useRef<AbortController | null>(null);
  const [leaderboardStatus, setLeaderboardStatus] = useState<
    'idle' | 'loading' | 'ready' | 'error'
  >('idle');

  const refreshLeaderboard = useCallback(async () => {
    leaderboardRequestRef.current?.abort();
    const controller = new AbortController();
    leaderboardRequestRef.current = controller;
    setLeaderboardStatus('loading');
    const timeout = window.setTimeout(() => controller.abort(), 12000);
    try {
      const response = await fetch('/api/leaderboard', {
        cache: 'no-store',
        signal: controller.signal,
      });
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
      if (entries) setLeaderboard(entries);
      setLeaderboardStatus(entries ? 'ready' : 'error');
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
  const activeMission = missions.find((m) => !m.completed) ?? missions[0];

  return (
    <>
      {/* Crimson Edge Trauma Flash on Stumble */}
      {mode === 'runner' && cameraShake > 0.12 && runnerState === 'playing' && (
        <div
          className="pointer-events-none fixed inset-0 z-20 border-4 border-rose-500/65 shadow-[inset_0_0_55px_rgba(244,63,94,0.45)] transition-opacity"
          aria-hidden="true"
        />
      )}

      {/* Approaching Trail Fork Prompt (High Top Center — Never Covers Character) */}
      {hasFork && (
        <div className="pointer-events-auto fixed left-1/2 top-24 z-20 -translate-x-1/2 rounded-2xl border border-amber-300/35 bg-emerald-950/88 px-3.5 py-1.5 text-center shadow-xl backdrop-blur-md">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-300">
            Junction Ahead — Choose Branch
          </div>
          <div className="mt-1 flex items-center justify-center gap-1.5">
            {(['left', 'straight', 'right'] as const).map((slot) => {
              const exists = nonUturns.some((t) => t.slot === slot);
              if (!exists) return null;
              const active = queuedTurn === slot;
              return (
                <button
                  key={slot}
                  type="button"
                  onClick={() => queueTurn(slot)}
                  className={`flex cursor-pointer items-center gap-1 rounded-xl px-2.5 py-1 text-xs font-semibold capitalize transition ${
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
          <div className="pointer-events-none fixed left-2.5 top-16 z-20 flex max-w-[calc(100vw-4.5rem)] flex-col gap-1.5 sm:left-4 sm:top-20 sm:max-w-sm">
            {/* Compact Score, Streak, Speed & Pause Strip */}
            <div className="pointer-events-auto flex items-center gap-2.5 rounded-2xl border border-amber-400/25 bg-emerald-950/72 px-3 py-1.5 shadow-xl backdrop-blur-md sm:gap-3 sm:px-3.5 sm:py-2">
              <button
                type="button"
                onClick={togglePause}
                aria-label={isPaused ? 'Resume Run' : 'Pause Run'}
                title="Pause / Resume (P)"
                className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-white/10 text-amber-200 hover:bg-white/20"
              >
                {isPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
              </button>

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
                <div className="font-mono text-lg font-bold leading-tight text-white sm:text-xl">
                  {score}
                </div>
                {comboStreak > 0 && (
                  <div className="text-[10px] font-medium text-amber-200/90">
                    Streak {comboStreak}
                  </div>
                )}
              </div>

              <div className="h-7 w-px bg-white/15" />

              <div className="space-y-0.5 text-[11px] text-emerald-100 sm:text-xs">
                <div className="flex items-center gap-1">
                  <Footprints className="h-3 w-3 text-emerald-300" />
                  <span>{Math.floor(distanceMeters)} m</span>
                </div>
                <div className="flex items-center gap-1">
                  <Coins className="h-3 w-3 text-yellow-300" />
                  <span>{seedsCollected}</span>
                  {specimensCollected > 0 && (
                    <span className="ml-1 text-emerald-300">· {specimensCollected}💎</span>
                  )}
                </div>
              </div>

              <div className="hidden h-7 w-px bg-white/15 sm:block" />

              <div className="hidden space-y-0.5 text-xs text-emerald-100 sm:block">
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

            {/* Collapsible Ranger Rank & Active Field Missions Pill (single ultra-clean line during active run!) */}
            {activeMission && (
              <button
                type="button"
                onClick={() => setMissionsExpanded((v) => !v)}
                className="pointer-events-auto flex w-fit max-w-full cursor-pointer flex-col gap-1 rounded-full border border-emerald-400/20 bg-emerald-950/64 px-3 py-1 text-left text-[11px] text-emerald-100 shadow-lg backdrop-blur-md hover:border-emerald-300/45"
              >
                <div className="flex items-center gap-2">
                  <Award className="h-3 w-3 shrink-0 text-amber-300" />
                  <span className="font-semibold text-amber-200">
                    R{rankLevel}
                  </span>
                  {runnerState === 'playing' && !isPaused && !missionsExpanded ? (
                    <>
                      <span className="text-white/30">·</span>
                      <span className="max-w-[140px] truncate text-[10px] text-emerald-100/90 sm:max-w-[190px]">
                        {activeMission.title}
                      </span>
                      <span className="shrink-0 font-mono text-[10px] font-bold text-amber-300">
                        {activeMission.progress}/{activeMission.target}
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="font-semibold text-amber-200">· {rankTitle}</span>
                      <span className="text-[10px] text-emerald-300/80">
                        ({missions.filter((m) => m.completed).length}/3)
                      </span>
                    </>
                  )}
                </div>
                {(missionsExpanded || isPaused) && (
                  <div className="space-y-1 pb-0.5 pt-1">
                    {missions.map((m) => (
                      <div key={m.id} className="flex items-center justify-between gap-3 text-[11px]">
                        <span
                          className={`flex items-center gap-1.5 ${
                            m.completed ? 'text-emerald-300 line-through' : 'text-white'
                          }`}
                        >
                          <CheckCircle2
                            className={`h-3 w-3 shrink-0 ${
                              m.completed ? 'text-emerald-400' : 'text-white/30'
                            }`}
                          />
                          {m.title}
                        </span>
                        <span className="font-mono text-[10px] text-amber-300">
                          {m.progress}/{m.target}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </button>
            )}

            {/* Pursuing Vervet Monkey Troop Warning & Active Power-Up Timers */}
            <div className="flex flex-wrap gap-1.5">
              {chaserRemaining > 0.1 && runnerState === 'playing' && (
                <div className="flex animate-pulse items-center gap-1.5 rounded-full border border-rose-400/50 bg-rose-950/90 px-2.5 py-0.5 text-[11px] font-bold text-rose-200 shadow">
                  <AlertTriangle className="h-3 w-3 text-amber-300" />
                  <span>Vervet Troop {chaserRemaining.toFixed(1)}s</span>
                </div>
              )}
              {magnetRemaining > 0 && (
                <div className="flex items-center gap-1 rounded-full border border-sky-300/40 bg-sky-950/85 px-2.5 py-0.5 text-[11px] font-semibold text-sky-200 shadow">
                  <Magnet className="h-3 w-3" />
                  <span>{magnetRemaining.toFixed(1)}s</span>
                </div>
              )}
              {shieldRemaining > 0 && (
                <div className="flex items-center gap-1 rounded-full border border-emerald-300/40 bg-emerald-950/85 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-200 shadow">
                  <Shield className="h-3 w-3" />
                  <span>{shieldRemaining.toFixed(1)}s</span>
                </div>
              )}
              {surgeRemaining > 0 && (
                <div className="flex items-center gap-1 rounded-full border border-orange-300/40 bg-orange-950/85 px-2.5 py-0.5 text-[11px] font-semibold text-orange-200 shadow">
                  <Flame className="h-3 w-3" />
                  <span>Surge {surgeRemaining.toFixed(1)}s</span>
                </div>
              )}
            </div>

            {/* Flow-Stacked Arcade Callout Pills on Mobile (Zero Overlap at Any Width!) */}
            {calloutFeed.length > 0 && runnerState === 'playing' && (
              <div className="flex flex-col items-start gap-1 sm:hidden">
                {calloutFeed.slice(-1).map((item) => (
                  <div
                    key={item.id}
                    className={`rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold tracking-wide shadow-lg backdrop-blur-md ${
                      item.tone === 'rose'
                        ? 'border-rose-400/60 bg-rose-950/90 text-rose-100'
                        : item.tone === 'emerald'
                          ? 'border-emerald-300/60 bg-emerald-900/90 text-emerald-100'
                          : item.tone === 'sky'
                            ? 'border-sky-300/60 bg-sky-950/90 text-sky-100'
                            : 'border-amber-300/60 bg-amber-950/90 text-amber-200'
                    }`}
                  >
                    {item.text}
                  </div>
                ))}
              </div>
            )}

            {/* Auto-Fading Mobile Swipe Hint Stacked Cleanly Below Pills */}
            {runnerState === 'playing' && distanceMeters < 40 && (
              <div className="w-fit rounded-full border border-white/15 bg-black/50 px-2.5 py-0.5 text-[10px] font-medium text-emerald-100/90 backdrop-blur-sm md:hidden">
                Swipe ← → Dodge · ↑ Jump · ↓ Slide
              </div>
            )}
          </div>

          {/* Desktop Upper-Center Arcade Callout Feed */}
          {calloutFeed.length > 0 && runnerState === 'playing' && (
            <div className="pointer-events-none fixed left-1/2 top-20 z-20 hidden -translate-x-1/2 flex-col items-center gap-1 sm:flex">
              {calloutFeed.slice(-2).map((item) => (
                <div
                  key={item.id}
                  className={`rounded-full border px-3 py-1 text-[11px] font-extrabold tracking-wide shadow-lg backdrop-blur-md ${
                    item.tone === 'rose'
                      ? 'border-rose-400/60 bg-rose-950/90 text-rose-100'
                      : item.tone === 'emerald'
                        ? 'border-emerald-300/60 bg-emerald-900/90 text-emerald-100'
                        : item.tone === 'sky'
                          ? 'border-sky-300/60 bg-sky-950/90 text-sky-100'
                          : 'border-amber-300/60 bg-amber-950/90 text-amber-200'
                  }`}
                >
                  {item.text}
                </div>
              ))}
            </div>
          )}

          {/* Desktop-Only Helper Pad Docked in Bottom-Right Corner (Never Covers Center Character!) */}
          <div className="pointer-events-auto fixed bottom-4 right-4 z-20 hidden items-center gap-1.5 rounded-2xl border border-white/15 bg-emerald-950/82 px-2.5 py-1.5 shadow-xl backdrop-blur-md md:flex">
            <button
              type="button"
              onClick={() => {
                if (nearJunction) queueTurn('left');
                shiftLane(-1);
              }}
              className="cursor-pointer rounded-xl bg-white/10 p-2 text-white active:scale-95 hover:bg-white/20"
              title="Lane Left / Turn Left (A / ←)"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={triggerJump}
              className="cursor-pointer rounded-xl bg-emerald-500/30 px-2.5 py-1.5 text-xs font-semibold text-emerald-100 active:scale-95 hover:bg-emerald-500/45"
              title="Jump (W / Space / ↑)"
            >
              <span className="flex items-center gap-1">
                <ArrowUp className="h-3.5 w-3.5" /> Jump
              </span>
            </button>
            <button
              type="button"
              onClick={triggerSlide}
              className="cursor-pointer rounded-xl bg-amber-500/25 px-2.5 py-1.5 text-xs font-semibold text-amber-100 active:scale-95 hover:bg-amber-500/40"
              title="Slide (S / ↓)"
            >
              <span className="flex items-center gap-1">
                <ArrowDown className="h-3.5 w-3.5" /> Slide
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (nearJunction) queueTurn('right');
                shiftLane(1);
              }}
              className="cursor-pointer rounded-xl bg-white/10 p-2 text-white active:scale-95 hover:bg-white/20"
              title="Lane Right / Turn Right (D / →)"
            >
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Runner Crash, Field Missions & Ranger Leaderboard Modal */}
          {runnerState === 'crashed' && (
            <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
              <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-3xl border border-amber-400/35 bg-emerald-950/95 p-5 text-center shadow-2xl">
                <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-400/20 text-amber-300">
                  <Trophy className="h-6 w-6" />
                </div>
                <h2 className="mt-2.5 text-lg font-bold text-white">Trail Run Complete!</h2>
                <p className="mt-1 text-xs text-emerald-200/80">{crashReason}</p>

                <div className="mt-3.5 grid grid-cols-4 gap-1.5 rounded-2xl bg-black/30 p-2.5 text-center">
                  <div>
                    <div className="text-[10px] uppercase text-emerald-300/75">Score</div>
                    <div className="font-mono text-base font-bold text-white sm:text-lg">{score}</div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase text-emerald-300/75">Distance</div>
                    <div className="font-mono text-base font-bold text-emerald-300 sm:text-lg">
                      {Math.floor(distanceMeters)}m
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase text-emerald-300/75">Seeds</div>
                    <div className="font-mono text-base font-bold text-amber-300 sm:text-lg">
                      {seedsCollected}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase text-emerald-300/75">Stunts</div>
                    <div className="font-mono text-base font-bold text-sky-300 sm:text-lg">
                      {stuntsCount + specimensCollected}
                    </div>
                  </div>
                </div>

                {/* Ranger Field Missions Progress Card */}
                <div className="mt-3 rounded-2xl border border-emerald-400/20 bg-black/25 p-2.5 text-left">
                  <div className="mb-1.5 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-amber-300">
                    <span className="flex items-center gap-1">
                      <Sparkles className="h-3 w-3" />
                      Rank {rankLevel}: {rankTitle}
                    </span>
                    <span className="text-emerald-300">Field Missions</span>
                  </div>
                  <div className="space-y-1">
                    {missions.map((m) => (
                      <div
                        key={m.id}
                        className="flex items-center justify-between rounded-lg bg-white/5 px-2.5 py-1 text-[11px]"
                      >
                        <span className={m.completed ? 'text-emerald-300 line-through' : 'text-white'}>
                          {m.title}
                        </span>
                        <span className="font-mono text-[10px] font-bold text-amber-300">
                          {m.progress}/{m.target}
                        </span>
                      </div>
                    ))}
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
                      {submissionStatus === 'pending'
                        ? 'Posting…'
                        : submissionStatus === 'error'
                          ? 'Retry'
                          : 'Post'}
                    </button>
                  </form>
                ) : (
                  <div
                    role="status"
                    className="mt-3 rounded-xl bg-emerald-500/15 py-1.5 text-xs font-medium text-emerald-200"
                  >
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
                  <p role="status" className="mt-3 text-xs text-emerald-200">
                    Loading leaderboard…
                  </p>
                )}
                {leaderboardStatus === 'error' && (
                  <div role="alert" className="mt-3 rounded-xl bg-amber-500/10 p-2 text-xs text-amber-200">
                    Leaderboard unavailable. Your run is still shown above.
                    <button
                      type="button"
                      onClick={() => void refreshLeaderboard()}
                      className="ml-2 cursor-pointer underline"
                    >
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
                          <span className="font-mono font-bold text-emerald-300">{entry.score}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="mt-4 flex flex-wrap gap-2">
                  <Link
                    href="/profile"
                    className="flex flex-1 items-center justify-center rounded-xl border border-white/15 bg-white/5 px-3 py-2.5 text-xs font-semibold text-emerald-100 hover:bg-white/10"
                  >
                    Leaderboards
                  </Link>
                  <Link
                    href="/"
                    className="flex flex-1 items-center justify-center rounded-xl border border-white/15 bg-white/5 px-3 py-2.5 text-xs font-semibold text-emerald-100 hover:bg-white/10"
                  >
                    Main Menu
                  </Link>
                  <button
                    type="button"
                    onClick={startRunner}
                    className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-amber-400 px-3 py-2.5 text-xs font-bold text-amber-950 shadow hover:bg-amber-300"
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

      {/* Mobile-Only Compact Left-Thumb Free-Roam Stick (Far Bottom-Left Corner — Center Character 100% Unobstructed!) */}
      {mode === 'tour' && !liveGPS && tourControlMode === 'free_roam' && !isPaused && (
        <div
          className="pointer-events-auto fixed bottom-3 left-2.5 z-20 flex h-20 w-20 touch-none items-center justify-center rounded-full border border-emerald-400/40 bg-emerald-950/75 shadow-2xl backdrop-blur-md [@media(pointer:coarse)]:flex sm:hidden"
          onPointerDown={(e) => {
            e.stopPropagation();
            e.currentTarget.setPointerCapture(e.pointerId);
            const rect = e.currentTarget.getBoundingClientRect();
            const cx = rect.left + rect.width / 2;
            const cy = rect.top + rect.height / 2;
            joyOriginRef.current = { x: cx, y: cy, pointerId: e.pointerId };
            setSeated(null);
            const dx = Math.max(-28, Math.min(28, e.clientX - cx));
            const dy = Math.max(-28, Math.min(28, e.clientY - cy));
            freeRoamInput.joyRight = dx / 28;
            freeRoamInput.joyForward = -dy / 28;
            setJoyKnob({ x: dx, y: dy });
          }}
          onPointerMove={(e) => {
            if (!joyOriginRef.current || joyOriginRef.current.pointerId !== e.pointerId) return;
            e.stopPropagation();
            const rawX = e.clientX - joyOriginRef.current.x;
            const rawY = e.clientY - joyOriginRef.current.y;
            const dist = Math.hypot(rawX, rawY);
            const maxR = 28;
            const scale = dist > maxR ? maxR / dist : 1;
            const dx = rawX * scale;
            const dy = rawY * scale;
            freeRoamInput.joyRight = dx / maxR;
            freeRoamInput.joyForward = -dy / maxR;
            freeRoamInput.sprint = dist > maxR * 0.92;
            setJoyKnob({ x: dx, y: dy });
          }}
          onPointerUp={(e) => {
            if (!joyOriginRef.current || joyOriginRef.current.pointerId !== e.pointerId) return;
            e.stopPropagation();
            joyOriginRef.current = null;
            freeRoamInput.joyForward = 0;
            freeRoamInput.joyRight = 0;
            freeRoamInput.sprint = false;
            setJoyKnob({ x: 0, y: 0 });
          }}
          onPointerCancel={() => {
            joyOriginRef.current = null;
            freeRoamInput.joyForward = 0;
            freeRoamInput.joyRight = 0;
            freeRoamInput.sprint = false;
            setJoyKnob({ x: 0, y: 0 });
          }}
          aria-label="Free-Roam Movement Stick"
        >
          <div className="pointer-events-none h-8 w-8 rounded-full border border-emerald-200/50 bg-emerald-400/80 shadow-lg" style={{ transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)` }} />
        </div>
      )}

      {/* Explorer 3D Tour Corner Thumb Control Pill — Docked Bottom-Right so Center Character is 100% Unobstructed on Mobile & Desktop! */}
      {mode === 'tour' && (
        <div className="pointer-events-auto fixed bottom-3 right-2.5 z-20 flex items-center gap-1.5 rounded-2xl border border-emerald-400/25 bg-emerald-950/88 px-2 py-1.5 shadow-2xl backdrop-blur-md sm:bottom-4 sm:right-4 sm:gap-2 sm:px-2.5 sm:py-1.5">
          {/* GTA Free-Roam vs Auto-Trail Toggle */}
          <button
            type="button"
            onClick={() =>
              setTourControlMode(tourControlMode === 'free_roam' ? 'auto_trail' : 'free_roam')
            }
            disabled={liveGPS}
            aria-pressed={tourControlMode === 'free_roam'}
            title={liveGPS ? 'End GPS tracking to roam' : 'Switch between walking freely and following trails'}
            className={`flex cursor-pointer items-center gap-1 rounded-xl px-2 py-1.5 text-[11px] font-semibold transition sm:px-2.5 sm:text-xs ${
              tourControlMode === 'free_roam'
                ? 'bg-amber-400 text-amber-950 shadow'
                : 'bg-white/10 text-emerald-100 hover:bg-white/20'
            }`}
          >
            <Compass className="h-3.5 w-3.5" />
            <span>{tourControlMode === 'free_roam' ? 'Free Roam' : 'Auto'}</span>
          </button>

          {/* Smooth ±45° Corner Camera Pan Buttons (Q / E) */}
          <div className="flex items-center rounded-xl bg-black/35 p-0.5">
            <button
              type="button"
              onClick={() => queueCornerPan(-Math.PI / 4)}
              title="Pan Camera Left 45° around corner (Q)"
              aria-label="Pan Camera Left 45 Degrees"
              className="cursor-pointer rounded-lg p-1.5 text-emerald-100 hover:bg-white/15"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => queueCornerPan(Math.PI / 4)}
              title="Pan Camera Right 45° around corner (E)"
              aria-label="Pan Camera Right 45 Degrees"
              className="cursor-pointer rounded-lg p-1.5 text-emerald-100 hover:bg-white/15"
            >
              <RotateCw className="h-3.5 w-3.5" />
            </button>
          </div>

          {tourControlMode === 'auto_trail' ? (
            <>
              <button
                type="button"
                onClick={togglePause}
                aria-label={isPaused ? 'Resume Walk' : 'Pause Walk'}
                className="flex cursor-pointer items-center gap-1 rounded-xl bg-emerald-500 px-2 py-1.5 text-[11px] font-semibold text-emerald-950 transition hover:bg-emerald-400 sm:px-2.5 sm:text-xs"
              >
                {isPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                <span className="hidden sm:inline">{isPaused ? 'Resume' : 'Pause'}</span>
              </button>

              <div className="hidden items-center rounded-xl bg-black/35 p-0.5 text-[11px] sm:flex sm:text-xs">
                {[
                  { label: 'Stroll', speed: 3.2 },
                  { label: 'Walk', speed: 5.2 },
                  { label: 'Jog', speed: 8.8 },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setTourSpeed(preset.speed)}
                    className={`cursor-pointer rounded-lg px-2 py-1 font-medium transition ${
                      !isPaused && Math.abs(tourSpeed - preset.speed) < 0.5
                        ? 'bg-emerald-500/35 text-emerald-200'
                        : 'text-emerald-100/70 hover:text-white'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <>
            <button type="button" onClick={togglePause} aria-label={isPaused ? 'Resume Walk' : 'Pause Walk'}
              className="rounded-lg bg-emerald-500 p-1.5 text-emerald-950">
              {isPaused ? <Play size={14} /> : <Pause size={14} />}
            </button>
            <div className="hidden items-center gap-1.5 rounded-xl bg-black/35 px-2.5 py-1 text-[11px] text-emerald-200/90 sm:flex">
              <span className="capitalize text-amber-200">{currentSurface.replace('_', ' ')}</span>
              <span className="text-white/25">·</span>
              <span>WASD + Drag</span>
            </div>
            </>
          )}
        </div>
      )}
    </>
  );
}
