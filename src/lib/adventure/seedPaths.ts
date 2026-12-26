import {order,restorePages,site} from './fieldbook';
import {ground,origin,type Player} from './motor';
import type {ZoneId} from '../gis/types';

export const pathsKey='entebbe.seed-paths.v1';
export const gardens={
  heritage_gate:{name:'Sun Court',dx:1,dz:0,color:'#ffd36b',note:'A brass petal casts a wing-shaped shadow over the old gate.'},
  rainforest:{name:'Listening Canopy',dx:0,dz:1,color:'#8ef7c0',note:'From the crown of the listening tree, even the smallest leaf has a voice.'},
  medicinal:{name:'Dew Nursery',dx:-1,dz:0,color:'#ff95af',note:'A cup of dew runs down the veins of a hundred new seedlings.'},
  arboretum:{name:'Wind Harp',dx:1,dz:0,color:'#c5b4ff',note:'The palms sing the five notes you heard at the lake.'},
  lakeshore:{name:'Reed Observatory',dx:-1,dz:0,color:'#83eaff',note:'From above, the reed beds trace the wings on the curator’s map.'}
} as const;
type BloomStage='idle'|'light'|'song'|'ebb'|'rise'|'dew'|'wind'|'water';
export const flightState=()=>({id:null as ZoneId|null,elapsed:0,passed:0,checked:0,failed:'',
  landed:false,recorded:false,finale:false,pollen:0,found:new Set<ZoneId>()});
export function pathState(){
  return {air:flightState(),hatched:false,bird:true,active:null as ZoneId|null,opened:new Set<ZoneId>(),visited:new Set<ZoneId>(),
    bloom:'idle' as BloomStage,blossomed:false,wings:true,celebrate:0,
    charge:0,stored:false,clock:0,pulse:0,revision:0};
}
export type Paths=ReturnType<typeof pathState>;
export function restorePaths(s:Paths,raw:string|null){
  try{
    const data=JSON.parse(raw||'{}');
    s.opened=restorePages(JSON.stringify(data.opened));
    s.visited=restorePages(JSON.stringify(data.visited));
    for(const id of s.visited)if(!s.opened.has(id))s.visited.delete(id);
    s.blossomed=allLookouts(s)&&data.blossomed===true;
    s.wings=data.wings!==false;
    if(s.blossomed)s.air.found=restorePages(JSON.stringify(data.crowns));
    s.hatched=s.blossomed&&order.every(id=>s.air.found.has(id))&&data.hatched===true;
    s.bird=data.bird!==false;
  }catch{/* Leave damaged saves out of the adventure. */}
}
export function pathPoint(id:ZoneId,d:number){
  const g=gardens[id],v=site(id);
  return {x:v.x-origin.x+d*g.dx,z:v.z-origin.z+d*g.dz};
}
export function coordinates(id:ZoneId,x:number,z:number){
  const start=pathPoint(id,0),g=gardens[id];
  return {along:(x-start.x)*g.dx+(z-start.z)*g.dz,across:(x-start.x)*g.dz-(z-start.z)*g.dx};
}
export function ramp(id:ZoneId){
  const a=pathPoint(id,10),b=pathPoint(id,18);
  const base=ground(a.x,a.z);
  return {base,top:Math.max(base,ground(b.x,b.z))+3.5};
}
export function deckHeight(s:Paths,x:number,z:number,y:number){
  for(const id of s.opened){
    const {along,across}=coordinates(id,x,z);
    if(along<10||along>20||Math.abs(across)>(along<16?1.35:2.2))continue;
    const {base,top}=ramp(id);
    const height=base+(top-base)*Math.min(1,(along-10)/6);
    // Walk under a bower or fall from its edge without snapping up onto it.
    if(y>=height-.1)return height;
  }
  return -Infinity;
}
export function endPath(s:Paths){
  s.bloom='idle';
  s.active=null;s.charge=s.clock=s.pulse=0;s.stored=false;
}
export function tide(s:Paths){return .5-.5*Math.cos(s.clock*Math.PI/3);}
function bearing(id:ZoneId){return Math.atan2(gardens[id].dx,-gardens[id].dz);}
function at(p:Player,id:ZoneId,d:number){
  const v=pathPoint(id,d);
  return p.grounded&&Math.hypot(p.x-v.x,p.z-v.z)<1.65;
}
export function allLookouts(s:Paths){
  return order.every(id=>s.opened.has(id)&&s.visited.has(id));
}
function onDeck(p:Player,id:ZoneId){
  return at(p,id,18)&&Math.abs(p.y-ramp(id).top)<.12;
}
export function summit(s:Paths,p:Player){
  return order.find(id=>s.opened.has(id)&&onDeck(p,id));
}
export function bloomReady(s:Paths){
  return !s.blossomed&&allLookouts(s);
}
function bloomCue(s:Paths,p:Player,id:ZoneId){
  const top=onDeck(p,id);
  const base=at(p,id,8)&&Math.abs(p.y-ground(p.x,p.z))<.15;
  const {along,across}=coordinates(id,p.x,p.z);
  const returning=s.bloom==='wind'||s.bloom==='water'||s.bloom==='song'||s.bloom==='light';
  const onRamp=along>=10&&Math.abs(across)<1.35&&p.y>=deckHeight(s,p.x,p.z,Infinity)-.1;
  const target=pathPoint(id,returning&&(onRamp||top)?18:8);
  const x=target.x-p.x,z=target.z-p.z;
  const angle=Math.atan2(x,-z)-p.yaw;
  const arrow=['↑','↗','→','↘','↓','↙','←','↖'][(Math.round(angle*4/Math.PI)%8+8)%8];
  const guide=arrow+' '+Math.ceil(Math.hypot(x,z))+' m · ';
  if(s.bloom==='wind'&&s.charge<1){
    return {hint:(p.low?'Stand up':along>13?'Back down and sprint up':'Sprint up the ramp')+' · '+Math.floor(100*s.charge)+'%',action:''};
  }
  if(returning&&!top)return {hint:guide+(onRamp?'Reach the flower':'Approach the ramp'),action:''};
  if(!returning&&!base)return {hint:guide+'Descend to the tide pool',action:''};
  switch(s.bloom){
    case 'light':{
      const delta=bearing(id)+.65-p.yaw;
      if(Math.cos(delta)>.98)return {hint:'Sun Court · Light aligned',action:'Reflect'};
      return {hint:'Find the sun · drag '+(Math.sin(delta)>0?'right →':'left ←'),action:''};
    }
    case 'song':return {hint:'Crouch still · '+Math.floor(100*s.charge)+'%',action:s.charge===1?'Sing':''};
    case 'ebb':return {hint:'Anchor at low water',action:tide(s)<.25?'Anchor':''};
    case 'rise':return {hint:'Lift at high water',action:tide(s)>.75?'Lift':''};
    case 'dew':return {hint:'Carry the dew back up',action:'Gather'};
    case 'wind':return {hint:'Blow the petals apart',action:'Release'};
    case 'water':return {hint:'Give the flower its first drink',action:'Water'};
    default:return {hint:'',action:''};
  }
}
function bloomCast(s:Paths,p:Player,id:ZoneId){
  if(!bloomReady(s))return;
  const next=bloomCue(s,p,id).action;
  if(!next)return;
  switch(s.bloom){
    case 'light':s.bloom='song';p.yaw=bearing(id);break;
    case 'song':s.bloom='ebb';p.yaw=bearing(id)+Math.PI;p.pitch=.48;break;
    case 'ebb':s.bloom='rise';break;
    case 'rise':s.bloom='dew';break;
    case 'dew':s.bloom='wind';p.yaw=bearing(id);p.pitch=.14;break;
    case 'wind':s.bloom='water';break;
    case 'water':
      s.blossomed=true;s.wings=true;s.revision++;s.celebrate=9;
      endPath(s);return;
  }
  s.charge=0;s.pulse=1;
}
export function updatePath(s:Paths,p:Player,dt:number){
  s.celebrate=Math.max(0,s.celebrate-dt);
  if(s.visited.size<s.opened.size){
    const reached=summit(s,p);
    if(reached&&!s.visited.has(reached)){
      s.visited.add(reached);s.revision++;s.pulse=5;
    }
  }
  const id=s.active;
  if(!id)return;
  const v=pathPoint(id,0);
  if(p.aim||Math.hypot(p.x-v.x,p.z-v.z)>26){endPath(s);return;}
  s.clock+=dt;s.pulse=Math.max(0,s.pulse-dt);
  if(s.opened.has(id)){
    if(s.bloom==='song'){
      s.charge=onDeck(p,id)&&p.low&&Math.hypot(p.vx,p.vz)<.2?Math.min(1,s.charge+dt/2):0;
    }
    if(s.bloom==='wind'){
      const {along,across}=coordinates(id,p.x,p.z);
      const g=gardens[id],speed=p.vx*g.dx+p.vz*g.dz;
      if(along<10||Math.abs(across)>1.4||!p.grounded||p.y<deckHeight(s,p.x,p.z,Infinity)-.1)s.charge=0;
      else if(along<=16&&speed>5)s.charge=Math.min(1,s.charge+speed*dt/3.5);
    }
    return;
  }
  if(id==='rainforest'){
    s.charge=at(p,id,8)&&p.low&&Math.hypot(p.vx,p.vz)<.2?Math.min(1,s.charge+dt/2):0;
  }
  if(id==='arboretum'){
    const {along,across}=coordinates(id,p.x,p.z);
    if(along<2||Math.abs(across)>1.7)s.charge=0;
    if(along>=2&&along<=8&&Math.abs(across)<1.7&&p.grounded&&p.vx>5)
      s.charge=Math.min(1,s.charge+p.vx*dt/3.5);
  }
}
export function pathCue(s:Paths,p:Player){
  const id=s.active;
  if(!id){
    if(s.celebrate>0)return {hint:'Jump again in midair to glide',action:'OK'};
    if(bloomReady(s))return summit(s,p)?{hint:'Five lookouts · One sleeping flower',action:'Awaken'}:
      {hint:'Climb any lookout',action:'Reveal'};
    return {hint:'Find a hidden path',action:'Reveal'};
  }
  if(s.bloom!=='idle')return bloomCue(s,p,id);
  const open=s.opened.has(id);
  const {along,across}=coordinates(id,p.x,p.z);
  const approach=along<10||Math.abs(across)>1.4||p.y<deckHeight(s,p.x,p.z,Infinity)-.2;
  const d=open?(approach?10:18):id==='medicinal'&&!s.stored?4:8;
  const t=pathPoint(id,d),x=t.x-p.x,z=t.z-p.z;
  const angle=Math.atan2(x,-z)-p.yaw;
  const arrow=['↑','↗','→','↘','↓','↙','←','↖'][(Math.round(angle*4/Math.PI)%8+8)%8];
  const direction=arrow+' '+Math.ceil(Math.hypot(x,z))+' m · ';
  if(open){
    if(s.visited.has(id)&&at(p,id,18)&&Math.abs(p.y-ramp(id).top)<.12)return {hint:bloomReady(s)?'The First Bloom unlocked':'Lookout reached · '+s.visited.size+'/5',action:'Finish'};
    return {hint:direction+(approach?'Find the ramp base':'Climb to the flower'),action:'Guide'};
  }
  let hint='',action='';
  if(id==='arboretum'&&s.charge<1){
    hint=(coordinates(id,p.x,p.z).along>5?'Back up to the first leaf':'Sprint along the leaves')+' · '+Math.floor(100*s.charge)+'%';
  }else if(!at(p,id,d)){
    hint=direction+(d===4?'Collect dew':'Follow the leaves');
  }else if(id==='heritage_gate'){
    const delta=bearing(id)+.65-p.yaw;
    if(Math.cos(delta)>.98)action='Reflect';
    hint=action?'Light aligned':'Aim at the sun disc · '+(Math.sin(delta)>0?'drag right':'drag left');
  }else if(id==='rainforest'){
    hint=s.charge===1?'The roots are listening':'Crouch still · '+Math.floor(100*s.charge)+'%';
    if(s.charge===1)action='Sing';
  }else if(id==='medicinal'){
    hint=s.stored?'Wake the closed bud':'Fill the seed with dew';
    action=s.stored?'Water':'Gather';
  }else if(id==='arboretum'){
    hint='The seed holds a gust';action='Release';
  }else{
    hint=s.stored?'Wait for high water':'Wait for low water';
    if(!s.stored&&tide(s)<.25)action='Anchor';
    if(s.stored&&tide(s)>.75)action='Lift';
  }
  return {hint,action};
}
export function cast(s:Paths,p:Player,id:ZoneId,won:boolean){
  if(!won||p.aim)return;
  if(s.celebrate>0){s.celebrate=0;return;}
  if(!s.active&&bloomReady(s)&&summit(s,p)===id){
    endPath(s);s.active=id;s.bloom='light';p.yaw=bearing(id);p.pitch=.14;return;
  }
  if(s.active===id&&s.bloom!=='idle'){bloomCast(s,p,id);return;}
  const start=pathPoint(id,0);
  if(Math.hypot(p.x-start.x,p.z-start.z)>=26)return;
  if(s.active!==id){
    endPath(s);s.active=id;s.pulse=1;
    const t=pathPoint(id,8);
    p.yaw=Math.atan2(t.x-p.x,p.z-t.z);p.pitch=.24;
    return;
  }
  const {action}=pathCue(s,p);
  if(!action)return;
  if(action==='Finish'){endPath(s);return;}
  if(action==='Guide'){
    const t=pathPoint(id,10);
    const {along,across}=coordinates(id,p.x,p.z);
    const onRamp=along>=9&&Math.abs(across)<1.4&&p.y>=deckHeight(s,p.x,p.z,Infinity)-.2;
    p.yaw=onRamp?bearing(id):Math.atan2(t.x-p.x,p.z-t.z);
    return;
  }
  s.pulse=1;
  if(action==='Gather'||action==='Anchor'){s.stored=true;return;}
  s.opened.add(id);s.revision++;p.yaw=bearing(id);p.pitch=.14;
}
