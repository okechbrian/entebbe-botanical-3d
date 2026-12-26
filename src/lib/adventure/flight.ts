import {order} from './fieldbook';
import {flightState,coordinates,gardens,pathPoint,ramp,summit,endPath,type Paths} from './seedPaths';
import {step,type Player,type Input} from './motor';
import type {ZoneId} from '../gis/types';

export const crowns={
  heritage_gate:{name:'The Gilded Crown',task:'Thread shrinking hoops',find:'Sunbird’s gold pinion',note:'Light travels down a hollow shaft, turning it gold.'},
  rainforest:{name:'Orchid Hollow',task:'Weave left, right, left',find:'Ghost orchid',note:'White petals shine in the shade of a forked branch.'},
  medicinal:{name:'Nectar Loft',task:'Catch any two pollen rings',find:'Rose pollen pearl',note:'Dew and pollen have hardened into a tiny pink sphere.'},
  arboretum:{name:'Whistling Spire',task:'Sprint through three rings in 4.3s',find:'Spiral wind pod',note:'A twist in the pod lets it spin above the palms.'},
  lakeshore:{name:'Heron’s Watch',task:'Steer left against the wind',find:'Blue glass egg',note:'A shell of lake glass holds a ripple of blue.'}
};
export const skyTitle='The Skykeeper’s Hatching';
export function skyReady(s:Paths){
  return s.blossomed&&!s.hatched&&order.every(id=>s.air.found.has(id));
}
// All distances are measured from the launch flower. Each row describes
// a gate plane, its lateral offset and the altitude of the ranger's feet.
export const skyCourse=[
  {distance:7,side:0,height:16.75,radius:3.1},
  {distance:11,side:0,height:16.1,radius:1.85},
  {distance:16,side:-3,height:15,radius:2.25},
  {distance:21,side:3,height:13.85,radius:2.25},
  {distance:26,side:-3,height:12.7,radius:2.25},
  {distance:29,side:-2,height:12,radius:1.85},
  {distance:32,side:2,height:11.3,radius:1.85},
  {distance:35,side:0,height:10.6,radius:1.85},
  {distance:39.5,side:0,height:9.55,radius:1.95}
];
export function skyStage(s:Paths){
  const a=s.air;
  if(a.recorded)return 'Golden sunbird earned';
  if(a.landed)return 'The egg is stirring';
  if(a.checked<2)return 'Sprint through shrinking rings';
  if(a.checked<5)return 'Weave left, right, left';
  if(a.checked<8)return 'Pollen · '+a.pollen+'/2';
  return 'Wind from left · steer left';
}
type Flight=ReturnType<typeof flightState>;
export function resetFlight(a:Flight){
  Object.assign(a,flightState(),{found:a.found});
}
export function gates(id:ZoneId,n:number){
  const side=id==='rainforest'?[-3,3,-3][n]:id==='medicinal'?[-2.7,2.7,0][n]:0;
  const radius=id==='heritage_gate'?3.2-n*.65:id==='arboretum'?3.4:2.45;
  const height=[16.7,14,11.2][n]+(id==='arboretum'?1.35:0);
  return {distance:12+n*11,side,radius,height};
}
export function position(id:ZoneId,p:Player){
  const {along,across}=coordinates(id,p.x,p.z);
  return {distance:along-18,side:-across};
}
export function crownHeight(id:ZoneId){return ramp(id).top+8.3;}
export function aerialFloor(s:Paths,x:number,z:number,y:number){
  if(!s.blossomed)return -Infinity;
  for(const id of order){
    if(s.air.id!==id&&!s.air.found.has(id))continue;
    const v=pathPoint(id,60);
    if(Math.hypot(x-v.x,z-v.z)>4.1)continue;
    const h=crownHeight(id);
    if(y>=h-.12)return h;
  }
  return -Infinity;
}
export function launch(s:Paths,p:Player,i:Input,finale=false){
  if(finale&&!skyReady(s))return;
  const id=summit(s,p);
  if(!id||!s.blossomed||!s.wings||p.aim||s.air.id)return;
  endPath(s);s.celebrate=0;
  resetFlight(s.air);s.air.id=id;s.air.finale=finale;
  const t=pathPoint(id,18);
  const yaw=Math.atan2(gardens[id].dx,-gardens[id].dz);
  Object.assign(p,t,{yaw,facing:Math.PI-yaw,pitch:.24,grounded:false,gliding:true,low:false,vx:0,vz:0,vy:26});
  i.jump=i.crouch=i.sprint=false;
}
export function returnFlight(s:Paths,p:Player){
  const id=s.air.id;
  if(!id)return;
  const yaw=Math.atan2(gardens[id].dx,-gardens[id].dz);
  Object.assign(p,pathPoint(id,18),{y:ramp(id).top,yaw,facing:Math.PI-yaw,pitch:.24,grounded:true,
    gliding:false,low:false,vx:0,vy:0,vz:0,landing:.22});
  resetFlight(s.air);
}
export function cruise(s:Paths,p:Player){
  const a=s.air;
  if(!a.id||a.failed||a.landed||!p.gliding)return;
  const {distance,side}=position(a.id,p);
  const g=gardens[a.id];
  // Ease into a vertical landing above the nest. Players can still steer.
  const brake=distance>=40.7&&Math.abs(side)<3.5;
  if(a.finale){
    const wind=distance>=35&&!brake?2.35:0;
    return {brake,windX:-g.dz*wind,windZ:g.dx*wind,sky:true,dash:a.checked<2};
  }
  const wind=a.id==='lakeshore'&&!brake?1.25:0;
  return {brake,windX:-g.dz*wind,windZ:g.dx*wind};
}
function checkSky(s:Paths,p:Player,id:ZoneId,distance:number,side:number){
  const a=s.air;
  if(a.checked<2&&a.elapsed>2.85){a.failed='Sprint before the second ring';return;}
  const gate=skyCourse[a.checked];
  if(!gate||distance<gate.distance)return;
  const hit=p.gliding&&Math.hypot(side-gate.side,p.y-ramp(id).top-gate.height)<=gate.radius;
  const n=a.checked++;
  if(hit)a.passed++;
  if(n>=5&&n<=7){
    if(hit)a.pollen++;
    if(a.pollen+7-n<2)a.failed='Catch two pollen rings';
  }else if(!hit)a.failed=n===8?'Counter the crosswind':n<2?'Missed the sun ring':'Missed the orchid weave';
}
export function updateFlight(s:Paths,p:Player){
  const a=s.air,id=a.id;
  if(!id||a.failed||a.recorded)return;
  const {distance,side}=position(id,p);
  const above=Math.hypot(distance-42,side)<4.11;
  const onTop=above&&p.grounded&&Math.abs(p.y-crownHeight(id))<.13;
  if(a.landed){
    if(p.y<crownHeight(id)-.2){a.failed='Left the treetop';a.landed=false;}
    return;
  }
  a.elapsed+=step;
  const required=a.finale?8:id==='medicinal'?2:3;
  if(!p.grounded&&!p.gliding)a.failed='Wings folded';
  if(a.finale){
    if(!a.failed)checkSky(s,p,id,distance,side);
  }else{
    if(id==='arboretum'&&a.elapsed>4.3&&a.checked<3)a.failed='Time ran out';
    if(a.checked<3){
      const g=gates(id,a.checked);
      if(distance>=g.distance){
        if(Math.hypot(side-g.side,p.y-ramp(id).top-g.height)<=g.radius&&p.gliding)a.passed++;
        a.checked++;
        if(a.passed+3-a.checked<required)a.failed='Missed a ring';
      }
    }
  }
  if(p.grounded&&!a.failed){
    if(onTop&&a.passed>=required&&(!a.finale||a.checked===skyCourse.length))a.landed=true;
    else a.failed='Short of the nest';
  }
  if(!above&&p.y<crownHeight(id)-.15&&p.vy<0&&!a.failed)a.failed='Missed the treetop';
}
export function atFind(s:Paths,p:Player){
  const a=s.air;
  if(!a.id||!a.landed||a.failed||!p.grounded)return false;
  const v=pathPoint(a.id,61.6);
  return Math.abs(p.y-crownHeight(a.id))<.13&&Math.hypot(v.x-p.x,v.z-p.z)<2;
}
export function collect(s:Paths,p:Player){
  const a=s.air;
  if(!a.id||!atFind(s,p)||a.recorded)return;
  if(a.finale){
    if(!skyReady(s)||a.checked!==skyCourse.length||a.pollen<2||a.passed<8)return;
    s.hatched=true;s.bird=true;
  }else a.found.add(a.id);
  a.recorded=true;s.revision++;
}
export function flightHint(s:Paths,p:Player){
  const a=s.air,id=a.id;
  if(!id)return '';
  if(a.finale&&a.recorded)return 'Your sunbird will follow you';
  if(a.recorded)return crowns[id].find+' · '+a.found.size+'/5';
  if(a.failed)return a.failed;
  if(a.landed)return atFind(s,p)?'Inspect the nest':'Walk to the glowing nest';
  if(a.checked===(a.finale?skyCourse.length:3)){
    const {side}=position(id,p);
    return Math.abs(side)<1.5?'Hold steady for landing':(side>0?'←':'→')+' Centre over the nest';
  }
  const {distance,side}=position(id,p),g=a.finale?skyCourse[a.checked]:gates(id,a.checked);
  const dx=g.side-side;
  if(a.finale){
    const hint=a.checked<2?' · '+Math.max(0,2.85-a.elapsed).toFixed(1)+'s':'';
    return (dx<-.7?'←':dx>.7?'→':'↑')+' '+Math.ceil(g.distance-distance)+' m'+hint;
  }
  const time=id==='arboretum'?' · '+Math.max(0,4.3-a.elapsed).toFixed(1)+'s':'';
  return (dx<-.8?'←':dx>.8?'→':'↑')+' '+Math.ceil(g.distance-distance)+' m · '+Math.min(a.passed,id==='medicinal'?2:3)+'/'+(id==='medicinal'?2:3)+time;
}
