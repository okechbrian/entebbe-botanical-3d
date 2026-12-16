'use client';

import { Leaf, MapPin, Navigation, ShieldCheck, Sparkles, X } from 'lucide-react';
import { getZoneById, speciesPOIs } from '@/lib/gis/data';
import { useGardenStore } from '@/lib/store/useGardenStore';

export function SpecimenDrawer() {
  const selectedPoiId = useGardenStore((s) => s.selectedPoiId);
  const selectPOI = useGardenStore((s) => s.selectPOI);
  const navigateToPOI = useGardenStore((s) => s.navigateToPOI);

  if (!selectedPoiId) return null;
  const poi = speciesPOIs.find((p) => p.id === selectedPoiId);
  if (!poi) return null;

  const zone = getZoneById(poi.zoneId);

  return (
    <div className="pointer-events-auto fixed bottom-20 left-3 z-30 w-80 max-w-[calc(100vw-1.5rem)] rounded-3xl border border-emerald-400/30 bg-emerald-950/92 p-4 shadow-2xl backdrop-blur-xl sm:left-4">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-300">
            <Leaf className="h-4 w-4" />
          </span>
          <div>
            <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
              {poi.category} · {zone.shortName}
            </span>
            <h3 className="text-sm font-semibold text-white">{poi.title}</h3>
          </div>
        </div>
        <button
          type="button"
          onClick={() => selectPOI(null)}
          className="cursor-pointer rounded-lg p-1 text-emerald-200 hover:bg-white/10"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-3 space-y-2.5 text-xs">
        <div className="rounded-xl bg-black/25 px-3 py-2">
          <div className="flex items-center justify-between text-[10px] text-emerald-300/75">
            <span>Taxonomy / Designation</span>
            {poi.family && <span className="font-mono text-emerald-200/80">{poi.family}</span>}
          </div>
          <div className="font-medium italic text-emerald-50">{poi.scientificName}</div>
        </div>

        <p className="leading-relaxed text-emerald-100/85">{poi.summary}</p>

        <div className="grid grid-cols-2 gap-2 text-[11px]">
          <div className="rounded-xl bg-white/5 p-2">
            <div className="text-[10px] text-emerald-300/70">Origin</div>
            <div className="font-medium text-white">{poi.origin}</div>
          </div>
          <div className="rounded-xl bg-white/5 p-2">
            <div className="flex items-center gap-1 text-[10px] text-emerald-300/70">
              <ShieldCheck className="h-3 w-3" /> Status
            </div>
            <div className="font-medium text-amber-200">{poi.conservationStatus}</div>
          </div>
        </div>

        <div className="rounded-xl bg-white/5 p-2.5 text-[11px] text-emerald-100/80">
          <span className="font-semibold text-emerald-300">Ecological Role: </span>
          {poi.ecologicalRole}
        </div>

        <div className="flex items-center gap-1.5 font-mono text-[10px] text-emerald-200/70">
          <MapPin className="h-3 w-3" />
          <span>
            GPS: {poi.lat.toFixed(6)}°N, {poi.lon.toFixed(6)}°E
          </span>
        </div>

        <div className="flex gap-2 pt-1">
          <button
            type="button"
            onClick={() => navigateToPOI(poi.id, poi.title, false)}
            className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-sky-500/25 py-2 text-xs font-medium text-sky-100 transition hover:bg-sky-500/40"
          >
            <Navigation className="h-3.5 w-3.5" />
            Navigate
          </button>
          <button
            type="button"
            onClick={() => navigateToPOI(poi.id, poi.title, true)}
            className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-emerald-500 py-2 text-xs font-semibold text-emerald-950 transition hover:bg-emerald-400"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Jump Here
          </button>
        </div>
      </div>
    </div>
  );
}
