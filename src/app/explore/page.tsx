'use client';

import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { Compass, LocateFixed, Pause } from 'lucide-react';
import { GameShell } from '@/components/shell/GameShell';
import { ExplorePauseTools } from '@/components/hud/ExplorePauseTools';
import { MiniMap } from '@/components/hud/MiniMap';
import { ZoneSelector } from '@/components/hud/ZoneSelector';
import { SpecimenDrawer } from '@/components/hud/SpecimenDrawer';
import { LiveGPSController } from '@/components/hud/LiveGPSController';
import { MultiplayerController } from '@/components/hud/MultiplayerController';
import { WeatherDispatchHUD } from '@/components/hud/WeatherDispatchHUD';
import { InteractionPromptHUD } from '@/components/hud/InteractionPromptHUD';
import { getZoneById } from '@/lib/gis/data';
import { useGardenStore } from '@/lib/store/useGardenStore';
import { soundscape } from '@/lib/audio/soundscape';
import { freeRoamInput, queueCornerPan } from '@/lib/runner/inputPhysics';

const GardenCanvas = dynamic(
  () => import('@/components/scene/GardenCanvas').then((m) => m.GardenCanvas),
  { ssr: false }
);

export default function ExplorePage() {
  const [menuPaused, setMenuPaused] = useState(false);
  const currentZoneId = useGardenStore((s) => s.currentZoneId);
  const gpsMode = useGardenStore((s) => s.gpsMode);
  const tourControlMode = useGardenStore((s) => s.tourControlMode);
  const setTourControlMode = useGardenStore((s) => s.setTourControlMode);

  const zone = getZoneById(currentZoneId);

  // Initialize Explore mode cleanly on mount
  useEffect(() => {
    const s = useGardenStore.getState();
    s.setMode('tour');
    const params = new URLSearchParams(window.location.search);
    if (params.get('roam') === 'rainforest' && s.gpsMode === 'off') {
      s.setTourControlMode('free_roam');
      s.navigateToZone('rainforest', 'Rainforest', true);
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
      const st = useGardenStore.getState();

      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        heldKeys.add(e.code);
        syncFreeRoamAxes();
        return;
      }

      if (
        e.code === 'KeyW' ||
        e.code === 'KeyS' ||
        e.code === 'KeyA' ||
        e.code === 'KeyD' ||
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown' ||
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowRight'
      ) {
        e.preventDefault();
        heldKeys.add(e.code);
        syncFreeRoamAxes();
        if (st.gpsMode !== 'live') {
          if (st.tourControlMode !== 'free_roam') {
            st.setTourControlMode('free_roam');
          }
          if (st.isSeated) {
            st.setSeated(null);
          }
        }
        return;
      }

      switch (e.code) {
        case 'KeyQ':
          e.preventDefault();
          queueCornerPan(-Math.PI / 4);
          break;
        case 'KeyE':
          e.preventDefault();
          if (st.isSeated || st.nearbyInteractable) {
            st.triggerNearbyInteraction();
          } else {
            queueCornerPan(Math.PI / 4);
          }
          break;
        case 'KeyF':
          e.preventDefault();
          st.triggerNearbyInteraction();
          break;
        case 'Space':
          e.preventDefault();
          if (st.isSeated) st.setSeated(null);
          else st.triggerJump();
          break;
        case 'KeyV':
          st.togglePOV();
          break;
        case 'KeyC':
          st.toggleSelfieView();
          break;
        case 'KeyM': {
          const next = !st.audioEnabled;
          st.toggleAudio();
          soundscape.setEnabled(next);
          break;
        }
        case 'KeyG':
          st.setZonePanelOpen(!st.isZonePanelOpen);
          break;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (heldKeys.delete(e.code)) {
        syncFreeRoamAxes();
      }
    };

    const onBlur = () => {
      heldKeys.clear();
      freeRoamInput.joyForward = freeRoamInput.joyRight = 0;
      syncFreeRoamAxes();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      onBlur();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
    };
  }, []);

  const handlePauseChange = (nextPaused: boolean) => {
    setMenuPaused(nextPaused);
    const st = useGardenStore.getState();
    if (st.gpsMode !== 'live') {
      if (st.isPaused !== nextPaused) {
        st.togglePause();
      }
    }
  };

  return (
    <GameShell
      mode="explore"
      paused={menuPaused}
      onPauseChange={handlePauseChange}
      disableAutoPauseOnHide={gpsMode === 'live'}
      pauseSubtitle={`Zone: ${zone.name}`}
      modeSlot={<ExplorePauseTools onClosePause={() => handlePauseChange(false)} />}
    >
      <main className="relative h-screen w-screen overflow-hidden bg-[var(--bg-deep)]">
        <GardenCanvas />

        {/* Minimal Mode-Scoped Explore Top Strip (Zone Pill + Pause/Tools) */}
        <header className="pointer-events-none fixed inset-x-0 top-0 z-30 flex items-center justify-between gap-2 px-3 py-2.5 sm:px-4">
          <div className="pointer-events-auto flex items-center gap-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-3 py-1.5 shadow-xl backdrop-blur-md">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-300">
              <Compass className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-bold text-white sm:text-sm">
                <span
                  className="inline-block h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: zone.color }}
                />
                <span className="truncate">{zone.shortName}</span>
              </div>
              <div className="flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
                <span>{tourControlMode === 'free_roam' ? 'Free Roam' : 'Guided Trail'}</span>
                {gpsMode !== 'off' && (
                  <span className="inline-flex items-center gap-1 font-semibold text-sky-300">
                    <LocateFixed className="h-3 w-3" /> GPS
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="pointer-events-auto flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setTourControlMode(tourControlMode === 'free_roam' ? 'auto_trail' : 'free_roam')
              }
              className="hidden cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-3 py-2 text-xs font-semibold text-[var(--text-secondary)] shadow-lg backdrop-blur-md transition hover:border-emerald-300/60 hover:text-white sm:inline-flex"
            >
              {tourControlMode === 'free_roam' ? 'Auto Trail' : 'Free Roam'}
            </button>
            <button
              type="button"
              aria-label="Pause and park tools"
              onClick={() => handlePauseChange(true)}
              className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-accent)] bg-[var(--bg-panel)] px-3.5 py-2 text-xs font-bold text-[#ffda8a] shadow-lg backdrop-blur-md transition hover:bg-amber-400/20"
            >
              <Pause className="h-3.5 w-3.5" />
              <span>Menu</span>
            </button>
          </div>
        </header>

        {/* Explore-Only Overlays (opened on demand via Park Tools or world proximity) */}
        <InteractionPromptHUD />
        <LiveGPSController />
        <MultiplayerController />
        <WeatherDispatchHUD />
        <MiniMap />
        <ZoneSelector />
        <SpecimenDrawer />
      </main>
    </GameShell>
  );
}
