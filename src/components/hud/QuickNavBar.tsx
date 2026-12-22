'use client';

import { useState } from 'react';
import {
  ArrowUp,
  CornerUpLeft,
  CornerUpRight,
  Flag,
  MapPin,
  Navigation,
  Search,
  X,
} from 'lucide-react';
import { ENTRY_GATES, gardenZones, speciesPOIs } from '@/lib/gis/data';
import { computeNextTurnInstruction } from '@/lib/gis/phoneGps';
import { useGardenStore } from '@/lib/store/useGardenStore';

const QUICK_DESTINATIONS = [
  { label: 'Main Gate', type: 'poi' as const, id: 'poi-north-gate' },
  { label: 'South Gate', type: 'poi' as const, id: 'poi-south-gate' },
  { label: 'Tarzan Rainforest', type: 'zone' as const, id: 'rainforest' },
  { label: 'Lake Pier', type: 'poi' as const, id: 'poi-lake-pier' },
  { label: 'Plant Nursery', type: 'poi' as const, id: 'poi-plant-nursery' },
  { label: '1898 Herbarium', type: 'poi' as const, id: 'poi-curator-herbarium' },
  { label: 'Historic Ruins', type: 'poi' as const, id: 'poi-historic-ruins' },
  { label: 'Colobus Monkeys', type: 'poi' as const, id: 'poi-colobus-troop' },
];

export function QuickNavBar() {
  const mode = useGardenStore((s) => s.mode);
  const currentEdgeId = useGardenStore((s) => s.currentEdgeId);
  const forward = useGardenStore((s) => s.forward);
  const progress = useGardenStore((s) => s.progress);
  const plannedRoute = useGardenStore((s) => s.plannedRoute);
  const routeLabel = useGardenStore((s) => s.routeLabel);
  const gpsMode = useGardenStore((s) => s.gpsMode);

  const navigateToZone = useGardenStore((s) => s.navigateToZone);
  const navigateToPOI = useGardenStore((s) => s.navigateToPOI);
  const clearRoute = useGardenStore((s) => s.clearRoute);

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const destName = routeLabel ? routeLabel.replace(/^Route to\s+/i, '') : 'Destination';
  const instruction =
    plannedRoute.length > 0
      ? computeNextTurnInstruction({
          currentEdgeId,
          forward,
          progress,
          plannedRoute,
          destinationName: destName,
        })
      : null;

  const q = query.trim().toLowerCase();
  const matchingPois = q
    ? speciesPOIs
        .filter(
          (p) =>
            p.title.toLowerCase().includes(q) ||
            p.scientificName.toLowerCase().includes(q)
        )
        .slice(0, 5)
    : [];

  return (
    <div className="pointer-events-none fixed left-2.5 right-14 top-[4.25rem] z-20 flex flex-col items-start gap-2 sm:left-1/2 sm:right-auto sm:top-[4.5rem] sm:w-full sm:max-w-md sm:-translate-x-1/2 sm:items-center sm:px-3">
      {/* Turn-by-Turn Active Route Banner (when navigating & not hidden inside GPS card) */}
      {instruction && gpsMode === 'off' && (
        <div className="pointer-events-auto flex w-full items-center justify-between gap-3 rounded-2xl border border-sky-400/45 bg-slate-950/90 px-3.5 py-2 shadow-2xl backdrop-blur-xl">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-sky-500/25 text-sky-300">
              {instruction.direction === 'left' ? (
                <CornerUpLeft className="h-4 w-4" />
              ) : instruction.direction === 'right' ? (
                <CornerUpRight className="h-4 w-4" />
              ) : instruction.direction === 'arrive' ? (
                <Flag className="h-4 w-4 text-emerald-300" />
              ) : (
                <ArrowUp className="h-4 w-4" />
              )}
            </span>
            <div className="min-w-0">
              <div className="truncate text-xs font-bold text-white">
                {instruction.headline}
              </div>
              <div className="truncate text-[11px] text-sky-200/85">
                {instruction.subtext}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={clearRoute}
            className="shrink-0 cursor-pointer rounded-lg p-1.5 text-sky-200 hover:bg-white/10"
            title="Cancel Route"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Compact "Where to?" Quick Search Pill (Tour Mode) */}
      {mode === 'tour' && (!instruction || gpsMode !== 'off') && (
        <div className="pointer-events-auto relative w-full max-w-xs sm:max-w-sm">
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-full border border-emerald-400/30 bg-emerald-950/82 px-3.5 py-1.5 text-xs text-emerald-100 shadow-lg backdrop-blur-md transition hover:border-emerald-300/60"
          >
            <span className="flex items-center gap-2 text-emerald-200/90">
              <Search className="h-3.5 w-3.5 text-emerald-300" />
              <span>Where to? (Gates, Rainforest, Lake...)</span>
            </span>
            <Navigation className="h-3.5 w-3.5 text-sky-300" />
          </button>

          {open && (
            <div className="mt-2 rounded-2xl border border-emerald-400/30 bg-emerald-950/95 p-3 shadow-2xl backdrop-blur-xl">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-emerald-300/75" />
                <input
                  type="text"
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search trees, monkeys, entry gates..."
                  className="w-full rounded-xl border border-white/15 bg-black/35 py-1.5 pl-8 pr-8 text-xs text-white placeholder:text-emerald-200/50 focus:border-emerald-400 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    setQuery('');
                  }}
                  className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer text-emerald-200 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              {matchingPois.length > 0 ? (
                <div className="mt-2 space-y-1">
                  {matchingPois.map((poi) => (
                    <button
                      key={poi.id}
                      type="button"
                      onClick={() => {
                        navigateToPOI(poi.id, poi.title, false);
                        setOpen(false);
                        setQuery('');
                      }}
                      className="flex w-full cursor-pointer items-center justify-between rounded-xl bg-white/5 px-2.5 py-1.5 text-left text-xs hover:bg-emerald-500/25"
                    >
                      <span className="truncate font-medium text-white">{poi.title}</span>
                      <span className="ml-2 shrink-0 text-[10px] text-sky-300">Route →</span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {QUICK_DESTINATIONS.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => {
                        if (d.type === 'zone') {
                          const z = gardenZones.find((gz) => gz.id === d.id);
                          if (z) navigateToZone(z.id, z.shortName, false);
                        } else {
                          const gate = ENTRY_GATES.find((g) => g.poiId === d.id);
                          navigateToPOI(d.id, gate?.name ?? d.label, false);
                        }
                        setOpen(false);
                      }}
                      className="flex cursor-pointer items-center gap-1 rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-[11px] font-medium text-emerald-100 hover:border-sky-300 hover:bg-sky-500/25"
                    >
                      <MapPin className="h-3 w-3 text-emerald-300" />
                      {d.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
