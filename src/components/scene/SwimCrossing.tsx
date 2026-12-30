import { useFrame } from '@react-three/fiber';
import { useSwimmer } from './SwimContext';
import { useMemo, useRef, useEffect } from 'react';
import * as T from 'three';
import { lane, deckHeight } from '@/lib/character/crossing';
import { gardensGIS } from '@/lib/gis/data';
import { sampleElevation } from '@/lib/gis/projection';
import { WaterSurface } from './WaterSurface';

export function SwimCrossing() {
  // Four tessellated apron faces follow the same elevation curve as the motor.
  const apron = useMemo(() => {
    const vertices: number[] = [], indices: number[] = [], colors: number[] = [];
    const c=Math.cos(lane.yaw), s=Math.sin(lane.yaw);
    for(let side=0;side<4;side++){
      const start=vertices.length/3;
      for(let i=0;i<=24;i++){
        const t=i*lane.apron/24;
        const w=lane.halfWidth+t, h=lane.halfLength+t;
        for(let j=0;j<=24;j++){
          const k=j/12-1;
          const x=[w*k,w,-w*k,-w][side], z=[-h,h*k,h,-h*k][side];
          const ground=sampleElevation(lane.x+x*c+z*s,lane.z+z*c-x*s,gardensGIS.elevationGrid);
          vertices.push(x,deckHeight(-t,ground+.1),z);
          const shade=i%2 ? .82 : 1;
          colors.push(.38*shade,.21*shade,.09*shade);
          if(i && j){
            const b=start+i*25+j;
            indices.push(b-26,b-25,b,b-26,b,b-1);
          }
        }
      }
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  },[]);
  return <><Spray/><group position={[lane.x,0,lane.z]} rotation-y={lane.yaw}>
    <mesh geometry={apron} receiveShadow><meshStandardMaterial vertexColors side={T.DoubleSide}/></mesh>
    <mesh position-y={lane.water} rotation-x={-Math.PI/2}>
      <planeGeometry args={[lane.halfWidth*2,lane.halfLength*2,56,148]}/><WaterSurface kind="pool"/>
    </mesh>
    <mesh position-y={lane.water-1.04}>
      <boxGeometry args={[7.6,2.08,22]}/>
      <Basin/>
    </mesh>
    {[-1,1].map(sign=><group key={sign}>
      <mesh position={[sign*(lane.halfWidth+.1),lane.deck-.29,0]}>
        <boxGeometry args={[.2,.6,22.4]}/><meshStandardMaterial color="#99603b"/>
      </mesh>
      <mesh position={[0,lane.deck-.29,sign*(lane.halfLength+.1)]}>
        <boxGeometry args={[7.6,.6,.2]}/><meshStandardMaterial color="#eda94c"/>
      </mesh>
      <mesh position={[sign*3.25,lane.water+.02,0]}>
        <boxGeometry args={[.065,.065,22]}/><meshStandardMaterial color="#f7ddae"/>
      </mesh>
      {Array.from({length:11},(_,i)=><mesh key={i} position={[sign*3.25,lane.water+.06,i*2-10]}>
        <sphereGeometry args={[.13,8,6]}/><meshStandardMaterial color={i%2?'#f79438':'#fff3cf'}/>
      </mesh>)}
    </group>)}
  </group></>;
}

// Open-topped liner. Only the inside faces of the box are visible.
function Basin(){
  const w=useSwimmer();
  const uniforms=useMemo(()=>({time:{value:0}}),[]);
  const liner=useRef<T.ShaderMaterial>(null);
  useFrame(()=>{if(liner.current)liner.current.uniforms.time.value=w.time;});
  return <shaderMaterial ref={liner} side={T.BackSide} uniforms={uniforms}
    vertexShader={`varying vec3 p;
      void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`}
    fragmentShader={`varying vec3 p;uniform float time;
      void main(){
        if(p.y>1.039)discard;
        vec2 q=p.xz+vec2(.54,.82)*p.y;
        float a=sin(q.x*4.+sin(q.y*3.+time)+time*.65);
        float b=cos(q.y*5.+sin(q.x*2.-time)-time*.78);
        float caustic=pow(max(0.,1.-abs(a+b)),8.);
        float grout=smoothstep(.015,.036,min(abs(fract(q.x*1.5)-.5),abs(fract(q.y*1.5)-.5)));
        float paint=1.-smoothstep(.045,.06,abs(abs(p.x)-2.1));
        vec3 color=mix(vec3(.035,.21,.2),vec3(.07,.35,.31),.5+.5*p.y);
        gl_FragColor=vec4((color*(.76+.24*grout)+caustic*vec3(.08,.19,.16))*(1.-.62*paint),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`}/>;
}

function Spray(){
  const w=useSwimmer();
  const particles=useMemo(()=>Array.from({length:72},()=>({
    pos:new T.Vector3(),v:new T.Vector3(),age:1,bubble:false
  })),[]);
  const drops=useMemo(()=>new T.InstancedMesh(new T.IcosahedronGeometry(1,0),
    new T.MeshBasicMaterial({color:'#c4faff',transparent:true,opacity:.64,depthWrite:false}),particles.length),[particles]);
  const overlay=useRef<T.Mesh>(null);
  useEffect(()=>()=>{drops.dispose();drops.geometry.dispose();drops.material.dispose();},[drops]);
  const m=useMemo(()=>new T.Matrix4(),[]);
  const clock=useMemo(()=>({next:0,last:0,wasBelow:false}),[]);
  const filter=useRef<T.ShaderMaterial>(null);
  const veil=useMemo(()=>({amount:{value:0},time:{value:0}}),[]);
  useFrame(({camera})=>{
    const dt=w.dt;
    veil.amount.value=w.blend*T.MathUtils.smoothstep(lane.water-camera.position.y,-.05,.38);
    if(filter.current){
      filter.current.uniforms.amount.value=veil.amount.value;
      filter.current.uniforms.time.value=w.time;
    }
    if(overlay.current)overlay.current.visible=veil.amount.value>0;
    drops.visible=w.blend>0;
    if(!dt)return;
    const below=w.depth>.38;
    const burst=w.entry===1 || (below!==clock.wasBelow && w.inside);
    clock.wasBelow=below;
    const stroke=Math.floor(w.time*3);
    const count=burst?32:w.inside && clock.last!==stroke?(below?4:7):0;
    clock.last=stroke;
    for(let i=0;i<count;i++){
      const p=particles[clock.next++%particles.length];
      const side=stroke%2?1:-1;
      const angle=burst?i*2.4:w.yaw+side*1.48+(Math.random()-.5);
      const x=Math.sin(angle),z=Math.cos(angle);
      p.age=0;p.bubble=below&&!burst;
      p.pos.set(w.x+x*.32,lane.water+(p.bubble?-w.depth:.025),w.z+z*.32);
      p.v.set(x*(burst?1.7:.82),p.bubble?.8:1.1+Math.random()*(burst?2.25:1),z*(burst?1.7:.82));
    }
    let n=0;
    for(const p of particles){
      if(p.age>=1)continue;
      p.age+=dt;
      p.v.y-=dt*(p.bubble?-.44:9.81);
      p.pos.addScaledVector(p.v,dt);
      if(p.bubble?p.pos.y>lane.water:p.pos.y<lane.water-.04){p.age=1;continue;}
      const r=.032*(1-p.age);
      drops.setMatrixAt(n++,m.makeScale(r,r*(p.bubble?1:1.65),r).setPosition(p.pos));
    }
    drops.count=n;
    drops.instanceMatrix.needsUpdate=n>0;
  });
  return <>
    <primitive object={drops} frustumCulled={false} renderOrder={2}/>
    <mesh ref={overlay} frustumCulled={false} renderOrder={900}>
      <planeGeometry args={[2,2]}/>
      <shaderMaterial ref={filter} transparent depthTest={false} depthWrite={false} uniforms={veil}
        vertexShader="varying vec2 v;void main(){v=position.xy;gl_Position=vec4(v,0.,1.);}"
        fragmentShader={`varying vec2 v;uniform float amount,time;
          void main(){
            float u=v.x+.31*v.y;
            float beams=pow(.5+.5*sin(u*17.+time*.8+sin(u*9.-time*.5)),6.);
            float light=smoothstep(-.8,1.,v.y)*beams;
            gl_FragColor=vec4(vec3(.015,.35,.43)+vec3(.24,.34,.29)*light,
              amount*(.19+.14*dot(v,v)+.09*v.y+.12*light));
          }`}/>
    </mesh>
  </>;
}
