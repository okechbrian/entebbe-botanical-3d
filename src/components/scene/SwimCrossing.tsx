import { covePlane,waterHaze } from './lakeWaves';
import { useFrame } from '@react-three/fiber';
import { useSwimmer } from './SwimContext';
import { useMemo, useRef, useEffect } from 'react';
import * as T from 'three';
import { CoveHabitat } from './CoveHabitat';
import { useGardenStore } from '@/lib/store/useGardenStore';
import { useGardenSurfaces } from './useGardenSurfaces';
import { lane, bank, shoreDistance, lakeBed, surgeLift, toWorld } from '@/lib/character/crossing';
import { gardensGIS } from '@/lib/gis/data';
import { sampleElevation } from '@/lib/gis/projection';
import { FloatingLilies } from './FloatingLilies';
import { waterOptics } from './waterOptics';
import { WaterSurface } from './WaterSurface';

export function SwimCrossing() {
  const surface=useMemo(covePlane,[]);
  useEffect(()=>()=>surface.dispose(),[surface]);
  const view=useMemo(waterOptics,[]);
  useEffect(()=>()=>view.dispose(),[view]);
  const level=useGardenStore(s=>s.hydrology.waterLevelY);
  const w=useSwimmer();
  const {grit}=useGardenSurfaces();
  const time=useMemo(()=>({value:0}),[]);
  useFrame(()=>{time.value=w.time;});
  const width=bank.right-bank.left,center=(bank.right+bank.left)/2;
  const bed=useMemo(()=>{
    const g=new T.PlaneGeometry(width,bank.end*2,156,144);
    g.rotateX(-Math.PI/2);
    g.translate(center,0,0);
    const pos=g.attributes.position;
    const colors=new Float32Array(pos.count*3);
    const color=new T.Color(),dry=new T.Color(0x627133),silt=new T.Color(0x658378);
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i),z=pos.getZ(i);
      const p=toWorld(x,z),d=shoreDistance(x,z);
      const ground=sampleElevation(p.x,p.z,gardensGIS.elevationGrid)+.1;
      const grain=Math.sin(x*2.1+z*.6)*Math.cos(z*2.7)+.5*Math.sin(x*5.-z*3.);
      const rough=T.MathUtils.smoothstep(d,3,6);
      pos.setY(i,lakeBed(d,ground)+surgeLift(d,level)+rough*.095*grain);
      color.set(0xc9a674)
        .lerp(dry,T.MathUtils.smoothstep(-d+grain*.37,.5,4))
        .lerp(silt,T.MathUtils.smoothstep(d+grain*.3,0,3.8));
      color.multiplyScalar(.85+grain*.14+.08*Math.sin(i*2.3)).toArray(colors,i*3);
      g.attributes.uv.setXY(i,x*.38,z*.38);
    }
    g.setAttribute('color',new T.BufferAttribute(colors,3));
    g.computeVertexNormals();
    return g;
  },[width,center,level]);
  useEffect(()=>()=>bed.dispose(),[bed]);
  return <><Spray/><group position={[lane.x,0,lane.z]} rotation-y={lane.yaw}>
    <mesh geometry={bed} receiveShadow>
      <meshStandardMaterial vertexColors bumpMap={grit} bumpScale={.085} roughness={.88}
        onBeforeCompile={shader=>{
          waterHaze(shader,level);
          shader.uniforms.lakeTime=time;
          shader.uniforms.waterY={value:level};
          shader.vertexShader='varying vec3 bedPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',
            '#include <begin_vertex>\n bedPoint=position;');
          shader.fragmentShader='varying vec3 bedPoint;uniform float lakeTime,waterY;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
            #include <map_fragment>
            vec2 q=bedPoint.xz;
            q+=.34*vec2(sin(q.y*1.67+lakeTime*.35)+cos(q.x*2.3-q.y),cos(q.x*1.12+lakeTime*.61)+sin(q.y*2.55));
            float a=sin(q.x*4.+sin(q.y*3.+lakeTime)+lakeTime*.65);
            float b=cos(q.y*5.+sin(q.x*2.-lakeTime)-lakeTime*.78);
            float caustic=pow(max(0.,1.-abs(a+b)),8.);
            float wet=smoothstep(-.15,1.,waterY-bedPoint.y);
            float grain=texture2D(bumpMap,vBumpMapUv).r;
            float mottling=texture2D(bumpMap,vBumpMapUv*.3).g;
            diffuseColor.rgb*=.29+.81*grain+.45*mottling;
            diffuseColor.rgb*=mix(vec3(1.),vec3(.39,.74,.78),wet);
            totalEmissiveRadiance+=wet*(vec3(.014,.074,.06)*(.38+grain*1.1)+caustic*vec3(.05,.12,.09));
          `);
        }}/>
    </mesh>
    <mesh geometry={surface} onBeforeRender={view.capture} position={[center,level,0]} rotation-x={-Math.PI/2}>
      <WaterSurface kind="cove" view={view}/>
    </mesh>
    <group position-y={level-lane.water}>
      <FloatingLilies/>
      <CoveHabitat/>
    </group>
  </group></>;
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
    veil.amount.value=w.blend*T.MathUtils.smoothstep(w.level-camera.position.y,-.05,.38);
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
      p.pos.set(w.x+x*.32,w.level+(p.bubble?-w.depth:.025),w.z+z*.32);
      p.v.set(x*(burst?1.7:.82),p.bubble?.8:1.1+Math.random()*(burst?2.25:1),z*(burst?1.7:.82));
    }
    let n=0;
    for(const p of particles){
      if(p.age>=1)continue;
      p.age+=dt;
      p.v.y-=dt*(p.bubble?-.44:9.81);
      p.pos.addScaledVector(p.v,dt);
      if(p.bubble?p.pos.y>w.level:p.pos.y<w.level-.04){p.age=1;continue;}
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
              amount*(.065+.105*dot(v,v)+.045*v.y+.12*light));
          }`}/>
    </mesh>
  </>;
}
