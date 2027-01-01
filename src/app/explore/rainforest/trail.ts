import * as T from 'three';
import { gardensGIS } from '@/lib/gis/data';
import { sampleElevation } from '@/lib/gis/projection';

const spur=gardensGIS.edges.find(e=>e.id==='e43' && e.to==='n38')!;
export const length=spur.length;
const start=spur.points[0];
const base=sampleElevation(...start,gardensGIS.elevationGrid);
export function height(x:number,z:number){
  return sampleElevation(start[0]+x,start[1]+z,gardensGIS.elevationGrid)-base;
}
const local=([x,z]:number[])=>new T.Vector3(x-start[0],0,z-start[1]);
export const route=new T.CatmullRomCurve3(spur.points.map(local));
const paths=gardensGIS.edges.flatMap(e=>e.points.slice(1).map((p,i)=>{
  const a=local(e.points[i]),b=local(p);
  return {a,b,dx:b.x-a.x,dz:b.z-a.z};
})).filter(({a,b})=>Math.max(a.x,b.x)>-40&&Math.min(a.x,b.x)<60&&
  Math.max(a.z,b.z)>-47&&Math.min(a.z,b.z)<36);

export function pathDistance(x:number,z:number){
  let best=Infinity;
  for(const {a,dx,dz} of paths){
    const t=T.MathUtils.clamp(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1),0,1);
    best=Math.min(best,(x-a.x-t*dx)**2+(z-a.z-t*dz)**2);
  }
  return Math.sqrt(best);
}

export function random(seed:number){
  return ()=> (seed=seed*16807%2147483647)/2147483647;
}

export function grove(){
  const rand=random(386);
  const trees:{x:number;z:number;size:number;angle:number}[]=[];
  for(let i=0;i<920;i++){
    const x=rand()*81-30,z=rand()*75-44;
    const size=.58+rand()*.83;
    if(pathDistance(x,z)<1.8+size || trees.some(t=>(t.x-x)**2+(t.z-z)**2<(2.25+t.size+size)**2))continue;
    trees.push({x,z,size,angle:rand()*Math.PI*2});
  }
  return trees;
}

// Identical one-metre cells in the WebGL vertex path and WebGPU compute pass.
export const grid=96;
export function cell(x:number,z:number){
  return T.MathUtils.clamp(Math.floor(z)+54,0,grid-1)*grid+
    T.MathUtils.clamp(Math.floor(x)+38,0,grid-1);
}

export const conditions=[
  {name:'Morning', sky:0xe6eddf, ground:0x87754b, sun:0xffe4ac, fog:0xd2dcca, haze:.029, intensity:3.55, fill:1.43, wind:.8, rays:.16},
  {name:'Mist', sky:0xcde2ed, ground:0x717d61, sun:0xfff6da, fog:0xc6d7d1, haze:.063, intensity:1.1, fill:1.82, wind:.45, rays:.055},
  {name:'Rain', sky:0xbacfe2, ground:0x546451, sun:0xcaddeb, fog:0x879eac, haze:.044, intensity:.68, fill:1.67, wind:2.25, rays:0},
  {name:'Dusk', sky:0x97abd5, ground:0x765546, sun:0xff9a4c, fog:0xcf936c, haze:.036, intensity:2.75, fill:1.18, wind:1.1, rays:.13},
];
