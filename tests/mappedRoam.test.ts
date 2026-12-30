import { advance, controls, ground, origin, spawn } from '../src/lib/adventure/motor';
import { afterEach, expect, it } from 'vitest';
import { ENTRY_GATES, gardensGIS, gardenZones } from '../src/lib/gis/data';
import { roamSurface, safeRoamStart, walkGarden } from '../src/lib/gis/freeRoam';
import { snapWorldToNearestTrail } from '../src/lib/gis/phoneGps';
import { samplePolylineAtProgress } from '../src/lib/gis/splineMath';
import { useGardenStore } from '../src/lib/store/useGardenStore';
import { evaluateParkHydrology, FALLBACK_TELEMETRY } from '../src/lib/weather/hydrology';

const dry = evaluateParkHydrology(FALLBACK_TELEMETRY, 'clear_dry');
const state = useGardenStore.getState;
afterEach(() => useGardenStore.setState(useGardenStore.getInitialState(), true));

it('covers the gates, nodes and rendered trail bends in dry conditions', () => {
  const blocked = [];
  for (const p of [...ENTRY_GATES, ...gardensGIS.nodes]) {
    if (roamSurface(p.x, p.z, dry).blocked) blocked.push(p.id);
  }
  for (const edge of gardensGIS.edges) {
    for (let m = 0; m < edge.length; m += 2) {
      const p = samplePolylineAtProgress(edge.points, m / edge.length);
      if (roamSurface(p.x, p.z, dry).blocked) {
        blocked.push([edge.id, p.x, p.z]);
        break;
      }
    }
  }
  expect(blocked).toEqual([]);
});

it('can walk continuously from the main gate to all five zones and the south gate', () => {
  // Flood-fill at 5m resolution, smaller than the width of the trail corridors.
  const key = (x: number, z: number) => x * 2000 + z;
  const visited = new Set<number>();
  const queue = [[-275, -30]];
  for (let i = 0; i < queue.length; i++) {
    const [x, z] = queue[i];
    for (const [u, v] of [[x+5,z],[x-5,z],[x,z+5],[x,z-5]]) {
      if (visited.has(key(u,v))) continue;
      visited.add(key(u,v));
      if (!roamSurface(u,v,dry).blocked) queue.push([u,v]);
    }
  }
  for (const [a,b] of [...gardenZones.map(zone => zone.center), ...ENTRY_GATES.map(g => [g.x,g.z])]) {
    expect(queue.some(([x,z]) => Math.hypot(x-a,z-b) < 6), [a,b].join(',')).toBe(true);
  }
}, 20000);

it('walks beyond the old rectangle and respects the perimeter and flooding', () => {
  const p = walkGarden(80, -481, 0, -1, 7, 0.05, dry);
  expect(p.z).toBeLessThan(-481);
  expect(roamSurface(-300,-300,dry).blocked).toBe(true);
  expect(roamSurface(530,0,dry).blocked).toBe(true);
  const flood = evaluateParkHydrology(FALLBACK_TELEMETRY, 'lake_surge');
  const submerged = gardensGIS.nodes.find(n => roamSurface(n.x,n.z,flood).surface === 'deep_water')!;
  const start = safeRoamStart(submerged.x,submerged.z,flood);
  expect(roamSurface(start.x,start.z,flood).blocked).toBe(false);
});

it('relocates on successive jumps and starts guided routes at the new position', () => {
  state().setTourControlMode('free_roam');
  for (const zone of gardenZones) {
    const revision = state().roamRevision;
    state().navigateToZone(zone.id, zone.shortName, true);
    expect(state().roamRevision).toBe(revision + 1);
    expect(state().currentZoneId).toBe(zone.id);
    expect(state().tourControlMode).toBe('free_roam');
  }
  for (const gate of ENTRY_GATES) {
    state().navigateToPOI(gate.poiId, gate.name, true);
    expect([state().worldX,state().worldZ]).toEqual([gate.x,gate.z]);
  }
  const origin = snapWorldToNearestTrail(state().worldX,state().worldZ);
  state().navigateToZone('rainforest','Rainforest');
  expect(state().currentEdgeId).toBe(origin.edgeId);
  expect(state().progress).toBe(origin.progress);
  expect(state().tourControlMode).toBe('auto_trail');
});

it('keeps live GPS in control', () => {
  state().setTourControlMode('free_roam');
  state().setGpsMode('live');
  state().setTourControlMode('free_roam');
  state().navigateToZone('lakeshore','Lake',true);
  expect(state().tourControlMode).toBe('auto_trail');
  expect(state().roamRevision).toBe(0);
});


it('walks through the old clearing limits in both directions without resetting the story', () => {
  const p = spawn(), input = controls();
  input.forward = -1;
  for(let tick=0;tick<1000;tick++) advance(p,input,dry);
  expect(p.z).toBeGreaterThan(38);
  expect(p.y).toBeCloseTo(ground(p.x,p.z));
  input.forward = 1;
  for(let tick=0;tick<1300;tick++) advance(p,input,dry);
  expect(p.z).toBeCloseTo(4.59,1);
  input.jump=true;
  for(let tick=0;tick<120;tick++) advance(p,input,dry);
  expect(p.stage).toBe(1);
  input.forward=-1;
  // Run back up to the root before jumping it from the other side.
  for(let tick=0;tick<100;tick++) advance(p,input,dry);
  expect(p.z).toBeCloseTo(3.41,1);
  input.jump=true;
  for(let tick=0;tick<1000;tick++) advance(p,input,dry);
  expect(p.stage).toBe(1);
  expect(p.z).toBeGreaterThan(20);
});

it('keeps log balance and slip recovery local to the log footprint', () => {
  const p = spawn(), input = controls();
  p.x=-120-origin.x;p.z=-16;p.y=ground(p.x,p.z);
  input.forward=1;
  for(let tick=0;tick<150;tick++) advance(p,input,dry);
  expect(p.slip).toBe(0);
  expect(p.x+origin.x).toBeCloseTo(-120);
  expect(p.z).toBeLessThan(-20);
});


it('steps off the far bank after a photo and keeps walking north', () => {
  const p = { ...spawn(), stage:6, route:'Shortcut', z:-20.6, y:2 };
  const input = controls();
  input.forward=1;
  for(let tick=0;tick<500;tick++) advance(p,input,dry);
  expect(p.z).toBeLessThan(-34);
  expect(p.stage).toBe(6);
  expect(p.route).toBe('Shortcut');
});

it('reports the actual travel speed when free roam passes an unnormalized velocity', () => {
  const gate = ENTRY_GATES[0];
  const p = walkGarden(gate.x, gate.z, 3, 4, 1, .025, dry);
  expect(p.speed).toBeGreaterThan(0);
  expect(p.speed).toBeCloseTo(Math.hypot(p.x - gate.x, p.z - gate.z) / .025);
});
