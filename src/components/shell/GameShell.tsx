'use client';

import { useEffect, type ReactNode } from 'react';
import { PauseMenu } from '@/components/shell/PauseMenu';
import { useSettingsStore, type GameModeRoute } from '@/lib/store/useSettingsStore';
import { soundscape } from '@/lib/audio/soundscape';

interface GameShellProps {
  mode: GameModeRoute;
  paused: boolean;
  onPauseChange: (paused: boolean) => void;
  onRestart?: () => void;
  restartLabel?: string;
  modeSlot?: ReactNode;
  pauseSubtitle?: string;
  /** Disable built-in Esc/P key toggle if the mode handles Esc itself (e.g. Rally garage) */
  disableEscToggle?: boolean;
  /** Disable auto-pause on tab hidden (e.g. live GPS walking in pocket) */
  disableAutoPauseOnHide?: boolean;
  children: ReactNode;
}

export function GameShell({
  mode,
  paused,
  onPauseChange,
  onRestart,
  restartLabel,
  modeSlot,
  pauseSubtitle,
  disableEscToggle = false,
  disableAutoPauseOnHide = false,
  children,
}: GameShellProps) {
  // Record last played mode for Title Screen "Continue"
  useEffect(() => {
    useSettingsStore.getState().recordLastMode(mode);
  }, [mode]);

  // Pause when browser tab becomes hidden
  useEffect(() => {
    if (disableAutoPauseOnHide) return;
    const onVis = () => {
      if (document.hidden && !paused) {
        onPauseChange(true);
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [disableAutoPauseOnHide, paused, onPauseChange]);

  // Suspend ambient soundscape while paused; restore when unpaused (respecting global mute)
  useEffect(() => {
    if (paused) {
      soundscape.setEnabled(false);
    } else if (!useSettingsStore.getState().muted) {
      soundscape.setEnabled(true);
    }
  }, [paused]);

  // Global Esc / P pause trigger when not paused
  useEffect(() => {
    if (disableEscToggle || paused) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) {
        e.preventDefault();
        onPauseChange(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [disableEscToggle, paused, onPauseChange]);

  return (
    <>
      {children}
      <PauseMenu
        open={paused}
        mode={mode}
        onResume={() => onPauseChange(false)}
        onRestart={onRestart}
        restartLabel={restartLabel}
        modeSlot={modeSlot}
        subtitle={pauseSubtitle}
      />
    </>
  );
}
