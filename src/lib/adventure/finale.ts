import { order, offset } from './fieldbook';
import { origin, type Player } from './motor';
import type { ZoneId } from '../gis/types';

export const rewardKey='entebbe.winged-seed.v1';
export const relicNames=['Sun','Stone','Leaf','Moon','Boat'];
// The boat's map leads through sunlight, leaf, birdsong and moonlight.
export const song:ZoneId[]=['lakeshore','heritage_gate','medicinal','rainforest','arboretum'];
export const altar=offset('lakeshore',[-4,-1]);
export function unlocked(found:Set<ZoneId>){return order.every(id=>found.has(id));}
export function finaleState(){
  return {phase:'idle' as 'idle'|'listen'|'echo'|'won',time:0,step:0,lit:-1,failed:false,show:true};
}
export type Finale=ReturnType<typeof finaleState>;
export function destination(p:Player){
  const x=altar.x-origin.x-p.x,z=altar.z-origin.z-p.z;
  const distance=Math.hypot(x,z);
  const angle=Math.atan2(x,-z)-p.yaw;
  const arrow=['↑','↗','→','↘','↓','↙','←','↖'][(Math.round(angle*4/Math.PI)%8+8)%8];
  return {near:distance<1.9&&p.grounded&&!p.aim,guide:arrow+' '+Math.ceil(distance)+' m · Lakeshore'};
}
export function begin(f:Finale,found:Set<ZoneId>,p:Player){
  if(f.phase==='won'||!unlocked(found)||!destination(p).near)return;
  Object.assign(f,finaleState(),{phase:'listen'});
  p.yaw=0;p.pitch=.24;
}
export function tickFinale(f:Finale,p:Player,dt:number){
  if(f.phase==='idle')return;
  f.time+=dt;
  if(f.phase==='won')return;
  if(!destination(p).near){Object.assign(f,finaleState());return;}
  if(f.phase==='echo'){
    if(f.time>.35)f.lit=-1;
    return;
  }
  const elapsed=f.time-.65;
  if(elapsed<0)return;
  const index=Math.floor(elapsed/1.25);
  if(index>=song.length){
    f.phase='echo';f.lit=-1;f.time=0;f.failed=false;
  }else f.lit=elapsed%1.25<.94?order.indexOf(song[index]):-1;
}
export function playNote(f:Finale,p:Player,n:number){
  if(f.phase!=='echo'||!destination(p).near||!order[n])return false;
  f.time=0;f.lit=n;
  if(order[n]!==song[f.step]){
    f.step=0;f.failed=true;
    return false;
  }
  f.failed=false;
  if(++f.step===song.length){f.phase='won';f.lit=-1;}
  return true;
}
