import { gardensGIS, speciesPOIs } from './data';
import { enuToLatLon, latLonToENU } from './projection';
import type { CustomFieldWaypoint } from './types';
import type { DirectedEdgeRef } from './trailGraph';

/**
 * Build a standard RFC 7946 GeoJSON FeatureCollection of Entebbe Botanical Gardens trails,
 * park boundary, Lake Victoria shoreline, species POIs, and any custom researcher waypoints.
 */
export function buildParkGeoJSON(customWaypoints: CustomFieldWaypoint[] = []) {
  const features: Record<string, unknown>[] = [];

  // Park boundary polygon
  const boundaryRing = gardensGIS.parkBoundary.map(([x, z]) => {
    const ll = enuToLatLon(x, z);
    return [ll.lon, ll.lat];
  });
  if (boundaryRing.length > 2) {
    boundaryRing.push(boundaryRing[0]);
    features.push({
      type: 'Feature',
      properties: {
        kind: 'park_boundary',
        name: gardensGIS.meta.name,
        wikidata: gardensGIS.meta.wikidata,
      },
      geometry: { type: 'Polygon', coordinates: [boundaryRing] },
    });
  }

  // Real OSM trail segments
  for (const edge of gardensGIS.edges) {
    features.push({
      type: 'Feature',
      properties: {
        kind: 'trail',
        id: edge.id,
        wayId: edge.wayId,
        highway: edge.highway,
        surface: edge.surface,
        zone: edge.zone,
        lengthMeters: edge.length,
      },
      geometry: {
        type: 'LineString',
        coordinates: edge.points.map(([x, z]) => {
          const ll = enuToLatLon(x, z);
          return [ll.lon, ll.lat];
        }),
      },
    });
  }

  // Cataloged Botanical, Medicinal, Heritage & Wildlife POIs
  for (const poi of speciesPOIs) {
    features.push({
      type: 'Feature',
      properties: {
        kind: 'poi',
        id: poi.id,
        title: poi.title,
        category: poi.category,
        scientificName: poi.scientificName,
        family: poi.family ?? '',
        zoneId: poi.zoneId,
        conservationStatus: poi.conservationStatus,
      },
      geometry: { type: 'Point', coordinates: [poi.lon, poi.lat] },
    });
  }

  // User-imported custom researcher waypoints
  for (const wp of customWaypoints) {
    features.push({
      type: 'Feature',
      properties: {
        kind: 'custom_waypoint',
        id: wp.id,
        name: wp.name,
        notes: wp.notes ?? '',
      },
      geometry: { type: 'Point', coordinates: [wp.lon, wp.lat] },
    });
  }

  return {
    type: 'FeatureCollection',
    name: 'Entebbe_Botanical_Gardens_GIS',
    features,
  };
}

/**
 * Build a GPX 1.1 XML string for the active A* planned route (or fallback heritage loop).
 */
export function buildRouteGPX(route: DirectedEdgeRef[], label = 'Entebbe Botanical Gardens Trail'): string {
  const trackPoints: { lat: number; lon: number }[] = [];
  const edgesToExport =
    route.length > 0
      ? route
      : gardensGIS.edges.slice(0, 8).map((edge) => ({
          edge,
          forward: true,
          fromNodeId: edge.from,
          toNodeId: edge.to,
        }));

  for (const step of edgesToExport) {
    const pts = step.forward ? step.edge.points : [...step.edge.points].reverse();
    for (const [x, z] of pts) {
      trackPoints.push(enuToLatLon(x, z));
    }
  }

  const safeLabel = label.replace(/[<>&"']/g, '');
  const trkptsXml = trackPoints
    .map((p) => `      <trkpt lat="${p.lat.toFixed(6)}" lon="${p.lon.toFixed(6)}"></trkpt>`)
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Entebbe Botanical Gardens 3D" xmlns="http://www.topografix.com/GPX/1/1">
  <metadata>
    <name>${safeLabel}</name>
  </metadata>
  <trk>
    <name>${safeLabel}</name>
    <trkseg>
${trkptsXml}
    </trkseg>
  </trk>
</gpx>`;
}

/**
 * Parse an uploaded .geojson or .gpx string into CustomFieldWaypoint records projected to local ENU meters.
 */
export function parseImportedFieldData(
  fileName: string,
  content: string
): CustomFieldWaypoint[] {
  const lower = fileName.toLowerCase();
  const waypoints: CustomFieldWaypoint[] = [];
  const now = Date.now();

  if (lower.endsWith('.geojson') || lower.endsWith('.json') || content.trim().startsWith('{')) {
    const parsed = JSON.parse(content) as {
      type?: string;
      features?: Array<{
        properties?: Record<string, unknown>;
        geometry?: { type?: string; coordinates?: unknown };
      }>;
    };
    const features = Array.isArray(parsed.features) ? parsed.features : [];
    features.forEach((f, idx) => {
      const geom = f.geometry;
      if (!geom) return;
      if (geom.type === 'Point' && Array.isArray(geom.coordinates) && geom.coordinates.length >= 2) {
        const lon = Number(geom.coordinates[0]);
        const lat = Number(geom.coordinates[1]);
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
        const [x, z] = latLonToENU(lat, lon);
        const props = f.properties ?? {};
        const name = String(props.name || props.title || `Survey Point ${idx + 1}`);
        waypoints.push({
          id: `custom-${now}-${idx}`,
          name,
          lat,
          lon,
          x,
          z,
          notes: props.notes ? String(props.notes) : undefined,
        });
      }
    });
    return waypoints;
  }

  // Parse GPX <wpt> or <trkpt> elements via lightweight regex (works in both Node/Vitest and Browser)
  const wptRegex = /<(?:wpt|trkpt)\s+[^>]*lat=["']([^"']+)["'][^>]*lon=["']([^"']+)["'][^>]*>([\s\S]*?)<\/(?:wpt|trkpt)>/gi;
  let match: RegExpExecArray | null;
  let idx = 0;
  while ((match = wptRegex.exec(content)) !== null) {
    const lat = Number(match[1]);
    const lon = Number(match[2]);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    const inner = match[3] || '';
    const nameMatch = /<name>([^<]+)<\/name>/i.exec(inner);
    const [x, z] = latLonToENU(lat, lon);
    waypoints.push({
      id: `gpx-${now}-${idx}`,
      name: nameMatch ? nameMatch[1].trim() : `GPX Waypoint ${idx + 1}`,
      lat,
      lon,
      x,
      z,
    });
    idx++;
    if (idx >= 50) break; // cap dense trackpoint imports
  }

  return waypoints;
}

export function triggerBrowserDownload(filename: string, content: string, mimeType: string) {
  if (typeof window === 'undefined') return;
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
