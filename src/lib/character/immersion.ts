import { MathUtils, Vector3, type Camera } from 'three';
import { lane, rimDistance } from './crossing';

const {smoothstep,damp,lerp}=MathUtils;
export function swimmer(){
  return { x:0,z:0,yaw:0,speed:0,depth:0,wet:0,blend:0,time:0,entry:0,
    diving:false,available:false,inside:false,tilt:0,dt:0,
    eye:new Vector3(),focus:new Vector3(),forward:new Vector3() };
}
export type Swimmer=ReturnType<typeof swimmer>;

export function immerse(w:Swimmer,x:number,z:number,yaw:number,speed:number,dt:number,active=true){
  const d=active?rimDistance(x,z):-Infinity;
  w.dt=Math.min(.08,dt);
  w.available=d>1.55;
  if(!w.available)w.diving=false;
  const before=w.depth;
  const limit=smoothstep(d,.65,1.65);
  w.depth=Math.min(limit,damp(before,Number(w.diving),4.3,w.dt));
  w.tilt=damp(w.tilt,MathUtils.clamp((w.depth-before)/Math.max(w.dt,.001)*.19,-.43,.43),9,w.dt)*limit;
  w.blend=Math.min(smoothstep(d,0,1),damp(w.blend,smoothstep(d,.12,1.25),6,w.dt));
  w.entry=d>.2 && !w.inside ? 1 : Math.max(0,w.entry-w.dt*1.65);
  w.inside=d>.2;
  w.wet=damp(w.wet,Number(w.inside),w.inside?6:.065,w.dt);
  w.time+=w.dt;
  w.x=x;w.z=z;w.yaw=yaw;w.speed=speed;
  return w.depth;
}

// Apply after the normal follow camera so orbit and first person retain their heading.
export function swimView(w:Swimmer,camera:Camera,first=false){
  if(!w.blend)return;
  const {x,z,depth,blend}=w;
  const f=camera.getWorldDirection(w.forward);
  const y=lane.water-depth;
  const reach=first?0:Math.min(2.55,rimDistance(x,z)-.16);
  const offset=Math.max(0,reach);
  w.eye.set(x-f.x*offset,y+(first?.2:lerp(.94,.22,depth)),z-f.z*offset);
  w.focus.set(x+f.x*1.8,y+.02+f.y*.65,z+f.z*1.8);
  camera.position.lerp(w.eye,blend);
  w.forward.multiplyScalar(4).add(camera.position).lerp(w.focus,blend);
  camera.lookAt(w.forward);
}
