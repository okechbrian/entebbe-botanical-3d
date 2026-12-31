import { MathUtils, Vector3, type Camera } from 'three';
import { lane, rimDistance, lakeDepth, toWorld } from './crossing';

const {smoothstep,damp,lerp}=MathUtils;
export const finds=[
  {x:.05,z:-5,name:'Spiral shell'},
  {x:.8,z:0,name:'Sunken compass'},
  {x:1.25,z:5,name:'Carved sunstone'},
].map(item=>({...item,world:toWorld(item.x,item.z)}));
export function swimmer(){
  return { level:lane.water,found:0,notice:"",until:0,x:0,z:0,yaw:0,speed:0,depth:0,wet:0,blend:0,time:0,entry:0,
    diving:false,available:false,inside:false,tilt:0,dt:0,
    eye:new Vector3(),focus:new Vector3(),forward:new Vector3() };
}
export type Swimmer=ReturnType<typeof swimmer>;

export function immerse(w:Swimmer,x:number,z:number,yaw:number,speed:number,dt:number,active=true,level=lane.water){
  w.level=level;
  const d=active?rimDistance(x,z):-Infinity;
  w.dt=Math.min(.08,dt);
  const clearance=lakeDepth(d);
  w.available=clearance>1.95;
  if(!w.available)w.diving=false;
  const before=w.depth;
  const limit=smoothstep(clearance,1.18,2.25);
  w.depth=Math.min(limit,damp(before,Number(w.diving),4.3,w.dt));
  w.tilt=damp(w.tilt,MathUtils.clamp((w.depth-before)/Math.max(w.dt,.001)*.19,-.43,.43),9,w.dt)*limit;
  w.blend=Math.min(smoothstep(d,.9,2.5),damp(w.blend,smoothstep(d,1,2.5),6,w.dt));
  w.entry=d>.2 && !w.inside ? 1 : Math.max(0,w.entry-w.dt*1.65);
  w.inside=d>.2;
  w.wet=damp(w.wet,Number(w.inside),w.inside?6:.065,w.dt);
  w.time+=w.dt;
  w.x=x;w.z=z;w.yaw=yaw;w.speed=speed;
  if(w.depth>.53 && w.dt>0 && w.available){
    for(let i=0;i<finds.length;i++){
      const item=finds[i];
      if((w.found & (1<<i)) || Math.hypot(item.world.x-x,item.world.z-z)>2.1)continue;
      w.found|=1<<i;
      w.notice=item.name;
      w.until=w.time+1.75;
    }
  }
  return w.depth;
}

// Apply after the normal follow camera so orbit and first person retain their heading.
export function swimView(w:Swimmer,camera:Camera,first=false){
  if(!w.blend)return;
  const {x,z,depth,blend}=w;
  const f=camera.getWorldDirection(w.forward);
  const y=w.level-depth;
  const reach=first?0:Math.min(2.55,rimDistance(x,z)-1.95);
  const offset=Math.max(0,reach);
  w.eye.set(x-f.x*offset,y+(first?.2:lerp(.94,.22,depth)),z-f.z*offset);
  w.focus.set(x+f.x*1.8,y+.02+f.y*.65,z+f.z*1.8);
  camera.position.lerp(w.eye,blend);
  w.forward.multiplyScalar(4).add(camera.position).lerp(w.focus,blend);
  camera.lookAt(w.forward);
}
