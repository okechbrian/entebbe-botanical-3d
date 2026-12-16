'use client';

import { useMemo } from 'react';
import { Maximize2, Minimize2, Navigation } from 'lucide-react';
import {
  gardensGIS,
  gardenZones,
  poiWorldPositions,
  speciesPOIs,
} from '@/lib/gis/data';
import { enuToLatLon } from '@/lib/gis/projection';
import { useGardenStore } from '@/lib/store/useGardenStore';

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

  const setFullMapOpen = useGardenStore((s) => s.setFullMapOpen);
  const selectPOI = useGardenStore((s) => s.selectPOI);
  const navigateToPOI = useGardenStore((s) => s.navigateToPOI);

  const ll = enuToLatLon(worldX, worldZ);

  const svgShapes = useMemo(() => {
    const boundaryPts = gardensGIS.parkBoundary.map((p) => `${p[0]},${p[1]}`).join(' ');
    const shore = gardensGIS.shoreline;
    const shorePts = shore.map((p) => `${p[0]},${p[1]}`).join(' ');
    const firstZ = shore[0]?.[1] ?? 780;
    const lastZ = shore[shore.length - 1]?.[1] ?? -760;
    const waterPolyPts = [
      ...shore,
      [900, lastZ],
      [900, firstZ],
    ]
      .map((p) => `${p[0]},${p[1]}`)
      .join(' ');
    return { boundaryPts, shorePts, waterPolyPts };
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
      viewBox="-310 -570 920 1160"
      className="h-full w-full select-none"
      preserveAspectRatio="xMidYMid meet"
    >
      {/* Lake Victoria Water */}
      <polygon points={svgShapes.waterPolyPts} fill="#0b4660" opacity="0.9" />
      <polyline
        points={svgShapes.shorePts}
        fill="none"
        stroke="#38bdf8"
        strokeWidth={expanded ? 3.5 : 5}
        opacity="0.85"
      />

      {/* Park Boundary */}
      <polygon
        points={svgShapes.boundaryPts}
        fill="#143322"
        stroke="#4ade80"
        strokeWidth={expanded ? 3 : 4}
        strokeOpacity="0.65"
      />

      {/* Zone Labels in Expanded GIS View */}
      {expanded &&
        gardenZones.map((z) => (
          <text
            key={z.id}
            x={z.center[0]}
            y={z.center[1]}
            textAnchor="middle"
            fill={z.color}
            fontSize="22"
            fontWeight="700"
            opacity="0.7"
          >
            {z.shortName}
          </text>
        ))}

      {/* Real OSM Trails */}
      {gardensGIS.edges.map((edge) => (
        <polyline
          key={edge.id}
          points={edge.points.map((p) => `${p[0]},${p[1]}`).join(' ')}
          fill="none"
          stroke="#d6a57a"
          strokeWidth={expanded ? 4.5 : 6.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.78"
        />
      ))}

      {/* Active A* Navigation Route */}
      {routePathD && (
        <path
          d={routePathD}
          fill="none"
          stroke="#38bdf8"
          strokeWidth={expanded ? 7 : 9}
          strokeDasharray="14 10"
          strokeLinecap="round"
        />
      )}

      {/* Botanical & Wildlife POI Markers */}
      {speciesPOIs
        .filter((poi) => poiCategoryFilter === 'all' || poi.category === poiCategoryFilter)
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
                r={isSelected ? 19 : expanded ? 14 : 11}
                fill={CATEGORY_COLORS[poi.category]}
                stroke="#04130b"
                strokeWidth="4"
              />
              {expanded && (
                <text
                  x="18"
                  y="6"
                  fill="#ecfdf5"
                  fontSize="16"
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

      {/* Live Player Position & Heading Cone */}
      <g transform={`translate(${worldX}, ${worldZ}) rotate(${-headingDeg})`}>
        <polygon points="0,34 -18,-18 0,-8 18,-18" fill="#facc15" stroke="#052e16" strokeWidth="4" />
      </g>
    </svg>
  );

  return (
    <>
      {/* Compact Corner GIS Mini-Map */}
      <div className="pointer-events-auto fixed right-3 top-20 z-20 flex w-44 flex-col overflow-hidden rounded-2xl border border-emerald-400/25 bg-emerald-950/80 shadow-2xl backdrop-blur-md sm:right-4 sm:w-52">
        <div className="flex items-center justify-between border-b border-white/10 px-2.5 py-1.5 text-[11px] font-medium text-emerald-100">
          <span className="flex items-center gap-1">
            <Navigation className="h-3 w-3 text-emerald-300" />
            GIS Trail Map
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
          className="h-44 w-full cursor-pointer bg-[#071f17] p-1"
        >
          {renderMapSVG(false)}
        </div>
        <div className="flex items-center justify-between bg-black/30 px-2.5 py-1 font-mono text-[10px] text-emerald-200/80">
          <span>{ll.lat.toFixed(5)}°N</span>
          <span>{ll.lon.toFixed(5)}°E</span>
        </div>
      </div>

      {/* Expanded Full Park GIS Map Modal */}
      {isFullMapOpen && (
        <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="flex h-[86vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl border border-emerald-400/30 bg-emerald-950/95 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
              <div>
                <h2 className="text-base font-semibold text-white">
                  Entebbe Botanical Gardens — Live GIS & Trail Topology
                </h2>
                <p className="text-xs text-emerald-200/75">
                  Click any marker to inspect specimen details and compute an A* trail route.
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
              <div className="absolute bottom-4 left-4 flex flex-wrap gap-3 rounded-xl border border-white/15 bg-emerald-950/90 px-3 py-2 text-xs text-emerald-100">
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
                  Landmark
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
                  Botanical Flora
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-sky-400" />
                  Wildlife Habitat
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-yellow-300" />
                  You ({ll.lat.toFixed(5)}°N, {ll.lon.toFixed(5)}°E)
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
