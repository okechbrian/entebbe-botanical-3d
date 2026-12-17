import { describe, expect, it } from 'vitest';
import { KalmanGPSFilter } from '@/lib/gis/kalmanGps';
import {
  computeNextTurnInstruction,
  snapWorldToNearestTrail,
} from '@/lib/gis/phoneGps';
import { expDampFactor, samplePolylineAtProgress } from '@/lib/gis/splineMath';
import { gardensGIS, trailGraph } from '@/lib/gis/data';

describe('V4 Smoothness: Kalman GPS, Continuity Snapping & Catmull-Rom Splines', () => {
  it('damps noisy canopy GPS jitter and coasts smoothly between fixes', () => {
    const kf = new KalmanGPSFilter();
    const s0 = kf.update(0, 0, 8, 1);
    expect(s0.x).toBeCloseTo(0, 2);

    // Steady eastward walk (1.5 m/s) with noisy ±6m alternating GPS jitter
    let lastEst = s0;
    const noisySamples: [number, number][] = [
      [1.5, 4.5],
      [3.0, -4.0],
      [4.5, 3.8],
      [6.0, -3.2],
      [7.5, 2.5],
    ];
    for (const [mx, mz] of noisySamples) {
      lastEst = kf.update(mx, mz, 10, 1.0);
    }

    // Filtered Z error should be much smaller than raw ±4.5m spikes
    expect(Math.abs(lastEst.z)).toBeLessThan(2.2);
    expect(lastEst.x).toBeGreaterThan(2.0);

    // Predict coasting forward smoothly without a fresh fix
    const coasted = kf.predict(0.5);
    expect(coasted.x).toBeGreaterThanOrEqual(lastEst.x);
  });

  it('rejects impossible 80m canopy multipath spikes with poor accuracy', () => {
    const kf = new KalmanGPSFilter();
    kf.update(10, 10, 5, 1);
    kf.update(11.5, 10, 5, 1);
    const afterSpike = kf.update(95, 95, 30, 1);
    expect(Math.hypot(afterSpike.x - 11.5, afterSpike.z - 10)).toBeLessThan(15);
  });

  it('applies trail continuity hysteresis and generates plain-English turn instructions', () => {
    const edge = gardensGIS.edges[0];
    const mid = edge.points[Math.floor(edge.points.length / 2)];
    const snapped = snapWorldToNearestTrail(mid[0] + 1, mid[1] + 1, edge.id);
    expect(snapped.edgeId).toBe(edge.id);

    const route = trailGraph.findShortestPath(gardensGIS.nodes[0].id, gardensGIS.nodes[8].id);
    expect(route.length).toBeGreaterThan(0);
    const inst = computeNextTurnInstruction({
      currentEdgeId: route[0].edge.id,
      forward: route[0].forward,
      progress: 0.2,
      plannedRoute: route.slice(1),
      destinationName: 'Tarzan Rainforest',
    });
    expect(inst).not.toBeNull();
    expect(inst!.totalRemainingMeters).toBeGreaterThan(0);
    expect(inst!.etaMinutes).toBeGreaterThanOrEqual(1);
    expect(inst!.headline.length).toBeGreaterThan(4);
  });

  it('produces finite centripetal Catmull-Rom samples and monotonic exponential damping', () => {
    const curved: [number, number][] = [
      [0, 0],
      [10, 2],
      [22, 15],
      [35, 18],
    ];
    const sMid = samplePolylineAtProgress(curved, 0.5);
    expect(Number.isFinite(sMid.x)).toBe(true);
    expect(Number.isFinite(sMid.z)).toBe(true);
    expect(Math.hypot(sMid.tx, sMid.tz)).toBeCloseTo(1, 3);

    const a1 = expDampFactor(8, 0.016);
    const a2 = expDampFactor(8, 0.032);
    expect(a1).toBeGreaterThan(0);
    expect(a2).toBeGreaterThan(a1);
    expect(a2).toBeLessThan(1);
  });
});
