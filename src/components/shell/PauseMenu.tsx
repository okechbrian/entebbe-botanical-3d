'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import {
  ArrowLeft,
  Home,
  Keyboard,
  Play,
  RotateCcw,
  Settings,
  X,
} from 'lucide-react';
import { Button, KeyHint, Panel } from '@/components/ui/primitives';
import { SettingsPanel } from '@/components/shell/SettingsPanel';
import { MODE_META, type GameModeRoute } from '@/lib/store/useSettingsStore';

export const MODE_CONTROLS: Record<GameModeRoute, [string, string][]> = {
  explore: [
    ['WASD / Arrows', 'Walk & Free-Roam (Shift to sprint)'],
    ['Mouse / Touch Drag', 'Orbit camera around ranger'],
    ['V / C', 'Toggle 1st-Person POV / Selfie camera'],
    ['E / F', 'Interact with nearby bench, plaque or shelter'],
    ['M', 'Mute / unmute spatial soundscape'],
    ['Esc / P', 'Open Pause & Park Tools'],
  ],
  run: [
    ['A / D or ← / →', 'Switch lanes & queue trail turns'],
    ['W / ↑ / Space', 'Jump over buttress roots'],
    ['S / ↓', 'Slide under hanging lianas'],
    ['Swipe (Touch)', 'Left / Right / Jump / Slide'],
    ['Esc / P', 'Pause run'],
  ],
  story: [
    ['WASD / Left Stick', 'Move (Shift sprint · Q walk)'],
    ['Space', 'Jump · Double-jump to glide with Canopy Wings'],
    ['C', 'Crouch under branches & sneak near wildlife'],
    ['E / F', 'Climb / Interact · Raise field camera & shoot'],
    ['R', 'Recenter camera'],
    ['Esc', 'Pause, Field Journal & Settings'],
  ],
  rally: [
    ['WASD / Arrows', 'Steer, Gas & Brake / Reverse'],
    ['Space', 'Handbrake slide'],
    ['C', 'Cycle Chase / Cockpit / Hood camera'],
    ['Q / E · M', 'Shift down / up · Auto / Manual gearbox'],
    ['V / L / R', 'Wipers · Headlights · Recover (+5s)'],
    ['I · Shift', 'VW Polo 9N3 Ignition · Clutch'],
    ['Z / X / B / H', 'VW Polo Indicators · Hazards · Horn'],
    ['Esc / P', 'Pause rally'],
  ],
};

type PauseSubView = 'main' | 'settings' | 'controls';

interface PauseMenuProps {
  open: boolean;
  mode: GameModeRoute;
  onResume: () => void;
  onRestart?: () => void;
  restartLabel?: string;
  modeSlot?: ReactNode;
  subtitle?: string;
}

export function PauseMenu({
  open,
  mode,
  onResume,
  onRestart,
  restartLabel = 'Restart',
  modeSlot,
  subtitle,
}: PauseMenuProps) {
  const [subView, setSubView] = useState<PauseSubView>('main');

  useEffect(() => {
    if (!open) {
      setSubView('main');
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (subView !== 'main') {
          setSubView('main');
        } else {
          onResume();
        }
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, subView, onResume]);

  if (!open || typeof document === 'undefined') return null;

  const meta = MODE_META[mode];

  return createPortal(
    <div
      className="fixed inset-0 z-[340] flex items-center justify-center bg-black/70 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label={`${meta.title} — Paused`}
      onClick={onResume}
    >
      <Panel
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto p-5 sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top bar */}
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#ffba40]">
              {meta.title}
            </p>
            <h2 className="mt-0.5 text-2xl font-extrabold tracking-tight text-white">
              {subView === 'main'
                ? 'Paused'
                : subView === 'settings'
                  ? 'Settings'
                  : 'Controls'}
            </h2>
            {subtitle && subView === 'main' && (
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">{subtitle}</p>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            {subView !== 'main' && (
              <Button variant="ghost" size="sm" onClick={() => setSubView('main')}>
                <ArrowLeft className="h-4 w-4" />
                Back
              </Button>
            )}
            <button
              type="button"
              onClick={onResume}
              aria-label="Resume game"
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-white/5 text-[var(--text-secondary)] transition hover:border-white/40 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Main pause view */}
        {subView === 'main' && (
          <div className="mt-4 space-y-3">
            <Button variant="primary" size="lg" fullWidth onClick={onResume}>
              <Play className="h-4 w-4" />
              Resume
            </Button>

            {onRestart && (
              <Button
                variant="secondary"
                size="md"
                fullWidth
                onClick={() => {
                  onRestart();
                }}
              >
                <RotateCcw className="h-4 w-4" />
                {restartLabel}
              </Button>
            )}

            {modeSlot && (
              <div className="rounded-xl border border-[var(--border-subtle)] bg-black/25 p-3.5">
                {modeSlot}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <Button variant="secondary" onClick={() => setSubView('settings')}>
                <Settings className="h-4 w-4 text-[#ffba40]" />
                Settings
              </Button>
              <Button variant="secondary" onClick={() => setSubView('controls')}>
                <Keyboard className="h-4 w-4 text-emerald-300" />
                Controls
              </Button>
            </div>

            <div className="border-t border-[var(--border-subtle)] pt-3">
              <Link
                href="/"
                className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-rose-400/30 bg-rose-500/10 px-4 py-2 text-sm font-semibold text-rose-100 transition hover:border-rose-400 hover:bg-rose-500/20"
              >
                <Home className="h-4 w-4" />
                Quit to Main Menu
              </Link>
            </div>
          </div>
        )}

        {/* Settings sub-view */}
        {subView === 'settings' && (
          <div className="mt-4">
            <SettingsPanel />
          </div>
        )}

        {/* Controls sub-view */}
        {subView === 'controls' && (
          <dl className="mt-4 space-y-2">
            {MODE_CONTROLS[mode].map(([keys, desc]) => (
              <div
                key={keys}
                className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-white/[0.03] px-3.5 py-2.5 text-sm"
              >
                <dt>
                  <KeyHint>{keys}</KeyHint>
                </dt>
                <dd className="text-right text-xs text-[var(--text-secondary)]">{desc}</dd>
              </div>
            ))}
          </dl>
        )}
      </Panel>
    </div>,
    document.body
  );
}
