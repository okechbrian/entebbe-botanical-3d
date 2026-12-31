import { waterHaze } from './lakeWaves';
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { lane, lakeDepth, shoreDistance } from '@/lib/character/crossing';
import { finds } from '@/lib/character/immersion';
import { useGardenSurfaces } from './useGardenSurfaces';
import { cichlid, marshClump, marshSites, rand, weatheredRock } from './coveNature';
import { useGardenStore } from '@/lib/store/useGardenStore';
import { useSwimmer } from './SwimContext';

const bed=(x:number,z:number)=>lane.water-lakeDepth(shoreDistance(x,z));
function grass(){
  const blades=[];
  for(let i=0;i<9;i++){
    const leaf=new T.PlaneGeometry(.1,1,2,7);
    const p=leaf.attributes.position;
    for(let j=0;j<p.count;j++){
      const h=p.getY(j)+.5;
      p.setXYZ(j,p.getX(j)*(1-h*h),h*(.6+rand(i)*.65),h*h*(.16+rand(i+13)*.34)+.04*Math.sin(h*7));
    }
    leaf.rotateY(i*2.4);
    leaf.computeVertexNormals();
    blades.push(leaf);
  }
  return mergeGeometries(blades)!;
}

export function CoveHabitat(){
  const w=useSwimmer();
  const {grit}=useGardenSurfaces();
  const level=useGardenStore(s=>s.hydrology.waterLevelY);
  const reeds=useMemo(()=>marshSites(level).map(({x,y,z,size},i)=>{
    const obj=new T.Object3D();
    obj.position.set(x,y,z);
    obj.rotation.y=i*2.4;
    obj.scale.setScalar(size);
    obj.updateMatrix();
    return {matrix:obj.matrix,color:new T.Color().setScalar(.77+rand(i)*.43)};
  }),[level]);
  const root=useRef<T.Group>(null),shoal=useRef<T.InstancedMesh>(null);
  const relics=useRef<T.Group>(null);
  const time=useMemo(()=>({value:0}),[]);
  const layout=useMemo(()=>{
    const stones=[],weeds=[];
    const obj=new T.Object3D();
    for(let i=0;i<440;i++){
      const x=-9+rand(i)*26,z=rand(i+987)*27-13.5;
      const d=shoreDistance(x,z);
      if(d<.12 || Math.abs(x-.5)<3.3 && Math.abs(z)<9)continue;
      const scale=.11+rand(i+20)**3*(d<2?1.15:.72);
      obj.position.set(x,bed(x,z)-.04,z);
      obj.rotation.set(.2*rand(i+411),i,.22*rand(i+12));
      obj.scale.set(scale,scale*.63,scale*.81);
      obj.updateMatrix();
      stones.push({matrix:obj.matrix.clone(),color:new T.Color().setHSL(.09+rand(i)*.14,.18,.23+rand(i+85)*.23)});
      if(d>.55 && i%2===0){
        obj.position.x+=.3;
        obj.rotation.set(0,i,0);
        obj.scale.setScalar(.5+rand(i+387)*.98);
        obj.updateMatrix();
        weeds.push({matrix:obj.matrix.clone(),color:new T.Color().setHSL(.19+rand(i)*.08,.52,.26+rand(i+81)*.2)});
      }
    }
    // Gravel shoals and short weed beds below the swimmer's reach.
    for(let i=0;i<620;i++){
      const patch=Math.floor(i/22);
      const x=(rand(504+patch)-.5)*11+rand(i+1004)*1.9;
      const z=(rand(722+patch)-.5)*14+rand(i+2204)*2.2;
      if(shoreDistance(x,z)<5.5)continue;
      const r=.04+.18*rand(i+3004)**3;
      obj.position.set(x,bed(x,z)+.095*Math.sin(x*2.1+z*.6)*Math.cos(z*2.7),z);
      obj.rotation.set(i*.06,i*2,.25);
      obj.scale.set(r*1.24,r*.63,r);
      obj.updateMatrix();
      stones.push({matrix:obj.matrix.clone(),color:new T.Color().setHSL(.1+rand(i+50)*.15,.19,.23+rand(i)*.36)});
      if(i%4===0){
        obj.rotation.set(0,i,.25);
        obj.scale.setScalar(.19+.25*rand(i+23));
        obj.updateMatrix();
        weeds.push({matrix:obj.matrix.clone(),color:new T.Color().setHSL(.19+rand(i+30)*.1,.46,.28+rand(i+69)*.17)});
      }
    }
    return {stones,weeds,fish:cichlid(),grass:grass(),rock:weatheredRock(),marsh:marshClump()};
  },[]);
  useFrame(({camera})=>{
    if(!root.current||!shoal.current||!relics.current)return;
    root.current.visible=Math.hypot(camera.position.x-lane.x,camera.position.z-lane.z)<48;
    if(!root.current.visible)return;
    time.value=w.time;
    const t=w.time;
    const c=Math.cos(lane.yaw),s=Math.sin(lane.yaw);
    const px=(w.x-lane.x)*c-(w.z-lane.z)*s,pz=(w.x-lane.x)*s+(w.z-lane.z)*c;
    const dummy=transform;
    for(let i=0;i<24;i++){
      const group=Math.floor(i/8),phase=t*(.33+.05*group)+group*2.1+i*.12;
      const x=(group===1?-1.1:2.1)+3.55*Math.sin(phase)+rand(i)*1.6;
      const z=5.1*Math.cos(phase)+rand(50+i)*2.6-1.3;
      const distance=Math.hypot(x-px,z-pz);
      const avoid=1-T.MathUtils.smoothstep(distance,.55,2.45);
      const dx=(x-px)*avoid,dz=(z-pz)*avoid;
      const fy=lane.water-.76-rand(77+i)*.86+.14*Math.sin(phase*4+i)-avoid*.28;
      const fx=Math.max(-4.65,x+dx),fz=T.MathUtils.clamp(z+dz,-6.5,6.5);
      dummy.position.set(fx,Math.max(fy,bed(fx,fz)+.29),fz);
      dummy.rotation.set(.09*Math.cos(phase*4+i),Math.atan2(3.55*Math.cos(phase)+dx*5,-5.1*Math.sin(phase)+dz*5)+.11*Math.sin(t*10+i),0);
      dummy.scale.setScalar(.66+rand(i+76)*.68);
      dummy.updateMatrix();
      shoal.current.setMatrixAt(i,dummy.matrix);
    }
    shoal.current.instanceMatrix.needsUpdate=true;
    relics.current.children.forEach((item,i)=>{
      item.visible=w.inside && !(w.found & (1<<i));
      item.position.y=lane.water-1.46+.09*Math.sin(t*2+i);
      item.rotation.y=t+i;
    });
  });
  const transform=useMemo(()=>new T.Object3D(),[]);
  const batch=(items:typeof layout.stones)=>(mesh:T.InstancedMesh|null)=>{
    if(!mesh)return;
    items.forEach(({matrix,color},i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color);});
    mesh.instanceMatrix.needsUpdate=true;
    if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
  };
  return <group ref={root}>
    <instancedMesh ref={batch(reeds)} args={[layout.marsh,undefined,reeds.length]}>
      <meshStandardMaterial vertexColors side={T.DoubleSide} roughness={.76} onBeforeCompile={shader=>{
        waterHaze(shader,level);
        shader.uniforms.wind=time;
        shader.vertexShader='uniform float wind;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
          #include <begin_vertex>
          float gust=wind*1.72+dot(instanceMatrix[3].xz,vec2(.67,.43));
          transformed.xz+=position.y*position.y*vec2(.031*sin(gust)+.013*cos(gust*2.4),.023*sin(gust*.71));
        `);
      }}/>
    </instancedMesh>
    <instancedMesh ref={batch(layout.stones)} args={[layout.rock,undefined,layout.stones.length]}>
      <meshStandardMaterial roughness={.76} bumpMap={grit} bumpScale={.06} onBeforeCompile={shader=>{
        waterHaze(shader,level);
        shader.vertexShader='varying vec3 mineral;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
          #include <begin_vertex>
          mineral=(instanceMatrix*vec4(position,1.)).xyz;
        `);
        shader.fragmentShader='varying vec3 mineral;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
          #include <map_fragment>
          vec2 stoneUV=mineral.xz+mineral.y*vec2(.82,.69);
          float chips=texture2D(bumpMap,stoneUV*1.7).r;
          float lichen=texture2D(bumpMap,stoneUV*.43).g;
          float strata=sin(31.*mineral.y+9.*mineral.x+5.*lichen+chips);
          float vein=smoothstep(.87,1.,strata)*smoothstep(.41,.76,chips);
          diffuseColor.rgb*=.18+.96*chips+.49*lichen;
          diffuseColor.rgb+=vec3(.15,.13,.10)*vein;
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.071,.115,.043),smoothstep(.54,.82,lichen)*.72);
        `);
      }}/>
    </instancedMesh>
    <instancedMesh ref={batch(layout.weeds)} args={[layout.grass,undefined,layout.weeds.length]}>
      <meshStandardMaterial side={T.DoubleSide} onBeforeCompile={shader=>{
        waterHaze(shader,level);
        shader.uniforms.sway=time;
        shader.vertexShader='uniform float sway;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
          #include <begin_vertex>
          transformed.x+=.17*position.y*position.y*sin(sway*1.4+instanceMatrix[3].x+position.y);
        `);
      }}/>
    </instancedMesh>
    <instancedMesh ref={shoal} args={[layout.fish,undefined,24]} frustumCulled={false}>
      <meshStandardMaterial vertexColors side={T.DoubleSide} roughness={.31} metalness={.14} emissive="#163930" emissiveIntensity={.22}
        onBeforeCompile={shader=>{
        waterHaze(shader,level);
          shader.uniforms.tailBeat=time;
          shader.vertexShader='uniform float tailBeat;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
            #include <begin_vertex>
            float beat=tailBeat*10.+instanceMatrix[3].x;
            float flex=smoothstep(-.12,.39,-position.z);
            float bend=flex*.084*sin(beat+position.z*9.);
            transformed.x+=bend;
            transformed.z+=abs(bend)*.16;
            transformed.y+=smoothstep(.073,.11,abs(position.x))*.023*cos(beat*.63);
          `);
        }}/>
    </instancedMesh>
    <group ref={relics}>
      {finds.map(({x,z,name},i)=><group key={name} position={[x,-1.46,z]}>
        <mesh rotation-x={Math.PI/2}><torusGeometry args={[.39,.016,6,36]}/><meshBasicMaterial color="#ffe68b"/></mesh>
        <mesh rotation-x={.7}>
          {i===0?<torusKnotGeometry args={[.125,.057,48,8,2,3]}/>:i===1?<cylinderGeometry args={[.22,.22,.07,24]}/>:<icosahedronGeometry args={[.2]}/>}
          <meshStandardMaterial color="#ffd889" emissive="#fc931f" emissiveIntensity={.68} metalness={.42}/>
        </mesh>
        {i===1&&<mesh rotation-x={.7} position={[0,.05,.04]}><octahedronGeometry args={[.17]}/><meshBasicMaterial color="#923626"/></mesh>}
      </group>)}
    </group>
  </group>;
}
