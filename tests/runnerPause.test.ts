import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import type { RootState } from '@react-three/fiber';
import { ExplorerCharacter } from '@/components/scene/ExplorerCharacter';
import { useGardenStore } from '@/lib/store/useGardenStore';
import { gardensGIS } from '@/lib/gis/data';
import { samplePolylineAtProgress } from '@/lib/gis/splineMath';
import { computeWildlifeLaneOffset } from '@/lib/runner/edgeFeatures';

const frame = vi.hoisted(() => ({ callback: (_state: RootState, _delta: number) => {} }));
vi.mock('@react-three/fiber', async () => {
  const { PerspectiveCamera } = await import('three');
  return {
    useFrame: (callback: typeof frame.callback) => { frame.callback = callback; },
    useThree: () => ({ camera: new PerspectiveCamera(), gl: { domElement: {} } }),
  };
});
vi.mock('@/components/scene/RangerAvatarMesh', () => ({ RangerAvatarMesh: () => null }));
vi.mock('@/lib/audio/soundscape', () => ({ soundscape: new Proxy({}, { get: () => () => {} }) }));
vi.mock('@/lib/runner/edgeFeatures', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/lib/runner/edgeFeatures')>(),
  computeWildlifeLaneOffset: vi.fn(() => 0),
  getEdgeFeatures: (edge: typeof gardensGIS.edges[number]) => {
    const p = samplePolylineAtProgress(edge.points, 0.5);
    return {
      obstacles: [{ id: 'root', kind: 'root_log', progress: 0.5, lanes: [0] }],
      wildlife: [{ id: 'monkey', progress: 0.5 }],
      seeds: [{ id: 'seed', x: p.x, z: p.z, y: 1 }],
      powerUps: [{ id: 'power', x: p.x, z: p.z, kind: 'magnet' }],
    };
  },
}));

function tick(delta = 0.01) { frame.callback({} as RootState, delta); }

beforeEach(() => {
  useGardenStore.setState(useGardenStore.getInitialState(), true);
  useGardenStore.setState({
    mode: 'runner', runnerState: 'playing', isPaused: true,
    currentEdgeId: gardensGIS.edges[0].id, forward: true, progress: 0.5,
    magnetRemaining: 8, shieldRemaining: 10, surgeRemaining: 4,
  });
  vi.clearAllMocks();
  const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    renderToString(createElement(ExplorerCharacter, { collectedSeedIds: { current: new Set<string>() } }));
  } finally {
    errorSpy.mockRestore();
  }
});

describe('runner frame pause', () => {
  it('leaves live GPS position and route untouched even if tour controls are resumed', () => {
    useGardenStore.setState({ mode: 'tour', gpsMode: 'live', isPaused: false, progress: 1, worldX: 12, worldZ: 34 });
    const before = useGardenStore.getState();
    for (let i = 0; i < 100; i++) tick(0.05);
    expect(useGardenStore.getState()).toMatchObject({
      currentEdgeId: before.currentEdgeId, progress: before.progress, forward: before.forward,
      worldX: before.worldX, worldZ: before.worldZ, heading: before.heading,
      plannedRoute: before.plannedRoute, routeGoalNodeId: before.routeGoalNodeId,
    });
  });

  it('freezes all store effects at an obstacle and pickup, then resumes', () => {
    const before = useGardenStore.getState();
    for (let i = 0; i < 200; i++) tick(0.05);
    expect(useGardenStore.getState()).toBe(before);
    expect(computeWildlifeLaneOffset).not.toHaveBeenCalled();
    useGardenStore.setState({ isPaused: false });
    tick();
    const after = useGardenStore.getState();
    expect(after.distanceMeters).toBeGreaterThan(0);
    expect(after.surgeRemaining).toBeLessThan(4);
    expect(after.magnetRemaining).toBeGreaterThan(0);
    expect(computeWildlifeLaneOffset).toHaveBeenCalled();
  });

  it('prevents a collision while paused and applies it after resume', () => {
    useGardenStore.setState({ magnetRemaining: 0, shieldRemaining: 0, surgeRemaining: 0 });
    tick();
    expect(useGardenStore.getState().runnerState).toBe('playing');
    useGardenStore.setState({ isPaused: false });
    tick();
    expect(useGardenStore.getState().runnerState).toBe('crashed');
  });

  it('does not queue gameplay inputs while paused', () => {
    const s = useGardenStore.getState();
    s.shiftLane(1); s.triggerJump(); s.triggerSlide(); s.queueTurn('left');
    expect(useGardenStore.getState()).toBe(s);
    s.togglePause();
    s.shiftLane(1); s.triggerJump(); s.triggerSlide(); s.queueTurn('left');
    expect(useGardenStore.getState()).toMatchObject({ lane: 1, jumpNonce: 1, slideNonce: 1, queuedTurn: 'left' });
  });

  it('resumes wildlife time without jumping across the paused interval', () => {
    useGardenStore.setState({ isPaused: false });
    tick();
    const before = vi.mocked(computeWildlifeLaneOffset).mock.calls.at(-1)![1];
    useGardenStore.setState({ isPaused: true });
    for (let i = 0; i < 100; i++) tick(0.05);
    useGardenStore.setState({ isPaused: false });
    tick();
    expect(vi.mocked(computeWildlifeLaneOffset).mock.calls.at(-1)![1]).toBeCloseTo(before + 0.01);
  });
});
