import {it,expect} from 'vitest';
import {order} from '../src/lib/adventure/fieldbook';
import {advance,controls,spawn,step} from '../src/lib/adventure/motor';
import {bloomReady,cast,coordinates,deckHeight,endPath,pathCue,pathPoint,pathState,ramp,restorePaths,updatePath} from '../src/lib/adventure/seedPaths';
import {evaluateParkHydrology,FALLBACK_TELEMETRY} from '../src/lib/weather/hydrology';

const dry=evaluateParkHydrology(FALLBACK_TELEMETRY,'clear_dry');
it('requires actual summit visits even if the ramps are open or a stale reward exists',()=>{
  const s=pathState(),p=spawn();
  restorePaths(s,JSON.stringify({opened:order,visited:order.slice(1),blossomed:true}));
  expect(s.blossomed).toBe(false);
  const id=order[0];
  Object.assign(p,pathPoint(id,18));
  p.y=ramp(id).top-2;
  updatePath(s,p,step);
  expect(bloomReady(s)).toBe(false);
  p.y+=2;updatePath(s,p,step);
  expect(bloomReady(s)).toBe(true);
  cast(s,p,id,true);
  expect(s.bloom).toBe('light');
  endPath(s);
  expect(s.bloom).toBe('idle');
  expect(s.visited.size).toBe(5);
});
for(const id of order)it('completes the five abilities on the '+id+' ramp',()=>{
  const s=pathState(),p=spawn(),i=controls();
  restorePaths(s,JSON.stringify({opened:order,visited:order}));
  Object.assign(p,pathPoint(id,18));p.y=ramp(id).top;
  function run(duration:number,until=()=>false){
    for(let j=0;j<duration/step&&!until();j++){
      advance(p,i,dry,(x,z,y)=>deckHeight(s,x,z,y));
      updatePath(s,p,step);
    }
  }
  function play(name:string){
    expect(pathCue(s,p).action).toBe(name);
    cast(s,p,id,true);
  }
  function walk(to:number){
    const along=()=>coordinates(id,p.x,p.z).along;
    const up=along()<to;
    i.forward=1;run(5,()=>up?along()>to-.2:along()<to+.2);i.forward=0;run(.3);
    expect(along()).toBeCloseTo(to,0);
  }
  play('Awaken');play('');
  p.yaw+=.65;play('Reflect');
  run(2.3);play('');
  i.crouch=true;run(2.1);play('Sing');i.crouch=false;
  walk(8);
  run(7,()=>pathCue(s,p).action==='Anchor');
  play('Anchor');play('');
  run(7,()=>pathCue(s,p).action==='Lift');
  play('Lift');play('Gather');
  walk(18);play('');
  expect(s.blossomed).toBe(false);
  p.yaw+=Math.PI;walk(8);p.yaw-=Math.PI;
  i.sprint=true;walk(18);
  play('Release');expect(s.blossomed).toBe(false);
  play('Water');expect(s.blossomed).toBe(true);
  expect(bloomReady(s)).toBe(false);
  expect(s.bloom).toBe('idle');
});
it('requires equipped wings and an airborne jump, then folds on landing',()=>{
  for(const equipped of [true,false]){
    const p=spawn(),i=controls();
    const tick=()=>advance(p,i,undefined,undefined,equipped);
    i.jump=true;tick();expect(p.gliding).toBe(false);
    for(let j=0;j<50;j++)tick();
    i.jump=true;tick();expect(p.gliding).toBe(equipped);
    for(let j=0;j<20;j++)tick();
    if(equipped)expect(p.vy).toBeCloseTo(-1.65);
    else expect(p.vy).toBeLessThan(-3);
    for(let j=0;j<180;j++)tick();
    expect(p.grounded).toBe(true);
    expect(p.gliding).toBe(false);
  }
});
