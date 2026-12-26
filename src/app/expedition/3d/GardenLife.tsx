import { CycleContext } from '@/components/scene/CycleContext';
import { useContext, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as T from 'three';
import { leafClump, leafMaterial } from '@/lib/geometry/understory';
import { flight, habitatTile, tileSize } from '@/lib/adventure/habitat';
import { ground, origin, type Player } from '@/lib/adventure/motor';
import { order, site } from '@/lib/adventure/fieldbook';
import { useGardenStore } from '@/lib/store/useGardenStore';
import type { ZoneId } from '@/lib/gis/types';

function GroundCover({player}:{player:Player}){
  const quality=useGardenStore(s=>s.quality);
  const layer=useMemo(()=>{
    const cells=new Map<string,ReturnType<typeof habitatTile>>();
    const plant=(kind:Parameters<typeof leafClump>[0],capacity:number)=>{
      const m=new T.InstancedMesh(leafClump(kind),leafMaterial(kind==='grass'?.24:.11),capacity);
      m.count=0;
      m.frustumCulled=false;
      return m;
    };
    const patches=quality==='balanced'?9:25;
    const batches={grass:plant('grass',patches*128),broad:plant('broad',patches*32),
      sedge:plant('sedge',patches*32),flower:plant('flower',patches*32)};
    return {cells,batches,center:'',radius:patches===9?1:2,dummy:new T.Object3D(),color:new T.Color()};
  },[quality]);
  const water=useGardenStore(s=>s.hydrology.waterLevelY);
  useEffect(()=>()=>{for(const mesh of Object.values(layer.batches)){
    mesh.dispose();mesh.geometry.dispose();mesh.material.dispose();
  }},[layer]);
  useFrame(()=>{
    const col=Math.floor((player.x+origin.x)/tileSize),row=Math.floor((player.z+origin.z)/tileSize);
    const center=col+','+row+','+water;
    if(layer.center===center)return;
    layer.center=center;
    const {cells,batches,dummy,color,radius}=layer;
    const keep=new Set<string>();
    for(const mesh of Object.values(batches))mesh.count=0;
    for(let a=col-radius;a<=col+radius;a++)for(let b=row-radius;b<=row+radius;b++){
      const key=a+','+b;
      keep.add(key);
      const plants=cells.get(key)??habitatTile(a,b);
      cells.set(key,plants);
      for(const p of plants){
        if(p.y+origin.y<water)continue;
        const mesh=batches[p.kind];
        dummy.position.set(p.x,p.y,p.z);
        dummy.rotation.set(0,p.yaw,0);
        dummy.scale.setScalar(p.size);
        dummy.updateMatrix();
        mesh.setMatrixAt(mesh.count,dummy.matrix);
        mesh.setColorAt(mesh.count++,color.set(p.color));
      }
    }
    for(const key of cells.keys())if(!keep.has(key))cells.delete(key);
    for(const mesh of Object.values(batches)){
      mesh.instanceMatrix.needsUpdate=true;
      if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
    }
  });
  return <>{Object.entries(layer.batches).map(([kind,mesh])=><primitive key={kind} object={mesh}/>)}</>;
}

// Local flock paths are anchored to the garden, independent of camera position.
function Visitors({id,player}:{id:ZoneId;player:Player}){
  const cycle=useContext(CycleContext);
  const flock=useRef<T.Group>(null);
  const at=site(id),x=at.x-origin.x,z=at.z-origin.z;
  const insects=id==='rainforest'||id==='medicinal';
  const lake=id==='lakeshore';
  const count=insects?6:3;
  const plumage=lake?'#f3f3db':id==='heritage_gate'?'#34547a':'#efaa22';
  const base=ground(x,z);
  useFrame(()=>{
    const group=flock.current!;
    const c=cycle!.now;
    const activity=c.daylight*(1-c.rain*(insects?1:.82));
    group.visible=activity>.035 && Math.hypot(player.x-x,player.z-z)<65;
    if(!group.visible)return;
    group.children.forEach((animal,j)=>{
      const t=player.elapsed;
      const path=flight(t,j,insects);
      animal.visible=activity*count>j+.035;
      const dx=path.x+(insects?(j%2?3.6:-3.6):0),dz=path.z-(insects?4:11);
      const proximity=Math.max(0,1-Math.hypot(player.x-x-dx,player.z-z-dz)/3.5);
      const height=insects?1.25+proximity*1.65:4.2+j*.64;
      animal.position.set(dx,1+(height-1+path.lift)*activity,dz);
      animal.rotation.set(0,path.yaw,path.bank,'YXZ');
      animal.children[0].rotation.z=path.wing;
      animal.children[1].rotation.z=-path.wing;
    });
  });
  return <group ref={flock} position={[x,base,z]}>
    {Array.from({length:count},(_,j)=><group key={j} scale={insects?.22:lake?1.2:.78}>
      {[1,-1].map(side=><group key={side}>
        <mesh position={[side*.35,0,0]} scale={insects?[.41,.039,.36]:[.45,.05,.21]} rotation-y={side*.23}>
          <sphereGeometry args={[1,9,5]}/><meshStandardMaterial color={insects?['#eda22c','#32abbe','#ffebe0'][j%3]:plumage}/>
        </mesh>
        <mesh position={[side*.63,0,-.12]} scale={[.24,.035,insects?.27:.13]} rotation-y={side*.52}>
          <sphereGeometry args={[1,8,4]}/><meshStandardMaterial color="#182739"/>
        </mesh>
        {insects&&<mesh position={[side*.29,0,-.34]} scale={[.25,.038,.26]}>
          <sphereGeometry args={[1,8,4]}/><meshStandardMaterial color="#ffcd6d"/>
        </mesh>}
      </group>)}
      <mesh scale={insects?[.066,.08,.46]:[.15,.15,.39]}>
        <sphereGeometry args={[1,12,8]}/><meshStandardMaterial color={insects?'#281b11':plumage}/>
      </mesh>
      {!insects&&<>
        <mesh position={[0,.1,.32]}><sphereGeometry args={[.14,10,8]}/><meshStandardMaterial color={lake?'#f7efcd':'#16354c'}/></mesh>
        <mesh position={[0,.09,.52]} rotation-x={Math.PI/2}><coneGeometry args={[.058,.24,6]}/><meshStandardMaterial color="#e7a229"/></mesh>
        <mesh position={[0,0,-.42]} scale={[.16,.05,.29]}><octahedronGeometry/><meshStandardMaterial color="#223447"/></mesh>
      </>}
    </group>)}
  </group>;
}

export function GardenLife({player}:{player:Player}){
  return <>
    <GroundCover player={player}/>
    {order.map(id=><Visitors key={id} id={id} player={player}/>)}
  </>;
}
