'use client';

import { useRef, useState } from 'react';
import {
  Download,
  Navigation,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { ENTRY_GATES, gardenZones, speciesPOIs } from '@/lib/gis/data';
import {
  buildParkGeoJSON,
  buildRouteGPX,
  parseImportedFieldData,
  triggerBrowserDownload,
} from '@/lib/gis/geojsonGpx';
import { useGardenStore } from '@/lib/store/useGardenStore';
import type { POICategory } from '@/lib/gis/types';

const FILTER_CHIPS: { id: 'all' | POICategory; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'landmark', label: 'Landmarks' },
  { id: 'medicinal', label: 'Medicinal' },
  { id: 'flora', label: 'Trees & Flora' },
  { id: 'wildlife', label: 'Wildlife & Birds' },
];

export function ZoneSelector() {
  const isZonePanelOpen = useGardenStore((s) => s.isZonePanelOpen);
  const currentZoneId = useGardenStore((s) => s.currentZoneId);
  const poiCategoryFilter = useGardenStore((s) => s.poiCategoryFilter);
  const poiSearchQuery = useGardenStore((s) => s.poiSearchQuery);
  const customWaypoints = useGardenStore((s) => s.customWaypoints);
  const plannedRoute = useGardenStore((s) => s.plannedRoute);
  const routeLabel = useGardenStore((s) => s.routeLabel);

  const setZonePanelOpen = useGardenStore((s) => s.setZonePanelOpen);
  const navigateToZone = useGardenStore((s) => s.navigateToZone);
  const navigateToPOI = useGardenStore((s) => s.navigateToPOI);
  const setPoiCategoryFilter = useGardenStore((s) => s.setPoiCategoryFilter);
  const setPoiSearchQuery = useGardenStore((s) => s.setPoiSearchQuery);
  const addCustomWaypoints = useGardenStore((s) => s.addCustomWaypoints);
  const clearCustomWaypoints = useGardenStore((s) => s.clearCustomWaypoints);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importStatus, setImportStatus] = useState<string | null>(null);

  if (!isZonePanelOpen) return null;

  const q = poiSearchQuery.trim().toLowerCase();
  const filteredPois = speciesPOIs.filter((poi) => {
    const catOk = poiCategoryFilter === 'all' || poi.category === poiCategoryFilter;
    const textOk =
      !q ||
      poi.title.toLowerCase().includes(q) ||
      poi.scientificName.toLowerCase().includes(q) ||
      (poi.family?.toLowerCase().includes(q) ?? false);
    return catOk && textOk;
  });

  const handleExportGeoJSON = () => {
    const fc = buildParkGeoJSON(customWaypoints);
    triggerBrowserDownload(
      'entebbe-botanical-gardens.geojson',
      JSON.stringify(fc, null, 2),
      'application/geo+json'
    );
  };

  const handleExportGPX = () => {
    const gpx = buildRouteGPX(plannedRoute, routeLabel ?? 'Entebbe Botanical Gardens Trail');
    triggerBrowserDownload(
      'entebbe-botanical-route.gpx',
      gpx,
      'application/gpx+xml'
    );
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseImportedFieldData(file.name, text);
      if (parsed.length === 0) {
        setImportStatus('No valid GPS points found in file.');
      } else {
        addCustomWaypoints(parsed);
        setImportStatus(`Imported ${parsed.length} field waypoint(s) onto 3D map.`);
      }
    } catch {
      setImportStatus('Could not parse file. Use .geojson or .gpx format.');
    }
    e.target.value = '';
  };

  return (
    <aside className="pointer-events-auto fixed bottom-4 left-3 top-20 z-40 flex w-84 max-w-[calc(100vw-1.5rem)] flex-col overflow-hidden rounded-3xl border border-emerald-400/25 bg-emerald-950/92 shadow-2xl backdrop-blur-xl sm:left-4">
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold text-white">GIS Zones, Catalog & Field Tools</h2>
          <p className="text-[11px] text-emerald-200/75">
            {speciesPOIs.length} species & landmarks · GeoJSON / GPX ready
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

      {/* GIS Export / Import Bar */}
      <div className="border-b border-white/10 bg-black/20 px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleExportGeoJSON}
            className="flex cursor-pointer items-center gap-1 rounded-lg bg-emerald-500/20 px-2 py-1 text-[10px] font-semibold text-emerald-200 hover:bg-emerald-500/35"
          >
            <Download className="h-3 w-3" />
            GeoJSON
          </button>
          <button
            type="button"
            onClick={handleExportGPX}
            className="flex cursor-pointer items-center gap-1 rounded-lg bg-sky-500/20 px-2 py-1 text-[10px] font-semibold text-sky-200 hover:bg-sky-500/35"
          >
            <Download className="h-3 w-3" />
            Route GPX
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex cursor-pointer items-center gap-1 rounded-lg bg-fuchsia-500/20 px-2 py-1 text-[10px] font-semibold text-fuchsia-200 hover:bg-fuchsia-500/35"
          >
            <Upload className="h-3 w-3" />
            Import GPX/JSON
          </button>
          {customWaypoints.length > 0 && (
            <button
              type="button"
              onClick={clearCustomWaypoints}
              title="Clear custom field waypoints"
              className="flex cursor-pointer items-center gap-1 rounded-lg bg-rose-500/20 px-2 py-1 text-[10px] font-semibold text-rose-200 hover:bg-rose-500/35"
            >
              <Trash2 className="h-3 w-3" />
              {customWaypoints.length}
            </button>
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept=".geojson,.json,.gpx"
            onChange={handleImportFile}
            className="hidden"
          />
        </div>
        {importStatus && (
          <p className="mt-1.5 text-[10px] text-fuchsia-200">{importStatus}</p>
        )}
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-3.5">
        {/* Search & Category Filter */}
        <div className="space-y-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-emerald-300/70" />
            <input
              type="text"
              value={poiSearchQuery}
              onChange={(e) => setPoiSearchQuery(e.target.value)}
              placeholder="Search species, family, bird..."
              className="w-full rounded-xl border border-white/15 bg-black/30 py-1.5 pl-8 pr-3 text-xs text-white placeholder:text-emerald-200/50 focus:border-emerald-400 focus:outline-none"
            />
          </div>
          <div className="flex flex-wrap gap-1">
            {FILTER_CHIPS.map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => setPoiCategoryFilter(chip.id)}
                className={`cursor-pointer rounded-full px-2.5 py-1 text-[10px] font-medium transition ${
                  poiCategoryFilter === chip.id
                    ? 'bg-emerald-400 text-emerald-950'
                    : 'bg-white/10 text-emerald-100/80 hover:bg-white/15'
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>
        </div>

        {/* Park Entry Gates Quick Access */}
        <div>
          <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-amber-300">
            Park Entry Gates (Berkeley Rd)
          </h3>
          <div className="space-y-2">
            {ENTRY_GATES.map((gate) => (
              <div
                key={gate.id}
                className="rounded-2xl border border-amber-300/35 bg-emerald-900/40 p-2.5"
              >
                <div className="text-xs font-bold text-amber-200">★ {gate.name}</div>
                <div className="text-[10px] text-emerald-200/80">{gate.road}</div>
                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      navigateToPOI(gate.poiId, gate.name, false);
                      setZonePanelOpen(false);
                    }}
                    className="flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-lg bg-sky-500/25 py-1 text-[11px] font-medium text-sky-100 hover:bg-sky-500/40"
                  >
                    <Navigation className="h-3 w-3" />
                    Route to Gate
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      navigateToPOI(gate.poiId, gate.name, true);
                      setZonePanelOpen(false);
                    }}
                    className="flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-lg bg-emerald-500/30 py-1 text-[11px] font-medium text-emerald-100 hover:bg-emerald-500/45"
                  >
                    <Sparkles className="h-3 w-3" />
                    Start Here
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Ecological Zones */}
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

        {/* Filtered Species & Landmarks */}
        <div>
          <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-emerald-300/80">
            Cataloged Specimens & Wildlife ({filteredPois.length})
          </h3>
          <div className="space-y-1.5">
            {filteredPois.map((poi) => (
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
