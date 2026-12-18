import { beforeEach, describe, expect, it } from 'vitest';
import { useGardenStore } from '@/lib/store/useGardenStore';

beforeEach(() => useGardenStore.setState(useGardenStore.getInitialState(), true));

describe('live GPS navigation store integration', () => {
  it('keeps live navigation paused when choosing a zone and records the route goal', () => {
    const store = useGardenStore.getState();
    store.setGpsMode('live');
    store.navigateToZone('lakeshore', 'Lake Shore');
    expect(useGardenStore.getState()).toMatchObject({ gpsMode: 'live', isPaused: true, mode: 'tour', gpsArrived: false });
    expect(useGardenStore.getState().routeGoalNodeId).toBeTruthy();
  });

  it('does not teleport a live GPS position when a POI requests an immediate jump', () => {
    useGardenStore.getState().setGpsMode('live');
    const before = useGardenStore.getState();
    before.navigateToPOI('poi-south-gate', 'South Gate', true);
    expect(useGardenStore.getState()).toMatchObject({
      currentEdgeId: before.currentEdgeId, progress: before.progress,
      worldX: before.worldX, worldZ: before.worldZ, gpsMode: 'live', isPaused: true,
    });
    expect(useGardenStore.getState().routeGoalNodeId).toBeTruthy();
  });

  it('clears the navigation goal and arrival when cancelling a route', () => {
    const store = useGardenStore.getState();
    store.navigateToPOI('poi-south-gate', 'South Gate');
    useGardenStore.setState({ gpsArrived: true });
    store.clearRoute();
    expect(useGardenStore.getState()).toMatchObject({ routeGoalNodeId: null, gpsArrived: false, plannedRoute: [] });
  });

  it('turns off the GPS watcher when starting a runner game', () => {
    const store = useGardenStore.getState();
    store.setGpsMode('live');
    store.startRunner();
    expect(useGardenStore.getState()).toMatchObject({ gpsMode: 'off', mode: 'runner' });
  });
});
