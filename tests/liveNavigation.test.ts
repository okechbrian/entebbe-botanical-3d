import { describe, expect, it, vi } from 'vitest';
import { trailGraph } from '@/lib/gis/data';
import { enuToLatLon } from '@/lib/gis/projection';
import { advanceGPSRoute, bearingToWorldHeading, LiveGPSNavigator, planGPSRoute, type GPSNavigationState } from '@/lib/gis/liveNavigation';

vi.mock('@/lib/gis/data', async () => {
  const { TrailGraph } = await import('@/lib/gis/trailGraph');
  const nodes = [
    ['a', 0, 0], ['b', 100, 0], ['c', 100, 100], ['d', 100, 200], ['e', 200, 100], ['f', 100, -100],
  ].map(([id, x, z]) => ({ id: String(id), x: Number(x), z: Number(z), lat: 0, lon: 0, zone: 'rainforest' as const, degree: 2 }));
  const edges = [['ab', 'a', 'b'], ['cb', 'c', 'b'], ['cd', 'c', 'd'], ['ce', 'c', 'e'], ['bf', 'b', 'f']].map(([id, from, to]) => {
    const a = nodes.find((n) => n.id === from)!;
    const b = nodes.find((n) => n.id === to)!;
    return { id, from, to, wayId: 0, highway: 'footway', surface: 'ground', zone: 'rainforest' as const,
      length: 100, points: [[a.x, a.z], [b.x, b.z]] as [number, number][] };
  });
  const gardensGIS = { nodes, edges } as import('@/lib/gis/types').GardensGISData;
  return { gardensGIS, trailGraph: new TrailGraph(gardensGIS) };
});

const T = 100000;
function fix(x: number, z: number, timestamp = T, accuracy = 4) {
  const { lat, lon } = enuToLatLon(x, z);
  return { latitude: lat, longitude: lon, accuracy, timestamp };
}
function initialState(): GPSNavigationState {
  return { currentEdgeId: 'ab', progress: 0.8, forward: true, routeGoalNodeId: 'd',
    plannedRoute: trailGraph.findShortestPath('b', 'd') };
}

describe('live GPS fix confidence and route progression', () => {
  it.each([
    [fix(95, 0, T, 60), T, 'low_accuracy'],
    [fix(50, 50), T, 'off_trail'],
    [fix(80, 0, T - 20000), T, 'stale'],
    [fix(80, 0, T + 6000), T, 'stale'],
    [{ ...fix(80, 0), latitude: NaN }, T, 'low_accuracy'],
    [fix(80, 0, T, 0), T, 'low_accuracy'],
    [fix(2000, 0), T, 'off_site'],
  ])('holds traversal for a rejected fix (%s)', (reading, now, status) => {
    const result = new LiveGPSNavigator().process(reading, initialState(), now);
    expect(result).toMatchObject({ gpsStatus: status, traversal: null });
  });

  it('consumes passed route steps, including a reverse-oriented edge, and confirms trail access', () => {
    const navigator = new LiveGPSNavigator();
    let state = initialState();
    const first = navigator.process(fix(80, 0), state, T);
    state = { ...state, ...first.traversal };
    const second = navigator.process(fix(100, 15, T + 10000), state, T + 10000);
    expect(second.traversal).toMatchObject({ currentEdgeId: 'cb', forward: false, gpsArrived: false });
    expect(second.traversal!.plannedRoute.map((s) => s.edge.id)).toEqual(['cd']);
    state = { ...state, ...second.traversal };
    const third = navigator.process(fix(100, 110, T + 30000), state, T + 30000);
    expect(third.traversal).toMatchObject({ currentEdgeId: 'cd', forward: true, plannedRoute: [], gpsArrived: false });
    state = { ...state, ...third.traversal };
    const last = navigator.process(fix(100, 199, T + 50000), state, T + 50000);
    expect(last.traversal).toMatchObject({ plannedRoute: [], gpsArrived: true });
  });

  it('does not consume route steps for stationary junction jitter or duplicate fixes', () => {
    const navigator = new LiveGPSNavigator();
    let state = initialState();
    const first = navigator.process(fix(98, 0), state, T);
    state = { ...state, ...first.traversal };
    const jitter = navigator.process(fix(100, 2, T + 1000), state, T + 1000);
    expect(jitter.traversal?.currentEdgeId).toBe('ab');
    expect(jitter.traversal?.plannedRoute).toHaveLength(2);
    const duplicate = navigator.process(fix(100, 15, T + 1000), state, T + 1000);
    expect(duplicate).toMatchObject({ gpsStatus: 'stale', traversal: null });
  });

  it('rejects impossible jumps and unplanned branches, then recovers on the route', () => {
    const navigator = new LiveGPSNavigator();
    let state = initialState();
    state = { ...state, ...navigator.process(fix(80, 0), state, T).traversal };
    expect(navigator.process(fix(100, 180, T + 1000), state, T + 1000)).toMatchObject({ gpsStatus: 'low_accuracy', traversal: null });
    expect(navigator.process(fix(100, -20, T + 10000), state, T + 10000)).toMatchObject({ gpsStatus: 'off_route', traversal: null });
    expect(navigator.process(fix(100, 15, T + 20000), state, T + 20000).traversal?.currentEdgeId).toBe('cb');
  });

  it('does not claim arrival with uncertainty larger than the arrival radius', () => {
    const state = { ...initialState(), currentEdgeId: 'cd', progress: 0.95, plannedRoute: [] };
    const result = new LiveGPSNavigator().process(fix(100, 199, T, 15), state, T);
    expect(result.traversal?.gpsArrived).toBe(false);
  });

  it('does not cross a junction while the reported uncertainty still covers it', () => {
    const navigator = new LiveGPSNavigator();
    let state = initialState();
    state = { ...state, ...navigator.process(fix(80, 0), state, T).traversal };
    expect(navigator.process(fix(100, 15, T + 10000, 20), state, T + 10000))
      .toMatchObject({ gpsStatus: 'low_accuracy', traversal: null });
    expect(navigator.process(fix(100, 25, T + 15000, 4), state, T + 15000).traversal?.currentEdgeId).toBe('cb');
  });

  it('chooses the shorter endpoint when the destination is behind the user', () => {
    expect(planGPSRoute('ab', 0.3, 'a')).toMatchObject({ forward: false, plannedRoute: [] });
    expect(planGPSRoute('ab', 0.3, 'd')?.forward).toBe(true);
  });

  it('refuses route shortcuts unless traversed distance is physically reachable', () => {
    expect(advanceGPSRoute(initialState(), 'cd', 0.2, 50)).toBeNull();
    expect(advanceGPSRoute(initialState(), 'cd', 0.2, 150)?.plannedRoute).toEqual([]);
    expect(advanceGPSRoute(initialState(), 'ab', 0.2, 10)).toBeNull();
  });

  it('maps device compass bearings into the south-positive world convention', () => {
    expect(bearingToWorldHeading(0)).toBeCloseTo(Math.PI);
    expect(bearingToWorldHeading(90)).toBeCloseTo(Math.PI / 2);
    expect(bearingToWorldHeading(180)).toBeCloseTo(0);
  });
});
