import { describe, expect, it } from 'vitest';
import {
  buildParkGeoJSON,
  buildRouteGPX,
  parseImportedFieldData,
} from '@/lib/gis/geojsonGpx';
import { speciesPOIs } from '@/lib/gis/data';

describe('GeoJSON & GPX Researcher Export / Import', () => {
  it('exports a valid RFC 7946 FeatureCollection with boundary, trails, and 18+ POIs', () => {
    const fc = buildParkGeoJSON();
    expect(fc.type).toBe('FeatureCollection');
    expect(speciesPOIs.length).toBeGreaterThanOrEqual(18);
    expect(fc.features.length).toBeGreaterThan(70);
  });

  it('exports valid GPX 1.1 XML and round-trips imported GPX waypoints', () => {
    const gpx = buildRouteGPX([], 'Entebbe Test Loop');
    expect(gpx).toContain('<gpx version="1.1"');
    expect(gpx).toContain('<trkpt lat=');

    const sampleGpx = `<?xml version="1.0"?>
      <gpx version="1.1">
        <wpt lat="0.06410" lon="32.47810"><name>Colobus Survey Point</name></wpt>
      </gpx>`;
    const imported = parseImportedFieldData('survey.gpx', sampleGpx);
    expect(imported).toHaveLength(1);
    expect(imported[0].name).toBe('Colobus Survey Point');
    expect(imported[0].lat).toBeCloseTo(0.0641, 4);
  });

  it('parses uploaded GeoJSON Point features into local ENU waypoints', () => {
    const sampleGeoJson = JSON.stringify({
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: { name: 'Orchid Plot A', notes: 'Canopy epiphyte' },
          geometry: { type: 'Point', coordinates: [32.4785, 0.0644] },
        },
      ],
    });
    const imported = parseImportedFieldData('plots.geojson', sampleGeoJson);
    expect(imported).toHaveLength(1);
    expect(imported[0].name).toBe('Orchid Plot A');
    expect(Math.abs(imported[0].x)).toBeLessThan(300);
    expect(Math.abs(imported[0].z)).toBeLessThan(300);
  });
});
