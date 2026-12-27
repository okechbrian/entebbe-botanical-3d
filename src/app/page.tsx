'use client';

import { usePathname } from 'next/navigation';
import Adventure from './expedition/3d/Adventure';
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
import { WeatherDispatchHUD } from '@/components/hud/WeatherDispatchHUD';
import { InteractionPromptHUD } from '@/components/hud/InteractionPromptHUD';
import { useGardenStore } from '@/lib/store/useGardenStore';
import { soundscape } from '@/lib/audio/soundscape';
import {
  classifySwipeGesture,
  freeRoamInput,
  liveTraversalSnapshot,
  queueCornerPan,
} from '@/lib/runner/inputPhysics';

export default function HomePage() {
  const story=usePathname()==='/expedition/3d';
  const roaming=useGardenStore(s=>s.mode==='tour' && s.gpsMode!=='live' && s.tourControlMode==='free_roam');
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const touchFiredRef = useRef(false);

  useEffect(() => {
    const initial = useGardenStore.getState();
    const params = new URLSearchParams(window.location.search);
    if (params.get('mode') === 'runner') {
      initial.startRunner();
    } else if ((story || params.get('roam') === 'rainforest') && initial.gpsMode === 'off') {
      initial.setTourControlMode('free_roam');
      initial.navigateToZone('rainforest', 'Rainforest', true);
    }
    const unlockAudio = () => {
      if (useGardenStore.getState().audioEnabled) {
        soundscape.init();
      }
    };
    window.addEventListener('pointerdown', unlockAudio, { once: true });
    window.addEventListener('keydown', unlockAudio, { once: true });

    const heldKeys = new Set<string>();
    const syncFreeRoamAxes = () => {
      const fwd =
        (heldKeys.has('KeyW') || heldKeys.has('ArrowUp') ? 1 : 0) -
        (heldKeys.has('KeyS') || heldKeys.has('ArrowDown') ? 1 : 0);
      const right =
        (heldKeys.has('KeyD') || heldKeys.has('ArrowRight') ? 1 : 0) -
        (heldKeys.has('KeyA') || heldKeys.has('ArrowLeft') ? 1 : 0);
      freeRoamInput.keyForward = fwd;
      freeRoamInput.keyRight = right;
      freeRoamInput.sprint = heldKeys.has('ShiftLeft') || heldKeys.has('ShiftRight');
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      const s = useGardenStore.getState();
      if(s.mode==='tour' && s.tourControlMode==='free_roam' && s.gpsMode!=='live')return;
      const canQueueJunctionTurn =
        liveTraversalSnapshot.hasMultiFork && liveTraversalSnapshot.remainingMeters <= 18;

      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        heldKeys.add(e.code);
        syncFreeRoamAxes();
        return;
      }

      if (e.code === 'Escape') {
        if (s.activeInteraction) {
          s.setActiveInteraction(null);
        } else if (s.isSeated) {
          s.setSeated(null);
        } else if (s.isWeatherBriefingOpen) {
          s.setWeatherBriefingOpen(false);
        }
        return;
      }

      // GTA Open-World Free-Roam Controls in Tour mode
      if (
        s.mode === 'tour' &&
        (e.code === 'KeyW' ||
          e.code === 'KeyS' ||
          e.code === 'KeyA' ||
          e.code === 'KeyD' ||
          e.code === 'ArrowUp' ||
          e.code === 'ArrowDown' ||
          e.code === 'ArrowLeft' ||
          e.code === 'ArrowRight')
      ) {
        e.preventDefault();
        heldKeys.add(e.code);
        syncFreeRoamAxes();
        if (s.gpsMode !== 'live') {
          if (s.tourControlMode !== 'free_roam') {
            s.setTourControlMode('free_roam');
          }
          if (s.isSeated) {
            s.setSeated(null);
          }
        }
        return;
      }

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
          if (s.mode === 'runner') {
            s.queueTurn('left');
          } else {
            queueCornerPan(-Math.PI / 4);
          }
          break;
        case 'KeyE':
          e.preventDefault();
          if (s.mode === 'runner') {
            s.queueTurn('right');
          } else if (s.isSeated || s.nearbyInteractable) {
            s.triggerNearbyInteraction();
          } else {
            queueCornerPan(Math.PI / 4);
          }
          break;
        case 'KeyF':
          if (s.mode === 'tour') {
            e.preventDefault();
            s.triggerNearbyInteraction();
          }
          break;
        case 'KeyW':
        case 'ArrowUp':
        case 'Space':
          e.preventDefault();
          if (s.mode === 'runner' && s.runnerState === 'crashed') {
            s.startRunner();
          } else if (s.isSeated) {
            s.setSeated(null);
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

    const onKeyUp = (e: KeyboardEvent) => {
      if (heldKeys.delete(e.code)) {
        syncFreeRoamAxes();
      }
    };

    const onWindowBlur = () => {
      heldKeys.clear();
      freeRoamInput.joyForward = freeRoamInput.joyRight = 0;
      syncFreeRoamAxes();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onWindowBlur);
    return () => {
      onWindowBlur();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onWindowBlur);
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
    };
  }, [story]);

  return (
    <main
      className="relative h-screen w-screen overflow-hidden bg-[#071912]"
      onTouchStart={(e) => {
        const s = useGardenStore.getState();
        if (s.mode === 'tour' && (s.tourControlMode === 'free_roam' || s.gpsMode === 'live')) {
          touchStartRef.current = null;
          return;
        }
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
      <Adventure active={roaming}/>
      {!roaming&&<>
        <TopBar />
        <QuickNavBar />
        <WeatherDispatchHUD />
        <RangerPortraitBadge />
        <RunnerHUD />
      </>}
      <InteractionPromptHUD />
      <LiveGPSController />
      <MultiplayerController />
      <MiniMap />
      <ZoneSelector />
      <SpecimenDrawer />
    </main>
  );
}
