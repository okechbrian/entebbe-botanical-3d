'use client';

import { useEffect, useRef } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { Trophy } from 'lucide-react';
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

  const touchStartRef = useRef<{ id: number; x: number; y: number } | null>(null);
  useEffect(() => {
    if (isPaused || runnerState !== 'playing') touchStartRef.current = null;
  }, [isPaused, runnerState]);

  function swipe(touch: React.Touch) {
    const start = touchStartRef.current;
    if (!start || start.id !== touch.identifier) return;
    const dir = classifySwipeGesture(touch.clientX - start.x, touch.clientY - start.y, 22);
    if (!dir) return;
    touchStartRef.current = null; // one action per finger, including a quick flick on release
    const s = useGardenStore.getState();
    if (s.isPaused || s.runnerState !== 'playing') return;
    if (dir === 'up') s.triggerJump();
    else if (dir === 'down') s.triggerSlide();
    else {
      s.shiftLane(dir === 'left' ? -1 : 1);
      if (liveTraversalSnapshot.hasMultiFork && liveTraversalSnapshot.remainingMeters <= 20 &&
          s.availableTurns.some(turn => turn.slot === dir)) s.queueTurn(dir);
    }
  }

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
      if (s.isPaused || (e.code === 'Space' && e.target instanceof HTMLButtonElement)) return;
      const canQueueJunctionTurn =
        liveTraversalSnapshot.hasMultiFork && liveTraversalSnapshot.remainingMeters <= 20;

      switch (e.code) {
        case 'KeyA':
        case 'ArrowLeft':
          e.preventDefault();
          s.shiftLane(-1);
          if (canQueueJunctionTurn && s.availableTurns.some(turn => turn.slot === 'left')) s.queueTurn('left');
          break;
        case 'KeyD':
        case 'ArrowRight':
          e.preventDefault();
          s.shiftLane(1);
          if (canQueueJunctionTurn && s.availableTurns.some(turn => turn.slot === 'right')) s.queueTurn('right');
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
          touchStartRef.current = null;
          if (isPaused || runnerState !== 'playing' || e.touches.length !== 1 ||
              (e.target as Element).closest('button, a, input, [data-runner-ui]')) return;
          const t = e.touches[0];
          touchStartRef.current = { id: t.identifier, x: t.clientX, y: t.clientY };
        }}
        onTouchMove={(e) => {
          if (e.touches.length === 1) swipe(e.touches[0]);
          else touchStartRef.current = null;
        }}
        onTouchEnd={(e) => {
          if (e.changedTouches.length === 1) swipe(e.changedTouches[0]);
          touchStartRef.current = null;
        }}
        onTouchCancel={() => { touchStartRef.current = null; }}
      >
        <GardenCanvas />
        <RunnerHUD />
      </main>
    </GameShell>
  );
}
