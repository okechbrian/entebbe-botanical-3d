import { expect,it } from 'vitest';
import { advanceBook, beds, compassAngle, gates, guide, newBook, offset, order, restorePages, site } from '../src/lib/adventure/fieldbook';
import { advance, controls, ground, origin, spawn, step } from '../src/lib/adventure/motor';
import { roamSurface } from '../src/lib/gis/freeRoam';
import { evaluateParkHydrology, FALLBACK_TELEMETRY } from '../src/lib/weather/hydrology';
import type { ZoneId } from '../src/lib/gis/types';

const dry=evaluateParkHydrology(FALLBACK_TELEMETRY,'clear_dry');
function setup(){
  const b=newBook(),p=spawn();
  function visit(id:ZoneId,pair=[0,0]){
    const v=offset(id,pair);
    p.x=v.x-origin.x;p.z=v.z-origin.z;p.y=ground(p.x,p.z);
  }
  function tick(seconds=step){
    for(let n=0;n<Math.round(seconds/step);n++)advanceBook(b,p,step);
  }
  return {b,p,visit,tick};
}

it('puts the five field sites, all specimens and every hoop on playable terrain',()=>{
  for(const v of [...order.map(site),...beds.map(pair=>offset('medicinal',pair)),...gates.map(pair=>offset('arboretum',pair))]){
    expect(roamSurface(v.x,v.z,dry).blocked,JSON.stringify(v)).toBe(false);
  }
});

it('requires steady alignment and resets the compass when looking away',()=>{
  const {b,p,visit,tick}=setup();
  visit('heritage_gate');tick(2);
  p.yaw=compassAngle;tick(1);
  p.yaw=0;tick();
  p.yaw=compassAngle+2*Math.PI;tick(1);
  expect(b.pages.size).toBe(0);
  tick(.6);expect(b.pages.has('heritage_gate')).toBe(true);
});

it('gives different clues for the two wrong specimens and needs an explicit identification',()=>{
  const {b,p,visit,tick}=setup();
  for(const pair of beds.slice(0,2)){
    visit('medicinal',pair);b.action=true;tick();
    expect(guide(b,p).hint).toMatch(/try again/);
  }
  visit('medicinal',beds[2]);tick(2);
  expect(b.pages.size).toBe(0);
  b.action=true;tick();expect(b.pages.has('medicinal')).toBe(true);
});

it('rejects shortcuts, times out and permits a continuous sprint with the actual motor',()=>{
  const {b,p,visit,tick}=setup();
  visit('arboretum',gates[2]);tick();expect(b.gate).toBe(0);
  visit('arboretum',gates[0]);tick();
  visit('arboretum',gates[3]);tick(6.2);expect(b.gate).toBe(0);
  visit('arboretum');
  const input=controls();input.sprint=true;
  for(let n=0;n<720&&!b.pages.size;n++){
    const goal=offset('arboretum',gates[b.gate]);
    input.right=goal.x-p.x-origin.x;
    input.forward=p.z+origin.z-goal.z;
    advance(p,input,dry);advanceBook(b,p,step);
  }
  expect(b.pages.has('arboretum')).toBe(true);
});

it('requires stillness and a well-timed observation, then finishes in any order',()=>{
  const {b,p,visit,tick}=setup();
  visit('lakeshore');tick(3);expect(b.phase).toBe(0);
  p.low=true;b.action=true;tick(1);
  p.vx=1;tick();expect(b.phase).toBe(0);
  p.vx=0;tick(2.7);expect(b.pages.size).toBe(0);
  b.action=true;tick();expect(b.pages.has('lakeshore')).toBe(true);
  b.pages=restorePages(JSON.stringify([...b.pages,'medicinal','heritage_gate','arboretum','unknown']));
  expect(guide(b,p).id).toBe('rainforest');
  p.stage=6;tick(10);
  expect(b.pages.size).toBe(5);expect(b.celebrate).toBe(0);
  expect(guide(b,p).goal).toContain('Complete');
  expect([...restorePages('invalid',true)]).toEqual(['rainforest']);
});


it('walks the five sites in one session without jumps between zones or menu travel',()=>{
  const {b,p}=setup();
  const input=controls();
  // Begin at the rainforest trailhead and leave along the open southern approach.
  const walk=(x:number,z:number)=>{
    for(let n=0;n<12000;n++){
      const u=x-origin.x-p.x,v=z-origin.z-p.z;
      if(Math.hypot(u,v)<.6)return;
      input.right=u;input.forward=-v;
      advance(p,input,dry);advanceBook(b,p,step);
    }
    throw new Error('Blocked at '+[p.x+origin.x,p.z+origin.z]+' heading to '+[x,z]);
  };
  input.sprint=true;
  walk(origin.x,origin.z+29);
  for(const id of ['heritage_gate','medicinal','arboretum','lakeshore'] as const){
    const target=site(id);
    walk(target.x,target.z);
    expect(guide(b,p).id).toBe(id);
  }
},30000);
