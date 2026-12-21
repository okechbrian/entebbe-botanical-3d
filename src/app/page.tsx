'use client';

import dynamic from 'next/dynamic';
import { useEffect, useRef } from 'react';
import { TopBar } from '@/components/hud/TopBar';
import { MiniMap } from '@/components/hud/MiniMap';
import { ZoneSelector } from '@/components/hud/ZoneSelector';
import { SpecimenDrawer } from '@/components/hud/SpecimenDrawer';
import { RunnerHUD } from '@/components/hud/RunnerHUD';
import { LiveGPSController } from '@/components/hud/LiveGPSController';
import { QuickNavBar } from '@/components/hud/QuickNavBar';
import { RangerPortraitBadge } from '@/components/hud/RangerPortraitBadge';
import { MultiplayerController } from '@/components/hud/MultiplayerController';
import { useGardenStore } from '@/lib/store/useGardenStore';
import { soundscape } from '@/lib/audio/soundscape';
import {
  classifySwipeGesture,
  liveTraversalSnapshot,
} from '@/lib/runner/inputPhysics';

const GardenCanvas = dynamic(
  () => import('@/components/scene/GardenCanvas').then((m) => m.GardenCanvas),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-screen w-screen flex-col items-center justify-center bg-[#071912] text-emerald-100">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-emerald-400 border-t-transparent" />
        <p className="mt-4 text-sm font-medium">
          Loading Entebbe Botanical Gardens 3D GIS Terrain & Canopy...
        </p>
        <p className="mt-1 text-xs text-emerald-300/70">
          0.06307°N, 32.47772°E · Lake Victoria Peninsula
        </p>
      </div>
    ),
  }
);

export default function HomePage() {
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const touchFiredRef = useRef(false);

  useEffect(() => {
    const unlockAudio = () => {
      if (useGardenStore.getState().audioEnabled) {
        soundscape.init();
      }
    };
    window.addEventListener('pointerdown', unlockAudio, { once: true });
    window.addEventListener('keydown', unlockAudio, { once: true });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) {
        return;
      }
      const s = useGardenStore.getState();
      const canQueueJunctionTurn =
        liveTraversalSnapshot.hasMultiFork && liveTraversalSnapshot.remainingMeters <= 18;

      switch (e.code) {
        case 'KeyA':
        case 'ArrowLeft':
          e.preventDefault();
          if (s.mode === 'runner') {
            s.shiftLane(-1);
            if (canQueueJunctionTurn) s.queueTurn('left');
          } else {
            s.queueTurn('left');
          }
          break;
        case 'KeyD':
        case 'ArrowRight':
          e.preventDefault();
          if (s.mode === 'runner') {
            s.shiftLane(1);
            if (canQueueJunctionTurn) s.queueTurn('right');
          } else {
            s.queueTurn('right');
          }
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
          if (s.mode === 'runner' && s.runnerState === 'crashed') {
            s.startRunner();
          } else {
            s.triggerJump();
          }
          break;
        case 'KeyS':
        case 'ArrowDown':
          e.preventDefault();
          s.triggerSlide();
          break;
        case 'KeyV':
          s.togglePOV();
          break;
        case 'KeyC':
          s.toggleSelfieView();
          break;
        case 'KeyP':
          s.togglePause();
          break;
        case 'KeyM': {
          const next = !s.audioEnabled;
          s.toggleAudio();
          soundscape.setEnabled(next);
          break;
        }
        case 'KeyG':
          s.setZonePanelOpen(!s.isZonePanelOpen);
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

  return (
    <main
      className="relative h-screen w-screen overflow-hidden bg-[#071912]"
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
          if (s.mode === 'runner') {
            s.shiftLane(-1);
            if (canQueueJunctionTurn) s.queueTurn('left');
          } else {
            s.queueTurn('left');
          }
        } else if (dir === 'right') {
          if (s.mode === 'runner') {
            s.shiftLane(1);
            if (canQueueJunctionTurn) s.queueTurn('right');
          } else {
            s.queueTurn('right');
          }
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
      <TopBar />
      <QuickNavBar />
      <LiveGPSController />
      <MultiplayerController />
      <MiniMap />
      <ZoneSelector />
      <SpecimenDrawer />
      <RangerPortraitBadge />
      <RunnerHUD />
    </main>
  );
}
