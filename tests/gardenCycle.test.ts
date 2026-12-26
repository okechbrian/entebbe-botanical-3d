import {expect,it} from 'vitest';
import {conditions,createCycle,daySeconds,rules,tickCycle} from '../src/lib/adventure/cycle';
import {advanceBook,beds,focusReady,gates,guide,newBook,nextGate,offset,onDive} from '../src/lib/adventure/fieldbook';
import {origin,spawn,step} from '../src/lib/adventure/motor';
import type {ZoneId} from '../src/lib/gis/types';

function setup(seconds:number){
  const b=newBook(),p=spawn();
  tickCycle(b.cycle,seconds);
  function move(id:ZoneId,pair=[0,0]){
    const pt=offset(id,pair);
    p.x=pt.x-origin.x;p.z=pt.z-origin.z;
  }
  function play(seconds=step){
    for(let n=0;n<Math.round(seconds/step);n++)advanceBook(b,p,step);
  }
  return {p,b,move,play};
}

it('runs a complete solar day while independent weather fronts roll through',()=>{
  const cycle=createCycle();
  const day=cycle.now;
  tickCycle(cycle,0);
  expect(cycle.now).toBe(day);
  const samples=Array.from({length:daySeconds},(_,t)=>conditions(t));
  expect(new Set(samples.map(c=>c.phase)).size).toBe(4);
  expect(new Set(samples.map(c=>c.weather)).size).toBe(4);
  for(const c of samples){
    expect([c.daylight,c.rain,c.mist,c.clouds].every(v=>v>=0&&v<=1)).toBe(true);
  }
  tickCycle(cycle,daySeconds);
  expect(cycle.now.time).toBe(day.time);
  expect(cycle.now.weather).not.toBe(day.weather);
});

it('requires the moon bearing, steadier photography and the rainy leaf clue at night',()=>{
  const {b,p,move,play}=setup(360);
  expect(b.cycle.now.night).toBe(true);
  expect(b.cycle.now.weather).toBe('Rain');
  move('heritage_gate');p.yaw=Math.PI/3;play(3);
  expect(b.pages.size).toBe(0);
  expect(guide(b,p).goal).toContain('moon');
  p.yaw=-Math.PI/3;play(2.6);
  expect(b.pages.has('heritage_gate')).toBe(true);
  expect(focusReady(b,true,.7)).toBe(false);
  expect(focusReady(b,false,.1)).toBe(false);
  expect(focusReady(b,true,.6)).toBe(false);
  expect(focusReady(b,true,.6)).toBe(true);
  move('medicinal',beds[2]);b.action=true;play();
  expect(b.pages.has('medicinal')).toBe(false);
  move('medicinal',beds[0]);b.action=true;play();
  expect(b.pages.has('medicinal')).toBe(true);
  expect(rules(conditions(435)).specimen).toBe(1);
});

it('locks the reverse race and its rainy allowance until the attempt ends',()=>{
  const {b,move,play}=setup(360);
  expect(nextGate(b)).toBe(3);
  move('arboretum',gates[3]);play();
  expect(b.remaining).toBe(9);
  tickCycle(b.cycle,360);
  for(const i of [2,1,0]){
    expect(nextGate(b)).toBe(i);
    move('arboretum',gates[i]);play();
  }
  expect(b.pages.has('arboretum')).toBe(true);
});

it('holds the dive window steady when rain ends during an observation',()=>{
  const {p,b,move,play}=setup(130);
  move('lakeshore');p.low=true;play(1);
  tickCycle(b.cycle,90);play(1.8);
  expect(onDive(b)).toBe(false);
  play(1.5);expect(onDive(b)).toBe(true);
  b.action=true;play();
  expect(b.pages.has('lakeshore')).toBe(true);
});
