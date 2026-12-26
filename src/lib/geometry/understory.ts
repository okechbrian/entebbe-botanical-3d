import * as T from 'three';
import { applyWindSwayShader } from './botanicalGeometries';

// Longitudinal ribs and a folded cross section catch light along the midrib.
export function leafClump(kind:'grass'|'broad'|'sedge'|'flower'){
  const vertices:number[]=[],colors:number[]=[],indices:number[]=[];
  const flower=kind==='flower',grass=kind==='grass',broad=kind==='broad';
  const count=flower?7:grass?10:broad?14:18;
  const steps=grass?2:5;
  for(let j=0;j<count;j++){
    const angle=j*2.39996;
    const dx=Math.sin(angle),dz=Math.cos(angle);
    const v=.5+.5*Math.sin(7.3*j+5);
    const height=flower?.13:grass?.22+.23*v:broad?.95+.5*v:1.05+.62*v;
    const reach=flower?.24:grass?.27:broad?1.22:.81;
    for(let k=0;k<=steps;k++){
      const t=k/steps;
      const r=reach*(.05+t*(1.08-.58*v));
      const y=height*t*(1+(broad?.95:.45)*(1-t)-(1-v)*.59*t*t);
      const width=(flower?.085:grass?.024:broad?.176:.046)*
        (grass?1-t*.96:.025+Math.sin(Math.PI*t)**.72);
      for(let side=-1;side<=1;side++){
        const h=side*width;
        const b=vertices.length/3;
        vertices.push(dx*r+dz*h,y-Math.abs(h)*.46,dz*r-dx*h);
        const light=(.26+.78*t+.21*v)*(side===0?1.24:1);
        colors.push(light*(.68+.4*t),light,light*(.94-.29*t));
        if(k && side>-1)indices.push(b-4,b-3,b, b-4,b,b-1);
      }
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function leafMaterial(strength:number){
  const mat=new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,roughness:.78});
  applyWindSwayShader(mat,strength,true);
  return mat;
}
