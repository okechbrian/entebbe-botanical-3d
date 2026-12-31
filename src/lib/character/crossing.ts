// Game-only inlet along e13. Coordinates are metres across and along the trail.
import { MathUtils } from 'three';
export const lane = { x:290.5, z:73, yaw:.24, edge:'e13', water:.02 };
export const bank={left:-18,right:34,end:24};
const c=Math.cos(lane.yaw),s=Math.sin(lane.yaw);
export const toWorld=(x:number,z:number)=>({x:lane.x+c*x+s*z,z:lane.z+c*z-s*x});

export function shoreDistance(x:number,z:number){
  if(x<bank.left || x>bank.right || Math.abs(z)>bank.end)return -Infinity;
  const west=x+8+.85*Math.sin(.51*z)+.41*Math.sin(z);
  const ends=12+.86*Math.sin(.48*x)+.42*Math.cos(.9*x)-Math.abs(z+.55*Math.cos(.32*x));
  // Round the two inland corners and widen the mouth toward open water.
  const radius=3;
  const rounded=Math.min(west,ends)-Math.max(0,radius-Math.abs(west-ends))**2/(4*radius);
  return MathUtils.lerp(rounded,7,MathUtils.smoothstep(x,12,27));
}
export function rimDistance(x:number,z:number){
  const dx=x-lane.x,dz=z-lane.z;
  return shoreDistance(dx*c-dz*s,dx*s+dz*c);
}
export function lakeDepth(d:number){
  return .87*MathUtils.smoothstep(d,0,2.6)+1.88*MathUtils.smoothstep(d,2.4,5.9);
}
export function surgeLift(d:number,level:number){
  return (level-lane.water)*MathUtils.smoothstep(d,-8,0);
}
export function crossingHeight(d:number,ground:number){
  return MathUtils.lerp(ground,lane.water,MathUtils.smoothstep(d,-8,0))-Math.min(.87,lakeDepth(d));
}
export function lakeBed(d:number,ground:number){
  return crossingHeight(d,ground)-Math.max(0,lakeDepth(d)-.87);
}
export function crossingSpeed(d:number,speed:number){
  const cap=MathUtils.lerp(1.65,2.55,MathUtils.smoothstep(d,1,3));
  return MathUtils.lerp(speed,Math.min(speed,cap),MathUtils.smoothstep(d,-6,-.8));
}
