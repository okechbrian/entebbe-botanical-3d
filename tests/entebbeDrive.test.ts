import { town } from '@/app/rally/town';
import * as T from 'three';
import { describe, expect, it, vi } from 'vitest';
import { locate, streets, spine } from '@/app/rally/city';
import { course, race, recover, step, tick, vehicle } from '@/app/rally/race';

const track = course('Free Drive');
const input = { gas: true, brake: false, slide: false, steer: 0 };

describe('Entebbe Free Drive', () => {
  it('leaves road junctions clear of dense street furniture', () => {
    const { fixtures } = track.city!.district;
    for (const kind of ['shop', 'taxi', 'boda', 'pole', 'wall', 'drain', 'stall']) {
      const instances = fixtures.filter((s) => s.kind === kind);

      expect(instances.length).toBeGreaterThan(0);
      for (const { x, z } of instances) {
        const { lane, road } = locate(x, z);
        expect(Math.abs(lane)).toBeGreaterThan(road.width / 2);
      }
    }
  });

  it('builds a signed market, taxi queue and finite instanced street furniture', () => {
    const queue = track.city!.district.fixtures.filter(
      (f) => f.kind === 'taxi' && f.x > -60 && f.x < 10 && f.z < -130 && f.z > -205,
    );
    expect(queue.length).toBeGreaterThanOrEqual(3);
    const labels: string[] = [];
    const ctx = {
      fillRect() {},
      fillText(label: string) {
        labels.push(label);
      },
    };
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => ctx }) });
    try {
      const world = town(
        track,
        Array.from({ length: 5 }, () => new T.Texture()),
      );
      expect(labels).toContain('KITOORO MARKET');
      expect(labels).toContain('JK SUPERMARKET');
      for (const m of world.children)
        if (m instanceof T.InstancedMesh) {
          expect(m.instanceMatrix.array.every(Number.isFinite)).toBe(true);
          expect(m.boundingSphere!.radius).toBeLessThan(160);
        }
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it('joins Kiwafu Road to Nakiwogo Road at the shared OSM node', () => {
    expect(spine[0]).toEqual([0, 0]);
    expect(track.length).toBeCloseTo(3289.53, 1);
    expect(new Set(streets.filter((s) => s.main).map((s) => s.id))).toEqual(
      new Set([48598670, 181609144]),
    );
    for (let i = 1; i < spine.length; i++) {
      const [x, z] = spine[i - 1],
        [endX, endZ] = spine[i];
      expect(
        streets.some((s) => s.main && s.x === x && s.z === z && s.endX === endX && s.endZ === endZ),
      ).toBe(true);
    }
  });

  it('starts immediately, pauses and recovers on a side street facing the return direction', () => {
    const r = race(track, 0);
    expect(r.time).toBe(0);
    expect(r.drivers).toHaveLength(1);
    const road = streets.find((s) => s.name === 'Nyondo Road')!;
    const x = (road.x + road.endX) / 2,
      z = (road.z + road.endZ) / 2;
    Object.assign(r.player, { x, z, yaw: Math.PI - road.heading });
    r.paused = true;
    tick(r, input);
    expect(r.time).toBe(0);
    r.paused = false;
    recover(r);
    expect(r.player.x).toBeCloseTo(x);
    expect(r.player.z).toBeCloseTo(z);
    expect(r.player.yaw).toBeCloseTo(Math.PI - road.heading);
    expect(r.penalty).toBe(0);
    for (let i = 0; i < 80; i++) tick(r, input);
    expect(r.player.speed).toBeGreaterThan(1);
    expect(r.player.street?.name).toBe('Nyondo Road');
  });

  it('has no finish, penalties, rival or scored ghost at the ferry', () => {
    const r = race(track, 0);
    Object.assign(r.player, vehicle(track, 0, 0, track.length));
    tick(r, input);
    expect(r.player.finish).toBe(0);
    expect(r.trace).toEqual([]);
    expect(r.splits).toEqual([]);
    expect(locate(r.player.x, r.player.z).road.name).toBe('Nakiwogo Road');
  });

  it('lets a simulated driver reach the ferry without passing through a building or barrier', () => {
    const r = race(track, 0),
      p = r.player;
    let d = 12;
    // A test-only driver aims ahead and uses the same inputs and collision simulation as the keyboard.
    for (let i = 0; i < 520 / step && d < track.length - 12; i++) {
      const target = track.at(d + 7);
      const delta = -Math.atan2(target.x - p.x, target.z - p.z) - p.yaw;
      const steer = Math.max(-1, Math.min(1, Math.atan2(Math.sin(delta), Math.cos(delta)) * 1.8));
      const junction = d > 3065 && d < 3102;
      tick(r, {
        ...input,
        gas: p.speed < (junction ? 3.7 : 9),
        brake: junction && p.speed > 4.1,
        steer,
      });
      if (i % 6 === 0) {
        const here = track.at(d);
        const h = track.heading(d);
        d += (p.x - here.x) * Math.sin(h) + (p.z - here.z) * Math.cos(h);
      }
    }
    expect(d).toBeGreaterThan(track.length - 13);
    expect(p.damage.revision).toBe(0);
    expect(p.finish).toBe(0);
  }, 20000);
});
