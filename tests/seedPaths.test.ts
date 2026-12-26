import {expect,it} from 'vitest';
import {order} from '../src/lib/adventure/fieldbook';
import {advance,controls,ground,origin,spawn,step} from '../src/lib/adventure/motor';
import {cast,coordinates,deckHeight,endPath,gardens,pathCue,pathPoint,pathState,ramp,restorePaths,updatePath} from '../src/lib/adventure/seedPaths';
import {evaluateParkHydrology,FALLBACK_TELEMETRY} from '../src/lib/weather/hydrology';
import {roamSurface} from '../src/lib/gis/freeRoam';

const dry=evaluateParkHydrology(FALLBACK_TELEMETRY,'clear_dry');
for(const id of order){
  it('reveals, solves and climbs '+id+' with normal movement',()=>{
    const s=pathState(),i=controls(),p=spawn();
    Object.assign(p,pathPoint(id,0));
    p.y=ground(p.x,p.z);
    const floor=(x:number,z:number,y:number)=>deckHeight(s,x,z,y);
    function run(seconds:number,until=Infinity){
      for(let n=0;n<seconds/step;n++){
        advance(p,i,dry,floor);
        updatePath(s,p,step);
        if(coordinates(id,p.x,p.z).along>=until)return;
      }
    }
    function walk(d:number){
      i.forward=1;run(5,d-.15);i.forward=0;run(.4);
      expect(coordinates(id,p.x,p.z).along).toBeCloseTo(d,0);
    }
    cast(s,p,id,false);expect(s.active).toBeNull();
    cast(s,p,id,true);expect(s.active).toBe(id);
    cast(s,p,id,true);expect(s.opened.size).toBe(0);
    if(id==='medicinal'){
      walk(4);cast(s,p,id,true);expect(s.stored).toBe(true);
    }
    i.sprint=id==='arboretum';
    walk(8);i.sprint=false;
    if(id==='heritage_gate'){
      expect(pathCue(s,p).action).toBe('');
      p.yaw+=.65;
    }
    if(id==='rainforest'){
      i.crouch=true;run(1);expect(pathCue(s,p).action).toBe('');
      run(1.2);
    }
    if(id==='lakeshore'){
      run(6-s.clock);cast(s,p,id,true);expect(s.stored).toBe(true);
      expect(pathCue(s,p).action).toBe('');run(3);
    }
    expect(pathCue(s,p).action).toBeTruthy();
    cast(s,p,id,true);i.crouch=false;
    expect(s.opened.has(id)).toBe(true);
    expect(s.visited.has(id)).toBe(false);
    walk(18);
    expect(p.y).toBeCloseTo(ramp(id).top);
    expect(s.visited.has(id)).toBe(true);
    endPath(s);
    expect(floor(p.x,p.z,p.y)).toBeCloseTo(p.y);
    expect(floor(p.x,p.z,ground(p.x,p.z))).toBe(-Infinity);
    i.right=1;run(1.8);
    expect(p.y).toBeCloseTo(ground(p.x,p.z));
    for(const mode of ['clear_dry','heavy_rain','lake_surge'] as const){
      const h=evaluateParkHydrology(FALLBACK_TELEMETRY,mode);
      for(let d=0;d<=20;d++){
        const v=pathPoint(id,d);
        expect(roamSurface(v.x+origin.x,v.z+origin.z,h).blocked).toBe(false);
      }
    }
  });
}
it('restores only earned lookout entries and leaves incomplete puzzles out',()=>{
  const s=pathState();
  restorePaths(s,JSON.stringify({opened:['lakeshore','fake'],visited:order}));
  expect([...s.opened]).toEqual(['lakeshore']);
  expect(s.visited).toEqual(s.opened);
  expect(s.active).toBeNull();
  expect(Object.keys(gardens)).toEqual(order);
});
