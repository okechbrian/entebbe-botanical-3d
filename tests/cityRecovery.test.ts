import { describe, expect, it } from 'vitest';
import { Line3, Vector3 } from 'three';
import { locate, streets } from '@/app/rally/city';
import { cars, chassis, course, race, recover, tick, vehicle } from '@/app/rally/race';

const track = course('Free Drive');
const city = track.city!;
const walls = city.gates.map(g => new Line3(new Vector3(g.x,0,g.z),new Vector3(g.endX,0,g.endZ)));
const input = { gas: true, brake: false, slide: false, steer: 0 };

function resetAt(id: number, gate: Line3, reverse: boolean) {
  const r = race(track,id);
  const { x,z } = gate.getCenter(new Vector3());
  const yaw = -locate(x,z).road.heading + (reverse ? Math.PI : 0);
  Object.assign(r.player, { x,z,yaw });
  recover(r);
  return r;
}

describe('Free Drive recovery', () => {
  it('includes all 79 mapped dead ends and the short Berkeley Road approach', () => {
    expect(walls).toHaveLength(79);
    expect(streets.some(s => s.name === 'Berkeley Road' && s.start &&
      Math.hypot(s.endX-s.x,s.endZ-s.z)<3)).toBe(true);
  });

  cars.forEach(({name},id) => {
    it(name + ' clears every gate in both directions and can pull away', () => {
      const spec = chassis(id);
      const nearest = new Vector3();
      for (const [index, gate] of walls.entries()) {
        for (const reverse of [false,true]) {
          const r = resetAt(id,gate,reverse);
          const p = r.player;
          const context = name + ' gate ' + index + ' reverse=' + reverse;
          const origin = gate.getCenter(new Vector3());
          const centre = new Vector3(p.x,0,p.z);
          expect(centre.distanceTo(origin),context).toBeLessThan(60);
          for (const offset of [-spec.contact,0,spec.contact]) {
            const point = new Vector3(p.x-offset*Math.sin(p.yaw),0,p.z+offset*Math.cos(p.yaw));
            const clearance = Math.min(...walls.map(w => w.closestPointToPoint(point,true,nearest).distanceTo(point)));
            expect(clearance-spec.width-.145,context).toBeGreaterThanOrEqual(4);
          }
          expect(p.street,context).toBe(locate(p.x,p.z).road);
          expect(p.lane,context).toBeCloseTo(0);
          expect(p.d,context).toBeCloseTo(city.distanceAlong(p.x,p.z));
          recover(r);
          expect(Math.hypot(p.x-centre.x,p.z-centre.z),context).toBeLessThan(.01);
          for (let i=0;i<90;i++) tick(r,input);
          expect(p.speed,context).toBeGreaterThan(1);
          expect(Math.hypot(p.x-origin.x,p.z-origin.z),context).toBeGreaterThan(centre.distanceTo(origin));
          expect(p.damage.revision,context).toBe(0);
          expect(r.penalty).toBe(0);
        }
      }
    }, 60000);
  });

  it('also clears both tips of each barrier for every chassis', () => {
    for (const [index, wall] of walls.entries()) {
      for (const tip of [wall.start,wall.end]) {
        for (const id of cars.keys()) {
          const r = race(track,id);
          Object.assign(r.player,{x:tip.x,z:tip.z});
          recover(r);
          const p = r.player, spec = chassis(id);
          const center = new Vector3(p.x,0,p.z);
          const gap = wall.closestPointToPoint(center,true,new Vector3()).distanceTo(center);
          expect(gap-spec.contact-spec.width-.145,'gate '+index).toBeGreaterThanOrEqual(4);
        }
      }
    }
  });

  it('avoids traffic and rechecks a saved pose if every nearby exit is blocked', () => {
    const r = race(track,0);
    for (let i=0; i<130; i++) tick(r,input);
    const safe = r.lastSafe!;
    expect(safe).toBeDefined();
    const gate = walls[0].getCenter(new Vector3());
    Object.assign(r.player,{x:gate.x,z:gate.z});
    r.trafficOccupied = (x,z) => Math.hypot(x-gate.x,z-gate.z)<65;
    recover(r);
    expect(r.player).toMatchObject(safe);
    Object.assign(r.player,{x:gate.x,z:gate.z});
    r.trafficOccupied = () => true;
    r.reset = 0;
    recover(r);
    expect(r.reset).toBe(0);
  });

  it('does not reset into another driver or change a paused race', () => {
    const r = resetAt(0,walls[0],false);
    const other = Object.assign(vehicle(track,5), { x:r.player.x, z:r.player.z });
    r.drivers.push(other);
    r.paused = true;
    recover(r);
    expect(r.player.x).toBe(other.x);
    r.paused = false;
    recover(r);
    expect(Math.hypot(r.player.x-other.x,r.player.z-other.z)).toBeGreaterThan(4.6);
  });
});
