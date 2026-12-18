import { describe, expect, it } from 'vitest';
import { advance, cameraReach, clearInput, controls, ground, look, spawn, step } from '../src/lib/adventure/motor';

function setup() {
  const p=spawn(),i=controls();
  const run=(seconds:number)=>{for(let n=0;n<Math.round(seconds/step);n++) advance(p,i);};
  return {p,i,run};
}

describe('rainforest circuit',()=>{
  it('looks freely without rotating the stationary ranger, then moves relative to view',()=>{
    const {p,i,run}=setup();
    look(p,i,4.5*Math.PI/.006,1000);
    run(.5);
    expect(p.facing).toBe(Math.PI);
    expect(p.pitch).toBeLessThan(Math.PI/2);
    i.keys.add('KeyW');run(.5);
    expect(p.x).toBeGreaterThan(1);
    expect(p.z).toBeCloseTo(10);
  });
  it('normalizes diagonals and preserves analog walking',()=>{
    const distance=(right:number,forward:number)=>{
      const {p,i,run}=setup();i.right=right;i.forward=forward;run(.4);
      return Math.hypot(p.x,p.z-10);
    };
    expect(distance(1,1)).toBeCloseTo(distance(0,1));
    expect(distance(0,.3)).toBeCloseTo(distance(0,1)*.3);
  });
  it('blocks running into the root and requires clearance at the branch',()=>{
    const {p,i,run}=setup();
    i.forward=1;run(2);
    expect(p.z).toBeGreaterThan(4.5);
    expect(p.stage).toBe(0);
    i.jump=true;run(2.5);
    expect(p.stage).toBe(1);
    expect(p.z).toBeGreaterThan(-2.5);
    i.crouch=true;run(.31);
    i.crouch=false;i.jump=true;run(.05);
    expect(p.low).toBe(true);
    expect(p.y).toBe(0);
    expect(p.stage).toBe(2);
    run(1.7);
    expect(p.low).toBe(false);
    expect(p.stage).toBe(3);
  });
  it('does not give credit for detouring around the obstacles',()=>{
    const {p,i,run}=setup();
    p.x=4.5;i.forward=1;run(5);
    expect(p.z).toBeLessThan(-8);
    expect(p.stage).toBe(0);
    expect(p.y).toBeCloseTo(ground(p.x,p.z));
  });
  it('stops against tree trunks and pulls the camera in',()=>{
    const {p,i,run}=setup();
    p.x=3;p.z=2;
    expect(cameraReach(p,1.42)).toBeLessThan(1.5);
    i.forward=-1;i.sprint=true;run(1);
    expect(p.z).toBeLessThanOrEqual(3.11);
  });
  it('freezes on pause and clears held inputs',()=>{
    const {p,i,run}=setup();i.forward=1;i.jump=true;i.keys.add('ShiftLeft');i.paused=true;
    run(2);look(p,i,100,100);
    expect(p).toEqual(spawn());
    clearInput(i);i.paused=false;run(.3);
    expect(p.elapsed).toBeCloseTo(.3);
    expect(p).toEqual({...spawn(),elapsed:p.elapsed});
  });
  it('rejects the unmarked side and freezes climbing when paused',()=>{
    const {p,i,run}=setup();
    Object.assign(p,{stage:3,x:2.4,z:-11.5,y:.36});
    i.interact=true;run(.1);expect(p.climb).toBe(0);
    Object.assign(p,{x:0,z:-9.6,y:.312});
    i.interact=true;run(.4);
    expect(p.climb).toBeGreaterThan(0);
    const snapshot={...p};i.paused=true;run(1);expect(p).toEqual(snapshot);
    i.paused=false;run(1);
    expect(p.y).toBe(2);expect(p.stage).toBe(4);
    i.forward=1;run(4.7);
    expect(p.route).toBe('Shortcut');expect(p.stage).toBe(5);
  });
  it('recovers from a slip without awarding a crossing',()=>{
    const {p,i,run}=setup();
    Object.assign(p,{stage:4,x:.4,z:-14,y:2});
    i.right=1;run(.25);expect(p.slip).toBeGreaterThan(0);
    run(1);expect(p.z).toBe(-12);expect(p.x).toBe(0);
    expect(p.stage).toBe(4);expect(p.route).toBe('');
  });
  it('needs all three listening perches in order',()=>{
    const {p,run}=setup();
    p.stage=3;
    for(const [x,z] of [[0,-24],[-9,-15],[-6,-10],[-9,-15],[-6,-20],[0,-24]]){
      expect(p.stage).toBe(3);Object.assign(p,{x,z,y:.36});run(.1);
    }
    expect(p.route).toBe('Listening trail');expect(p.stage).toBe(5);
  });
  it('allows climbing the return face without skipping the crossing',()=>{
    const {p,i,run}=setup();
    Object.assign(p,{stage:3,x:0,z:-23.5,y:.36,facing:0});
    i.interact=true;run(1.3);
    expect(p.z).toBeCloseTo(-22.15);expect(p.y).toBe(2);
    expect(p.stage).toBe(3);
  });
});
