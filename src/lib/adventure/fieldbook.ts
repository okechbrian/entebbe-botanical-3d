import { trailGraph } from '../gis/data';
import type { ZoneId } from '../gis/types';
import { createCycle, rules } from './cycle';
import { origin, type Player } from './motor';

export const bookKey='entebbe.lost-fieldbook.v1';
export const chapters:Record<ZoneId,{node:string;title:string;note:string}>={
  heritage_gate:{node:'n8',title:'The Brass Compass',note:'The curator drew a wind rose on the first page. A line of tiny wings leads into the garden.'},
  rainforest:{node:'n38',title:'The White Flash',note:'A colobus parts the canopy. A winged seed spins down through the gap in the leaves.'},
  medicinal:{node:'n44',title:'The Missing Label',note:'The leaves match the curator’s sketch. A pressed seed is tucked behind the label.'},
  arboretum:{node:'n1',title:'Race the Wind',note:'The breeze carries the seed through the palms. Its flight ends at the water’s edge.'},
  lakeshore:{node:'n16',title:'The Silver Dive',note:'A kingfisher breaks the surface. Beside the ripples, a seed has taken root.'},
};
export const order=Object.keys(chapters) as ZoneId[];
export const ending='The fieldbook is whole. The little wings on the compass were seeds all along. A new garden begins on the shore.';
export type Point={x:number;z:number};
export function site(id:ZoneId):Point{
  const n=trailGraph.nodesById.get(chapters[id].node)!;
  return {x:n.x,z:n.z};
}
export const beds=[[-4,-5],[0,-6],[4,-5]];
export const gates=[[0,-3],[-3,-10],[3,-17],[0,-25]];
export const compassAngle=Math.PI/3;
export const separation=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.z-b.z);
export function restorePages(raw:string|null,photo=false){
  const pages=new Set<ZoneId>();
  try{
    const ids=JSON.parse(raw??'[]');
    if(Array.isArray(ids))for(const id of order)if(ids.includes(id))pages.add(id);
  }catch{/* A damaged book must not invalidate existing photographs. */}
  if(photo)pages.add('rainforest');
  return pages;
}
export function newBook(){
  return {cycle:createCycle(),focus:0,reverse:false,diveWait:2.4,diveWindow:1.15,
    pages:new Set<ZoneId>(),hold:0,gate:0,remaining:0,phase:0,feedback:'',delay:0,
    prize:null as ZoneId|null,celebrate:0,action:false};
}
export type Book=ReturnType<typeof newBook>;
export function recordPage(b:Book,id:ZoneId){
  if(b.pages.has(id))return;
  b.pages.add(id);
  b.prize=id;
  b.celebrate=7;
  b.feedback='';
  b.delay=0;
  b.hold=b.gate=b.phase=b.remaining=0;
}
function message(b:Book,text:string){
  b.feedback=text;b.delay=1.8;
}
export function onDive(b:Book){return b.phase>=b.diveWait && b.phase<b.diveWait+b.diveWindow;}
export function nextGate(b:Book){
  const reverse=b.gate?b.reverse:rules(b.cycle.now).reverse;
  return reverse?gates.length-1-b.gate:b.gate;
}
export function focusReady(b:Book,clear:boolean,dt:number){
  const duration=rules(b.cycle.now).focus;
  b.focus=clear?b.focus+dt:0;
  return clear && b.focus>=duration;
}
export function offset(id:ZoneId,[x,z]:number[]):Point{
  const start=site(id);
  return {x:start.x+x,z:start.z+z};
}
function bedAt(pos:Point){
  return beds.findIndex(pair=>separation(pos,offset('medicinal',pair))<1.95);
}
export function advanceBook(b:Book,p:Player,dt:number){
  const pos={x:p.x+origin.x,z:p.z+origin.z};
  const mode=rules(b.cycle.now);
  const action=b.action;b.action=false;
  b.celebrate=Math.max(0,b.celebrate-dt);
  b.delay=Math.max(0,b.delay-dt);
  if(p.stage===6)recordPage(b,'rainforest');
  const still=p.grounded && Math.hypot(p.vx,p.vz)<.2;
  if(!b.pages.has('heritage_gate') && separation(pos,site('heritage_gate'))<2 &&
    still && Math.cos(p.yaw-mode.compass)>.987){
    b.hold+=dt;
    if(b.hold>=mode.hold)recordPage(b,'heritage_gate');
  }else b.hold=0;

  if(action&&!b.pages.has('medicinal')){
    const index=bedAt(pos);
    if(index===mode.specimen)recordPage(b,'medicinal');
    else if(index>=0)message(b,['Three copper leaves','Two green leaves','Two copper leaves'][index]+' · try again');
  }

  if(!b.pages.has('arboretum')){
    if(b.gate>0){
      b.remaining-=dt;
      if(b.remaining<=0){
        b.gate=0;message(b,'Wind faded · return to the first hoop');
      }
    }
    if(p.grounded && separation(pos,offset('arboretum',gates[nextGate(b)]))<1.65){
      if(b.gate===0){b.remaining=mode.sprint;b.reverse=mode.reverse;}
      if(++b.gate===gates.length)recordPage(b,'arboretum');
    }
  }

  if(!b.pages.has('lakeshore') && separation(pos,site('lakeshore'))<3 && p.low && still){
    if(!b.phase){b.diveWait=mode.wait;b.diveWindow=mode.window;}
    b.phase+=dt;
    if(b.phase>=b.diveWait+b.diveWindow+.95)b.phase=0;
    if(action){
      if(onDive(b))recordPage(b,'lakeshore');
      else message(b,'Too soon · watch for the dive');
    }
  }else b.phase=0;
}

export function guide(b:Book,p:Player){
  const pos={x:p.x+origin.x,z:p.z+origin.z};
  const mode=rules(b.cycle.now);
  const distance=(id:ZoneId)=>separation(pos,site(id));
  const closest=order.find(id=>distance(id)<32);
  // Keep a stable destination across the open stretches. Passing another
  // unfinished page takes priority so any approach works.
  const next=order.find(id=>!b.pages.has(id));
  const id=closest&&!b.pages.has(closest)?closest:next;
  if(!id)return {id,goal:'The Lost Fieldbook · Complete',hint:'',action:'',close:false};
  const close=distance(id)<32;
  let target=site(id),goal=chapters[id].title,hint='',action='';
  if(close && id==='heritage_gate'){
    if(distance(id)>=2)goal='Stand on the compass';
    else{
      const angle=mode.compass-p.yaw;
      const mark=b.cycle.now.night?'moon':'sun';
      goal=Math.cos(angle)>.987?'Hold steady · '+Math.round(b.hold/mode.hold*100)+'%':
        'Drag '+(Math.sin(angle)>0?'right →':'left ←')+' to centre the '+mark;
      hint='Face the '+mark+' for '+mode.hold+' seconds';
    }
  }else if(close && id==='medicinal'){
    target=offset(id,beds[1]);
    goal=['Find three copper leaves','Find two green leaves','Find two copper leaves'][mode.specimen];
    const index=bedAt(pos);
    if(index>=0)action='Check label';
    hint=index<0?'Approach a plant to compare it':'Does it match the sketch?';
  }else if(close && id==='arboretum'){
    target=offset(id,gates[nextGate(b)]);
    goal=b.gate?'Hoop '+(b.gate+1)+'/4 · '+b.remaining.toFixed(1)+'s':'Sprint through four hoops';
    hint=b.gate?'Follow the gold hoop':(mode.reverse?'Reverse course · ':'')+mode.sprint+'s from the first hoop';
  }else if(close && id==='lakeshore'){
    goal=distance(id)>=3?'Enter the reed circle':!p.low?'Crouch and stay still':onDive(b)?'Dive! Record it now':'Watch for the dive';
    if(distance(id)<3 && p.low){
      action='Record dive';
      if(!onDive(b))hint=b.cycle.now.night?'Listen for the night call':b.cycle.now.rain>.25?'Rain delays the dive':'Stay still';
    }
  }
  const metres=Math.round(separation(pos,target));
  const angle=Math.atan2(target.x-pos.x,pos.z-target.z)-p.yaw;
  const arrow=['↑','↗','→','↘','↓','↙','←','↖'][(Math.round(angle*4/Math.PI)%8+8)%8];
  if(!close||metres>=3 && !(id==='medicinal'&&action) && !(id==='lakeshore'&&distance(id)<3)){
    goal=arrow+' '+metres+' m · '+goal;
  }
  return {id,goal,hint:b.delay>0?b.feedback:hint,action,close};
}
