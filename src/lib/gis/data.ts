import rawGis from '@/data/gardens-gis.json';
import rawZones from '@/data/zones.json';
import rawPois from '@/data/species-poi.json';
import rawSatMeta from '@/data/satellite-meta.json';
import type { GardenZone, GardensGISData, SpeciesPOI, ZoneId } from './types';
import { TrailGraph } from './trailGraph';
import { latLonToENU } from './projection';

export interface SatelliteMeta {
  source: string;
  zoom: number;
  widthPx: number;
  heightPx: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  northLat: number;
  southLat: number;
  westLon: number;
  eastLon: number;
  fetchedAt: string;
}

export interface EntryGateInfo {
  id: string;
  poiId: string;
  name: string;
  shortLabel: string;
  road: string;
  notes: string;
  lat: number;
  lon: number;
  x: number;
  z: number;
  headingRad: number;
}

export const gardensGIS = rawGis as unknown as GardensGISData;
export const gardenZones = rawZones as GardenZone[];
export const speciesPOIs = rawPois as SpeciesPOI[];
export const satelliteMeta = rawSatMeta as SatelliteMeta;

export const trailGraph = new TrailGraph(gardensGIS);

export const poiWorldPositions: Record<string, [number, number]> = Object.fromEntries(
  speciesPOIs.map((poi) => [poi.id, latLonToENU(poi.lat, poi.lon)])
);

const [northGateX, northGateZ] = latLonToENU(0.0633621, 32.4752436);
const [southGateX, southGateZ] = latLonToENU(0.0602343, 32.4776618);

export const ENTRY_GATES: EntryGateInfo[] = [
  {
    id: 'gate-north-main',
    poiId: 'poi-north-gate',
    name: 'Main Entry Gate (North)',
    shortLabel: 'MAIN ENTRY GATE',
    road: 'Berkeley Road · Main Ticket Office',
    notes: 'Primary visitor entrance, ticket booth, guides desk & main parking.',
    lat: 0.0633621,
    lon: 32.4752436,
    x: northGateX,
    z: northGateZ,
    headingRad: Math.PI / 2,
  },
  {
    id: 'gate-south-arboretum',
    poiId: 'poi-south-gate',
    name: 'South Entry Gate (Arboretum)',
    shortLabel: 'SOUTH ENTRY GATE',
    road: 'Berkeley Road · South Access',
    notes: 'Southern pedestrian gate near the Palm Walk, Arboretum & NARO.',
    lat: 0.0602343,
    lon: 32.4776618,
    x: southGateX,
    z: southGateZ,
    headingRad: Math.PI / 3,
  },
];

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
