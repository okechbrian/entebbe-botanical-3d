'use client';

import { useMemo, useRef } from 'react';
import * as T from 'three';
import { useFrame } from '@react-three/fiber';
import { GardenCanvas } from '@/components/scene/GardenCanvas';
import { RangerAvatarMesh } from '@/components/scene/RangerAvatarMesh';
import { WARDROBE_PALETTES } from '@/lib/character/rangerExpressions';
import { createHardwoodCanopyGeometry, createHardwoodTrunkGeometry } from '@/lib/geometry/botanicalGeometries';
import { advance, branch, cameraReach, ground, limit, root, rocks, step, trees, type Input, type Player } from '@/lib/adventure/motor';

import { Crossing } from './Crossing';
import { grip, support } from '@/lib/adventure/motor';
import type { FieldAudio } from '@/lib/adventure/fieldAudio';
type Props = {player:Player; input:Input; report:(stage:number,low:boolean,hint:string)=>void; capture:(image:string)=>void; audio:FieldAudio|null};

function Clearing() {
  const trunk=useMemo(createHardwoodTrunkGeometry,[]);
  const crown=useMemo(createHardwoodCanopyGeometry,[]);
  const leaves=useMemo(()=>{
    // Batch the understory into one mesh. Keep the walking line clear.
    const positions:number[]=[],colors:number[]=[];
    for(let j=0;j<1200;j++){
      const x=Math.sin(j*738.1)*24,z=Math.cos(j*13.7)*24;
      if(Math.abs(x)<2.6 && z>-12 && z<14 || z< -9 && Math.abs(x)<13 && z> -29) continue;
      const y=ground(x,z)-.08;
      const height=Math.max(Math.abs(x),Math.abs(z))>15?1.8:.45;
      for(let k=0;k<7;k++){
        const angle=k*2.4+j,dx=Math.sin(angle),dz=Math.cos(angle);
        const h=height*(.65+.33*Math.sin(j+k));
        const mx=x+dx*h*.45,mz=z+dz*h*.45;
        positions.push(x,y,z,mx+dz*h*.19,y+h*.62,mz-dx*h*.19,x+dx*h,y+h,z+dz*h,
          x,y,z,x+dx*h,y+h,z+dz*h,mx-dz*h*.19,y+h*.62,mz+dx*h*.19);
        colors.push(.015,.06,.02,.056,.2,.033,.22,.46,.06,.015,.06,.02,.22,.46,.06,.11,.31,.04);
      }
    }
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    return geometry;
  },[]);
  const land=useMemo(()=>{
    const mesh=new T.PlaneGeometry(80,80,160,160);
    mesh.rotateX(-Math.PI/2);
    const pos=mesh.attributes.position, colors=[];
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i),z=pos.getZ(i);
      pos.setY(i,ground(x,z));
      const edge=Math.abs(x+.33*Math.sin(z))<1.95 && z>-11 && z<13;
      const color=new T.Color(edge?'#b88b53':'#538342');
      const light=.7+.18*Math.sin(x*1.7+z)*Math.cos(z*.9)+.13*Math.sin(i*925);
      colors.push(...color.multiplyScalar(light).toArray());
    }
    mesh.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    mesh.computeVertexNormals();
    return mesh;
  },[]);
  const grove=useMemo(()=>[...trees,...Array.from({length:26},(_,j)=>[
    (j%13-6)*2.55+(j>12?1.2:0),-31-(j%3)*1.3-(j>12?4:0)
  ]),...Array.from({length:72},(_,j)=>{
    const a=j*2.4,d=17+(j%4)*3.2;
    return [Math.cos(a)*d,Math.sin(a)*d];
  }).filter(([x,z])=>z> -10||Math.abs(x)>13||z< -29)],[]);
  return <>
    <mesh geometry={leaves}><meshBasicMaterial side={T.DoubleSide} vertexColors/></mesh>
    <mesh geometry={land}><meshStandardMaterial vertexColors flatShading/></mesh>
    {grove.map(([x,z],j)=><group key={j} position={[x,ground(x,z)-.14,z]} rotation-y={j*3.7} scale-y={.9+j%5*.11}>
      <mesh geometry={trunk}><meshStandardMaterial color="#65442d"/></mesh>
      <mesh geometry={crown} position-y={8}><meshStandardMaterial color={['#357249','#588c38','#246349'][j%3]} flatShading/></mesh>
      {z< -29&&<mesh geometry={crown} position-y={1.4+j%4} scale={.65+j%3*.18}><meshStandardMaterial color={['#5a8937','#356345','#428055'][j%3]} flatShading/></mesh>}
      <mesh rotation-x={-Math.PI/2} position-y={.16} scale={[1.95,1.4,1]}><circleGeometry args={[1,12]}/><meshBasicMaterial transparent opacity={.19} color="#172407"/></mesh>
    </group>)}
    {rocks.map(([x,z])=><mesh key={x} position={[x,ground(x,z)+.38,z]} scale={[1,1.1,1]}><dodecahedronGeometry/><meshStandardMaterial flatShading color="#67745f"/></mesh>)}
    {[root,branch].map(z=><group key={z} position={[0,z===root?.3:1.7,z]} rotation-z={Math.PI/2}>
      <mesh><cylinderGeometry args={[.24,.25,6,12]}/><meshStandardMaterial color="#754124"/></mesh>
      {[-2.35,-2.1,2.1,2.35].map(y=><mesh key={y} position-y={y}><cylinderGeometry args={[.26,.26,.12,12]}/><meshStandardMaterial color="#ffb536"/></mesh>)}
    </group>)}
    {Array.from({length:4},(_,j)=><group key={j} rotation-y={j*Math.PI/2}>
      {Array.from({length:28},(_,k)=>{
        if(j===2) return null;
        const x=k-limit,z=limit;
        const v=new T.Vector3(x,0,z).applyAxisAngle(new T.Vector3(0,1,0),j*Math.PI/2);
        return <mesh key={k} position={[x,ground(v.x,v.z),z+.7]} scale={[1.1,.8+k%4*.16,1]}><icosahedronGeometry/><meshStandardMaterial color={k%2?'#397038':'#618c32'} flatShading/></mesh>;
      })}
    </group>)}
    <mesh rotation-x={-Math.PI/2} position={[0,.3,-9]}><ringGeometry args={[1.36,1.5,48]}/><meshBasicMaterial color="#ffdd75" side={T.DoubleSide}/></mesh>
    <mesh position={[0,4,-9]}><octahedronGeometry args={[.46]}/><meshStandardMaterial color="#ffce50" emissive="#9f5704" flatShading/></mesh>
  </>;
}

function Ranger({player:p,input,report,capture,audio}:Props) {
  const body=useRef<T.Group>(null);
  const shadow=useRef<T.Mesh>(null);
  const hips=useRef<T.Mesh>(null);
  const torsoRef=useRef<T.Group>(null),leftLegRef=useRef<T.Group>(null),rightLegRef=useRef<T.Group>(null);
  const leftKneeRef=useRef<T.Group>(null),rightKneeRef=useRef<T.Group>(null);
  const leftArmRef=useRef<T.Group>(null),rightArmRef=useRef<T.Group>(null),shieldAuraRef=useRef<T.Mesh>(null);
  const clock=useRef({remaining:0,reach:4.8,stage:-1,low:false,hint:'',swing:0,crouch:0});
  useFrame(({camera,gl,scene},delta)=>{
    if(input.paused || !body.current) return;
    const t=clock.current;
    t.remaining+=Math.min(delta,.1);
    const start=p.stride;
    while(t.remaining>=step){advance(p,input);t.remaining-=step;}
    audio?.update(p);
    const velocity=(p.stride-start)/Math.max(.001,delta)/3.4;
    t.swing=T.MathUtils.damp(t.swing,Math.min(.74,velocity*.15),13,delta);
    t.crouch=T.MathUtils.damp(t.crouch,Number(p.low),20,delta);
    const swing=Math.sin(p.stride)*t.swing;
    const pull=Math.sin(Math.PI*p.climb);
    const squat=t.crouch+.26*Math.sin(Math.PI*p.landing/.24);
    body.current.position.set(p.x,p.y,p.z);
    body.current.rotation.y=p.facing;
    body.current.rotation.z=p.lean*.5+Math.sin(p.stride)*t.swing*.055;
    shadow.current!.position.set(p.x,support(p.x,p.z)+.025,p.z);
    const bend=squat*.84+(!p.grounded?.55:0);
    torsoRef.current!.rotation.x=.06+squat*.86+pull*.77+t.swing*.18;
    const offset=-squat*.34+.018*Math.sin(p.elapsed*2.8)+Math.cos(2*p.stride)*t.swing*.04;
    torsoRef.current!.position.y=1.05+offset;
    hips.current!.position.y=.94+offset;
    for(const [leg,knee,arm,sign] of [[leftLegRef,leftKneeRef,leftArmRef,1],[rightLegRef,rightKneeRef,rightArmRef,-1]] as const){
      leg.current!.position.y=.88+offset;
      leg.current!.rotation.x=sign*swing-bend-sign*pull*.55;
      knee.current!.rotation.x=2*bend+Math.max(0,-sign*swing*.55);
      arm.current!.rotation.x=-sign*swing-bend*.5-pull*2.25;
      arm.current!.rotation.z=sign*(p.balancing?-1.35:-.08);
    }
    const eye=p.y+(p.low?.87:1.42);
    const allowed=cameraReach(p,eye);
    t.reach=allowed<t.reach||input.steady?allowed:T.MathUtils.damp(t.reach,allowed,9,delta);
    const direction=new T.Vector3(Math.sin(p.yaw)*Math.cos(p.pitch),-Math.sin(p.pitch),-Math.cos(p.yaw)*Math.cos(p.pitch));
    camera.position.set(p.x,eye,p.z).addScaledVector(direction,p.aim?0:-t.reach);
    camera.lookAt(camera.position.clone().add(direction));
    body.current.visible=!p.aim&&t.reach>.72;
    let hint=p.slip?'Slipped · Returning to the bank':p.climb?'Pulling up…':grip(p)?'Climb':p.balancing?'Keep your feet centred':p.stage===3&&p.clues>0?'Follow the gold leaves · '+p.clues+'/3':'';
    if(p.aim){
      scene.updateMatrixWorld();
      camera.updateMatrixWorld();
      const animal=scene.getObjectByName('colobus')!;
      const points=[animal,scene.getObjectByName('tailTip')!].map(o=>o.getWorldPosition(new T.Vector3()));
      const visible=points.every(point=>{
        const ndc=point.clone().project(camera);
        if(Math.abs(ndc.x)>.82||Math.abs(ndc.y)>.74||Math.abs(ndc.z)>1)return false;
        const ray=new T.Raycaster(camera.position,point.clone().sub(camera.position).normalize(),0,camera.position.distanceTo(point)-.3);
        return !ray.intersectObjects(scene.children,true).some(({object})=>{
          for(let node:T.Object3D|null=object;node;node=node.parent){
            if(!node.visible||node===animal||node===body.current||node===shadow.current)return false;
          }
          return true;
        });
      });
      const far=points[0].distanceTo(camera.position)>9;
      p.ready=!p.scared&&!far&&visible;
      hint=p.scared?'Stay still · Waiting for the troop':far?'Move closer':visible?'In frame':'Frame the body and white tail';
      if(input.shutter&&p.ready){
        gl.render(scene,camera);
        const thumb=document.createElement('canvas');
        thumb.width=400;thumb.height=Math.round(400*gl.domElement.height/gl.domElement.width);
        thumb.getContext('2d')!.drawImage(gl.domElement,0,0,thumb.width,thumb.height);
        p.stage=6;p.aim=false;hint='';
        capture(thumb.toDataURL('image/jpeg',.8));
      }
    }
    input.shutter=false;
    if(t.stage!==p.stage||p.low!==t.low||hint!==t.hint){
      t.stage=p.stage;t.low=p.low;t.hint=hint;report(p.stage,p.low,hint);
    }
    gl.domElement.dataset.pose=[p.x,p.y,p.z,p.yaw,p.facing,t.reach].map(n=>n.toFixed(2)).join(',');
  });
  return <>
    <mesh ref={shadow} rotation-x={-Math.PI/2} scale={[.37,.29,1]}><circleGeometry args={[1,18]}/><meshBasicMaterial transparent opacity={.4} color="#201805"/></mesh>
    <group ref={body}>
      <mesh ref={hips} scale={[.23,.17,.19]}><sphereGeometry args={[1,14,10]}/><meshStandardMaterial color={WARDROBE_PALETTES.park_ranger.trousers}/></mesh>
      <RangerAvatarMesh visible wardrobe="park_ranger" expression="curious_smile" shieldActive={false}
        {...{torsoRef,leftLegRef,rightLegRef,leftKneeRef,rightKneeRef,leftArmRef,rightArmRef,shieldAuraRef}}/>
    </group>
  </>;
}

export default function Circuit(props:Props) {
  return <GardenCanvas><Clearing/><Crossing player={props.player}/><Ranger {...props}/></GardenCanvas>;
}
