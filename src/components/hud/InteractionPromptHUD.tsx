'use client';

import {
  AlertTriangle,
  Armchair,
  BookOpen,
  Compass,
  Droplets,
  Navigation,
  Sparkles,
  Waves,
  X,
} from 'lucide-react';
import { useGardenStore } from '@/lib/store/useGardenStore';
import { STATIC_WORLD_INTERACTABLES } from '@/lib/world/interactables';

export function InteractionPromptHUD() {
  const mode = useGardenStore((s) => s.mode);
  const isSeated = useGardenStore((s) => s.isSeated);
  const nearbyInteractable = useGardenStore((s) => s.nearbyInteractable);
  const activeInteraction = useGardenStore((s) => s.activeInteraction);
  const visitedInteractables = useGardenStore((s) => s.visitedInteractables);
  const waterWarning = useGardenStore((s) => s.waterWarning);
  const hydrology = useGardenStore((s) => s.hydrology);

  const triggerNearbyInteraction = useGardenStore((s) => s.triggerNearbyInteraction);
  const setActiveInteraction = useGardenStore((s) => s.setActiveInteraction);
  const navigateToZone = useGardenStore((s) => s.navigateToZone);

  if (mode !== 'tour') return null;

  return (
    <>
      {/* Subtle Shoreline / Wading Warning Banner (Top-Center, Never Covers Character) */}
      {waterWarning && (
        <div className="pointer-events-none fixed left-1/2 top-[7.1rem] z-20 -translate-x-1/2 rounded-full border border-sky-300/50 bg-sky-950/92 px-3.5 py-1 text-[11px] font-semibold text-sky-100 shadow-xl backdrop-blur-md sm:top-[7.4rem]">
          <span className="flex items-center gap-1.5 whitespace-nowrap">
            <Waves className="h-3.5 w-3.5 text-sky-300" />
            {waterWarning}
          </span>
        </div>
      )}

      {/* GTA-Style Proximity [E] / Tap Action Pill (Docked Above Bottom-Right Controls — Zero Character Overlap!) */}
      {(isSeated || nearbyInteractable) && !activeInteraction && (
        <button
          type="button"
          onClick={triggerNearbyInteraction}
          className="pointer-events-auto fixed bottom-[4.35rem] right-2.5 z-20 flex max-w-[16rem] cursor-pointer items-center gap-2 rounded-2xl border border-amber-300/55 bg-emerald-950/92 px-3 py-2 text-left shadow-2xl backdrop-blur-md transition hover:scale-[1.02] hover:border-amber-200 sm:bottom-[4.85rem] sm:right-4 sm:max-w-xs"
        >
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-amber-400 font-mono text-xs font-extrabold text-amber-950 shadow">
            E
          </span>
          <div className="min-w-0">
            <div className="truncate text-xs font-bold text-white">
              {isSeated ? 'Stand Up from Bench' : nearbyInteractable?.actionLabel}
            </div>
            <div className="truncate text-[10px] text-amber-200/85">
              {isSeated
                ? 'Press E, WASD, or tap to resume walking'
                : `${nearbyInteractable?.title} · ${Math.max(1, Math.round(nearbyInteractable?.distance ?? 1))}m`}
            </div>
          </div>
        </button>
      )}

      {/* World Prop Field Inspection Modal */}
      {activeInteraction && (
        <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl border border-emerald-400/35 bg-emerald-950/96 p-5 text-emerald-50 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-amber-400/20 text-amber-300">
                  {activeInteraction.kind === 'water_gauge' ? (
                    <Waves className="h-5 w-5" />
                  ) : activeInteraction.kind === 'barricade' ? (
                    <AlertTriangle className="h-5 w-5 text-rose-300" />
                  ) : activeInteraction.kind === 'bench' ? (
                    <Armchair className="h-5 w-5" />
                  ) : activeInteraction.kind === 'landmark' ? (
                    <Compass className="h-5 w-5" />
                  ) : (
                    <BookOpen className="h-5 w-5" />
                  )}
                </span>
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-300">
                    {activeInteraction.kind.replace('_', ' ')}
                  </div>
                  <h2 className="text-base font-bold text-white">{activeInteraction.title}</h2>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveInteraction(null)}
                aria-label="Close Field Inspection"
                className="cursor-pointer rounded-xl bg-white/10 p-1.5 text-emerald-200 hover:bg-white/20"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-3 text-xs leading-relaxed text-emerald-100/90">
              {activeInteraction.description}
            </p>
            <p className="mt-1.5 text-[11px] font-medium text-amber-200/90">
              {activeInteraction.detailLine}
            </p>

            {/* Live Hydrology Telemetry Card inside Gauge / Shelter / Barricade */}
            {(activeInteraction.kind === 'water_gauge' ||
              activeInteraction.kind === 'shelter' ||
              activeInteraction.kind === 'barricade') && (
              <div className="mt-3 grid grid-cols-2 gap-2 rounded-2xl border border-sky-400/25 bg-sky-950/50 p-3 text-xs">
                <div>
                  <div className="text-[10px] text-sky-300/80">Lake Victoria Level</div>
                  <div className="font-mono text-sm font-bold text-white">
                    +{(hydrology.lakeSurgeCm / 100).toFixed(2)} m
                  </div>
                  <div className="text-[10px] text-sky-200/75">
                    {hydrology.lakeLevelASL.toFixed(2)} m ASL
                  </div>
                </div>
                <div>
                  <div className="flex items-center gap-1 text-[10px] text-sky-300/80">
                    <Droplets className="h-3 w-3" />
                    Ground Wetness
                  </div>
                  <div className="font-mono text-sm font-bold text-white">
                    {hydrology.groundWetnessPct}% ({hydrology.wetnessRating.replace('_', ' ')})
                  </div>
                  <div className="text-[10px] text-sky-200/75">
                    Rain now: {hydrology.telemetry.currentRainMmHr.toFixed(1)} mm/h
                  </div>
                </div>
              </div>
            )}

            <div className="mt-3 flex items-center justify-between rounded-xl bg-black/30 px-3 py-2 text-[11px] text-emerald-200/85">
              <span className="flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                Field Discovery Logged
              </span>
              <span className="font-mono font-bold text-amber-200">
                {visitedInteractables.length}/{STATIC_WORLD_INTERACTABLES.length} landmarks
              </span>
            </div>

            <div className="mt-4 flex gap-2">
              {activeInteraction.kind === 'barricade' && (
                <button
                  type="button"
                  onClick={() => {
                    navigateToZone('heritage_gate', 'Dry High Ground (Heritage Gate)', false);
                    setActiveInteraction(null);
                  }}
                  className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-sky-500 py-2 text-xs font-bold text-slate-950 hover:bg-sky-400"
                >
                  <Navigation className="h-3.5 w-3.5" />
                  Dry High-Ground Detour
                </button>
              )}
              <button
                type="button"
                onClick={() => setActiveInteraction(null)}
                className="flex-1 cursor-pointer rounded-xl bg-emerald-500 py-2 text-xs font-bold text-emerald-950 hover:bg-emerald-400"
              >
                Continue Exploring
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
