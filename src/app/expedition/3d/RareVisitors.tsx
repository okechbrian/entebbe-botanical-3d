import {RingGeometry} from 'three';
import {useMemo,useRef} from 'react';
import {useFrame} from '@react-three/fiber';
import type {Group} from 'three';
import {beat,watchPoint,type Secrets} from '@/lib/adventure/secrets';
import {ground,origin} from '@/lib/adventure/motor';
import {order} from '@/lib/adventure/fieldbook';
import type {Cycle} from '@/lib/adventure/cycle';
import type {ZoneId} from '@/lib/gis/types';

const plumage={
  heritage_gate:['#b91a45','#167568','#ffad36'],
  rainforest:['#2158ab','#192e5b','#59dbd1'],
  medicinal:['#172e35','#174842','#37e3ad'],
  arboretum:['#e6cc87','#9ad79c','#fff4ae'],
  lakeshore:['#f08223','#046998','#43ebfa']
};
export function Relic({id}:{id:ZoneId}){
  if(id==='medicinal')return <>
    <mesh><boxGeometry args={[.66,.88,.035]}/><meshStandardMaterial color="#ffe6aa"/></mesh>
    {[-1,0,1].map(i=><mesh key={i} position={[i*.08,i*.19,.03]} rotation-z={-.65} scale={[.08,.18,.02]}>
      <sphereGeometry/><meshStandardMaterial color="#488248"/></mesh>)}
  </>;
  if(id==='lakeshore')return <>
    <mesh scale={[.65,.17,.23]}><octahedronGeometry/><meshStandardMaterial color="#cb914d"/></mesh>
    <mesh position-y={.33}><cylinderGeometry args={[.023,.023,.65]}/><meshStandardMaterial color="#ce993b"/></mesh>
    <mesh position={[-.14,.37,0]}><coneGeometry args={[.17,.45,3]}/><meshStandardMaterial color="#fff2ba"/></mesh>
  </>;
  return <>
    <mesh scale={[.44,.44,.1]}><dodecahedronGeometry/><meshStandardMaterial color={id==='heritage_gate'?'#f3ac36':id==='arboretum'?'#92aee9':'#577064'}/></mesh>
    {Array.from({length:id==='rainforest'?3:12},(_,i)=><mesh key={i}
      position={[.31*Math.sin(i*Math.PI/6),.31*Math.cos(i*Math.PI/6),.08]}>
      <sphereGeometry args={[.032,8,6]}/><meshBasicMaterial color="#fff0ac"/></mesh>)}
    {id==='arboretum'?<mesh position-z={.12}><torusGeometry args={[.16,.048,8,24,4]}/><meshBasicMaterial color="ivory"/></mesh>:
      <mesh position-z={.12} rotation-z={-.55}><coneGeometry args={[.055,.44,4]}/><meshStandardMaterial color="#322712"/></mesh>}
  </>;
}
function Visitor({id,secrets,cycle}:{id:ZoneId;secrets:Secrets;cycle:Cycle}){
  const relic=useRef<Group>(null);
  const root=useRef<Group>(null),body=useRef<Group>(null),flash=useRef<Group>(null);
  const left=useRef<Group>(null),right=useRef<Group>(null);
  const t=watchPoint(id),x=t.x-origin.x,z=t.z-origin.z,y=ground(x,z);
  const ring=useMemo(()=>{
    const geometry=new RingGeometry(1.72,1.82,48);
    geometry.rotateX(-Math.PI/2);
    const pos=geometry.attributes.position;
    for(let i=0;i<pos.count;i++){
      pos.setY(i,ground(x+pos.getX(i),z+pos.getZ(i))-y+.09);
    }
    return geometry;
  },[x,y,z]);
  const [belly,wing,accent]=plumage[id];
  const insect=id==='medicinal'||id==='arboretum';
  useFrame(()=>{
    if(!root.current||!body.current)return;
    if(relic.current){
      relic.current.visible=secrets.prize===id&&secrets.toast>0;
      relic.current.rotation.y=.5*Math.sin(cycle.now.seconds*2);
    }
    root.current.visible=secrets.id===id;
    if(!root.current.visible)return;
    const now=cycle.now.seconds,phase=beat(cycle.now);
    const dive=id==='lakeshore'&&phase>=2.5?Math.sin(Math.PI*(phase-2.5)/1.5):0;
    const pulse=id==='arboretum'&&(phase<1.45||phase>=2&&phase<3.45);
    const spread=id==='medicinal'&&phase<1.6;
    const flap=spread?.08:insect?.75+.64*Math.sin(9*now):.3+.65*Math.sin(14*now);
    left.current!.rotation.z=-flap;
    right.current!.rotation.z=flap;
    body.current.position.set(.38*Math.sin(now*1.7),1.86+.14*Math.cos(now*3)-1.57*dive,-2);
    body.current.rotation.set(insect?.95:.45*dive,.5*Math.cos(now*1.7),.14*Math.sin(now*2));
    flash.current!.visible=pulse||secrets.signal;
    flash.current!.scale.setScalar(.9+.07*Math.cos(now*8));
  });
  return <>
  <group ref={relic} visible={false} position={[x,y+2.15,z-2]}><Relic id={id}/></group>
  <group ref={root} visible={false} position={[x,y,z]}>
    <mesh geometry={ring}><meshBasicMaterial color="#64ffda"/>
    </mesh>
    <group ref={body} scale={id==='rainforest'?1.25:1}>
      <group ref={flash}>
        <mesh><ringGeometry args={[.61,.64,40]}/><meshBasicMaterial color="#fff5b4"/></mesh>
      </group>
      <mesh scale={insect?[.055,.055,.26]:[.18,.19,.34]}>
        <sphereGeometry args={[1,12,8]}/><meshStandardMaterial color={belly} emissive={belly} emissiveIntensity={.22}/>
      </mesh>
      {[-1,1].map(side=><group key={side} ref={side<0?left:right}>
        <mesh position-x={side*.32} scale={[.34,.045,insect?.25:.15]}>
          <sphereGeometry args={[1,12,8]}/><meshStandardMaterial color={wing}/>
        </mesh>
        <mesh position={[side*.37,.045,0]} scale={[.18,.018,insect?.17:.085]}>
          <sphereGeometry args={[1,10,6]}/><meshBasicMaterial color={accent}/>
        </mesh>
        {insect&&<mesh position={[side*.24,0,-.23]} scale={[.17,.04,.21]}>
          <sphereGeometry args={[1,10,6]}/><meshStandardMaterial color={accent} emissive={wing} emissiveIntensity={.45}/>
        </mesh>}
      </group>)}
      {insect?[-1,1].map(side=><mesh key={side} position={[side*.065,0,.32]} rotation={[Math.PI/2,0,-side*.5]}>
        <cylinderGeometry args={[.008,.01,.25]}/><meshBasicMaterial color={accent}/>
      </mesh>):<>
        <mesh position={[0,.15,.23]}><sphereGeometry args={[.145,12,8]}/><meshStandardMaterial color={wing}/></mesh>
        {[-1,1].map(side=><mesh key={side} position={[side*.093,.19,.33]}><sphereGeometry args={[.026,8,6]}/><meshBasicMaterial color="#130e08"/></mesh>)}
        <mesh position={[0,.14,.43]} rotation-x={Math.PI/2}><coneGeometry args={[.052,.27,8]}/><meshStandardMaterial color="#ffc14d"/></mesh>
        <mesh position-z={-.38} scale={[.12,.045,.29]}><sphereGeometry args={[1,10,6]}/><meshStandardMaterial color={wing}/></mesh>
        {id==='rainforest'&&<mesh position={[0,.31,.16]} rotation-x={-.55}><coneGeometry args={[.09,.24,8]}/><meshStandardMaterial color={accent}/></mesh>}
      </>}
    </group>
  </group></>;
}
export function RareVisitors(props:{secrets:Secrets;cycle:Cycle}){
  return <>{order.map(id=><Visitor key={id} id={id} {...props}/>)}</>;
}
