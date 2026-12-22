import { gardensGIS, poiWorldPositions, speciesPOIs } from '../gis/data';
import { latLonToENU, sampleElevation } from '../gis/projection';
import type { ParkHydrologyState } from '../weather/hydrology';

export type InteractableKind =
  | 'bench'
  | 'water_gauge'
  | 'nursery'
  | 'landmark'
  | 'shelter'
  | 'specimen'
  | 'barricade';

export interface WorldInteractable {
  id: string;
  kind: InteractableKind;
  title: string;
  actionLabel: string;
  description: string;
  detailLine: string;
  x: number;
  y: number;
  z: number;
  radius: number;
  seatHeading?: number;
  poiId?: string;
}

function makeProp(
  id: string,
  kind: InteractableKind,
  title: string,
  actionLabel: string,
  description: string,
  detailLine: string,
  lat: number,
  lon: number,
  radius: number,
  seatHeading?: number,
  poiId?: string
): WorldInteractable {
  const [x, z] = latLonToENU(lat, lon);
  const y = sampleElevation(x, z, gardensGIS.elevationGrid);
  return {
    id,
    kind,
    title,
    actionLabel,
    description,
    detailLine,
    x,
    y,
    z,
    radius,
    seatHeading,
    poiId,
  };
}

export const STATIC_WORLD_INTERACTABLES: WorldInteractable[] = [
  makeProp(
    'bench-heritage-lawn',
    'bench',
    'Heritage Lawn Shade Bench',
    'Sit & Rest Under Fig Canopy',
    'Hand-carved Ugandan mahogany park bench overlooking the 1898 Main Gate entrance avenue and flowering lawns.',
    'Press [E] or move (WASD) anytime to stand back up.',
    0.06319,
    32.47592,
    4.2,
    Math.PI * 0.35
  ),
  makeProp(
    'bench-lake-overlook',
    'bench',
    'Lake Victoria Escarpment Bench',
    'Sit & Enjoy Lake Victoria View',
    'Mapped OSM park bench (Node 11271635855) perched above the stone steps looking east across Lake Victoria.',
    'Prime birdwatching perch for Pied Kingfishers and Palm-nut Vultures.',
    0.062236,
    32.478652,
    4.5,
    Math.PI / 2
  ),
  makeProp(
    'gauge-lake-pier',
    'water_gauge',
    'Lake Victoria Timber Pier & Water Gauge',
    'Check Live Lake Water Level',
    'Official depth-staff marker mounted beside the 22 m botanical viewing pier and moored Ssese wooden canoe.',
    'Monitors seasonal Lake Victoria rises relative to the 1,134.15 m ASL baseline.',
    0.06045,
    32.48208,
    7.5,
    undefined,
    'poi-lake-pier'
  ),
  makeProp(
    'board-curator-blocks',
    'landmark',
    '1898 Curator Veranda & Block A–M Map',
    'Inspect 1898 Botanical Block Map',
    'Alexander Whyte’s historic station layout dividing the 40-hectare gardens into botanical Demarcation Blocks A through M.',
    'Dry veranda shelter available here during equatorial downpours.',
    0.06353,
    32.47684,
    7.0,
    undefined,
    'poi-curator-herbarium'
  ),
  makeProp(
    'nursery-seedlings',
    'nursery',
    'NARO Plant Nursery Shade-Houses',
    'Inspect Native Seedlings & Soil',
    'Active propagation benches nursing Prunus africana, Mvule (Milicia excelsa), and Warburgia ugandensis seedlings.',
    'Live topsoil volumetric moisture is tracked right here via Open-Meteo telemetry.',
    0.0642,
    32.47821,
    7.5,
    undefined,
    'poi-plant-nursery'
  ),
  makeProp(
    'ruins-overlook',
    'landmark',
    'Historic Colonial Overlook Ruins',
    'Read Heritage Ruins Plaque',
    'Moss-draped early 20th-century masonry foundations (OSM Node 11271635824) above the eastern lakeshore trail.',
    'Watch for agama lizards basking on the sunlit brick walls.',
    0.062299,
    32.480032,
    6.2,
    undefined,
    'poi-historic-ruins'
  ),
  makeProp(
    'tarzan-arch',
    'landmark',
    'Tarzan 1940s Filming Grove Arch',
    'Read Tarzan Canopy History',
    'Towering Ficus natalensis buttress archways draped in thick lianas where 1940s Johnny Weissmuller Tarzan scenes were filmed.',
    'Dense canopy retains +14% higher ground wetness after rainfall.',
    0.06445,
    32.4785,
    6.8,
    undefined,
    'poi-tarzan-rainforest'
  ),
  makeProp(
    'banda-waterfront',
    'shelter',
    'Waterfront Thatched Banda Pavilion',
    'Take Rain Shelter at Banda',
    'Open-air Ugandan papyrus-thatch gazebo overlooking the southern bay and shoreline boulders.',
    'Dry rain shelter for walkers waiting out passing Lake Victoria showers.',
    0.05995,
    32.48215,
    6.5
  ),
];

/**
 * Find the closest interactive prop, botanical specimen beacon, or active flood barricade within proximity.
 */
export function findNearestInteractable(
  x: number,
  z: number,
  hydrology?: ParkHydrologyState
): (WorldInteractable & { distance: number }) | null {
  let best: (WorldInteractable & { distance: number }) | null = null;

  for (const item of STATIC_WORLD_INTERACTABLES) {
    const d = Math.hypot(item.x - x, item.z - z);
    if (d <= item.radius && (!best || d < best.distance)) {
      best = { ...item, distance: d };
    }
  }

  // Check nearby botanical/wildlife POIs so walkers can press [E] near any beacon
  for (const poi of speciesPOIs) {
    const pos = poiWorldPositions[poi.id];
    if (!pos) continue;
    const d = Math.hypot(pos[0] - x, pos[1] - z);
    if (d <= 5.2 && (!best || d < best.distance)) {
      const y = sampleElevation(pos[0], pos[1], gardensGIS.elevationGrid);
      best = {
        id: `poi-int-${poi.id}`,
        kind: 'specimen',
        title: poi.title,
        actionLabel: `Inspect ${poi.title}`,
        description: poi.summary,
        detailLine: `${poi.scientificName} · ${poi.conservationStatus}`,
        x: pos[0],
        y,
        z: pos[1],
        radius: 5.2,
        poiId: poi.id,
        distance: d,
      };
    }
  }

  // Check active flood barricades on unnavigable edges
  if (hydrology && hydrology.closedEdgeIds.length > 0) {
    const closedSet = new Set(hydrology.closedEdgeIds);
    for (const edge of gardensGIS.edges) {
      if (!closedSet.has(edge.id) || edge.points.length < 2) continue;
      for (const endPt of [edge.points[0], edge.points[edge.points.length - 1]]) {
        const d = Math.hypot(endPt[0] - x, endPt[1] - z);
        if (d <= 5.8 && (!best || d < best.distance)) {
          const y = sampleElevation(endPt[0], endPt[1], gardensGIS.elevationGrid);
          best = {
            id: `barricade-${edge.id}`,
            kind: 'barricade',
            title: 'Trail Closure Barricade',
            actionLabel: 'Inspect Flood Advisory & Detour',
            description: `This ${edge.zone.replace('_', ' ')} segment is currently unnavigable (${hydrology.groundWetnessPct}% ground wetness, Lake Victoria ${hydrology.lakeLevelASL.toFixed(2)} m ASL).`,
            detailLine: hydrology.footwearAdvisory,
            x: endPt[0],
            y,
            z: endPt[1],
            radius: 5.8,
            distance: d,
          };
        }
      }
    }
  }

  return best;
}
