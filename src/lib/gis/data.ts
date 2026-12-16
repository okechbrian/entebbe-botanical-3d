import rawGis from '@/data/gardens-gis.json';
import rawZones from '@/data/zones.json';
import rawPois from '@/data/species-poi.json';
import type { GardenZone, GardensGISData, SpeciesPOI, ZoneId } from './types';
import { TrailGraph } from './trailGraph';
import { latLonToENU } from './projection';

export const gardensGIS = rawGis as unknown as GardensGISData;
export const gardenZones = rawZones as GardenZone[];
export const speciesPOIs = rawPois as SpeciesPOI[];

export const trailGraph = new TrailGraph(gardensGIS);

export const poiWorldPositions: Record<string, [number, number]> = Object.fromEntries(
  speciesPOIs.map((poi) => [poi.id, latLonToENU(poi.lat, poi.lon)])
);

export function getZoneById(zoneId: ZoneId): GardenZone {
  return gardenZones.find((z) => z.id === zoneId) ?? gardenZones[0];
}

/**
 * Compute minimum distance in meters from (x, z) to Lake Victoria shoreline.
 */
export function distanceToLakeVictoria(x: number, z: number): number {
  let minD = Infinity;
  const shore = gardensGIS.shoreline;
  for (let i = 0; i < shore.length; i += 2) {
    const d = Math.hypot(shore[i][0] - x, shore[i][1] - z);
    if (d < minD) minD = d;
  }
  return minD;
}
