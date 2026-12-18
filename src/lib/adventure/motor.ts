// Local metres around the training clearing. The same profile drives mesh and contacts.
export const ground = (x: number, z: number) =>
  Math.max(0, Math.min(2, (x-3)*0.24)) + Math.min(3,Math.max(0, -z-7))*.12;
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
export const limit = 14;
export const root = 4, branch = -3;
export const step = 1/120;
export const clamp = (a:number,b:number,c:number) => Math.max(b,Math.min(a,c));
export const spawn = () => ({
  x:0,z:10,y:0,vx:0,vz:0,vy:0,yaw:0,pitch:.24,facing:Math.PI,
  grounded:true,low:false,stride:0,stage:0,elapsed:0,landing:0,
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
export function advance(p:Player,i:Input) {
  if(i.paused) return;
  p.elapsed+=step;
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
    p.z=p.fromZ+(p.toZ-p.fromZ)*pull;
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
  const speed=p.aim?1.25:p.balancing?1.85:p.low?1.9:pressed('KeyQ')?1.65:i.sprint||pressed('ShiftLeft')||pressed('ShiftRight')?7:4;
  const scale=speed/Math.max(1,Math.hypot(a,b));
  const s=Math.sin(p.yaw), c=Math.cos(p.yaw);
  const dx=(c*a+s*b)*scale,dz=(s*a-c*b)*scale;
  const ease=1-Math.exp(-step*(p.grounded?18:6));
  p.vx+=(dx-p.vx)*ease;
  p.vz+=(dz-p.vz)*ease;
  if(dx||dz) {
    const turn=Math.atan2(dx,dz)-p.facing;
    p.facing+=Math.atan2(Math.sin(turn),Math.cos(turn))*(1-Math.exp(-step*16));
  }
  if(i.jump && p.grounded && !p.low && !p.balancing && !p.aim) {p.vy=7.2;p.grounded=false;}
  i.jump=false;
  const oldX=p.x,oldZ=p.z;
  const height=p.low?1.32:2.12;
  // Axis separation keeps tangential motion when walking along a solid.
  const x=clamp(p.x+p.vx*step,-limit,limit),z=clamp(p.z+p.vz*step,-28,limit);
  if(!solid(x,p.y,p.z,radius,height)) p.x=x;
  if(!solid(p.x,p.y,z,radius,height)) p.z=z;
  const travel=Math.hypot(p.x-oldX,p.z-oldZ);
  if(p.grounded) p.stride+=travel*3.4;
  if(bank(oldX,oldZ) && p.y===deck)p.lastBank=oldZ> -16.5?-12:-21;
  p.balancing=logSpan(p.z)&&p.y>=deck&&p.grounded;
  if(p.balancing){
    if(i.assist)p.x*=Math.exp(-step*2);
    p.lean=clamp(p.x*1.3,-.7,.7);
    if(Math.abs(p.x)>(i.assist?.78:.48)){
      p.slip=.75;p.balancing=false;p.grounded=false;p.vx=p.vz=p.vy=0;
      return;
    }
  }else p.lean=0;
  const floor=p.balancing?deck:support(p.x,p.z);
  p.vy-=20*step;
  p.y+=p.vy*step;
  if(p.y<=floor || (p.grounded && p.y-floor<.05)) {
    if(!p.grounded && p.vy< -2)p.landing=.24;
    p.y=floor;p.vy=0;p.grounded=true;
  } else p.grounded=false;
  if(Math.abs(p.x)<3 && oldZ>=root && p.z<root && p.y>=.6) p.stage=Math.max(1,p.stage);
  if(p.stage===1 && Math.abs(p.x)<3 && oldZ>=branch && p.z<branch && p.low) p.stage=2;
  if(p.stage===2 && Math.hypot(p.x,p.z+9)<1.6) p.stage=3;
  if(p.stage===4 && p.grounded && p.y<deck && !p.balancing)p.stage=3;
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
export function cameraReach(p:Player,eye:number) {
  const x=-Math.sin(p.yaw)*Math.cos(p.pitch),z=Math.cos(p.yaw)*Math.cos(p.pitch);
  for(let n=1;n<=48;n++) {
    const d=n*.1,px=p.x+x*d,pz=p.z+z*d,py=eye+Math.sin(p.pitch)*d;
    if(py<ground(px,pz)+.22 || solid(px,py-.2,pz,.2,.4)) return (n-1)*.1;
  }
  return 4.8;
}
