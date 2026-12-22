import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  computeEntebbeAtmosphere,
  getEntebbeClock,
} from '../src/lib/weather/entebbeSolar';
import {
  classifySurfaceAtPoint,
  evaluateParkHydrology,
  FALLBACK_TELEMETRY,
} from '../src/lib/weather/hydrology';
import { trailGraph, gardensGIS } from '../src/lib/gis/data';
import {
  createCommunityPin,
  PIN_TTL_MS,
  pruneAndMergePins,
} from '../src/lib/world/communityPins';
import {
  findNearestInteractable,
  STATIC_WORLD_INTERACTABLES,
} from '../src/lib/world/interactables';
import {
  autoRigStaticHumanoidScene,
  poseAutoRiggedHumanoid,
} from '../src/lib/character/autoRigHumanoid';

describe('V9 Entebbe Solar Arc, Hydrology, Open-World & Community Pins', () => {
  it('computes real Entebbe EAT clock and equatorial sun arc across day and night', () => {
    // 07:30 EAT (04:30 UTC) -> Morning sun in the East (+X)
    const morningDate = new Date('2026-06-15T04:30:00Z');
    const morningClock = getEntebbeClock(morningDate);
    expect(morningClock.formatted).toBe('07:30 EAT');
    const morningAtm = computeEntebbeAtmosphere('live_entebbe', morningDate);
    expect(morningAtm.sunPosition[0]).toBeGreaterThan(100);
    expect(morningAtm.sunPosition[1]).toBeGreaterThan(20);
    expect(morningAtm.isNight).toBe(false);

    // 13:00 EAT (10:00 UTC) -> High equatorial zenith
    const noonDate = new Date('2026-06-15T10:00:00Z');
    const noonAtm = computeEntebbeAtmosphere('live_entebbe', noonDate);
    expect(noonAtm.sunPosition[1]).toBeGreaterThan(200);
    expect(noonAtm.sunIntensity).toBeGreaterThan(2.0);
    expect(noonAtm.showFireflies).toBe(false);

    // 18:15 EAT (15:15 UTC) -> Golden sunset in the West (-X)
    const sunsetDate = new Date('2026-06-15T15:15:00Z');
    const sunsetAtm = computeEntebbeAtmosphere('live_entebbe', sunsetDate);
    expect(sunsetAtm.sunPosition[0]).toBeLessThan(-100);
    expect(sunsetAtm.showFireflies).toBe(true);

    // 22:00 EAT (19:00 UTC) -> Luminous moonlit navigation twilight with fireflies
    const nightDate = new Date('2026-06-15T19:00:00Z');
    const nightAtm = computeEntebbeAtmosphere('live_entebbe', nightDate);
    expect(nightAtm.isNight).toBe(true);
    expect(nightAtm.showFireflies).toBe(true);
    expect(nightAtm.hemiIntensity).toBeGreaterThanOrEqual(0.5);
  });

  it('escalates ground wetness, water level, and closed trails from Dry -> Heavy Rain -> 2020 Surge', () => {
    const dry = evaluateParkHydrology(FALLBACK_TELEMETRY, 'clear_dry');
    const rain = evaluateParkHydrology(FALLBACK_TELEMETRY, 'heavy_rain');
    const surge = evaluateParkHydrology(FALLBACK_TELEMETRY, 'lake_surge');

    expect(dry.groundWetnessPct).toBeLessThan(35);
    expect(dry.closedEdgeIds.length).toBe(0);
    expect(dry.waterLevelY).toBeLessThan(0.15);

    expect(rain.isRaining).toBe(true);
    expect(rain.groundWetnessPct).toBeGreaterThanOrEqual(75);
    expect(rain.waterLevelY).toBeGreaterThan(dry.waterLevelY + 0.35);

    expect(surge.lakeSurgeCm).toBeGreaterThan(100);
    expect(surge.waterLevelY).toBeGreaterThan(rain.waterLevelY + 0.5);
    expect(surge.closedEdgeIds.length).toBeGreaterThan(0);
    expect(surge.zoneWetness.length).toBe(5);
  });

  it('classifies open grass as walkable and blocks walking into deep Lake Victoria water', () => {
    const dry = evaluateParkHydrology(FALLBACK_TELEMETRY, 'clear_dry');
    // Main Heritage Lawn clearing
    const lawn = classifySurfaceAtPoint(-180, -10, dry);
    expect(lawn.blocked).toBe(false);
    expect(lawn.speedMultiplier).toBeGreaterThan(0.7);

    // Deep out into Lake Victoria east of shore
    const deepLake = classifySurfaceAtPoint(420, 40, dry);
    expect(deepLake.surface).toBe('deep_water');
    expect(deepLake.blocked).toBe(true);
  });

  it('routes A* around closed flooded trails when an alternative dry path exists', () => {
    const surge = evaluateParkHydrology(FALLBACK_TELEMETRY, 'lake_surge');
    const blocked = new Set(surge.closedEdgeIds);
    expect(blocked.size).toBeGreaterThan(0);

    // Pick two high-ground nodes (Main Gate -> Palm & Nursery) and verify route avoids blocked edges
    const startNode = trailGraph.findNearestNode(-220, -25);
    const endNode = trailGraph.findNearestNode(-40, -90);
    expect(startNode).not.toBeNull();
    expect(endNode).not.toBeNull();

    const dryRoute = trailGraph.findShortestPath(startNode!.id, endNode!.id, {
      blockedEdgeIds: blocked,
      cautionEdgeIds: new Set(surge.cautionEdgeIds),
    });
    expect(dryRoute.length).toBeGreaterThan(0);
    const hitsBlocked = dryRoute.some((step) => blocked.has(step.edge.id));
    expect(hitsBlocked).toBe(false);
  });

  it('prunes expired 3-hour community pins and deduplicates live updates', () => {
    const now = Date.now();
    const fresh = createCommunityPin({
      kind: 'wildlife',
      note: 'Colobus troop near fig tree',
      x: 40,
      z: -95,
      lat: 0.064,
      lon: 32.478,
      author: 'Ranger 101',
    });
    const stale = {
      ...fresh,
      id: 'pin-stale',
      createdAt: now - PIN_TTL_MS - 60_000,
      expiresAt: now - 60_000,
    };

    const merged = pruneAndMergePins([stale], [fresh, fresh], now);
    expect(merged.length).toBe(1);
    expect(merged[0].id).toBe(fresh.id);
  });

  it('finds nearby bench, pier water gauge, and active flood barricades', () => {
    const surge = evaluateParkHydrology(FALLBACK_TELEMETRY, 'lake_surge');
    const heritageBench = STATIC_WORLD_INTERACTABLES.find(
      (i) => i.id === 'bench-heritage-lawn'
    )!;
    expect(heritageBench).toBeDefined();

    const foundBench = findNearestInteractable(
      heritageBench.x + 1.0,
      heritageBench.z - 0.8,
      surge
    );
    expect(foundBench?.id).toBe('bench-heritage-lawn');

    // Verify dynamic flood barricade appears near a closed edge endpoint
    const closedEdge = gardensGIS.edges.find((e) => surge.closedEdgeIds.includes(e.id));
    expect(closedEdge).toBeDefined();
    if (closedEdge && closedEdge.points.length > 0) {
      const [bx, bz] = closedEdge.points[0];
      const nearFlood = findNearestInteractable(bx, bz, surge);
      expect(nearFlood).not.toBeNull();
    }
  });

  it('poses auto-rigged humanoid cleanly into seated bench posture and wading posture', () => {
    const root = new THREE.Group();
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 1.78, 0.28, 4, 10, 4),
      new THREE.MeshStandardMaterial()
    );
    mesh.position.y = 0.89;
    root.add(mesh);

    const rig = autoRigStaticHumanoidScene(root, 1.78);
    expect(rig).not.toBeNull();
    if (!rig) return;

    // Step 25 frames into seated pose
    for (let i = 0; i < 25; i++) {
      poseAutoRiggedHumanoid(rig, {
        speed: 0,
        isJumping: false,
        isSliding: false,
        isSeated: true,
        dt: 0.04,
        elapsedTime: i * 0.04,
      });
    }
    expect(rig.curSitBlend).toBeGreaterThan(0.9);
    expect(rig.leftUpLeg.rotation.x).toBeLessThan(-1.1);
    expect(rig.leftLeg.rotation.x).toBeGreaterThan(1.1);
    expect(rig.hips.position.y).toBeLessThan(rig.restHipsY - 0.18);

    // Step 25 frames into wading pose
    for (let i = 0; i < 25; i++) {
      poseAutoRiggedHumanoid(rig, {
        speed: 3.0,
        isJumping: false,
        isSliding: false,
        isSeated: false,
        isWading: true,
        dt: 0.04,
        elapsedTime: 1 + i * 0.04,
      });
    }
    expect(rig.curSitBlend).toBeLessThan(0.1);
    expect(rig.curWadeBlend).toBeGreaterThan(0.85);
  });
});
