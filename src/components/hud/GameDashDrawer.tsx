'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import {
  BookOpen,
  Compass,
  Flag,
  Footprints,
  Keyboard,
  LayoutGrid,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import { readDashMetadata, type DashMetadata } from '@/lib/hud/dashMetadata';

export type DashExperienceId = 'tour' | 'runner' | 'rally' | 'adventure' | 'guide';

interface GameDashDrawerProps {
  activeExperience: DashExperienceId;
  variant?: 'tour' | 'rally' | 'adventure';
  zoneName?: string;
  onSwitchToTour?: () => void;
  onSwitchToRunner?: () => void;
  onExitRally?: () => void;
  onBeforeOpen?: () => void;
}

const CONTROLS_BY_MODE: Record<DashExperienceId, { title: string; items: [string, string][] }> = {
  rally: {
    title: 'Red Earth Rally Controls',
    items: [
      ['WASD / Arrows', 'Steer, Gas & Brake'],
      ['Space', 'Handbrake / Slide'],
      ['C', 'Switch Camera (Chase / Cockpit / Hood)'],
      ['Q / E · M', 'Shift Gears · Auto / Manual'],
      ['V / L / R', 'Wipers · Headlights · Recover (+5s)'],
      ['I · Shift', 'VW Polo Ignition · Clutch'],
      ['Z / X / B / H', 'Polo Indicators · Hazards · Horn'],
    ],
  },
  tour: {
    title: '3D Park Tour & GPS Controls',
    items: [
      ['WASD / Arrows', 'Free-Roam Walk (Shift to Sprint)'],
      ['Drag View', 'Orbit / Look Around'],
      ['V', 'Toggle 3rd-Person / 1st-Person POV'],
      ['E', 'Interact with Nearby Bench or Sign'],
      ['M / Space', 'Mute Audio · Pause Auto-Tour'],
    ],
  },
  runner: {
    title: 'Trail Runner Controls',
    items: [
      ['A / D or ← / →', 'Switch Lanes & Queue Turns'],
      ['W / Space / ↑', 'Jump Buttress Roots'],
      ['S / ↓', 'Slide Under Hanging Lianas'],
      ['Swipe (Mobile)', 'Left / Right / Up / Down'],
    ],
  },
  adventure: {
    title: 'The White Flash 3D Controls',
    items: [
      ['WASD / Stick', 'Move (Shift to Sprint, Q Walk)'],
      ['Space / C', 'Jump (Double-Jump to Glide) / Crouch'],
      ['E / F', 'Interact / Aim Camera & Photograph'],
      ['Esc', 'Pause, Field Journal & Rally Entry'],
    ],
  },
  guide: {
    title: 'Field Guide Navigation',
    items: [
      ['Hub', 'Jump into any 3D experience'],
      ['Scroll', 'Browse Entebbe botanical plates'],
    ],
  },
};

export function GameDashDrawer({
  activeExperience,
  variant = 'tour',
  zoneName,
  onSwitchToTour,
  onSwitchToRunner,
  onExitRally,
  onBeforeOpen,
}: GameDashDrawerProps) {
  const [open, setOpen] = useState(false);
  const [showControls, setShowControls] = useState(false);
  const [meta, setMeta] = useState<DashMetadata>({
    runnerHighScore: 0,
    rallyBestTimeSec: null,
    rallyBestLabel: null,
    adventureDiscoveries: 0,
  });

  const openDrawer = () => {
    onBeforeOpen?.();
    setMeta(readDashMetadata());
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const controls = CONTROLS_BY_MODE[activeExperience];

  const triggerClass =
    variant === 'rally'
      ? 'rr-hub-btn'
      : variant === 'adventure'
        ? 'inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-amber-300/40 bg-emerald-950/90 px-3 py-2 text-xs font-semibold text-amber-100 shadow-lg backdrop-blur-md transition hover:border-amber-300 hover:bg-emerald-900'
        : 'flex cursor-pointer items-center gap-1.5 rounded-xl border border-amber-300/35 bg-amber-400/15 px-2.5 py-2 text-xs font-semibold text-amber-100 shadow-lg backdrop-blur-md transition hover:border-amber-300 hover:bg-amber-400/25';

  return (
    <>
      <button
        type="button"
        onClick={openDrawer}
        aria-label="Open Game Hub"
        aria-expanded={open}
        title="Switch Experiences & Game Hub"
        className={triggerClass}
      >
        <LayoutGrid className="h-3.5 w-3.5 shrink-0" />
        <span>Hub</span>
      </button>

      {open && typeof document !== 'undefined' &&
        createPortal(
        <div
          className="fixed inset-0 z-[320] flex justify-start bg-slate-950/65 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Entebbe Botanical Gardens Game Hub"
          onClick={() => setOpen(false)}
        >
          <aside
            className="flex h-full w-full max-w-md flex-col overflow-y-auto border-r border-emerald-400/25 bg-emerald-950/95 p-5 text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-4">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-amber-300">
                  Entebbe · Uganda
                </p>
                <h2 className="mt-0.5 text-lg font-bold tracking-tight text-white">
                  Experience Hub
                </h2>
                <p className="text-xs text-emerald-200/75">
                  Switch seamlessly across all 5 garden experiences
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close Game Hub"
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-white/15 bg-white/5 text-emerald-100 transition hover:border-white/40 hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Macro Experience Cards */}
            <div className="mt-4 space-y-2.5">
              {/* 1. Red Earth Rally */}
              <Link
                href="/rally"
                onClick={() => setOpen(false)}
                className={`group flex items-start gap-3 rounded-2xl border p-3.5 transition ${
                  activeExperience === 'rally'
                    ? 'border-amber-400/70 bg-amber-400/15'
                    : 'border-white/12 bg-white/5 hover:border-amber-300/50 hover:bg-white/10'
                }`}
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-400/20 text-amber-300">
                  <Flag className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-white">Red Earth Rally</span>
                    {activeExperience === 'rally' ? (
                      <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-bold text-slate-950">
                        Active
                      </span>
                    ) : meta.rallyBestLabel ? (
                      <span className="rounded-full bg-amber-400/20 px-2 py-0.5 text-[10px] font-semibold text-amber-200">
                        Best {meta.rallyBestLabel}
                      </span>
                    ) : (
                      <span className="text-[10px] font-medium text-emerald-200/70">4 Cars</span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-emerald-100/75">
                    Circuit race &amp; 1.98 km time trial across mapped garden roads, including VW Polo 9N3.
                  </p>
                </div>
              </Link>

              {/* 2. 3D Park Tour & Live GPS */}
              {onSwitchToTour ? (
                <button
                  type="button"
                  onClick={() => {
                    onSwitchToTour();
                    setOpen(false);
                  }}
                  className={`group flex w-full cursor-pointer items-start gap-3 rounded-2xl border p-3.5 text-left transition ${
                    activeExperience === 'tour'
                      ? 'border-emerald-400/70 bg-emerald-500/15'
                      : 'border-white/12 bg-white/5 hover:border-emerald-300/50 hover:bg-white/10'
                  }`}
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-400/20 text-emerald-300">
                    <Compass className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-white">3D Park Tour &amp; Live GPS</span>
                      {activeExperience === 'tour' ? (
                        <span className="rounded-full bg-emerald-400 px-2 py-0.5 text-[10px] font-bold text-slate-950">
                          Active
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-0.5 text-xs text-emerald-100/75">
                      {zoneName ? `Current zone: ${zoneName} · ` : ''}Free-roam walk, A* routing, live weather &amp; multiplayer.
                    </p>
                  </div>
                </button>
              ) : (
                <Link
                  href="/"
                  onClick={() => {
                    onExitRally?.();
                    setOpen(false);
                  }}
                  className={`group flex items-start gap-3 rounded-2xl border p-3.5 transition ${
                    activeExperience === 'tour'
                      ? 'border-emerald-400/70 bg-emerald-500/15'
                      : 'border-white/12 bg-white/5 hover:border-emerald-300/50 hover:bg-white/10'
                  }`}
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-400/20 text-emerald-300">
                    <Compass className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-white">3D Park Tour &amp; Live GPS</span>
                      <span className="text-[10px] font-medium text-emerald-200/70">5 Zones</span>
                    </div>
                    <p className="mt-0.5 text-xs text-emerald-100/75">
                      Free-roam walk, real OpenStreetMap trails, phone GPS, live weather &amp; meetups.
                    </p>
                  </div>
                </Link>
              )}

              {/* 3. Trail Runner */}
              {onSwitchToRunner ? (
                <button
                  type="button"
                  onClick={() => {
                    onSwitchToRunner();
                    setOpen(false);
                  }}
                  className={`group flex w-full cursor-pointer items-start gap-3 rounded-2xl border p-3.5 text-left transition ${
                    activeExperience === 'runner'
                      ? 'border-yellow-400/70 bg-yellow-400/15'
                      : 'border-white/12 bg-white/5 hover:border-yellow-300/50 hover:bg-white/10'
                  }`}
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-yellow-400/20 text-yellow-300">
                    <Zap className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-white">Trail Runner</span>
                      {activeExperience === 'runner' ? (
                        <span className="rounded-full bg-yellow-400 px-2 py-0.5 text-[10px] font-bold text-slate-950">
                          Active
                        </span>
                      ) : meta.runnerHighScore > 0 ? (
                        <span className="rounded-full bg-yellow-400/20 px-2 py-0.5 text-[10px] font-semibold text-yellow-200">
                          Best {meta.runnerHighScore.toLocaleString()}
                        </span>
                      ) : (
                        <span className="text-[10px] font-medium text-emerald-200/70">Leaderboard</span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-emerald-100/75">
                      3-lane rainforest sprint, monkey chasers, botanical seeds &amp; global leaderboard.
                    </p>
                  </div>
                </button>
              ) : (
                <Link
                  href="/?mode=runner"
                  onClick={() => setOpen(false)}
                  className="group flex items-start gap-3 rounded-2xl border border-white/12 bg-white/5 p-3.5 transition hover:border-yellow-300/50 hover:bg-white/10"
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-yellow-400/20 text-yellow-300">
                    <Zap className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-white">Trail Runner</span>
                      {meta.runnerHighScore > 0 ? (
                        <span className="rounded-full bg-yellow-400/20 px-2 py-0.5 text-[10px] font-semibold text-yellow-200">
                          Best {meta.runnerHighScore.toLocaleString()}
                        </span>
                      ) : (
                        <span className="text-[10px] font-medium text-emerald-200/70">Leaderboard</span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-emerald-100/75">
                      3-lane rainforest sprint, monkey chasers, botanical seeds &amp; global leaderboard.
                    </p>
                  </div>
                </Link>
              )}

              {/* 4. The White Flash 3D Adventure */}
              <Link
                href="/expedition/3d"
                onClick={() => {
                  onExitRally?.();
                  setOpen(false);
                }}
                className={`group flex items-start gap-3 rounded-2xl border p-3.5 transition ${
                  activeExperience === 'adventure'
                    ? 'border-sky-400/70 bg-sky-400/15'
                    : 'border-white/12 bg-white/5 hover:border-sky-300/50 hover:bg-white/10'
                }`}
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-400/20 text-sky-300">
                  <Sparkles className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-white">The White Flash 3D</span>
                    {activeExperience === 'adventure' ? (
                      <span className="rounded-full bg-sky-400 px-2 py-0.5 text-[10px] font-bold text-slate-950">
                        Active
                      </span>
                    ) : meta.adventureDiscoveries > 0 ? (
                      <span className="rounded-full bg-sky-400/20 px-2 py-0.5 text-[10px] font-semibold text-sky-200">
                        {meta.adventureDiscoveries} Found
                      </span>
                    ) : (
                      <span className="text-[10px] font-medium text-emerald-200/70">Story</span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-emerald-100/75">
                    5-zone canopy adventure, colobus photography, canopy flights &amp; Skykeeper finale.
                  </p>
                </div>
              </Link>

              {/* 5. Illustrated Field Guide */}
              <Link
                href="/welcome"
                onClick={() => setOpen(false)}
                className={`group flex items-start gap-3 rounded-2xl border p-3.5 transition ${
                  activeExperience === 'guide'
                    ? 'border-teal-400/70 bg-teal-400/15'
                    : 'border-white/12 bg-white/5 hover:border-teal-300/50 hover:bg-white/10'
                }`}
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-400/20 text-teal-300">
                  <BookOpen className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-white">Illustrated Field Guide</span>
                    <Footprints className="h-3.5 w-3.5 text-teal-300/70" />
                  </div>
                  <p className="mt-0.5 text-xs text-emerald-100/75">
                    Botanical plates and wildlife notes from Heritage Lawn to Lake Victoria.
                  </p>
                </div>
              </Link>
            </div>

            {/* Collapsible Context-Aware Controls Cheat Sheet */}
            <div className="mt-5 border-t border-white/10 pt-4">
              <button
                type="button"
                onClick={() => setShowControls((v) => !v)}
                className="flex w-full cursor-pointer items-center justify-between rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-xs font-semibold text-emerald-100 transition hover:bg-white/10"
              >
                <span className="flex items-center gap-2">
                  <Keyboard className="h-4 w-4 text-amber-300" />
                  {controls.title}
                </span>
                <span className="text-[11px] text-emerald-300">
                  {showControls ? 'Hide' : 'Show'}
                </span>
              </button>

              {showControls && (
                <dl className="mt-2.5 space-y-1.5 rounded-xl border border-white/10 bg-black/25 p-3 text-xs">
                  {controls.items.map(([keyCombo, desc]) => (
                    <div key={keyCombo} className="flex items-center justify-between gap-2">
                      <dt className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[11px] text-amber-200">
                        {keyCombo}
                      </dt>
                      <dd className="text-right text-emerald-100/85">{desc}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>
          </aside>
        </div>,
        document.body
      )}
    </>
  );
}
