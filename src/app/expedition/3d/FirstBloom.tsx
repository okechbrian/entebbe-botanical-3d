import {useRef} from 'react';
import {useFrame} from '@react-three/fiber';
import type {Group} from 'three';
import {order} from '@/lib/adventure/fieldbook';
import {gardens,tide,type Paths} from '@/lib/adventure/seedPaths';
import type {Player} from '@/lib/adventure/motor';

export function CanopyWings({paths,player:p}:{paths:Paths;player:Player}){
  const wings=useRef<Group>(null);
  useFrame(()=>{
    const root=wings.current!;
    root.visible=paths.blossomed&&paths.wings&&!p.aim;
    if(!root.visible)return;
    root.position.set(0,p.low?.94:1.43,p.low?-.2:-.34);
    const spread=p.gliding?1.35:paths.celebrate>0?1:.54;
    root.scale.setScalar(spread);
    for(const [i,g] of root.children.entries()){
      const side=i===0?-1:1;
      g.rotation.z=side*((p.gliding?.09:.56)+Math.sin(p.elapsed*(p.gliding?4:2))*.1);
      g.rotation.y=side*(p.gliding?.17:.42);
    }
  });
  return <group ref={wings} visible={false}>
    {[-1,1].map(side=><group key={side}>
      {order.map((id,i)=><group key={id} rotation-z={side*(.38-i*.23)}>
        <mesh position={[side*(.76-i*.065),0,-i*.024]} scale={[.78-i*.06,.136,.058]}>
          <sphereGeometry args={[1,12,8]}/>
          <meshStandardMaterial color={gardens[id].color} emissive={gardens[id].color} emissiveIntensity={.55}/>
        </mesh>
        <mesh position={[side*(.9-i*.064),0,-.06-i*.024]} scale={[.45-i*.04,.018,.014]}>
          <sphereGeometry args={[1,10,4]}/><meshBasicMaterial color="#fff6c0"/>
        </mesh>
      </group>)}
    </group>)}
  </group>;
}

export function BloomTrial({paths:s,top,base,level}:{paths:Paths;top:number;base:number;level:number}){
  const root=useRef<Group>(null);
  useFrame(()=>{
    const g=root.current!,stage=s.bloom;
    g.visible=stage!=='idle';
    if(!g.visible)return;
    const [sun,echo,pool,gust]=g.children;
    sun.visible=stage==='light';
    echo.visible=stage==='song';
    echo.scale.setScalar(.4+s.charge*.8);
    pool.visible=stage==='ebb'||stage==='rise'||stage==='dew';
    pool.children[1].position.y=stage==='dew'?1.18:.25+tide(s)*1.35;
    gust.visible=stage==='wind';
    gust.children.forEach((leaf,i)=>{
      leaf.scale.setScalar(i<Math.ceil(s.charge*7)?1:.45);
    });
  });
  return <group ref={root} visible={false}>
    <group position={[-2.28,top+1.85,21]}>
      <mesh><icosahedronGeometry args={[.4,2]}/><meshBasicMaterial color="#fff595"/></mesh>
      <mesh rotation-y={-.65}><torusGeometry args={[.57,.045,6,32]}/><meshBasicMaterial color="#ffbd42"/></mesh>
    </group>
    <group position={[0,top+1.45,19.4]}>
      {[.45,.7,.95].map(r=><mesh key={r}><torusGeometry args={[r,.025,6,32]}/><meshBasicMaterial color="#a3ffcc"/></mesh>)}
    </group>
    <group position={[0,level,8]}>
      <mesh position-y={.11}><cylinderGeometry args={[1.6,1.5,.12,32]}/><meshStandardMaterial color="#2ab9bf" emissive="#085674"/></mesh>
      <mesh position-x={.84} scale={[.3,.43,.3]}><octahedronGeometry/><meshBasicMaterial color="#beffff"/></mesh>
    </group>
    <group>{Array.from({length:7},(_,i)=><mesh key={i} position={[0,base+.25+(top-base)*i/6,10+i]}>
      <octahedronGeometry args={[.16]}/><meshBasicMaterial color="#d9b9ff"/>
    </mesh>)}</group>
  </group>;
}
