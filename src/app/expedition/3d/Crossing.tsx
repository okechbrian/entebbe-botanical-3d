import { CycleContext } from '@/components/scene/CycleContext';
import { useContext, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as T from 'three';
import { Stream } from './Grove';
import { getProceduralTextures } from '@/lib/textures/proceduralPBR';
import { banks, deck, ground, perches, type Player } from '@/lib/adventure/motor';

function Colobus({player:p}:{player:Player}) {
  const cycle=useContext(CycleContext);
  const animal=useRef<T.Group>(null);
  const head=useRef<T.Group>(null);
  const limbs=useRef<T.Group>(null);
  const tail=useRef<T.Group>(null);
  const curve=useMemo(()=>new T.CatmullRomCurve3([
    new T.Vector3(0,0,0),new T.Vector3(.32,-.06,.04),new T.Vector3(.54,-.38,.08),
    new T.Vector3(.51,-.8,.05),new T.Vector3(.46,-1.12,0)
  ]),[]);
  useFrame(()=>{
    const t=p.elapsed;
    const flee=T.MathUtils.smoothstep(p.scared,0,.65)*(1-T.MathUtils.smoothstep(p.scared,2.48,3));
    const c=cycle!.now;
    const activity=.14+.86*c.daylight*(1-.7*c.rain);
    const step=Math.sin(t*6)*activity;
    const travel=.7*Math.sin(t*.87)*activity;
    animal.current!.position.set(T.MathUtils.lerp(travel,2.3,flee),
      4.04+.035*Math.abs(step)+1.26*flee+.74*Math.sin(flee*Math.PI),-26.6);
    const watch=T.MathUtils.clamp((p.x-travel)*.14,-.55,.55);
    head.current!.rotation.set((1-activity)*.36+.09*Math.sin(t*2.4),watch+.14*Math.sin(t*1.7),.085*Math.sin(t*2));
    limbs.current!.children.forEach((limb,j)=>{
      const phase=(j===0||j===3?1:-1)*step;
      limb.rotation.z=phase*.51*Math.abs(Math.cos(t*.87))+(j%2?-.4:.4)*flee;
    });
    tail.current!.rotation.z=.25*activity*Math.sin(t*2)-.47*flee;
    tail.current!.rotation.x=.15*Math.sin(t*1.6);
  },-1);
  return <group ref={animal} name="colobus">
    <mesh scale={[.44,.32,.28]}><sphereGeometry/><meshStandardMaterial color="#191b20"/></mesh>
    <mesh position={[0,.15,.03]} scale={[.44,.21,.29]}><sphereGeometry/><meshStandardMaterial color="#fef9df"/></mesh>
    <group ref={head} position={[-.34,.28,0]}>
      <mesh><sphereGeometry args={[.25,16,12]}/><meshStandardMaterial color="#171819"/></mesh>
      <mesh position={[0,.01,.17]}><sphereGeometry args={[.18,16,12]}/><meshStandardMaterial color="ivory"/></mesh>
      <mesh position={[0,0,.24]}><sphereGeometry args={[.14,16,12]}/><meshStandardMaterial color="#25201d"/></mesh>
      {[-1,1].map(sign=><mesh key={sign} position={[sign*.06,.04,.368]}><sphereGeometry args={[.018,8,6]}/><meshBasicMaterial color="#ffcd66"/></mesh>)}
    </group>
    <group ref={limbs}>
      {[-1,1].flatMap(z=>[-1,1].map(x=><group key={z+','+x} position={[x*.255,-.06,z*.122]}>
        <mesh position-y={-.15}><capsuleGeometry args={[.073,.21,3,7]}/><meshStandardMaterial color="#191819"/></mesh>
        <mesh position={[-.04,-.30,0]} scale={[.105,.06,.07]}><sphereGeometry args={[1,8,6]}/><meshStandardMaterial color="#292421"/></mesh>
      </group>))}
    </group>
    <group ref={tail} position={[.36,0,.23]}>
      <mesh><tubeGeometry args={[curve,20,.065,8,false]}/><meshStandardMaterial color="ivory"/></mesh>
      <mesh name="tailTip" position={[.46,-1.12,0]} scale={[.12,.24,.12]}><sphereGeometry/><meshStandardMaterial color="ivory"/></mesh>
    </group>
  </group>;
}

export function Crossing({player:p}:{player:Player}){
  const bark=useMemo(getProceduralTextures,[]);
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
      <mesh castShadow receiveShadow position-y={deck/2}><boxGeometry args={[4,deck,3]}/><meshStandardMaterial map={bark.barkMap} bumpMap={bark.barkBump} bumpScale={.08}/></mesh>
      {[-1.8,-1.2,-.6,0,.6,1.2,1.8].map((x,j)=>
        <mesh key={x} position={[x,.78,z===banks[0]?-1.46:1.46]} rotation-y={j*2.1} scale={[.54,.82+.32*Math.sin(j*4),.42]}>
          <dodecahedronGeometry/><meshStandardMaterial color={j%2?'#716846':'#647047'} flatShading/>
        </mesh>)}
      <mesh castShadow receiveShadow position-y={deck-.09}><boxGeometry args={[4.03,.18,3.03]}/><meshStandardMaterial color="#879144"/></mesh>
      {[-1,0,1].map(x=><mesh key={x} position={[x,deck-.27,z===banks[0]?1.51:-1.51]}><boxGeometry args={[.58,.12,.08]}/><meshStandardMaterial color="#ffcb55"/></mesh>)}
    </group>)}
    <group position={[0,deck-.43,-16.5]} rotation-x={Math.PI/2}>
      <mesh><cylinderGeometry args={[.43,.43,7.1,16]}/><meshStandardMaterial map={bark.barkMap} bumpMap={bark.barkBump} bumpScale={.1}/></mesh>
      {[-3,-2.8,2.8,3].map(y=><mesh key={y} position-y={y}><cylinderGeometry args={[.44,.44,.095,16]}/><meshStandardMaterial color="#d7b879"/></mesh>)}
    </group>
    <Stream/>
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
