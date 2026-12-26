import {expect,it} from 'vitest';
import {conditions} from '../src/lib/adventure/cycle';
import {order,restorePages} from '../src/lib/adventure/fieldbook';
import {origin,spawn} from '../src/lib/adventure/motor';
import {newSecrets,nextWindow,observe,openWindow,watchPoint,wings} from '../src/lib/adventure/secrets';
import {roamSurface} from '../src/lib/gis/freeRoam';
import {evaluateParkHydrology,FALLBACK_TELEMETRY} from '../src/lib/weather/hydrology';

const dry=evaluateParkHydrology(FALLBACK_TELEMETRY,'clear_dry');
for(const id of order){
  it('gates '+id+' by time, weather, position, and its own observation sequence',()=>{
    const s=newSecrets(),p=spawn(),spot=watchPoint(id);
    expect(roamSurface(spot.x,spot.z,dry).blocked).toBe(false);
    const start=nextWindow(id,0);
    expect(start).toBeGreaterThan(0);
    const c=conditions(start);
    expect(openWindow(id,c)).toBe(true);
    expect(openWindow(id,{...c,hour:wings[id].hours[1]})).toBe(false);
    expect(openWindow(id,{...c,weather:'Storm'})).toBe(false);
    p.x=spot.x-origin.x;p.z=spot.z-origin.z;
    observe(s,p,c,.1);
    expect(s.id).toBe(id);
    p.yaw=Math.PI;s.request=true;
    observe(s,p,c,.1);
    expect(s.found.size).toBe(0);
    p.yaw=0;
    if(id==='rainforest'){
      observe(s,p,c,4);
      expect(s.signal).toBe(false);
      p.low=true;
    }
    const time=Math.ceil(start/4)*4+4;
    function attempt(t:number){
      s.request=true;observe(s,p,conditions(time+t),.1);
    }
    if(id==='heritage_gate'||id==='rainforest'){
      attempt(0);expect(s.found.size).toBe(0);
      observe(s,p,conditions(time+3),3);
    }else{
      attempt(id==='lakeshore'?0:1.8);expect(s.found.size).toBe(0);
    }
    attempt(id==='lakeshore'?3:4);
    if(id==='arboretum'){
      expect(s.marks).toBe(1);
      attempt(4.1);expect(s.found.size).toBe(0);
      attempt(6.1);
    }
    expect(s.found.has(id)).toBe(true);
    expect(restorePages(JSON.stringify([...s.found]))).toEqual(new Set([id]));
    observe(s,p,c,.1);
    expect(s.id).toBeNull();
  });
}
it('clears a half-completed double flash on leaving or missing the weather window',()=>{
  const s=newSecrets(),p=spawn(),spot=watchPoint('arboretum');
  const c=conditions(Math.ceil(nextWindow('arboretum',0)/4)*4);
  p.x=spot.x-origin.x;p.z=spot.z-origin.z;
  observe(s,p,c,.1);s.request=true;observe(s,p,c,.1);
  expect(s.marks).toBe(1);
  observe(s,p,conditions(0),.1);
  expect(s.marks).toBe(0);
  p.x+=40;observe(s,p,c,.1);
  expect(s.id).toBeNull();
});
