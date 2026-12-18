import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as T from 'three';
import { banks, deck, ground, perches, type Player } from '@/lib/adventure/motor';

function Colobus({player:p}:{player:Player}) {
  const animal=useRef<T.Group>(null);
  const tail=useRef<T.Group>(null);
  const curve=useMemo(()=>new T.CatmullRomCurve3([
    new T.Vector3(0,0,0),new T.Vector3(.32,-.06,.04),new T.Vector3(.54,-.38,.08),
    new T.Vector3(.51,-.8,.05),new T.Vector3(.46,-1.12,0)
  ]),[]);
  useFrame(()=>{
    if(p.scared>0){
      animal.current!.position.set(2.3,5.3,-26.6);
    }else{
      animal.current!.position.set(Math.sin(p.elapsed*.87)*.7,4.04+.05*Math.sin(p.elapsed*3),-26.6);
    }
    tail.current!.rotation.z=.23*Math.sin(p.elapsed*2);
  },-1);
  return <group ref={animal} name="colobus">
    <mesh scale={[.44,.32,.28]}><sphereGeometry/><meshStandardMaterial color="#191b20"/></mesh>
    <mesh position={[0,.15,.03]} scale={[.44,.21,.29]}><sphereGeometry/><meshStandardMaterial color="#fef9df"/></mesh>
    <mesh position={[-.34,.28,0]}><sphereGeometry args={[.25]}/><meshStandardMaterial color="#171819"/></mesh>
    <mesh position={[-.34,.29,.17]}><sphereGeometry args={[.18]}/><meshStandardMaterial color="ivory"/></mesh>
    <mesh position={[-.34,.28,.24]}><sphereGeometry args={[.14]}/><meshStandardMaterial color="#25201d"/></mesh>
    {[-1,1].map(sign=><group key={sign}>
      <mesh position={[-.34+sign*.06,.32,.368]}><sphereGeometry args={[.018]}/><meshBasicMaterial color="#ffcd66"/></mesh>
      <mesh position={[sign*.27,-.19,.12]} rotation-z={sign*.34}><capsuleGeometry args={[.084,.29]}/><meshStandardMaterial color="#191819"/></mesh>
    </group>)}
    <group ref={tail} position={[.36,0,.23]}>
      <mesh><tubeGeometry args={[curve,20,.065,8,false]}/><meshStandardMaterial color="ivory"/></mesh>
      <mesh name="tailTip" position={[.46,-1.12,0]} scale={[.12,.24,.12]}><sphereGeometry/><meshStandardMaterial color="ivory"/></mesh>
    </group>
  </group>;
}

export function Crossing({player:p}:{player:Player}){
  const signals=useRef<T.Group>(null);
  useFrame(()=>{
    signals.current!.children.forEach((g,index)=>{
      g.visible=p.stage===3 && p.clues===index;
      g.rotation.y=p.elapsed;
      g.position.y=1.75+.17*Math.sin(p.elapsed*4);
    });
  });
  return <>
    {banks.map(z=><group key={z} position={[0,0,z]}>
      <mesh position-y={deck/2}><boxGeometry args={[4,deck,3]}/><meshStandardMaterial color="#756651"/></mesh>
      <mesh position-y={deck-.09}><boxGeometry args={[4.03,.18,3.03]}/><meshStandardMaterial color="#879144"/></mesh>
      {[-1,0,1].map(x=><mesh key={x} position={[x,deck-.27,z===banks[0]?1.51:-1.51]}><boxGeometry args={[.58,.12,.08]}/><meshStandardMaterial color="#ffcb55"/></mesh>)}
    </group>)}
    <group position={[0,deck-.43,-16.5]} rotation-x={Math.PI/2}>
      <mesh><cylinderGeometry args={[.43,.43,7.1,16]}/><meshStandardMaterial color="#814d2b" flatShading/></mesh>
      {[-3,-2.8,2.8,3].map(y=><mesh key={y} position-y={y}><cylinderGeometry args={[.44,.44,.095,16]}/><meshStandardMaterial color="#d7b879"/></mesh>)}
    </group>
    <mesh position={[0,.38,-16.5]} rotation-x={-Math.PI/2}><planeGeometry args={[7,7]}/><meshStandardMaterial color="#397f75" roughness={.23}/></mesh>
    <group ref={signals}>{[...perches,[0,-24]].map(([x,z])=><group key={z} position={[x,ground(x,z)+1,z]}>
      {[-1,1].map(sign=><mesh key={sign} position-x={sign*.21} rotation-z={sign*-.8} scale={[.13,.42,.08]}><octahedronGeometry/><meshBasicMaterial color="#ffe06a"/></mesh>)}
    </group>)}</group>
    <mesh position={[0,3.56,-26.8]} rotation-z={Math.PI/2}><cylinderGeometry args={[.18,.26,6.4]}/><meshStandardMaterial color="#633b26"/></mesh>
    {[-1,1].map(s=><group key={s} position={[s*2.4,3.6,-26.7]}>
      {Array.from({length:12},(_,j)=><mesh key={j} rotation={[.4*Math.sin(j),j*2.4,s*(.35+j*.15)]} position={[Math.cos(j*2)*.33,j*.06,Math.sin(j*2)*.4]} scale={[.16,.69,.085]}>
        <octahedronGeometry/><meshStandardMaterial color={j%2?'#649e32':'#3f7836'} flatShading/>
      </mesh>)}
    </group>)}
    <Colobus player={p}/>
  </>;
}
