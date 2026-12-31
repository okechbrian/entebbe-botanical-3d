import { describe, expect, it } from 'vitest';
import {
  getLaneWorldXZ,
  LANE_WIDTH_METERS,
  samplePolylineAtProgress,
} from '@/lib/gis/splineMath';
import {
  branchBlocksView,
  checkBoostRampHit,
  checkObstacleCollision,
  checkVineRingHit,
  computeWildlifeLaneOffset,
  generateEdgeFeatures,
} from '@/lib/runner/edgeFeatures';
import {
  createButtressTrunkGeometry,
  createCurvedPalmTrunkGeometry,
  createHardwoodCanopyGeometry,
  createHardwoodTrunkGeometry,
  createMultiLobeCanopyGeometry,
  createPalmCrownGeometry,
  createPapyrusUmbelGeometry,
} from '@/lib/geometry/botanicalGeometries';
import { gardensGIS } from '@/lib/gis/data';
import { useGardenStore } from '@/lib/store/useGardenStore';

describe('Temple Run 3-Lane Spline & Obstacle Collision Math', () => {
  it('computes accurate forward tangent and left/right lane offsets', () => {
    // Heading due South (+Z): forward = (0, 1), right = (-1, 0), left = (+1, 0)
    const sample = samplePolylineAtProgress(
      [
        [0, 0],
        [0, 100],
      ],
      0.5
    );
    expect(sample.x).toBeCloseTo(0, 3);
    expect(sample.z).toBeCloseTo(50, 3);
    expect(sample.tx).toBeCloseTo(0, 3);
    expect(sample.tz).toBeCloseTo(1, 3);

    const [leftX, leftZ] = getLaneWorldXZ(sample, -1);
    const [rightX, rightZ] = getLaneWorldXZ(sample, 1);
    expect(leftX).toBeCloseTo(LANE_WIDTH_METERS, 3);
    expect(leftZ).toBeCloseTo(50, 3);
    expect(rightX).toBeCloseTo(-LANE_WIDTH_METERS, 3);
    expect(rightZ).toBeCloseTo(50, 3);
  });

  it('always leaves at least one open way past every generated obstacle', () => {
    for (const edge of gardensGIS.edges) {
      const { obstacles } = generateEdgeFeatures(edge);
      for (const obs of obstacles) {
        if (obs.kind === 'termite_mound') {
          expect(obs.lanes.length).toBeLessThan(3);
        }
      }
    }
  });

  it('correctly resolves jump and slide obstacle avoidance', () => {
    const logObs = {
      id: 'test-log',
      edgeId: 'e0',
      progress: 0.5,
      lanes: [-1, 0, 1] as (-1 | 0 | 1)[],
      kind: 'root_log' as const,
      x: 0,
      y: 1,
      z: 0,
      heading: 0,
    };
    expect(
      checkObstacleCollision({
        obstacle: logObs,
        edgeLength: 60,
        progress: 0.5,
        lane: 0,
        playerJumpHeight: 0,
        isSliding: false,
      })
    ).toBe(true);
    expect(
      checkObstacleCollision({
        obstacle: logObs,
        edgeLength: 60,
        progress: 0.5,
        lane: 0,
        playerJumpHeight: 1.1,
        isSliding: false,
      })
    ).toBe(false);

    const branchObs = { ...logObs, kind: 'low_branch' as const };
    expect(
      checkObstacleCollision({
        obstacle: branchObs,
        edgeLength: 60,
        progress: 0.5,
        lane: 0,
        playerJumpHeight: 0,
        isSliding: false,
      })
    ).toBe(true);
    expect(
      checkObstacleCollision({
        obstacle: branchObs,
        edgeLength: 60,
        progress: 0.5,
        lane: 0,
        playerJumpHeight: 0,
        isSliding: true,
      })
    ).toBe(false);

    // Tarzan Liana Surge grants full obstacle immunity
    expect(
      checkObstacleCollision({
        obstacle: logObs,
        edgeLength: 60,
        progress: 0.5,
        lane: 0,
        playerJumpHeight: 0,
        isSliding: false,
        hasLianaSurge: true,
      })
    ).toBe(false);
  });

  it('generates power-ups and bounded Vervet Monkey lane crossings', () => {
    let totalPowerUps = 0;
    let totalWildlife = 0;
    for (const edge of gardensGIS.edges) {
      const { powerUps, wildlife } = generateEdgeFeatures(edge);
      totalPowerUps += powerUps.length;
      totalWildlife += wildlife.length;
      for (const w of wildlife) {
        const off = computeWildlifeLaneOffset(w, 2.5);
        expect(off).toBeGreaterThanOrEqual(-1.11);
        expect(off).toBeLessThanOrEqual(1.11);
      }
    }
    expect(totalPowerUps).toBeGreaterThan(5);
    expect(totalWildlife).toBeGreaterThan(2);
  });

  it('packs trails with rich 5-seed coin ribbons and denser obstacles without empty dead zones', () => {
    let totalObstacles = 0;
    let totalSeeds = 0;
    for (const edge of gardensGIS.edges) {
      const { obstacles, seeds } = generateEdgeFeatures(edge);
      totalObstacles += obstacles.length;
      totalSeeds += seeds.length;
      expect(seeds.length).toBeGreaterThanOrEqual(3);
    }
    expect(totalObstacles).toBeGreaterThan(80);
    expect(totalSeeds).toBeGreaterThan(450);
  });

  it('escalates combo multiplier from 1x up to 5x on seed streaks and resets on crash', () => {
    useGardenStore.getState().startRunner();
    expect(useGardenStore.getState().comboMultiplier).toBe(1);
    for (let i = 0; i < 24; i++) {
      useGardenStore.getState().addSeedPickup();
    }
    const afterStreak = useGardenStore.getState();
    expect(afterStreak.comboStreak).toBe(24);
    expect(afterStreak.comboMultiplier).toBe(5);
    expect(afterStreak.score).toBeGreaterThan(24 * 25);

    useGardenStore.getState().crashRunner('Test reset');
    expect(useGardenStore.getState().comboStreak).toBe(0);
    expect(useGardenStore.getState().comboMultiplier).toBe(1);
  });

  it('builds all sculpted botanical geometries with finite positions and zero NaN radii', () => {
    const geos = [
      createButtressTrunkGeometry(),
      createMultiLobeCanopyGeometry(),
      createCurvedPalmTrunkGeometry(),
      createPalmCrownGeometry(),
      createHardwoodTrunkGeometry(),
      createHardwoodCanopyGeometry(),
      createPapyrusUmbelGeometry(),
    ];
    for (const geo of geos) {
      geo.computeBoundingSphere();
      expect(Number.isFinite(geo.boundingSphere?.radius)).toBe(true);
      expect(geo.boundingSphere!.radius).toBeGreaterThan(0);
      const pos = geo.attributes.position;
      let allFinite = true;
      for (let i = 0; i < pos.count; i++) {
        if (
          !Number.isFinite(pos.getX(i)) ||
          !Number.isFinite(pos.getY(i)) ||
          !Number.isFinite(pos.getZ(i))
        ) {
          allFinite = false;
          break;
        }
      }
      expect(allFinite).toBe(true);
      geo.dispose();
    }
  });
  it('spawns mossy log boost ramps + canopy vine glide rings on long trails and resolves hits accurately', () => {
    let totalRamps = 0;
    for (const edge of gardensGIS.edges) {
      const { boostRamps } = generateEdgeFeatures(edge);
      totalRamps += boostRamps.length;
      for (const ramp of boostRamps) {
        expect(Number.isFinite(ramp.rampX)).toBe(true);
        expect(Number.isFinite(ramp.ringY)).toBe(true);
        expect(ramp.ringY).toBeGreaterThan(ramp.rampY + 2.5);
        expect(
          checkBoostRampHit({
            ramp,
            edgeLength: edge.length,
            progress: ramp.rampProgress,
            lanePos: ramp.lane,
            playerJumpHeight: 0,
          })
        ).toBe(true);
        expect(
          checkBoostRampHit({
            ramp,
            edgeLength: edge.length,
            progress: ramp.rampProgress,
            lanePos: ramp.lane === 0 ? 1 : 0,
            playerJumpHeight: 0,
          })
        ).toBe(false);
        expect(
          checkVineRingHit({
            ramp,
            worldX: ramp.ringX,
            worldY: ramp.ringY - 1.0,
            worldZ: ramp.ringZ,
          })
        ).toBe(true);
        expect(
          checkVineRingHit({
            ramp,
            worldX: ramp.ringX,
            worldY: ramp.ringY - 3.55,
            worldZ: ramp.ringZ,
          })
        ).toBe(false);
      }
    }
    expect(totalRamps).toBeGreaterThan(4);
  });
});

it('clears a passed low branch only while it cuts across the camera view', () => {
  const beam = { x: 0, z: 0 };
  expect(branchBlocksView(beam, 0, {x: 0, z: -4}, {worldX: 0, worldZ: -1})).toBe(false);
  expect(branchBlocksView(beam, 0, {x: 0, z: -4}, {worldX: 0, worldZ: 1})).toBe(true);
  expect(branchBlocksView(beam, 0, {x: 0, z: 1}, {worldX: 0, worldZ: 5})).toBe(false);
  expect(branchBlocksView(beam, 0, {x: 4, z: -4}, {worldX: 4, worldZ: 1})).toBe(false);
  expect(branchBlocksView(beam, Math.PI/2, {x: 3, z: 0}, {worldX: -1, worldZ: 0})).toBe(true);
});
