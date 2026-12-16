import { describe, expect, it } from 'vitest';
import {
  enuToLatLon,
  latLonToENU,
  ORIGIN_LAT,
  ORIGIN_LON,
  sampleElevation,
} from '@/lib/gis/projection';
import { gardensGIS, trailGraph } from '@/lib/gis/data';

describe('Entebbe Botanical Gardens GIS Projection & Trail Graph', () => {
  it('projects origin lat/lon to (0, 0) and inverts accurately', () => {
    const [x, z] = latLonToENU(ORIGIN_LAT, ORIGIN_LON);
    expect(x).toBeCloseTo(0, 2);
    expect(z).toBeCloseTo(0, 2);

    const roundTrip = enuToLatLon(185.4, -210.8);
    const [rx, rz] = latLonToENU(roundTrip.lat, roundTrip.lon);
    expect(rx).toBeCloseTo(185.4, 1);
    expect(rz).toBeCloseTo(-210.8, 1);
  });

  it('loads real OSM trail network as a single connected graph', () => {
    expect(gardensGIS.nodes.length).toBeGreaterThan(25);
    expect(gardensGIS.edges.length).toBeGreaterThan(35);
    expect(gardensGIS.shoreline.length).toBeGreaterThan(50);

    const startNode = gardensGIS.nodes[0];
    for (const target of gardensGIS.nodes.slice(1, 15)) {
      const route = trailGraph.findShortestPath(startNode.id, target.id);
      expect(route.length).toBeGreaterThan(0);
      expect(route[0].fromNodeId).toBe(startNode.id);
      expect(route[route.length - 1].toNodeId).toBe(target.id);
    }
  });

  it('samples smooth positive terrain elevation above Lake Victoria', () => {
    const hInland = sampleElevation(-120, -40, gardensGIS.elevationGrid);
    const hLakeEdge = sampleElevation(340, 120, gardensGIS.elevationGrid);
    expect(hInland).toBeGreaterThan(0.3);
    expect(hLakeEdge).toBeGreaterThan(0.3);
    expect(hInland).toBeGreaterThan(hLakeEdge);
  });
});
