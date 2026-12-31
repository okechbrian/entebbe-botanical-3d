import { swellY } from './lakeWaves';
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as T from 'three';
import { lane } from '@/lib/character/crossing';
import { useSwimmer } from './SwimContext';

// A split pad, ridged veins, a double whorl of petals and hanging roots.
// Build one indexed mesh per botanical variant, then instance it in clusters close to the bank.
function lily(flower:boolean){
  const points:number[]=[],indices:number[]=[],colors:number[]=[];
  function vertex(x:number,y:number,z:number,hex:number,shade=1){
    const color=new T.Color(hex).multiplyScalar(shade);
    colors.push(color.r,color.g,color.b);
    points.push(x,y,z);
    return points.length/3-1;
  }
  const hub=vertex(0,0,0,0xafb956);
  for(let i=0;i<=32;i++){
    const a=.18+i*(Math.PI*2-.36)/32;
    const x=Math.sin(a),z=Math.cos(a)*1.07;
    const vein=i%2===0;
    const mid=vertex(x*.6,vein?.017:.002,z*.6,vein?0x719b40:0x477838);
    const tip=vertex(x,.05+.043*Math.sin(5*a),z,0x82aa46);
    if(i)indices.push(hub,mid-2,mid,mid-2,tip-2,mid,mid,tip-2,tip);
  }
  if(flower){
    for(let i=0;i<18;i++){
      const a=i*2.4,x=Math.sin(a),z=Math.cos(a);
      const h=i<10?.47:.64,r=i<10?.44:.25;
      const b=vertex(0,.13,0,0xffae36);
      vertex(x*r*.56-z*.104,h*.6,z*r*.56+x*.104,0xcc8bef);
      vertex(x*r*.56+z*.104,h*.6,z*r*.56-x*.104,0xf7dfff);
      vertex(x*r,h,z*r,0xfff2ff);
      indices.push(b,b+1,b+2,b+1,b+3,b+2);
    }
  }
  for(let i=0;i<6;i++){
    for(let j=0;j<=6;j++){
      const x=.15*Math.cos(i*4+j*.72)+j*.061,z=.18*Math.sin(i*3+j*.55);
      const p=vertex(x,-j*(.35+i*.047),z,0x749944);
      vertex(x+.032,-j*(.35+i*.047),z+.026,0x45652e);
      if(j)indices.push(p-2,p-1,p,p,p-1,p+1);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

export function FloatingLilies(){
  const w=useSwimmer();
  const pads=useRef<T.InstancedMesh>(null),blooms=useRef<T.InstancedMesh>(null);
  const shapes=useMemo(()=>[lily(false),lily(true)],[]);
  const transform=useMemo(()=>new T.Object3D(),[]);
  useFrame(({camera})=>{
    if(!pads.current||!blooms.current)return;
    const near=Math.hypot(camera.position.x-lane.x,camera.position.z-lane.z)<40;
    pads.current.visible=blooms.current.visible=near;
    if(!near)return;
    const c=Math.cos(lane.yaw),s=Math.sin(lane.yaw);
    const px=(w.x-lane.x)*c-(w.z-lane.z)*s,pz=(w.x-lane.x)*s+(w.z-lane.z)*c;
    let a=0,b=0;
    for(let i=0;i<56;i++){
      const side=i%2?1:-1,phase=i*2.4;
      const x=-4.6+1.48*Math.cos(phase)+(i%4<2?0:10);
      const z=side*(6.6+1.8*Math.sin(phase*1.4));
      const distance=Math.hypot(px-x,pz-z);
      const wake=(1-T.MathUtils.smoothstep(distance,.35,2.35))*(1-w.depth);
      const wave=Math.sin(w.time*2.25+phase);
      const size=.21+.07*Math.sin(i*3.7);
      transform.position.set(x+Math.sign(x)*wake*.38,
        lane.water+.027+swellY(x,z,w.time)+wave*(.008+.036*wake),z+.065*Math.sin(w.time*.68+phase));
      transform.rotation.set(.065*wave,phase+.18*Math.sin(w.time*.5+phase),(.04+.19*wake)*wave);
      transform.scale.setScalar(size);
      transform.updateMatrix();
      if(i%5===0)blooms.current.setMatrixAt(b++,transform.matrix);
      else pads.current.setMatrixAt(a++,transform.matrix);
    }
    pads.current.instanceMatrix.needsUpdate=blooms.current.instanceMatrix.needsUpdate=true;
  });
  return <>{shapes.map((geometry,i)=><instancedMesh key={i} ref={i?blooms:pads}
    args={[geometry,undefined,i?12:44]} frustumCulled={false}>
    <meshStandardMaterial vertexColors roughness={.4} side={T.DoubleSide}/>
  </instancedMesh>)}</>;
}
