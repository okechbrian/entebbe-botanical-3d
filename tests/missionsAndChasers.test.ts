import { describe, expect, it } from 'vitest';
import { gardensGIS, poiWorldPositions, satelliteMeta, speciesPOIs } from '@/lib/gis/data';
import { generateEdgeFeatures } from '@/lib/runner/edgeFeatures';
import {
  advanceMissions,
  buildMissionTrio,
  getRankTitle,
  type MissionProgressState,
} from '@/lib/runner/missions';
import { useGardenStore } from '@/lib/store/useGardenStore';

describe('Zoom-19 Aerial Landmarks, Temple Run Stumble Chasers & Ranger Missions', () => {
  it('verifies Zoom-19 4K WebGL-safe aerial metadata and georeferenced Entebbe landmarks', () => {
    expect(satelliteMeta.zoom).toBe(19);
    expect(satelliteMeta.widthPx).toBeLessThanOrEqual(4096);
    expect(satelliteMeta.heightPx).toBeLessThanOrEqual(4096);
    expect(satelliteMeta.widthPx).toBeGreaterThanOrEqual(3072);

    const landmarkIds = ['poi-plant-nursery', 'poi-curator-herbarium', 'poi-lake-pier', 'poi-historic-ruins'];
    for (const id of landmarkIds) {
      const poi = speciesPOIs.find((p) => p.id === id);
      expect(poi).toBeDefined();
      const [wx, wz] = poiWorldPositions[id];
      expect(Number.isFinite(wx)).toBe(true);
      expect(Number.isFinite(wz)).toBe(true);
    }
  });

  it('spawns rare botanical specimen relics across garden trails', () => {
    let totalSpecimens = 0;
    for (const edge of gardensGIS.edges) {
      const { specimens } = generateEdgeFeatures(edge);
      totalSpecimens += specimens.length;
    }
    expect(totalSpecimens).toBeGreaterThan(5);
  });

  it('advances Ranger Field Missions, ranks up, and deals a fresh trio on completion', () => {
    let state: MissionProgressState = {
      completedCount: 0,
      rankLevel: 1,
      rankTitle: getRankTitle(1),
      missions: buildMissionTrio(0),
      discoveredSpecimens: [],
    };

    const r1 = advanceMissions(state, 'seeds', 25);
    expect(r1.justCompleted).toHaveLength(1);
    state = r1.next;

    const r2 = advanceMissions(state, 'stunts', 5);
    expect(r2.justCompleted).toHaveLength(1);
    state = r2.next;

    const r3 = advanceMissions(state, 'specimens', 2);
    expect(r3.justCompleted).toHaveLength(1);
    expect(r3.rankedUp).toBe(true);
    expect(r3.next.rankLevel).toBe(2);
    expect(r3.next.rankTitle).toBe('Trail Botanist');
    // Fresh trio dealt automatically
    expect(r3.next.missions.every((m) => !m.completed)).toBe(true);
  });

  it('implements Temple Run stumble-recovery and Vervet Monkey troop pursuit', () => {
    useGardenStore.getState().startRunner();
    // Opening chase active at run start; simulate outrunning the opening chase first
    useGardenStore.setState({ chaserRemaining: 0, distanceMeters: 80 });

    // 1st stumble summons Vervet chasers (6.5s) and shakes camera WITHOUT ending run
    const outcome1 = useGardenStore.getState().triggerStumble('Brushed a Vervet!');
    expect(outcome1).toBe('stumbled');
    expect(useGardenStore.getState().runnerState).toBe('playing');
    expect(useGardenStore.getState().chaserRemaining).toBeGreaterThan(6);
    expect(useGardenStore.getState().cameraShake).toBeGreaterThan(0.5);

    // Outrunning the chasers for 7s awards +100 survival bonus and clears chasers
    useGardenStore.getState().tickPowerUps(7.0);
    expect(useGardenStore.getState().chaserRemaining).toBe(0);
    expect(useGardenStore.getState().score).toBeGreaterThanOrEqual(100);

    // Stumbling twice while chasers are still hot on your heels catches the runner!
    useGardenStore.getState().triggerStumble('First stumble');
    expect(useGardenStore.getState().runnerState).toBe('playing');
    const outcome2 = useGardenStore.getState().triggerStumble('Second stumble while chased');
    expect(outcome2).toBe('caught');
    expect(useGardenStore.getState().runnerState).toBe('crashed');
  });
});
