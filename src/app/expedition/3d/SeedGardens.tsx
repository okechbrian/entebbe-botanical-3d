import {BloomTrial} from './FirstBloom';
import {useRef} from 'react';
import {useFrame} from '@react-three/fiber';
import type {Group} from 'three';
import type {ZoneId} from '@/lib/gis/types';
import {order} from '@/lib/adventure/fieldbook';
import {ground,type Player} from '@/lib/adventure/motor';
import {gardens,pathPoint,ramp,tide,type Paths} from '@/lib/adventure/seedPaths';

function Bloom({color}:{color:string}){
  return <>
    {Array.from({length:7},(_,i)=><group rotation-y={i*Math.PI*2/7} key={i}>
      <mesh position-z={.32} rotation-x={-.34} scale={[.19,.064,.39]}>
        <sphereGeometry args={[1,9,6]}/><meshStandardMaterial color={color} emissive={color} emissiveIntensity={.38}/>
      </mesh>
    </group>)}
    <mesh><icosahedronGeometry args={[.23,1]}/><meshBasicMaterial color="#fff2a0"/></mesh>
  </>;
}
function Path({id,paths,player:p}:{id:ZoneId;paths:Paths;player:Player}){
  const route=useRef<Group>(null),deck=useRef<Group>(null),mechanism=useRef<Group>(null);
  const moving=useRef<Group>(null),flower=useRef<Group>(null),dew=useRef<Group>(null);
  const {color,dx,dz}=gardens[id],start=pathPoint(id,0);
  const {base,top}=ramp(id),rise=top-base,length=Math.hypot(6,rise);
  const level=(d:number)=>ground(start.x+d*dx,start.z+d*dz);
  useFrame(()=>{
    if(!route.current)return;
    const nearby=Math.hypot(p.x-start.x,p.z-start.z)<55;
    const open=paths.opened.has(id);
    deck.current!.visible=nearby&&open&&!(paths.air.id===id&&p.gliding&&p.y<top+5);
    route.current.visible=paths.active===id;
    if(deck.current!.visible){
      flower.current!.rotation.y=p.elapsed*.65;
      const trial=paths.active===id&&paths.bloom!=='idle';
      flower.current!.scale.setScalar(paths.blossomed?1.9:trial?.55:paths.visited.has(id)?1.5:1+.13*Math.sin(p.elapsed*3));
      flower.current!.children.forEach((petal,i)=>{
        if(i<7)petal.rotation.x=trial?-1:0;
      });
    }
    if(!route.current.visible)return;
    mechanism.current!.visible=!open;
    dew.current!.visible=!open&&id==='medicinal'&&!paths.stored;
    const t=paths.clock,m=moving.current!;
    if(id==='lakeshore')m.position.y=.15+tide(paths)*1.4;
    if(id==='arboretum')m.rotation.z=t*(1+paths.charge*6);
    if(id==='rainforest')m.scale.setScalar(.65+paths.charge*.65);
    if(id==='medicinal')m.rotation.y=t;
    if(id==='heritage_gate')m.rotation.z=t;
    route.current.children.slice(0,9).forEach((leaf,i)=>{
      leaf.scale.setScalar(.8+.24*Math.sin(t*5-i)+paths.pulse*.08);
    });
  });
  return <group position={[start.x,0,start.z]} rotation-y={Math.atan2(dx,dz)}>
    <group ref={route} visible={false}>
      {Array.from({length:9},(_,i)=><group key={i} position={[.28*Math.sin(i),level(i+1)+.18,i+1]}>
        {[-1,1].map(side=><mesh key={side} position-x={side*.13} rotation-y={-side*.76} scale={[.09,.044,.26]}>
          <sphereGeometry args={[1,8,5]}/><meshBasicMaterial color={color}/>
        </mesh>)}
      </group>)}
      <group ref={dew} position={[0,level(4)+.85,4]}>
        <mesh scale={[.3,.48,.3]}><octahedronGeometry/><meshBasicMaterial color="#6ceaff"/></mesh>
      </group>
      <group ref={mechanism} position={[0,level(8),8]}>
        <mesh rotation-x={-Math.PI/2} position-y={.12}><ringGeometry args={[1.5,1.62,48]}/><meshBasicMaterial color={color}/></mesh>
        <group position={id==='heritage_gate'?[-2.28,1.6,3]:[-1.1,id==='lakeshore'?0:1.25,1]}>
          <mesh position-y={-.65}><cylinderGeometry args={[.044,.1,1.7,7]}/><meshStandardMaterial color="#52723b"/></mesh>
          {id==='lakeshore'&&<mesh position-y={.85}><cylinderGeometry args={[.04,.05,1.9]}/><meshStandardMaterial color="#916737"/></mesh>}
          <group ref={moving}>
            {id==='heritage_gate'?<>
              <mesh rotation-x={Math.PI/2}><cylinderGeometry args={[.48,.48,.1,16]}/><meshBasicMaterial color="#ffdd67"/></mesh>
              {order.map((k,i)=><mesh key={k} rotation-z={i*Math.PI/5}><boxGeometry args={[.07,1.48,.05]}/><meshBasicMaterial color="#ffce4c"/></mesh>)}
            </>:id==='arboretum'?order.map((k,i)=><group key={k} rotation-z={i*Math.PI*2/5}>
              <mesh position-y={.45} scale={[.16,.46,.065]}><sphereGeometry args={[1,8,5]}/><meshBasicMaterial color={color}/></mesh>
            </group>):id==='rainforest'?<>
              {[.24,.44,.64].map(r=><mesh key={r}><torusGeometry args={[r,.035,6,32]}/><meshBasicMaterial color={color}/></mesh>)}
            </>:id==='medicinal'?<group scale={[.46,1.6,.46]}><Bloom color={color}/></group>:
              <mesh scale={[.45,.16,.45]}><sphereGeometry/><meshBasicMaterial color={paths.stored?'#ffdf74':color}/></mesh>}
          </group>
        </group>
      </group>
    </group>
    <group ref={deck} visible={false}>
      <group position={[0,base,10]} rotation-x={-Math.atan2(rise,6)}>
        <mesh position={[0,-.1,length/2]}><boxGeometry args={[2.7,.2,length]}/><meshStandardMaterial color="#466842"/></mesh>
        {Array.from({length:13},(_,i)=><mesh key={i} position={[0,0,(i+.5)*length/13]} scale={[1.48,.08,.36]}>
          <sphereGeometry args={[1,10,6]}/><meshStandardMaterial color={i%2?'#91bb52':'#72a452'}/>
        </mesh>)}
        {[-1,1].map(side=><mesh key={side} position={[1.31*side,.05,length/2]} rotation-x={Math.PI/2}>
          <cylinderGeometry args={[.055,.055,length,7]}/><meshBasicMaterial color={color}/>
        </mesh>)}
      </group>
      <mesh position={[0,top-.16,18]}><boxGeometry args={[4.4,.32,4]}/><meshStandardMaterial color="#674726"/></mesh>
      {[-1,1].map(side=><group key={side}>
        <mesh position={[side*1.9,top-2.75,18]}><cylinderGeometry args={[.24,.48,5.4,9]}/><meshStandardMaterial color="#52402a"/></mesh>
        {[16.5,17.5,18.5,19.5].map(d=><mesh key={d} position={[side*2,top,d]} rotation-z={side*.6} scale={[.48,.19,.58]}>
          <sphereGeometry args={[1,8,6]}/><meshStandardMaterial color="#579558"/></mesh>)}
        <mesh position={[side*1.6,top+1.5,19.6]}><cylinderGeometry args={[.06,.14,3,8]}/><meshStandardMaterial color="#508154"/></mesh>
        <mesh position={[side*1.2,top+3.14,19.6]} scale={[1.75,.32,1]}><dodecahedronGeometry/><meshStandardMaterial color={color}/></mesh>
      </group>)}
      {id==='heritage_gate'&&<mesh position={[0,top+2.2,19.85]}><torusGeometry args={[.68,.085,8,24]}/><meshBasicMaterial color="#ffce55"/></mesh>}
      {id==='rainforest'&&[-1,1].map(side=><group key={side} position={[side*1.4,top+2,19]}>
        {[.28,.5,.75].map(r=><mesh key={r}><torusGeometry args={[r,.04,6,24]}/><meshStandardMaterial color="#81d19b"/></mesh>)}
      </group>)}
      {id==='medicinal'&&[-1,1].map(side=>[17,18,19].map(d=><group key={side*d} position={[1.6*side,top+.32,d]} scale={.65}><Bloom color={d===18?'#ffdb79':color}/></group>))}
      {id==='arboretum'&&order.map((k,i)=><mesh key={k} position={[(i-2)*.46,top+2.86-i*.12,19.35]}><cylinderGeometry args={[.066,.066,.8+i*.24]}/><meshStandardMaterial color="#f7ce75" metalness={.3}/></mesh>)}
      {id==='lakeshore'&&[-1,1].map(side=><group key={side} position={[side*1.6,top+1.6,18]} rotation-x={1.4}>
        <mesh><cylinderGeometry args={[.26,.16,1.3,12]}/><meshStandardMaterial color="#b88d4c"/></mesh>
        <mesh position-y={-.66}><cylinderGeometry args={[.14,.14,.04,12]}/><meshBasicMaterial color={color}/></mesh>
      </group>)}
      {paths.active===id&&paths.bloom!=='idle'&&<BloomTrial paths={paths} base={base} top={top} level={level(8)}/>}
      <group ref={flower} position={[0,top+.85,19.3]}><Bloom color={color}/></group>
    </group>
  </group>;
}
export function SeedGardens({paths,player}:{paths:Paths;player:Player}){
  return <>{order.map(id=><Path key={id} id={id} paths={paths} player={player}/>)}</>;
}
