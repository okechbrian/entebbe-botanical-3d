import {expect,it} from 'vitest';
import {order} from '../src/lib/adventure/fieldbook';
import {deckHeight,pathPoint,pathState,ramp,restorePaths} from '../src/lib/adventure/seedPaths';
import {advance,controls,spawn,step} from '../src/lib/adventure/motor';
import {skyReady,skyCourse,aerialFloor,atFind,collect,cruise,gates,launch,position,returnFlight,updateFlight} from '../src/lib/adventure/flight';
import {evaluateParkHydrology,FALLBACK_TELEMETRY} from '../src/lib/weather/hydrology';
import type {ZoneId} from '../src/lib/gis/types';

const dry=evaluateParkHydrology(FALLBACK_TELEMETRY,'clear_dry');
function setup(id:ZoneId){
  const p=spawn(),s=pathState(),i=controls();
  restorePaths(s,JSON.stringify({opened:order,visited:order,blossomed:true}));
  Object.assign(p,pathPoint(id,18),{y:ramp(id).top});
  const platform=(x:number,z:number,y:number)=>Math.max(deckHeight(s,x,z,y),aerialFloor(s,x,z,y));
  function tick(){
    advance(p,i,dry,platform,s.wings,cruise(s,p));
    updateFlight(s,p);
  }
  return {p,s,i,tick};
}
for(const id of order){
  it('glides from '+id+' through the course and lands on a real platform',()=>{
    const {p,s,i,tick}=setup(id);
    launch(s,p,i);
    const a=s.air;
    collect(s,p);expect(a.found.size).toBe(0);
    for(let n=0;n<10/step&&!a.landed&&!a.failed;n++){
      const {side}=position(id,p);
      const target=a.checked===3?0:gates(id,a.checked).side;
      i.right=Math.max(-1,Math.min(1,(target-side)*.8));
      i.sprint=id==='arboretum';
      tick();
    }
    expect(a.failed,JSON.stringify([a,position(id,p),p.y])).toBe('');
    expect(a.landed).toBe(true);
    i.right=0;i.sprint=false;i.forward=1;
    for(let k=0;k<90&&!atFind(s,p);k++)tick();
    expect(atFind(s,p),JSON.stringify(position(id,p))).toBe(true);
    collect(s,p);collect(s,p);
    expect(a.found.has(id)).toBe(true);
    expect(s.revision).toBe(1);
    const saved=pathState();
    restorePaths(saved,JSON.stringify({opened:order,visited:order,blossomed:true,crowns:[id,'bogus']}));
    expect(saved.air.found).toEqual(new Set([id]));
    expect(aerialFloor(saved,p.x,p.z,p.y)).toBeCloseTo(p.y);
    expect(aerialFloor(saved,p.x,p.z,p.y-2)).toBe(-Infinity);
  });
}
it('requires wings, a summit and a flight without folding',()=>{
  const {p,s,i,tick}=setup('rainforest');
  s.wings=false;launch(s,p,i);expect(s.air.id).toBeNull();
  s.wings=true;p.y-=2;launch(s,p,i);expect(s.air.id).toBeNull();
  p.y+=2;launch(s,p,i);tick();i.jump=true;tick();
  expect(s.air.failed).toBe('Wings folded');
  returnFlight(s,p);expect(p.grounded).toBe(true);
  expect(s.air.id).toBeNull();
  expect(s.air.found.size).toBe(0);
});
for(const id of order.slice(1)){
  it('cannot coast straight through '+id,()=>{
    const {p,s,i,tick}=setup(id);launch(s,p,i);
    for(let n=0;n<8/step;n++)tick();
    expect(s.air.failed).toBeTruthy();
    collect(s,p);expect(s.air.found.size).toBe(0);
  });
}

it('unlocks only for five distinct nest finds and restores a legitimate hatch',()=>{
  const {p,s,i}=setup('rainforest');
  s.air.found=new Set(order.slice(1));launch(s,p,i,true);
  expect(s.air.id).toBeNull();
  const data={opened:order,visited:order,blossomed:true,hatched:true};
  restorePaths(s,JSON.stringify({...data,crowns:[...order.slice(1),order[1],'bad']}));
  expect(s.hatched).toBe(false);
  restorePaths(s,JSON.stringify({...data,crowns:order}));
  expect(s.hatched).toBe(true);
  expect(skyReady(s)).toBe(false);
});
function skyRun(id:ZoneId,skip=''){
  const {p,s,i,tick}=setup(id);
  s.air.found=new Set(order);
  launch(s,p,i,true);
  const a=s.air;
  for(let n=0;n<16/step&&!a.failed&&!a.landed;n++){
    const j=a.checked;
    let target=skyCourse[j]?.side??0;
    if(skip==='weave'&&j>=2&&j<5)target=0;
    if(skip==='light'&&j===1)target=4;
    if(skip==='pollen'&&j>=5&&j<8)target=-3;
    if(j===6&&!skip)target=0; // skip one pollen gate
    const right=(target-position(id,p).side)*.85;
    i.right=skip==='wind'&&j>=8?0:Math.max(-1,Math.min(1,right));
    i.sprint=skip!=='speed';
    tick();
  }
  return {p,s,i,tick};
}
for(const id of order)it('hatches the egg at '+id+' only after landing and inspecting',()=>{
  const {p,s,i,tick}=skyRun(id);
  expect(s.air.failed).toBe('');
  expect(s.air.landed).toBe(true);
  expect(s.hatched).toBe(false);
  i.sprint=false;i.forward=1;i.right=0;
  for(let n=0;n<100&&!atFind(s,p);n++)tick();
  collect(s,p);collect(s,p);
  expect(s.hatched).toBe(true);
  expect(s.revision).toBe(1);
  returnFlight(s,p);expect(s.hatched).toBe(true);
  launch(s,p,i,true);expect(s.air.id).toBeNull();
});
for(const skill of ['speed','light','weave','pollen','wind'])it('requires '+skill+' in the same flight',()=>{
  const {p,s}=skyRun('heritage_gate',skill);
  expect(s.air.failed).toBeTruthy();
  collect(s,p);expect(s.hatched).toBe(false);
  returnFlight(s,p);expect(skyReady(s)).toBe(true);
  expect(s.air.checked).toBe(0);
});
