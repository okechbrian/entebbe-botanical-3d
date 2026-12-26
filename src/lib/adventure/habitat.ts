import { ground, origin, zoneAt } from './motor';
import { site, order } from './fieldbook';
import { trailDistance } from '../gis/freeRoam';

export const tileSize=12;
const sites=order.map(id=>({...site(id),id}));
export type Plant={x:number;y:number;z:number;size:number;yaw:number;color:string;kind:'broad'|'grass'|'sedge'|'flower'};
// Reproducible world cells. The near field follows the camera without sliding
// individual stems or reseeding a patch when the ranger doubles back.
export function habitatTile(col:number,row:number){
  let seed=(Math.imul(col,73856093)^Math.imul(row,19349663)^982451653)>>>0;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const plants:Plant[]=[];
  const zone=zoneAt((col+.5)*tileSize,(row+.5)*tileSize).id;
  const wet=zone==='lakeshore',forest=zone==='rainforest';
  const colors=forest?['#396f37','#558349','#71a640']:wet?['#96ac47','#a7ad57','#60964b']:['#76a445','#98b94d','#609344'];
  for(let j=0;j<32;j++){
    const wx=(col+random())*tileSize,wz=(row+random())*tileSize;
    const x=wx-origin.x,z=wz-origin.z;
    if(Math.abs(x)<3.8&&z>-30&&z<16)continue;
    if(Math.abs(x)<12&&z<-8&&z>-28)continue;
    const edge=trailDistance(wx,wz);
    if(edge<2.55)continue;
    const border=sites.some(s=>Math.abs(wx-s.x)<(s.id==='medicinal'?5.6:5)&&
      wz<s.z+4&&wz>s.z-(s.id==='arboretum'?28:9));
    const rich=!border && edge>3.4 && random()<(forest?.34:wet?.28:.16);
    const size=rich?.48+random()*.57:.42+random()*.51;
    const y=ground(x,z)-.075;
    const color=colors[j%colors.length],yaw=random()*6.28;
    plants.push({x,y,z,size,yaw,color,kind:rich?wet?'sedge':'broad':'grass'});
    if(rich&&random()<(zone==='medicinal'?.78:.26)){
      plants.push({x,y:y+size*.94,z,size:size*.85,yaw,color:['#ff9742','#ffce47','#ff4c43'][j%3],kind:'flower'});
    }
    for(let k=1;k<=3;k++){
      const a=yaw+k*2.4,u=x+Math.sin(a)*.38,v=z+Math.cos(a)*.38;
      plants.push({x:u,y:ground(u,v)-.075,z:v,size:size*.72,yaw:a,color,kind:'grass'});
    }
  }
  return plants;
}

export function flight(t:number,index:number,butterfly:boolean){
  const phase=t*(butterfly?.84:.43)+index*2.4;
  const r=butterfly?2.7:10+index;
  const x=Math.cos(phase)*r,z=Math.sin(phase*2)*r*.48;
  const yaw=Math.atan2(-Math.sin(phase),.96*Math.cos(phase*2));
  const glide=butterfly?0:Math.max(0,Math.sin(t*1.64+index));
  const wing=(butterfly?.71:.08)+Math.sin(t*(butterfly?28:16)+index)*.74*(1-glide);
  return {x,z,yaw,wing,bank:Math.cos(phase)*.43,
    lift:(butterfly?.36:1.12)*Math.sin(phase*3)+.06*Math.cos(t*7+index)};
}
