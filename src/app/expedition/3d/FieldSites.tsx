import { WaterSurface } from '@/components/scene/WaterSurface';
import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as T from 'three';
import { rules } from '@/lib/adventure/cycle';
import { beds, nextGate, gates, offset, onDive, site, type Book, type Point } from '@/lib/adventure/fieldbook';
import { ground, origin, type Player } from '@/lib/adventure/motor';
import type { ZoneId } from '@/lib/gis/types';

function local({x,z}:Point):[number,number,number]{
  x-=origin.x;z-=origin.z;
  return [x,ground(x,z)+.08,z];
}
const gold='#ffd05a';
function Circle({radius}:{radius:number}){
  return <mesh rotation-x={-Math.PI/2}>
    <ringGeometry args={[radius-.14,radius,56]}/><meshBasicMaterial color={gold} side={T.DoubleSide}/>
  </mesh>;
}
function Compass({book}:{book:Book}){
  const arm=useRef<T.Group>(null),rays=useRef<T.Group>(null),disc=useRef<T.MeshBasicMaterial>(null);
  useFrame(()=>{
    const c=book.cycle.now;
    arm.current!.rotation.y=-rules(c).compass;
    rays.current!.visible=!c.night;
    disc.current!.color.set(c.night?'#d3ebff':gold);
  });
  return <group position={local(site('heritage_gate'))}>
    <Circle radius={2}/>
    {Array.from({length:8},(_,j)=><group key={j} rotation-y={-j*Math.PI/4}>
      <mesh position={[0,.02,-1]} rotation-x={-Math.PI/2}>
        <coneGeometry args={[.22,1.3,4]}/><meshStandardMaterial color={j%2?'#b57839':gold}/>
      </mesh>
    </group>)}
    <group ref={arm}>
      <mesh position={[0,1,-7]}><cylinderGeometry args={[.1,.17,2]}/><meshStandardMaterial color="#74472b"/></mesh>
      <group position={[0,2.4,-7]}>
        <mesh><sphereGeometry args={[.48,16,10]}/><meshBasicMaterial ref={disc} color={gold}/></mesh>
        <group ref={rays}>{Array.from({length:12},(_,j)=><group key={j} rotation-z={j*Math.PI/6}>
          <mesh position-y={.78}><coneGeometry args={[.1,.36,4]}/><meshBasicMaterial color={gold}/></mesh>
        </group>)}</group>
      </group>
    </group>
  </group>;
}
function Nursery(){
  return <>{beds.map((bed,index)=><group key={index} position={local(offset('medicinal',bed))}>
    <mesh castShadow receiveShadow position-y={.19}><cylinderGeometry args={[.73,.52,.55,12]}/><meshStandardMaterial color="#af5635"/></mesh>
    <mesh position-y={.48}><cylinderGeometry args={[.65,.65,.06,12]}/><meshStandardMaterial color="#422718"/></mesh>
    <mesh position-y={.84}><cylinderGeometry args={[.038,.065,.82]}/><meshStandardMaterial color="#608638"/></mesh>
    {(index===0?[-1,0,1]:[-1,1]).map(sign=><group key={sign} position-y={1.12} rotation-z={sign*.94}>
      <mesh castShadow position-y={.58} scale={[.29,.66,.12]}><octahedronGeometry args={[1,1]}/>
        <meshStandardMaterial flatShading color={index===1?'#87dd53':'#e87b36'}/></mesh>
      <mesh position={[0,.52,.116]}><cylinderGeometry args={[.012,.023,.96]}/><meshBasicMaterial color="#fff0b9"/></mesh>
    </group>)}
  </group>)}</>;
}
function Hoop({book,index}:{book:Book;index:number}){
  const ring=useRef<T.MeshBasicMaterial>(null);
  useFrame(()=>{
    const next=nextGate(book);
    const active=next===index;
    const passed=book.gate>0&&(book.reverse?index>next:index<next);
    ring.current!.color.set(active?gold:passed?'#73edac':'#dffff4');
    ring.current!.opacity=active?1:.34;
  });
  const [x,y,z]=local(offset('arboretum',gates[index]));
  return <mesh position={[x,y+1.28,z]}>
    <torusGeometry args={[1.67,.1,8,48]}/><meshBasicMaterial transparent ref={ring}/>
  </mesh>;
}
function Watch({book,player}:{book:Book;player:Player}){
  const bird=useRef<T.Group>(null);
  const wings=useRef<T.Group>(null);
  const ripples=useRef<T.Group>(null);
  useFrame(()=>{
    const t=player.elapsed;
    const dive=onDive(book)?Math.sin(Math.PI*(book.phase-book.diveWait)/book.diveWindow):0;
    const c=book.cycle.now;
    const rest=(1-c.daylight*.9)*Math.max(0,1-book.phase/1.4);
    bird.current!.position.set(Math.sin(t*.9)*.8*(1-rest)+1.8*rest,2.95+.12*Math.cos(t*3)-dive*2.4-rest*1.32,-6);
    bird.current!.rotation.z=-1.22*dive;
    wings.current!.children.forEach((wing,j)=>{
      wing.rotation.x=(j?1:-1)*(.24+.82*Math.sin(t*22)*(1-dive)*(1-rest)-.82*dive-.9*rest);
    });
    ripples.current!.children.forEach((ring,j)=>{
      const u=T.MathUtils.clamp((book.phase-book.diveWait-book.diveWindow*.46-j*.16)/.98,0,1);
      ring.visible=u>0&&u<1;
      ring.scale.setScalar(.15+u*1.34);
      (ring as T.Mesh<T.RingGeometry,T.MeshBasicMaterial>).material.opacity=.85*(1-u);
    });
  });
  return <group position={local(site('lakeshore'))}>
    <Circle radius={3}/>
    <mesh rotation-x={-Math.PI/2} position={[0,.09,-6]}><circleGeometry args={[2,40]}/>
      <WaterSurface kind="pool"/></mesh>
    {[-1,1].map(sign=><group key={sign} position={[sign*1.8,0,-6]}>
      {[0,1,2,3].map(j=><mesh key={j} position={[Math.sin(j*2)*.38,.6,j*.32]} rotation-z={.2*Math.cos(j)}>
        <coneGeometry args={[.13,1.6+.45*Math.sin(j),5]}/><meshStandardMaterial color="#9fac41"/></mesh>)}
    </group>)}
    <group ref={ripples} position={[0,.12,-6]} rotation-x={-Math.PI/2}>
      {[0,1,2].map(j=><mesh key={j}><ringGeometry args={[.955,1,32]}/><meshBasicMaterial color="#cbffff" transparent depthWrite={false}/></mesh>)}
    </group>
    <group ref={bird}>
      <mesh scale={[.47,.24,.24]}><sphereGeometry/><meshStandardMaterial color="ivory"/></mesh>
      <mesh position={[.31,.16,0]}><sphereGeometry args={[.22]}/><meshStandardMaterial color="#19252a"/></mesh>
      <mesh position={[.41,.19,.18]}><sphereGeometry args={[.043]}/><meshBasicMaterial color={gold}/></mesh>
      <mesh position={[.74,.14,0]} rotation-z={-Math.PI/2}><coneGeometry args={[.105,.63,6]}/><meshStandardMaterial color="#232433"/></mesh>
      <mesh position={[-.5,.06,0]} scale={[.3,.045,.135]}><octahedronGeometry/><meshStandardMaterial color="#19252a"/></mesh>
      <group ref={wings} position={[-.06,.14,0]}>{[-1,1].map(sign=><group key={sign}>
        <mesh position={[0,0,sign*.36]} scale={[.29,.085,.45]}><sphereGeometry args={[1,12,6]}/><meshStandardMaterial color="#202735"/></mesh>
        <mesh position={[-.08,0,sign*.68]} scale={[.18,.06,.31]}><sphereGeometry args={[1,9,5]}/><meshStandardMaterial color="#ecefe4"/></mesh>
      </group>)}</group>
    </group>
  </group>;
}

export function FieldSites({player,book}:{player:Player;book:Book}){
  const layer=useRef<T.Group>(null);
  const burst=useRef<T.Group>(null);
  useFrame(()=>{
    for(const child of layer.current!.children){
      const id=child.name as ZoneId;
      const at=site(id);
      child.visible=Math.hypot(player.x+origin.x-at.x,player.z+origin.z-at.z)<95;
    }
    const s=7-book.celebrate;
    const effect=burst.current!;
    effect.visible=book.prize!==null && s<3;
    if(!effect.visible)return;
    effect.position.set(player.x,player.y,player.z);
    effect.rotation.y=s*2;
    effect.scale.setScalar(Math.min(1,(3-s)*2));
    effect.children.forEach((mesh,j)=>{
      mesh.position.y=.4+(s+j/9)%3;
      mesh.rotation.z=j+4*s;
    });
  });
  return <>
    <group ref={layer}>
      <group name="heritage_gate"><Compass book={book}/></group>
      <group name="medicinal"><Nursery/></group>
      <group name="arboretum">{gates.map((_,index)=><Hoop key={index} index={index} book={book}/>)}</group>
      <group name="lakeshore"><Watch book={book} player={player}/></group>
    </group>
    <group ref={burst}>{Array.from({length:22},(_,j)=>
      <mesh key={j} position={[Math.sin(j*2.4)*1.1,0,Math.cos(j*2.4)*1.1]} scale={[.06,.14,.024]}>
        <octahedronGeometry/><meshBasicMaterial color={j%2?gold:'#feffe5'}/>
      </mesh>)}</group>
  </>;
}
