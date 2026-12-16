export type ZoneId =
  | 'heritage_gate'
  | 'rainforest'
  | 'medicinal'
  | 'arboretum'
  | 'lakeshore';

export type POICategory = 'landmark' | 'flora' | 'medicinal' | 'wildlife';

export interface GISNode {
  id: string;
  x: number;
  z: number;
  lat: number;
  lon: number;
  zone: ZoneId;
  degree: number;
}

export interface GISEdge {
  id: string;
  wayId: number;
  from: string;
  to: string;
  highway: string;
  surface: string;
  zone: ZoneId;
  length: number;
  points: [number, number][];
}

export interface GISBuilding {
  id: number;
  name: string;
  amenity: string;
  polygon: [number, number][];
}

export interface GISLandPolygon {
  id: number;
  name: string;
  kind: string;
  polygon: [number, number][];
}

export interface ElevationGrid {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  cols: number;
  rows: number;
  baseMetersASL: number;
  heights: number[];
}

export interface GardensGISData {
  meta: {
    name: string;
    wikidata: string;
    originLat: number;
    originLon: number;
    fetchedAt: string;
    nodeCount: number;
    edgeCount: number;
  };
  parkBoundary: [number, number][];
  shoreline: [number, number][];
  nodes: GISNode[];
  edges: GISEdge[];
  buildings: GISBuilding[];
  landPolygons: GISLandPolygon[];
  elevationGrid: ElevationGrid;
}

export interface GardenZone {
  id: ZoneId;
  name: string;
  shortName: string;
  color: string;
  description: string;
  center: [number, number];
  highlights: string[];
  audioProfile: string;
}

export interface SpeciesPOI {
  id: string;
  title: string;
  category: POICategory;
  zoneId: ZoneId;
  scientificName: string;
  family?: string;
  origin: string;
  lat: number;
  lon: number;
  summary: string;
  ecologicalRole: string;
  conservationStatus: string;
}

export interface CustomFieldWaypoint {
  id: string;
  name: string;
  lat: number;
  lon: number;
  x: number;
  z: number;
  notes?: string;
}
