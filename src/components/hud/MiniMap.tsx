'use client';

import { useMemo, useRef, useState } from 'react';
import { LocateFixed, Maximize2, Minimize2, Minus, Navigation, Plus } from 'lucide-react';
import {
  ENTRY_GATES,
  gardensGIS,
  gardenZones,
  poiWorldPositions,
  satelliteMeta,
  speciesPOIs,
} from '@/lib/gis/data';
import { enuToLatLon } from '@/lib/gis/projection';
import { chapters, order, site } from '@/lib/adventure/fieldbook';
import { useGardenStore } from '@/lib/store/useGardenStore';
import { PIN_KIND_META } from '@/lib/world/communityPins';

const CATEGORY_COLORS = {
  landmark: '#f59e0b',
  flora: '#22c55e',
  medicinal: '#a3e635',
  wildlife: '#38bdf8',
};

export function MiniMap() {
  const worldX = useGardenStore((s) => s.worldX);
  const worldZ = useGardenStore((s) => s.worldZ);
  const heading = useGardenStore((s) => s.heading);
  const plannedRoute = useGardenStore((s) => s.plannedRoute);
  const isFullMapOpen = useGardenStore((s) => s.isFullMapOpen);
  const selectedPoiId = useGardenStore((s) => s.selectedPoiId);
  const poiCategoryFilter = useGardenStore((s) => s.poiCategoryFilter);
  const customWaypoints = useGardenStore((s) => s.customWaypoints);
  const satelliteEnabled = useGardenStore((s) => s.satelliteEnabled);
  const gpsMode = useGardenStore((s) => s.gpsMode);
  const gpsAccuracy = useGardenStore((s) => s.gpsAccuracy);
  const remotePlayers = useGardenStore((s) => s.remotePlayers);
  const hydrology = useGardenStore((s) => s.hydrology);
  const communityPins = useGardenStore((s) => s.communityPins);

  const setFullMapOpen = useGardenStore((s) => s.setFullMapOpen);
  const selectPOI = useGardenStore((s) => s.selectPOI);
  const navigateToPOI = useGardenStore((s) => s.navigateToPOI);
  const navigateToWorldPoint = useGardenStore((s) => s.navigateToWorldPoint);

  // Interactive pan & zoom state for the expanded Full Satellite Park Map
  const [mapZoom, setMapZoom] = useState(1);
  const [mapCenter, setMapCenter] = useState<[number, number]>([150, 10]);
  const panDragRef = useRef<{ x: number; y: number; cx: number; cz: number } | null>(null);

  const zoomViewBox = useMemo(() => {
    const baseW = 960;
    const baseH = 1160;
    const w = baseW / mapZoom;
    const h = baseH / mapZoom;
    return `${mapCenter[0] - w / 2} ${mapCenter[1] - h / 2} ${w} ${h}`;
  }, [mapZoom, mapCenter]);

  const ll = enuToLatLon(worldX, worldZ);

  const svgShapes = useMemo(() => {
    const boundaryPts = gardensGIS.parkBoundary.map((p) => `${p[0]},${p[1]}`).join(' ');
    const shore = gardensGIS.shoreline;
    const shorePts = shore.map((p) => `${p[0]},${p[1]}`).join(' ');
    const firstZ = shore[0]?.[1] ?? 780;
    const lastZ = shore[shore.length - 1]?.[1] ?? -760;
    const waterPolyPts = [...shore, [900, lastZ], [900, firstZ]]
      .map((p) => `${p[0]},${p[1]}`)
      .join(' ');
    const satWidth = satelliteMeta.maxX - satelliteMeta.minX;
    const satHeight = satelliteMeta.maxZ - satelliteMeta.minZ;
    return { boundaryPts, shorePts, waterPolyPts, satWidth, satHeight };
  }, []);

  const routePathD = useMemo(() => {
    if (plannedRoute.length === 0) return '';
    const segments: string[] = [];
    for (const step of plannedRoute) {
      const pts = step.forward ? step.edge.points : [...step.edge.points].reverse();
      segments.push(
        pts
          .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p[0]} ${p[1]}`)
          .join(' ')
      );
    }
    return segments.join(' ');
  }, [plannedRoute]);

  const headingDeg = (heading * 180) / Math.PI;

  const renderMapSVG = (expanded: boolean) => (
    <svg
      viewBox={expanded ? zoomViewBox : '-330 -570 960 1160'}
      className={`h-full w-full select-none ${expanded ? 'cursor-grab active:cursor-grabbing' : ''}`}
      preserveAspectRatio="xMidYMid meet"
      onWheel={
        expanded
          ? (e) => {
              e.preventDefault();
              setMapZoom((z) =>
                Math.max(1, Math.min(4.5, Number((z * (e.deltaY < 0 ? 1.2 : 0.84)).toFixed(2))))
              );
            }
          : undefined
      }
      onPointerDown={
        expanded
          ? (e) => {
              panDragRef.current = {
                x: e.clientX,
                y: e.clientY,
                cx: mapCenter[0],
                cz: mapCenter[1],
              };
            }
          : undefined
      }
      onPointerMove={
        expanded
          ? (e) => {
              if (!panDragRef.current) return;
              const scale = 1.4 / mapZoom;
              const dx = (e.clientX - panDragRef.current.x) * scale;
              const dy = (e.clientY - panDragRef.current.y) * scale;
              setMapCenter([
                Math.max(-320, Math.min(620, panDragRef.current.cx - dx)),
                Math.max(-540, Math.min(540, panDragRef.current.cz - dy)),
              ]);
            }
          : undefined
      }
      onPointerUp={() => {
        panDragRef.current = null;
      }}
    >
      {/* Real Esri World Imagery Satellite Basemap */}
      {satelliteEnabled ? (
        <image
          href="/textures/entebbe-satellite.jpg"
          x={satelliteMeta.minX}
          y={satelliteMeta.minZ}
          width={svgShapes.satWidth}
          height={svgShapes.satHeight}
          preserveAspectRatio="none"
          opacity="0.92"
        />
      ) : (
        <polygon points={svgShapes.waterPolyPts} fill="#0b4660" opacity="0.9" />
      )}

      {/* Lake Victoria Shoreline Highlight */}
      <polyline
        points={svgShapes.shorePts}
        fill="none"
        stroke="#38bdf8"
        strokeWidth={expanded ? 3.5 : 5}
        opacity="0.8"
      />

      {/* Park Boundary Outline */}
      <polygon
        points={svgShapes.boundaryPts}
        fill={satelliteEnabled ? 'rgba(16, 48, 28, 0.18)' : '#143322'}
        stroke="#4ade80"
        strokeWidth={expanded ? 3.5 : 5}
        strokeOpacity="0.85"
      />

      {/* Zone Labels in Expanded GIS View */}
      {expanded &&
        gardenZones.map((z) => (
          <text
            key={z.id}
            x={z.center[0]}
            y={z.center[1]}
            textAnchor="middle"
            fill="#ffffff"
            stroke="#04130b"
            strokeWidth="4"
            paintOrder="stroke"
            fontSize="22"
            fontWeight="700"
            opacity="0.88"
          >
            {z.shortName}
          </text>
        ))}

      {/* Real OSM Trails Color-Coded by Live Ground Wetness & Flood Passability */}
      {gardensGIS.edges.map((edge) => {
        const status = hydrology.edgeStatus[edge.id] ?? 'firm';
        const strokeColor =
          status === 'unnavigable'
            ? '#ef4444'
            : status === 'slippery_caution'
              ? '#f59e0b'
              : status === 'damp'
                ? '#bef264'
                : satelliteEnabled
                  ? '#fde68a'
                  : '#d6a57a';
        return (
          <polyline
            key={edge.id}
            points={edge.points.map((p) => `${p[0]},${p[1]}`).join(' ')}
            fill="none"
            stroke={strokeColor}
            strokeWidth={
              status === 'unnavigable'
                ? expanded
                  ? 6.5
                  : 8.5
                : expanded
                  ? 4.5
                  : 6.5
            }
            strokeDasharray={status === 'unnavigable' ? '10 6' : undefined}
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity={status === 'unnavigable' ? '0.96' : satelliteEnabled ? '0.88' : '0.78'}
          />
        );
      })}

      {/* Active A* Navigation Route */}
      {routePathD && (
        <path
          d={routePathD}
          fill="none"
          stroke="#38bdf8"
          strokeWidth={expanded ? 8 : 10}
          strokeDasharray="14 10"
          strokeLinecap="round"
        />
      )}

      {/* Clearly Labeled Entry Gates (Main North Gate & South Gate) */}
      {ENTRY_GATES.map((gate) => (
        <g
          key={gate.id}
          transform={`translate(${gate.x}, ${gate.z})`}
          className="cursor-pointer"
          onClick={(e) => {
            e.stopPropagation();
            selectPOI(gate.poiId);
            if (expanded) navigateToPOI(gate.poiId, gate.name, false);
          }}
        >
          <rect
            x={expanded ? -68 : -54}
            y={expanded ? -34 : -26}
            width={expanded ? 136 : 108}
            height={expanded ? 28 : 22}
            rx="8"
            fill="#065f46"
            stroke="#fde047"
            strokeWidth="3.5"
          />
          <text
            x="0"
            y={expanded ? -15 : -11}
            textAnchor="middle"
            fill="#fef08a"
            fontSize={expanded ? '15' : '12'}
            fontWeight="800"
          >
            {gate.id === 'gate-north-main' ? '★ MAIN ENTRY' : '★ SOUTH ENTRY'}
          </text>
          <circle r={expanded ? 13 : 10} fill="#10b981" stroke="#fef08a" strokeWidth="4" />
        </g>
      ))}

      {/* Botanical & Wildlife POI Markers */}
      {speciesPOIs
        .filter((poi) => poiCategoryFilter === 'all' || poi.category === poiCategoryFilter)
        .filter((poi) => poi.id !== 'poi-north-gate' && poi.id !== 'poi-south-gate')
        .map((poi) => {
          const [px, pz] = poiWorldPositions[poi.id];
          const isSelected = selectedPoiId === poi.id;
          return (
            <g
              key={poi.id}
              transform={`translate(${px}, ${pz})`}
              className="cursor-pointer"
              onClick={(e) => {
                e.stopPropagation();
                selectPOI(poi.id);
                if (expanded) navigateToPOI(poi.id, poi.title, false);
              }}
            >
              <circle
                r={isSelected ? 19 : expanded ? 13 : 10}
                fill={CATEGORY_COLORS[poi.category]}
                stroke="#04130b"
                strokeWidth="3.5"
              />
              {expanded && (
                <text
                  x="16"
                  y="6"
                  fill="#ecfdf5"
                  stroke="#04130b"
                  strokeWidth="3.5"
                  paintOrder="stroke"
                  fontSize="15"
                  fontWeight="600"
                >
                  {poi.title}
                </text>
              )}
            </g>
          );
        })}

      {/* Researcher-Imported Custom Waypoints */}
      {customWaypoints.map((wp) => (
        <g key={wp.id} transform={`translate(${wp.x}, ${wp.z})`}>
          <circle r={expanded ? 13 : 10} fill="#e879f9" stroke="#04130b" strokeWidth="3" />
          {expanded && (
            <text x="16" y="5" fill="#f5d0fe" fontSize="15" fontWeight="600">
              {wp.name}
            </text>
          )}
        </g>
      ))}

      {/* Crowd-Sourced Live "Waze" Community Pins on Radar (Click to Route!) */}
      {communityPins.map((pin) => {
        const meta = PIN_KIND_META[pin.kind];
        return (
          <g
            key={pin.id}
            transform={`translate(${pin.x}, ${pin.z})`}
            className="cursor-pointer"
            onClick={(e) => {
              e.stopPropagation();
              navigateToWorldPoint(pin.x, pin.z, `Route to ${pin.label}`);
              if (expanded) setFullMapOpen(false);
            }}
          >
            <circle r={expanded ? 22 : 16} fill={meta.color} opacity="0.28" />
            <circle r={expanded ? 11 : 8} fill={meta.color} stroke="#ffffff" strokeWidth="3" />
            {expanded && (
              <text
                x="15"
                y="5"
                fill="#ffffff"
                stroke="#04130b"
                strokeWidth="3.5"
                paintOrder="stroke"
                fontSize="14"
                fontWeight="700"
              >
                {pin.label}
              </text>
            )}
          </g>
        );
      })}

      {/* Live Remote Explorers on Satellite GIS Map (Click to Meet Up!) */}
      {Object.values(remotePlayers).map((rp) => (
        <g
          key={rp.id}
          transform={`translate(${rp.x}, ${rp.z})`}
          className="cursor-pointer"
          onClick={(e) => {
            e.stopPropagation();
            navigateToWorldPoint(rp.x, rp.z, rp.name);
            if (expanded) setFullMapOpen(false);
          }}
        >
          <circle r={expanded ? 22 : 16} fill="rgba(251, 113, 133, 0.3)" />
          <circle r={expanded ? 12 : 9} fill="#fb7185" stroke="#ffffff" strokeWidth="3.5" />
          {expanded && (
            <text
              x="16"
              y="5"
              fill="#ffe4e6"
              stroke="#04130b"
              strokeWidth="3.5"
              paintOrder="stroke"
              fontSize="16"
              fontWeight="700"
            >
              {rp.name}
            </text>
          )}
        </g>
      ))}

      {gpsMode==='off' && order.map(id=><g key={id} transform={`translate(${site(id).x}, ${site(id).z})`} pointerEvents="none">
        <title>{chapters[id].title}</title>
        <path d="M0 -16 L12 0 L0 16 L-12 0Z" fill="#fff6d1" stroke="#78450f" strokeWidth="4"/>
        {expanded && <text y="-23" textAnchor="middle" fill="white" stroke="#15372a" strokeWidth="5"
          paintOrder="stroke" fontSize="20" fontWeight="700">{chapters[id].title}</text>}
      </g>)}
      {/* Live Phone GPS Accuracy Ring & Pulsing Blue Dot / Heading Cone */}
      {gpsMode !== 'off' && (
        <g transform={`translate(${worldX}, ${worldZ})`}>
          <circle
            r={Math.max(18, Math.min(55, gpsAccuracy ?? 16))}
            fill="rgba(56, 189, 248, 0.25)"
            stroke="#38bdf8"
            strokeWidth="3"
          />
          <circle r="13" fill="#0284c7" stroke="#ffffff" strokeWidth="4" />
        </g>
      )}
      <g transform={`translate(${worldX}, ${worldZ}) rotate(${-headingDeg})`}>
        <polygon
          points="0,34 -18,-18 0,-8 18,-18"
          fill={gpsMode !== 'off' ? '#38bdf8' : '#facc15'}
          stroke="#052e16"
          strokeWidth="4"
        />
      </g>
    </svg>
  );

  return (
    <>
      {/* Mobile Compact Top-Right Radar Trigger (keeps lower mobile screen & character 100% unobstructed!) */}
      <button
        type="button"
        onClick={() => setFullMapOpen(true)}
        aria-label="Open Zoom-19 Satellite GIS Map"
        title="Open Zoom-19 Satellite GIS Map"
        className="pointer-events-auto fixed right-2.5 top-[4.25rem] z-20 flex h-10 w-10 cursor-pointer items-center justify-center rounded-2xl border border-emerald-400/35 bg-emerald-950/88 text-emerald-300 shadow-xl backdrop-blur-md transition hover:border-emerald-300 sm:hidden"
      >
        <Navigation
          className="h-4 w-4 text-amber-300 transition-transform"
          style={{ transform: `rotate(${-headingDeg}deg)` }}
        />
      </button>

      {/* Desktop/Tablet Corner Zoom-19 Satellite GIS Mini-Map */}
      <div className="pointer-events-auto fixed right-4 top-20 z-20 hidden w-56 flex-col overflow-hidden rounded-2xl border border-emerald-400/25 bg-emerald-950/85 shadow-2xl backdrop-blur-md sm:flex">
        <div className="flex items-center justify-between border-b border-white/10 px-2 py-1 text-[10px] font-medium text-emerald-100 sm:px-2.5 sm:py-1.5 sm:text-[11px]">
          <span className="flex items-center gap-1 truncate">
            <Navigation className="h-3 w-3 shrink-0 text-emerald-300" />
            {satelliteEnabled ? 'Satellite GIS Map' : 'Vector GIS Map'}
          </span>
          <button
            type="button"
            onClick={() => setFullMapOpen(true)}
            className="cursor-pointer rounded p-0.5 text-emerald-200 hover:bg-white/10 hover:text-white"
            title="Expand Park GIS Map"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
        </div>
        <div
          onClick={() => setFullMapOpen(true)}
          className="h-32 w-full cursor-pointer bg-[#071f17] p-1 sm:h-44"
        >
          {renderMapSVG(false)}
        </div>
        <div className="flex items-center justify-between bg-black/35 px-2.5 py-1 font-mono text-[10px] text-emerald-200/85">
          <span>
            {hydrology.closedEdgeIds.length > 0
              ? `⛔ ${hydrology.closedEdgeIds.length} flooded`
              : `${ll.lat.toFixed(4)}°N`}
          </span>
          <span>
            🌊 +{(hydrology.lakeSurgeCm / 100).toFixed(2)}m
          </span>
        </div>
      </div>

      {/* Expanded Full Park Satellite GIS Map Modal */}
      {isFullMapOpen && (
        <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="flex h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl border border-emerald-400/30 bg-emerald-950/95 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
              <div>
                <h2 className="text-base font-semibold text-white">
                  Entebbe Botanical Gardens — Live Satellite &amp; Entry Gate Navigator
                </h2>
                <p className="text-xs text-emerald-200/75">
                  Tap either Entry Gate or any species pin to calculate a walking trail route.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFullMapOpen(false)}
                className="cursor-pointer rounded-xl border border-white/15 bg-white/5 p-2 text-emerald-100 hover:bg-white/15"
              >
                <Minimize2 className="h-4 w-4" />
              </button>
            </div>
            <div className="relative min-h-0 flex-1 overflow-hidden bg-[#071f17] p-3">
              {renderMapSVG(true)}
              {/* Map Zoom & Recenter Controls */}
              <div className="absolute right-4 top-4 flex flex-col gap-1.5 rounded-2xl border border-white/15 bg-emerald-950/90 p-1.5 shadow-xl backdrop-blur-md">
                <button
                  type="button"
                  onClick={() => setMapZoom((z) => Math.min(4.5, Number((z * 1.35).toFixed(2))))}
                  className="cursor-pointer rounded-xl bg-white/10 p-2 text-white hover:bg-white/20"
                  title="Zoom In"
                >
                  <Plus className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setMapZoom((z) => Math.max(1, Number((z / 1.35).toFixed(2))))}
                  className="cursor-pointer rounded-xl bg-white/10 p-2 text-white hover:bg-white/20"
                  title="Zoom Out"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMapZoom(2.2);
                    setMapCenter([worldX, worldZ]);
                  }}
                  className="cursor-pointer rounded-xl bg-sky-500/25 p-2 text-sky-200 hover:bg-sky-500/40"
                  title="Center on My Position"
                >
                  <LocateFixed className="h-4 w-4" />
                </button>
              </div>
              <div className="absolute bottom-4 left-4 flex flex-wrap gap-3 rounded-xl border border-white/15 bg-emerald-950/92 px-3 py-2 text-xs text-emerald-100">
                <span className="flex items-center gap-1.5 font-semibold text-amber-200">
                  <span className="h-2.5 w-2.5 rounded-full border border-amber-300 bg-emerald-500" />
                  Entry Gates
                </span>
                <span className="flex items-center gap-1.5 text-amber-300">
                  <span className="h-1.5 w-4 rounded-full bg-amber-400" />
                  Slippery
                </span>
                <span className="flex items-center gap-1.5 text-rose-300">
                  <span className="h-1.5 w-4 rounded-full bg-rose-500" />
                  Flooded ({hydrology.closedEdgeIds.length})
                </span>
                <span className="flex items-center gap-1.5 text-sky-200">
                  🌊 Lake +{(hydrology.lakeSurgeCm / 100).toFixed(2)}m
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
                  Flora
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-lime-400" />
                  Medicinal
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-sky-400" />
                  Wildlife
                </span>
                <span className="flex items-center gap-1.5">
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${
                      gpsMode !== 'off' ? 'bg-sky-400' : 'bg-yellow-300'
                    }`}
                  />
                  {gpsMode !== 'off' ? 'Phone GPS' : 'You'} ({ll.lat.toFixed(5)}°N, {ll.lon.toFixed(5)}°E)
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
