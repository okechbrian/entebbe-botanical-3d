import {useFrame} from '@react-three/fiber';
import {useRef} from 'react';
import type {Group} from 'three';
import {altar,unlocked} from '@/lib/adventure/finale';
import {coordinates,pathPoint} from '@/lib/adventure/seedPaths';
import {order} from '@/lib/adventure/fieldbook';
import {origin,ground,type Player} from '@/lib/adventure/motor';
import type {Secrets} from '@/lib/adventure/secrets';
import {Relic} from './RareVisitors';

const x=altar.x-origin.x,z=altar.z-origin.z,y=ground(x,z);
export function Shrine({secrets,player:p}:{secrets:Secrets;player:Player}){
  const shrine=useRef<Group>(null),seed=useRef<Group>(null);
  const f=secrets.finale;
  useFrame(({size})=>{
    if(!shrine.current||!seed.current)return;
    const won=f.phase==='won';
    shrine.current.visible=!won&&unlocked(secrets.found)&&secrets.toast<=0&&Math.hypot(p.x-x,p.z-z)<55;
    if(shrine.current.visible){
      const playing=f.phase==='listen'||f.phase==='echo';
      // Keep the full arc inside the narrow portrait camera while the notes play.
      const scale=Math.min(1,1.38*size.width/size.height);
      const forward=playing?Math.max(3,z-p.z+3):3;
      order.forEach((_,i)=>{
        const token=shrine.current!.children[i+1];
        const lit=f.lit===i;
        token.position.x=(i-2)*1.04*scale+(playing?p.x-x:0);
        token.position.z=(playing?p.z-z:0)-forward+.13*(i-2)**2*scale;
        token.position.y=2.15-.1*(i-2)**2+.06*Math.sin(p.elapsed*2+i)+(lit?.32:0);
        token.scale.setScalar(scale*(lit?1.18:.77));
        token.children[1].visible=lit;
      });
    }
    const bird=seed.current;
    bird.visible=won&&f.show&&!p.aim;
    if(!bird.visible)return;
    const t=f.time;
    const side=.98+.12*Math.cos(t*1.6);
    bird.position.set(p.x+side*Math.cos(p.yaw),p.y+1.78+.15*Math.sin(2*t)-(p.low?.52:0),p.z+side*Math.sin(p.yaw));
    const path=secrets.paths;
    if(path.active&&!path.opened.has(path.active)){
      const {along}=coordinates(path.active,p.x,p.z);
      const goal=path.active==='medicinal'&&!path.stored?4:8;
      const ahead=pathPoint(path.active,Math.max(1,Math.min(goal,along+2)));
      bird.position.set(ahead.x,ground(ahead.x,ahead.z)+1.18+.18*Math.sin(3*t),ahead.z);
      if(path.stored)bird.position.y+=.4;
    }
    bird.rotation.y=-p.yaw;
    bird.scale.setScalar(Math.min(1,t*1.4));
    bird.children[1].rotation.z=.5+.52*Math.sin(10*t);
    bird.children[2].rotation.z=-bird.children[1].rotation.z;
    for(let i=3;i<bird.children.length;i++){
      const spark=bird.children[i],age=(t+i*.17)%1;
      spark.position.set(.26*Math.sin(i*7+t*2)*age,-age*.83,.15*Math.cos(i*3));
      spark.scale.setScalar(1-age);
    }
  });
  return <>
    <group ref={shrine} visible={false} position={[x,y,z]}>
      <mesh rotation-x={-Math.PI/2} position-y={.13}>
        <ringGeometry args={[1.76,1.87,64]}/><meshBasicMaterial color="#fff3a2"/>
      </mesh>
      {order.map((id,i)=><group key={id} position={[(i-2)*1.04,2,-3+.19*(i-2)**2]}>
        <Relic id={id}/>
        <mesh position-z={-.15}><ringGeometry args={[.51,.56,48]}/><meshBasicMaterial color="#fff794"/></mesh>
      </group>)}
    </group>
    <group ref={seed} visible={false}>
      <mesh scale={[.1,.17,.09]}><icosahedronGeometry args={[1,1]}/><meshBasicMaterial color="#ffcd50"/></mesh>
      {[1,-1].map(side=><group key={side}>
        <mesh position-x={side*.18} scale={[.21,.065,.045]}>
          <sphereGeometry args={[1,12,8]}/><meshBasicMaterial color="#bbffdc"/>
        </mesh>
        <mesh position={[side*.12,-.07,0]} scale={[.13,.044,.03]}>
          <sphereGeometry args={[1,12,8]}/><meshBasicMaterial color="#fff4a9"/>
        </mesh>
      </group>)}
      {order.map(id=><mesh key={id}><octahedronGeometry args={[.028]}/><meshBasicMaterial color="#ffec7b"/></mesh>)}
    </group>
  </>;
}
