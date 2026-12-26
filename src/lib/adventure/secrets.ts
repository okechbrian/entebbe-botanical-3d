import {pathState} from './seedPaths';
import {finaleState} from './finale';
import {conditions,type Conditions} from './cycle';
import {origin,type Player} from './motor';
import {offset,order,separation,site} from './fieldbook';
import type {ZoneId} from '../gis/types';

export const secretKey='entebbe.hidden-wings.v1';
export const wings={
  heritage_gate:{name:'Scarlet sunbird',hours:[7,10],weather:'Clear',side:-4,
    find:'A tiny brass sundial',note:'Its shadow points to a scratched pair of wings.'},
  rainforest:{name:'Blue turaco',hours:[9,13],weather:'Mist',side:4,
    find:'The listening stone',note:'Under the moss, three carved notes trace the turaco’s call.'},
  medicinal:{name:'Emerald swallowtail',hours:[13,17],weather:'Cloudy',side:-4,
    find:'A folded herbarium sheet',note:'An ink drawing pairs each flower with its pollinator.'},
  arboretum:{name:'Luna moth',hours:[19,24],weather:'Clear',side:4,
    find:'The moon dial',note:'Pale seeds fill the grooves of a crescent in the bark.'},
  lakeshore:{name:'Malachite kingfisher',hours:[16,21],weather:'Rain',side:-4,
    find:'A reed boat',note:'The curator’s first map is rolled inside its mast.'},
} as const;
export function openWindow(id:ZoneId,c:Conditions){
  const {hours:[start,end],weather}=wings[id];
  return c.hour>=start&&c.hour<end&&c.weather===weather;
}
// Weather and sunlight repeat together after three garden days.
export function nextWindow(id:ZoneId,now:number){
  for(let n=1;n<=2160;n++){
    if(openWindow(id,conditions(now+n))&&openWindow(id,conditions(now+n+18)))return n;
  }
  return 0;
}
export function watchPoint(id:ZoneId){return offset(id,[wings[id].side,-1]);}
export function localSite(p:Player){
  const pos={x:p.x+origin.x,z:p.z+origin.z};
  return order.find(id=>separation(pos,site(id))<26);
}
export function newSecrets(){
  return {paths:pathState(),finale:finaleState(),found:new Set<ZoneId>(),id:null as ZoneId|null,hold:0,marks:0,signal:false,
    missed:0,request:false,prize:null as ZoneId|null,toast:0};
}
export type Secrets=ReturnType<typeof newSecrets>;
export function leaveWatch(s:Secrets){
  s.id=null;s.hold=s.marks=s.missed=0;s.signal=s.request=false;
}
export function beat(c:Conditions){return c.seconds%4;}
export function observe(s:Secrets,p:Player,c:Conditions,dt:number){
  s.toast=Math.max(0,s.toast-dt);
  const id=localSite(p);
  if(s.prize&&(id!==s.prize||!openWindow(s.prize,c)))s.toast=0;
  if(!id||s.found.has(id)||!openWindow(id,c)||p.aim){leaveWatch(s);return;}
  if(s.id!==id){leaveWatch(s);s.id=id;}
  const target=watchPoint(id);
  const x=target.x-origin.x-p.x,z=target.z-origin.z-p.z;
  const near=Math.hypot(x,z)<1.9&&p.grounded;
  const steady=Math.hypot(p.vx,p.vz)<.22;
  const facing=Math.cos(Math.atan2(x,2-z)-p.yaw)>.94;
  const ready=near&&steady&&facing&&(id!=='rainforest'||p.low);
  s.hold=ready?s.hold+dt:0;
  if(!near)s.marks=0;
  const phase=beat(c);
  s.signal=ready&&(id==='heritage_gate'?s.hold>=1.5:
    id==='rainforest'?s.hold>=3:id==='medicinal'?phase<1.6:
    id==='arboretum'?phase<1.45&&s.marks===0||phase>=2&&phase<3.45&&s.marks===1:
    phase>=2.5&&phase<3.8);
  s.missed=Math.max(0,s.missed-dt);
  if(!s.request)return;
  s.request=false;
  if(!s.signal){s.missed=.75;return;}
  s.signal=false;
  if(id==='arboretum'&&s.marks===0){s.marks=1;return;}
  s.found.add(id);s.prize=id;s.toast=6;leaveWatch(s);
}
export function watchHint(s:Secrets,p:Player){
  if(!s.id)return '';
  const id=s.id,t=watchPoint(id),x=t.x-origin.x-p.x,z=t.z-origin.z-p.z;
  const distance=Math.hypot(x,z);
  const angle=Math.atan2(x,distance<1.9?2-z:-z)-p.yaw;
  const arrow=['↑','↗','→','↘','↓','↙','←','↖'][(Math.round(angle*4/Math.PI)%8+8)%8];
  if(distance>=1.9)return arrow+' '+Math.ceil(distance)+' m · Find the turquoise ring';
  if(Math.cos(angle)<=.94)return 'Turn '+(Math.sin(angle)>0?'right →':'left ←')+' to face the visitor';
  if(id==='rainforest'&&!p.low)return 'Crouch to hear the call';
  if(!p.grounded||Math.hypot(p.vx,p.vz)>=.22)return 'Stand still';
  if(s.signal)return id==='arboretum'?'Mark flash '+(s.marks+1)+' now!':'Record now!';
  if(s.missed)return 'Too soon · try again';
  if(id==='heritage_gate'||id==='rainforest')return (id==='rainforest'?'Listen':'Hold steady')+' · '+Math.ceil((id==='rainforest'?3:1.5)-s.hold)+'s';
  return id==='medicinal'?'Wait for open wings':id==='arboretum'?'Watch for flash '+(s.marks+1):'Wait for the plunge';
}
