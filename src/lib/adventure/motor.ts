import { crossingHeight, crossingSpeed, rimDistance } from '../character/crossing';
import { climbFactor, trailGrade } from '../character/trailMotion';
import { driveRanger, strideRate } from '../character/groundMotion';
import { gardensGIS, gardenZones, trailGraph } from '../gis/data';
import { sampleElevation } from '../gis/projection';
import { walkGarden } from '../gis/freeRoam';
import type { ParkHydrologyState } from '../weather/hydrology';

// Keep precise obstacle coordinates relative to the rainforest trail terminus.
// The ranger and camera share this frame even hundreds of metres from the fork.
const trailhead = trailGraph.nodesById.get('n38')!;
export const origin = { x: trailhead.x, z: trailhead.z - 10,
  y: sampleElevation(trailhead.x, trailhead.z, gardensGIS.elevationGrid) + .34 };
export function clearingWeight(x:number,z:number) {
  const d=Math.max(Math.abs(x)-12, Math.abs(z+7)-21);
  const t=Math.min(1,Math.max(0,d/10));
  return 1-t*t*(3-2*t);
}
export function ground(x:number,z:number) {
  const weight=clearingWeight(x,z);
  const local=Math.max(0, Math.min(2, (x-3)*0.24)) + Math.min(3,Math.max(0, -z-7))*.12;
  if(weight===1)return local;
  const raw=sampleElevation(origin.x+x,origin.z+z,gardensGIS.elevationGrid)+.12;
  const terrain=crossingHeight(rimDistance(origin.x+x,origin.z+z),raw)-origin.y;
  return local*weight+terrain*(1-weight);
}
export function zoneAt(x:number,z:number) {
  const distance=(zone:typeof gardenZones[number])=>Math.hypot(zone.center[0]-x,zone.center[1]-z);
  return gardenZones.reduce((best,zone)=>distance(zone)<distance(best)?zone:best);
}

export const trees = [[-3,4],[3,4],[-3,-3],[3,-3],[-7,0],[7,0],[-9,-9],[9,-9],[-9,10],[9,10],[-4,-13],[5,-16],[-5,-21],[4,-24],[-3,-27],[3,-27]];
export const deck=2;
export const banks=[-11.5,-21.5];
export const perches=[[-6,-10],[-9,-15],[-6,-20]];
export function bank(x:number,z:number,r=0){
  return Math.abs(x)<2+r && banks.some(center=>Math.abs(z-center)<1.5+r);
}
export function logSpan(z:number){return z< -13 && z> -20;}
export function support(x:number,z:number){
  if(bank(x,z) || (logSpan(z)&&Math.abs(x)<.54))return deck;
  return overlaps(x,z,root,radius)?.6:ground(x,z);
}
export const rocks = [[-6,7],[6,7],[10,-5],[-10,-5]];
export const root = 4, branch = -3;
export const step = 1/120;
export const clamp = (a:number,b:number,c:number) => Math.max(b,Math.min(a,c));
export const spawn = () => ({
  x:0,z:10,y:0,vx:0,vz:0,vy:0,yaw:0,pitch:.24,facing:Math.PI,
  gliding:false,grounded:true,low:false,stride:0,travelled:0,stage:0,elapsed:0,landing:0,stumble:0,
  climb:0,fromZ:0,fromY:0,toZ:0,slip:0,balancing:false,lean:0,lastBank:-12,
  clues:0,route:'',scared:0,aim:false,ready:false
});
export type Player = ReturnType<typeof spawn>;
export const controls = () => ({
  keys:new Set<string>(),right:0,forward:0,jump:false,crouch:false,sprint:false,
  paused:false,sensitivity:1,steady:false,assist:false,interact:false,shutter:false
});
export type Input = ReturnType<typeof controls>;
export function clearInput(i:Input) {
  i.keys.clear();
  i.right=i.forward=0;
  i.jump=i.crouch=i.sprint=i.interact=i.shutter=false;
}
export function look(p:Player,i:Input,dx:number,dy:number) {
  if(i.paused) return;
  p.yaw+=dx*.006*i.sensitivity;
  p.pitch=clamp(p.pitch+dy*.005*i.sensitivity,-1.12,1.22);
}
const radius=.35;
function overlaps(x:number,z:number,row:number,r:number) {
  return Math.abs(x)<3+r && Math.abs(z-row)<.24+r;
}
export function solid(x:number,y:number,z:number,r:number,h:number) {
  if(y<deck && bank(x,z,r))return true;
  if(logSpan(z)&&Math.abs(x)<.43+r && y<deck && y+h>deck-.86)return true;
  if(overlaps(x,z,root,r) && y<.6) return true;
  if(overlaps(x,z,branch,r) && y+h>1.46 && y<1.94) return true;
  for(const [tx,tz] of trees) if((tx-x)**2+(tz-z)**2<(.55+r)**2) return true;
  for(const [tx,tz] of rocks) if((tx-x)**2+(tz-z)**2<(1+r)**2 && y<ground(tx,tz)+1.5) return true;
  return false;
}

// Only the painted outer faces have handholds. Check the entire landing footprint.
export function grip(p:Player) {
  if(!p.grounded || p.low || p.climb || p.slip || p.stage<3 || Math.abs(p.x)>1.55 || p.y>=deck)return 0;
  const face=p.z>-10?-10:-23;
  const direction=face===-10?-1:1;
  if(Math.abs(p.z-face)>.91 || Math.cos(p.facing)*direction<.55)return 0;
  const target=face+direction*.85;
  return solid(p.x,deck,target,radius,2.12)?0:target;
}
export function advance(p:Player,i:Input,hydro?:ParkHydrologyState,platform?:(x:number,z:number,y:number)=>number,wings=false,flight?:{brake:boolean;windX:number;windZ:number;sky?:boolean;dash?:boolean}) {
  if(i.paused) return;
  p.elapsed+=step;
  p.stumble=Math.max(0,p.stumble-step);
  p.landing=Math.max(0,p.landing-step);
  p.scared=Math.max(0,p.scared-step);
  const target=i.interact?grip(p):0;
  i.interact=false;
  if(target){
    p.fromZ=p.z;p.fromY=p.y;p.toZ=target;p.climb=step;
    p.vx=p.vz=p.vy=0;p.grounded=false;
  }
  if(p.climb){
    i.jump=false;
    p.climb=Math.min(1,p.climb+step/1.15);
    const smooth=(t:number)=>t*t*(3-2*t);
    const rise=smooth(Math.min(1,p.climb/.72));
    const pull=smooth(Math.max(0,(p.climb-.54)/.46));
    p.y=p.fromY+(deck-p.fromY)*rise;
    // Close the gap and square the shoulders before the palms take weight.
    const direction=p.toZ>-13?-1:1;
    const hold=p.toZ-direction*(.85+.39);
    const reach=smooth(Math.min(1,p.climb/.24));
    const approach=p.fromZ+(hold-p.fromZ)*reach;
    const yaw=direction===1?0:Math.PI;
    p.facing+=Math.atan2(Math.sin(yaw-p.facing),Math.cos(yaw-p.facing))*reach;
    p.z=approach+(p.toZ-approach)*pull;
    if(p.climb===1){
      p.climb=0;p.grounded=true;p.landing=.23;
      if(p.toZ>-13 && p.stage===3)p.stage=4;
    }
    return;
  }
  if(p.slip){
    p.slip=Math.max(0,p.slip-step);
    p.y=Math.max(ground(p.x,p.z),p.y-5*step);
    if(!p.slip){
      p.z=p.lastBank;p.x=0;p.y=deck;
      p.grounded=true;p.lean=0;p.landing=.24;
      p.yaw=p.z===-12?0:Math.PI;p.facing=Math.PI-p.yaw;
      clearInput(i);
    }
    return;
  }
  const pressed=(code:string)=>Number(i.keys.has(code));
  const a=i.right+pressed('KeyD')-pressed('KeyA');
  const b=i.forward+pressed('KeyW')-pressed('KeyS');
  const under=overlaps(p.x,p.z,branch,radius);
  p.low=i.crouch || (under && p.y<1.46);
  const rim=rimDistance(origin.x+p.x,origin.z+p.z);
  if(rim>-.75){p.low=false;i.jump=false;}
  const fast=i.sprint||pressed('ShiftLeft')||pressed('ShiftRight');
  const desired=flight?.sky?(fast&&flight.dash?5.25:3):flight?(fast?9.5:7):p.aim?1.25:p.balancing?1.85:p.low?1.9:pressed('KeyQ')?1.65:fast?7:4;
  const speed=flight ? desired : crossingSpeed(rim,desired);
  const scale=speed/Math.max(1,Math.hypot(a,b));
  const s=Math.sin(p.yaw), c=Math.cos(p.yaw);
  const forward=flight?(flight.brake?0:Math.max(0,1+Math.min(0,b))*speed):b*scale;
  const lateral=flight?Math.max(-1,Math.min(1,a))*5:a*scale;
  const dx=c*lateral+s*forward+(flight?.windX??0),dz=s*lateral-c*forward+(flight?.windZ??0);
  if(p.grounded && !flight && !p.balancing && !p.low && !p.aim) {
    const effort = rim<-.75 && Math.abs(p.y-ground(p.x,p.z)) < .12
      ? climbFactor(trailGrade(ground,p.x,p.z,dx,dz)) : 1;
    driveRanger(p,dx*effort,dz*effort,step,Boolean(fast));
  } else {
    const response=p.low?26:p.balancing?18:!dx&&!dz?23:speed>5?12:18;
    const ease=1-Math.exp(-step*(p.grounded?response:6));
    p.vx+=(dx-p.vx)*ease;
    p.vz+=(dz-p.vz)*ease;
    if(dx||dz) {
      const turn=Math.atan2(dx,dz)-p.facing;
      p.facing+=Math.atan2(Math.sin(turn),Math.cos(turn))*(1-Math.exp(-step*16));
    }
  }
  if(!wings||p.low||p.aim||p.grounded)p.gliding=false;
  else if(i.jump)p.gliding=!p.gliding;
  if(i.jump && p.grounded && !p.low && !p.balancing && !p.aim) {p.vy=7.2;p.grounded=false;}
  i.jump=false;
  const oldX=p.x,oldZ=p.z;
  const height=p.low?1.32:2.12;
  // Axis separation keeps tangential motion when walking along a solid.
  let x=p.x+p.vx*step,z=p.z+p.vz*step;
  if(hydro && clearingWeight(p.x,p.z)<1){
    const next=walkGarden(origin.x+p.x,origin.z+p.z,p.vx,p.vz,1,step,hydro);
    x=next.x-origin.x;
    z=next.z-origin.z;
  }
  if(!solid(x,p.y,p.z,radius,height)) p.x=x;
  if(!solid(p.x,p.y,z,radius,height)) p.z=z;
  // A blocked axis cannot store a sprint for the next opening.
  if(p.grounded){
    const impact=Math.hypot(p.vx,p.vz);
    if(Math.abs(p.x-oldX)<1e-9)p.vx=0;
    if(Math.abs(p.z-oldZ)<1e-9)p.vz=0;
    if(impact>3.5 && Math.hypot(p.vx,p.vz)<.35)p.stumble=.14;
  }
  const travel=Math.hypot(p.x-oldX,p.z-oldZ);
  if(p.grounded){
    p.travelled+=travel;
    // Lengthen steps at speed. The same phase triggers the footfall audio.
    if(rim<=0)p.stride+=travel*(p.low?4.45:strideRate(travel/step));
  }
  if(bank(oldX,oldZ) && p.y===deck)p.lastBank=oldZ> -16.5?-12:-21;
  p.balancing=Math.abs(p.x)<1 && logSpan(p.z)&&p.y>=deck&&p.grounded;
  if(p.balancing){
    if(i.assist)p.x*=Math.exp(-step*2);
    p.lean=clamp(p.x*1.3,-.7,.7);
    if(Math.abs(p.x)>(i.assist?.78:.48)){
      p.slip=.75;p.balancing=false;p.grounded=false;p.vx=p.vz=p.vy=0;
      return;
    }
  }else p.lean=0;
  // Stay on top until the whole collision capsule clears the bank. Otherwise
  // gravity drops the centre into the side wall and both axes become blocked.
  const onBank=p.y>=deck && bank(p.x,p.z,radius);
  const floor=p.balancing||onBank?deck:Math.max(support(p.x,p.z),platform?.(p.x,p.z,p.y)??-Infinity);
  p.vy-=20*step;
  if(p.gliding)p.vy=Math.max(flight?.sky?-.69:-1.65,p.vy);
  p.y+=p.vy*step;
  if(p.y<=floor || (p.grounded && p.y-floor<.05)) {
    if(!p.grounded && p.vy< -2)p.landing=.24;
    p.y=floor;p.vy=0;p.grounded=true;p.gliding=false;
  } else p.grounded=false;
  if(Math.abs(p.x)<3 && oldZ>=root && p.z<root && p.y>=.6) p.stage=Math.max(1,p.stage);
  if(p.stage===1 && Math.abs(p.x)<3 && oldZ>=branch && p.z<branch && p.low) p.stage=2;
  if(p.stage===2 && Math.hypot(p.x,p.z+9)<1.6) p.stage=3;
  if(p.stage===4 && p.grounded && !onBank && !p.balancing)p.stage=3;
  if(p.stage===3 && p.clues<3){
    const [tx,tz]=perches[p.clues];
    if(Math.hypot(p.x-tx,p.z-tz)<1.55)p.clues++;
  }
  if(p.stage===3 && p.clues===3 && Math.hypot(p.x,p.z+24)<2){
    p.stage=5;p.route='Listening trail';
  }
  if(p.stage===4 && p.y===deck && p.z<=-20 && oldZ> -20 && Math.abs(p.x)<.8 && p.grounded){
    p.stage=5;p.route='Shortcut';
  }
  if(p.stage===5 && travel/step>4.5)p.scared=3;
}

// Probe a camera-sized volume along the orbit arm, including terrain.
export function cameraReach(p:Player,eye:number,pitch=p.pitch) {
  const x=-Math.sin(p.yaw)*Math.cos(pitch),z=Math.cos(p.yaw)*Math.cos(pitch);
  for(let n=1;n<=48;n++) {
    const d=n*.1,px=p.x+x*d,pz=p.z+z*d,py=eye+Math.sin(pitch)*d;
    if(py<ground(px,pz)+.22 || solid(px,py-.2,pz,.2,.4)) return (n-1)*.1;
  }
  return 4.8;
}
