'use client';

import { Navigation, Sparkles, X } from 'lucide-react';
import { gardenZones, speciesPOIs } from '@/lib/gis/data';
import { useGardenStore } from '@/lib/store/useGardenStore';

export function ZoneSelector() {
  const isZonePanelOpen = useGardenStore((s) => s.isZonePanelOpen);
  const currentZoneId = useGardenStore((s) => s.currentZoneId);
  const setZonePanelOpen = useGardenStore((s) => s.setZonePanelOpen);
  const navigateToZone = useGardenStore((s) => s.navigateToZone);
  const navigateToPOI = useGardenStore((s) => s.navigateToPOI);

  if (!isZonePanelOpen) return null;

  return (
    <aside className="pointer-events-auto fixed bottom-4 left-3 top-20 z-40 flex w-80 max-w-[calc(100vw-1.5rem)] flex-col overflow-hidden rounded-3xl border border-emerald-400/25 bg-emerald-950/90 shadow-2xl backdrop-blur-xl sm:left-4">
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold text-white">Garden Zones & POIs</h2>
          <p className="text-[11px] text-emerald-200/75">
            Auto-navigate along real trails or jump instantly
          </p>
        </div>
        <button
          type="button"
          onClick={() => setZonePanelOpen(false)}
          className="cursor-pointer rounded-lg p-1.5 text-emerald-200 hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-3.5">
        <div>
          <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-emerald-300/80">
            Ecological Zones
          </h3>
          <div className="space-y-2">
            {gardenZones.map((zone) => {
              const isCurrent = zone.id === currentZoneId;
              return (
                <div
                  key={zone.id}
                  className={`rounded-2xl border p-3 transition ${
                    isCurrent
                      ? 'border-emerald-400/50 bg-emerald-500/15'
                      : 'border-white/10 bg-white/5 hover:border-white/20'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: zone.color }}
                      />
                      <span className="text-xs font-semibold text-white">
                        {zone.shortName}
                      </span>
                    </div>
                    {isCurrent && (
                      <span className="rounded-full bg-emerald-400/20 px-2 py-0.5 text-[10px] font-medium text-emerald-200">
                        Here
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-emerald-100/75">
                    {zone.description}
                  </p>
                  <div className="mt-2.5 flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        navigateToZone(zone.id, zone.shortName, false);
                        setZonePanelOpen(false);
                      }}
                      className="flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-lg bg-sky-500/20 px-2.5 py-1.5 text-[11px] font-medium text-sky-200 transition hover:bg-sky-500/35"
                    >
                      <Navigation className="h-3 w-3" />
                      Route
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        navigateToZone(zone.id, zone.shortName, true);
                        setZonePanelOpen(false);
                      }}
                      className="flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-lg bg-emerald-500/25 px-2.5 py-1.5 text-[11px] font-medium text-emerald-100 transition hover:bg-emerald-500/40"
                    >
                      <Sparkles className="h-3 w-3" />
                      Teleport
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div>
          <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-emerald-300/80">
            Featured Species & Landmarks
          </h3>
          <div className="space-y-1.5">
            {speciesPOIs.map((poi) => (
              <div
                key={poi.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2"
              >
                <div className="min-w-0">
                  <div className="truncate text-xs font-medium text-white">
                    {poi.title}
                  </div>
                  <div className="truncate text-[10px] italic text-emerald-200/70">
                    {poi.scientificName}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    navigateToPOI(poi.id, poi.title, true);
                    setZonePanelOpen(false);
                  }}
                  className="shrink-0 cursor-pointer rounded-lg bg-emerald-500/20 px-2.5 py-1 text-[11px] font-medium text-emerald-200 hover:bg-emerald-500/35"
                >
                  Visit
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </aside>
  );
}
