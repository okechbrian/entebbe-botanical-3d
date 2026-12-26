import {useRef} from 'react';
import {useFrame} from '@react-three/fiber';
import type {Group,Mesh,MeshBasicMaterial} from 'three';
import type {ZoneId} from '@/lib/gis/types';
import {order} from '@/lib/adventure/fieldbook';
import {crownHeight,gates,skyCourse} from '@/lib/adventure/flight';
import {gardens,pathPoint,ramp,type Paths} from '@/lib/adventure/seedPaths';
import {ground,type Player} from '@/lib/adventure/motor';

function Treasure({id}:{id:ZoneId}){
  const color=gardens[id].color;
  if(id==='rainforest')return <>{order.map((key,n)=><group key={key} rotation-z={n*Math.PI*.4}>
    <mesh position-y={.28} scale={[.19,.32,.13]}><sphereGeometry/><meshStandardMaterial color="#fcfff0" emissive="#687267"/></mesh>
  </group>)}<mesh position-z={-.13}><icosahedronGeometry args={[.16]}/><meshBasicMaterial color="#f794aa"/></mesh></>;
  if(id==='arboretum')return <>{Array.from({length:14},(_,j)=>
    <mesh key={j} position={[.2*Math.cos(j),j*.075-.48,.2*Math.sin(j)]}><dodecahedronGeometry args={[.14]}/><meshBasicMaterial color={j%2?color:'#fff5c2'}/></mesh>)}</>;
  if(id==='heritage_gate')return <group rotation-z={.46}>
    <mesh><cylinderGeometry args={[.018,.032,1.38]}/><meshBasicMaterial color="#fff6dc"/></mesh>
    {Array.from({length:6},(_,j)=>[-1,1].map(side=><mesh key={side} position={[side*.13,j*.15-.36,0]} rotation-z={-side*.8} scale={[.077,.24,.04]}>
      <sphereGeometry args={[1,8,6]}/><meshBasicMaterial color={j%2?color:'#ffe8a6'}/>
    </mesh>))}
  </group>;
  return <mesh scale={[.38,id==='lakeshore'?.57:.38,.38]}>
    <icosahedronGeometry args={[1,2]}/><meshStandardMaterial color={color} emissive={color} emissiveIntensity={.55} roughness={.18} flatShading/>
  </mesh>;
}

function Crown({id,paths,player:p}:{id:ZoneId;paths:Paths;player:Player}){
  const group=useRef<Group>(null),rings=useRef<Group>(null),find=useRef<Group>(null);
  const {dx,dz,color}=gardens[id],start=pathPoint(id,18),end=pathPoint(id,60);
  const h=crownHeight(id),height=h-ground(end.x,end.z);
  const air=paths.air;
  const finale=air.finale&&air.id===id;
  useFrame(()=>{
    const active=air.id===id;
    const root=group.current!;
    root.visible=(active||air.found.has(id))&&Math.hypot(p.x-end.x,p.z-end.z)<95;
    if(!root.visible)return;
    rings.current!.visible=active&&!air.landed&&!air.failed;
    rings.current!.children.forEach((ring,j)=>{
      const mesh=ring as Mesh;
      mesh.visible=j>=air.checked&&(!air.finale||j<=air.checked+2);
      (mesh.material as MeshBasicMaterial).color.set(j===air.checked?'#ffdb65':air.finale&&j>=5&&j<8?'#ff88ae':color);
      mesh.rotation.z=p.elapsed*.5;
    });
    find.current!.rotation.y=.55*Math.sin(p.elapsed*1.5);
    find.current!.position.y=1.45+.11*Math.sin(p.elapsed*2.4);
  });
  return <group ref={group} visible={false} position={[start.x,h,start.z]} rotation-y={Math.atan2(dx,dz)}>
    <group ref={rings}>
      {(finale?skyCourse:[0,1,2].map(j=>gates(id,j))).map((g,j)=>{
        return <mesh key={j} position={[-g.side,ramp(id).top+g.height+1-h,g.distance]}>
          <torusGeometry args={[g.radius,.095,8,48]}/><meshBasicMaterial color={color}/>
          {order.map((key,n)=><mesh key={key} position={[Math.cos(n*1.257)*g.radius,Math.sin(n*1.257)*g.radius,0]}>
            {finale&&j>=5&&j<8?<icosahedronGeometry args={[.24,1]}/>:<octahedronGeometry args={[.19]}/>}<meshBasicMaterial color="#fffce0"/>
          </mesh>)}
        </mesh>;
      })}
    </group>
    <group position-z={42}>
      <mesh position-y={-height/2-.3}><cylinderGeometry args={[.65,1.15,height+1,10]}/><meshStandardMaterial color="#634638" flatShading/></mesh>
      {Array.from({length:9},(_,n)=><group key={n} rotation-y={n*Math.PI*2/9}>
        <mesh position={[0,-2.75,1.7]} rotation-x={.94}><cylinderGeometry args={[.18,.54,4.6,7]}/><meshStandardMaterial color="#684331"/></mesh>
        <mesh position={[0,-1.24,3.3]} scale={[2.15,1.33,2.55]}><dodecahedronGeometry/><meshStandardMaterial color={n%2?'#54873c':'#316c49'}/></mesh>
        <mesh position={[0,.14,3.95]} rotation-x={.45} scale={[.48,.11,1.06]}><sphereGeometry args={[1,8,6]}/><meshStandardMaterial color={n%2?color:'#86b94b'}/></mesh>
      </group>)}
      <mesh position-y={-.18} receiveShadow><cylinderGeometry args={[4.1,3.75,.36,32]}/><meshStandardMaterial color="#946039"/></mesh>
      {[2.9,3.1,3.8].map(r=><mesh key={r} rotation-x={-Math.PI/2} position-y={.02}>
        <ringGeometry args={[r,r+.055,48]}/><meshBasicMaterial color={color}/>
      </mesh>)}
      <group position-z={1.6}>
        {[0,1,2,3].map(j=><mesh key={j} rotation-x={Math.PI/2} position-y={.1+j*.14}>
          <torusGeometry args={[.52+j*.075,.102,7,18]}/><meshStandardMaterial color={j%2?'#c28640':'#7d4929'}/>
        </mesh>)}
        <group ref={find}>{finale&&air.recorded?
          order.map((key,n)=><group key={key} rotation-y={n*Math.PI*.4}>
            <mesh position={[0,-.65,.48]} rotation-x={-.4} scale={[.22,.08,.55]}>
              <sphereGeometry/><meshStandardMaterial color={gardens[key].color}/>
            </mesh>
          </group>):<Treasure id={finale?'lakeshore':id}/>}</group>
      </group>
    </group>
  </group>;
}
function GoldenSunbird({p}:{p:Player}){
  const bird=useRef<Group>(null);
  useFrame(()=>{
    const g=bird.current!,t=p.elapsed;
    g.visible=!p.aim;
    const side=-1.04-.14*Math.sin(t*2),lead=1.55+.3*Math.cos(t*1.9);
    g.position.set(p.x+side*Math.cos(p.yaw)+lead*Math.sin(p.yaw),
      p.y+2.02+.14*Math.sin(t*3.5)-(p.low?.54:0),
      p.z+side*Math.sin(p.yaw)-lead*Math.cos(p.yaw));
    g.rotation.y=-p.yaw+Math.PI-(p.gliding?.16:1.2)+.32*Math.sin(t*1.7);
    const flap=.28+.91*Math.sin(24*t);
    g.children[0].rotation.z=-flap;
    g.children[1].rotation.z=flap;
  });
  return <group ref={bird}>
    {[-1,1].map(side=><group key={side}>
      {order.map((id,i)=><mesh key={id} position={[side*(.33-i*.032),0,.095-i*.075]} scale={[.34-i*.031,.034,.061]}>
        <sphereGeometry args={[1,10,6]}/><meshBasicMaterial color={gardens[id].color}/>
      </mesh>)}
    </group>)}
    <mesh scale={[.15,.17,.31]}><sphereGeometry/><meshStandardMaterial color="#ffc132" emissive="#d67805" emissiveIntensity={.52}/></mesh>
    <mesh position={[0,.15,.2]}><sphereGeometry args={[.138,14,10]}/><meshStandardMaterial color="#ffe165" emissive="#ad590a"/></mesh>
    {[-1,1].map(side=><group key={side}>
      <mesh position={[side*.105,.18,.275]}><sphereGeometry args={[.027,8,6]}/><meshBasicMaterial color="#0b2826"/></mesh>
      <mesh position={[side*.045,-.04,-.39]} rotation-x={-.24} scale={[.055,.035,.27]}>
        <sphereGeometry/><meshBasicMaterial color="#ffc831"/>
      </mesh>
    </group>)}
    <mesh position={[0,.145,.42]} rotation-x={1.65}><coneGeometry args={[.036,.24,8]}/><meshStandardMaterial color="#39271c"/></mesh>
  </group>;
}
export function SkyTrails({paths,player}:{paths:Paths;player:Player}){
  return paths.blossomed?<>{paths.hatched&&paths.bird&&<GoldenSunbird p={player}/>}{order.map(id=><Crown key={id} id={id} paths={paths} player={player}/>)}</>:null;
}
