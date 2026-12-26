import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as T from 'three';
import {
  applyWindSwayShader, createCurvedPalmTrunkGeometry, createPalmCrownGeometry,
  createHardwoodTrunkGeometry, createHardwoodCanopyGeometry, windUniforms,
} from '@/lib/geometry/botanicalGeometries';
import { getProceduralTextures } from '@/lib/textures/proceduralPBR';
import { leafClump, leafMaterial } from '@/lib/geometry/understory';
import { ground, trees, type Player } from '@/lib/adventure/motor';
import { WaterSurface } from '@/components/scene/WaterSurface';
import { ThatchedBanda } from '@/components/scene/ParkLandmarks';

type Placement = [number, number, number, number, number, number, string];

function Batch({ geometry, material, items }: {
  geometry: T.BufferGeometry; material: T.Material; items: Placement[];
}) {
  const ref = useRef<T.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current!;
    const object = new T.Object3D();
    items.forEach(([x,y,z,width,height,yaw,tint], index) => {
      object.position.set(x,y,z);
      object.scale.set(width,height,width);
      object.rotation.y = yaw;
      object.updateMatrix();
      mesh.setMatrixAt(index,object.matrix);
      mesh.setColorAt(index,new T.Color(tint));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  },[items]);
  return <instancedMesh castShadow receiveShadow ref={ref} args={[geometry,material,items.length]} />;
}

function placements() {
  const trunks: Placement[] = [], crowns: Placement[] = [], palms: Placement[] = [];
  const palmLeaves: Placement[] = [], hedge: Placement[] = [];
  const grove = [...trees, ...Array.from({length:26},(_,j)=>[
    (j%13-6)*2.55+(j>12?1.2:0),-31-(j%3)*1.3-(j>12?4:0)
  ]), ...Array.from({length:96},(_,j)=>{
    const a=j*2.4,d=17+(j%4)*3.2;
    return [Math.cos(a)*d,Math.sin(a)*d];
  }).filter(([x,z])=> (z> -10 || Math.abs(x)>15 || z< -29) && Math.hypot(x-17,z+8)>4)];
  grove.forEach(([x,z],j)=>{
    if(j>=trees.length && (Math.abs(x)<4 || Math.abs(z+7)<3))return;
    const h=.93+j%5*.11,y=ground(x,z)-.14;
    const tint=['#307149','#679235','#184d37','#40834d'][j%4];
    trunks.push([x,y,z,1,h,j*3.7,'#ffffff']);
    crowns.push([x,y+8*h,z,1.16,h,j*3.7,tint]);
    if(z< -29) crowns.push([x,y+1.4+j%4,z,.8,.82,j*2,tint]);
    if(j>=trees.length && j%3===0){
      palms.push([x+1,y,z,1,h*.8,0,'#ffffff']);
      palmLeaves.push([x+1,y+palmtreeHeight*h*.8,z,1,1,j,tint]);
    }
  });
  for (let j=0;j<135;j++){
    const x=j<86?(j%2?14.9:-14.9):j%29-14;
    const z=j<86?14-Math.floor(j/2):j<115?15:-29;
    if(Math.abs(x)<4 || Math.abs(z+7)<3)continue;
    hedge.push([x,ground(x,z),z,1.18,.7+j%5*.13,j,j%2?'#397038':'#618c32']);
  }
  return {trunks,crowns,palms,palmLeaves,hedge};
}
const palmShape = createCurvedPalmTrunkGeometry();
palmShape.computeBoundingBox();
const palmtreeHeight = palmShape.boundingBox!.max.y;

export function Grove({player}:{player:Player}) {
  const scene = useMemo(()=>{
    const {barkMap,barkBump}=getProceduralTextures();
    const wood = new T.MeshStandardMaterial({map:barkMap,bumpMap:barkBump,bumpScale:.085});
    const foliage = new T.MeshStandardMaterial({flatShading:true,side:T.DoubleSide});
    const canopy=foliage.clone();
    canopy.vertexColors=true;
    applyWindSwayShader(canopy,.28);
    applyWindSwayShader(foliage,.35);
    return {wood,foliage,canopy,tree:createHardwoodTrunkGeometry(),crown:createHardwoodCanopyGeometry(),
      palm:createPalmCrownGeometry(),bush:leafClump('broad'),understory:leafMaterial(.13),...placements()};
  },[]);
  useFrame(()=>{windUniforms.uTime.value=player.elapsed;});
  return <>
    <Batch geometry={scene.tree} material={scene.wood} items={scene.trunks}/>
    <Batch geometry={scene.crown} material={scene.canopy} items={scene.crowns}/>
    <Batch geometry={palmShape} material={scene.wood} items={scene.palms}/>
    <Batch geometry={scene.palm} material={scene.foliage} items={scene.palmLeaves}/>
    <Batch geometry={scene.bush} material={scene.understory} items={scene.hedge}/>
    <ThatchedBanda position={[17,ground(17,-8),-8]} radius={2.8}/>
  </>;
}

export function Stream() {
  const channel = useMemo(()=>{
    const mesh=new T.PlaneGeometry(7,7,12,22);
    const pos=mesh.attributes.position;
    for(let j=0;j<pos.count;j++){
      const x=pos.getX(j),y=pos.getY(j);
      pos.setX(j,x*(.91+.11*Math.cos(1.9*y))+.38*Math.sin(y*1.3));
    }
    return mesh;
  },[]);
  return <mesh geometry={channel} position={[0,.38,-16.5]} rotation-x={-Math.PI/2}>
    <WaterSurface kind="stream"/>
  </mesh>;
}
