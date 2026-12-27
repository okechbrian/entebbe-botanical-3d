'use client';

import { useEffect, useRef } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { Pause, Trophy } from 'lucide-react';
import { GameShell } from '@/components/shell/GameShell';
import { RunnerHUD } from '@/components/hud/RunnerHUD';
import { useGardenStore } from '@/lib/store/useGardenStore';
import { soundscape } from '@/lib/audio/soundscape';
import { classifySwipeGesture, liveTraversalSnapshot } from '@/lib/runner/inputPhysics';

const GardenCanvas = dynamic(
  () => import('@/components/scene/GardenCanvas').then((m) => m.GardenCanvas),
  { ssr: false }
);

export default function RunPage() {
  const isPaused = useGardenStore((s) => s.isPaused);
  const runnerState = useGardenStore((s) => s.runnerState);
  const score = useGardenStore((s) => s.score);
  const distanceMeters = useGardenStore((s) => s.distanceMeters);
  const seedsCollected = useGardenStore((s) => s.seedsCollected);
  const rankTitle = useGardenStore((s) => s.rankTitle);
  const startRunner = useGardenStore((s) => s.startRunner);

  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const touchFiredRef = useRef(false);

  useEffect(() => {
    useGardenStore.getState().startRunner();

    const unlockAudio = () => {
      if (useGardenStore.getState().audioEnabled) {
        soundscape.init();
      }
    };
    window.addEventListener('pointerdown', unlockAudio, { once: true });
    window.addEventListener('keydown', unlockAudio, { once: true });

    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      const s = useGardenStore.getState();
      if (s.isPaused) return;
      const canQueueJunctionTurn =
        liveTraversalSnapshot.hasMultiFork && liveTraversalSnapshot.remainingMeters <= 18;

      switch (e.code) {
        case 'KeyA':
        case 'ArrowLeft':
          e.preventDefault();
          s.shiftLane(-1);
          if (canQueueJunctionTurn) s.queueTurn('left');
          break;
        case 'KeyD':
        case 'ArrowRight':
          e.preventDefault();
          s.shiftLane(1);
          if (canQueueJunctionTurn) s.queueTurn('right');
          break;
        case 'KeyQ':
          e.preventDefault();
          s.queueTurn('left');
          break;
        case 'KeyE':
          e.preventDefault();
          s.queueTurn('right');
          break;
        case 'KeyW':
        case 'ArrowUp':
        case 'Space':
          e.preventDefault();
          if (s.runnerState === 'crashed') s.startRunner();
          else s.triggerJump();
          break;
        case 'KeyS':
        case 'ArrowDown':
          e.preventDefault();
          s.triggerSlide();
          break;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
    };
  }, []);

  const setPaused = (next: boolean) => {
    const st = useGardenStore.getState();
    if (st.runnerState === 'crashed') return;
    if (st.isPaused !== next) st.togglePause();
  };

  return (
    <GameShell
      mode="run"
      paused={isPaused && runnerState !== 'crashed'}
      onPauseChange={setPaused}
      onRestart={() => startRunner()}
      restartLabel="Restart Run"
      pauseSubtitle={`${Math.floor(distanceMeters)} m · ${score.toLocaleString()} pts`}
      modeSlot={
        <div className="space-y-2.5 text-xs">
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-lg bg-white/5 p-2">
              <div className="text-[10px] uppercase text-[var(--text-muted)]">Score</div>
              <div className="font-mono text-sm font-bold text-[#ffba40]">
                {score.toLocaleString()}
              </div>
            </div>
            <div className="rounded-lg bg-white/5 p-2">
              <div className="text-[10px] uppercase text-[var(--text-muted)]">Distance</div>
              <div className="font-mono text-sm font-bold text-white">
                {Math.floor(distanceMeters)}m
              </div>
            </div>
            <div className="rounded-lg bg-white/5 p-2">
              <div className="text-[10px] uppercase text-[var(--text-muted)]">Seeds</div>
              <div className="font-mono text-sm font-bold text-emerald-300">
                {seedsCollected}
              </div>
            </div>
          </div>
          <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
            <span>Ranger Rank: {rankTitle}</span>
            <Link
              href="/profile"
              className="inline-flex items-center gap-1 font-semibold text-[#ffba40] hover:underline"
            >
              <Trophy className="h-3.5 w-3.5" />
              Leaderboard
            </Link>
          </div>
        </div>
      }
    >
      <main
        className="relative h-screen w-screen overflow-hidden bg-[var(--bg-deep)]"
        onTouchStart={(e) => {
          const t = e.touches[0];
          if (t) {
            touchStartRef.current = { x: t.clientX, y: t.clientY };
            touchFiredRef.current = false;
          }
        }}
        onTouchMove={(e) => {
          if (!touchStartRef.current || touchFiredRef.current) return;
          const t = e.touches[0];
          if (!t) return;
          const dir = classifySwipeGesture(
            t.clientX - touchStartRef.current.x,
            t.clientY - touchStartRef.current.y,
            22
          );
          if (!dir) return;
          touchFiredRef.current = true;
          const s = useGardenStore.getState();
          const canQueueJunctionTurn =
            liveTraversalSnapshot.hasMultiFork && liveTraversalSnapshot.remainingMeters <= 18;
          if (dir === 'left') {
            s.shiftLane(-1);
            if (canQueueJunctionTurn) s.queueTurn('left');
          } else if (dir === 'right') {
            s.shiftLane(1);
            if (canQueueJunctionTurn) s.queueTurn('right');
          } else if (dir === 'up') {
            s.triggerJump();
          } else {
            s.triggerSlide();
          }
        }}
        onTouchEnd={() => {
          touchStartRef.current = null;
          touchFiredRef.current = false;
        }}
      >
        <GardenCanvas />

        {/* Clean Top-Right Pause Trigger (RunnerHUD renders score/combo/crash modal) */}
        {runnerState === 'playing' && (
          <button
            type="button"
            aria-label="Pause trail runner"
            onClick={() => setPaused(true)}
            className="fixed right-3 top-3 z-40 inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-accent)] bg-[var(--bg-panel)] px-3.5 py-2 text-xs font-bold text-[#ffda8a] shadow-lg backdrop-blur-md transition hover:bg-amber-400/20 sm:right-4 sm:top-4"
          >
            <Pause className="h-3.5 w-3.5" />
            <span>Pause</span>
          </button>
        )}

        <RunnerHUD />
      </main>
    </GameShell>
  );
}
