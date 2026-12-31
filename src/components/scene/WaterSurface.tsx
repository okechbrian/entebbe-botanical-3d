import { swellVertex } from './lakeWaves';
import { useCoveCutout } from './useCoveCutout';
import { opticalInputs, opticalMix, type waterOptics } from './waterOptics';
import { useSwimmer } from './SwimContext';
import { CycleContext } from './CycleContext';
import { useContext, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as T from 'three';
import { useGardenStore } from '@/lib/store/useGardenStore';

// Crossed waves in world metres: no change to the terrain, collision surface
// or lake gauge. The two short wavelengths fade out towards the horizon.
export function WaterSurface({kind,view}:{kind:'lake'|'stream'|'pool'|'cove';view?:ReturnType<typeof waterOptics>}){
  const cut=useCoveCutout();
  const cycle=useContext(CycleContext);
  const water=useSwimmer();
  const pool=kind==='cove'||kind==='pool';
  const cove=kind==='cove';
  const lake=kind==='lake';
  const measuredRain=useGardenStore(s=>s.weather==='rain');
  const rain=cycle?cycle.now.weather==='Rain':measuredRain;
  const surge=useGardenStore(s=>s.hydrology.lakeSurgeCm>=45);
  const uniforms=useMemo(()=>({
    swimmerXZ:{value:new T.Vector2()},headingXZ:{value:new T.Vector2()},wakePower:{value:0},impact:{value:0},
    lightDir:{value:new T.Vector3(36,34,-12)},sunLevel:{value:1},waterTime:{value:0},chop:{value:1},scaleWave:{value:lake?1:kind==='stream'?2.6:3.4}
  }),[lake,kind]);
  useFrame((_,dt)=>{
    if(pool && water){
      dt=water.dt;
      uniforms.swimmerXZ.value.set(water.x,water.z);
      uniforms.headingXZ.value.set(Math.sin(water.yaw),Math.cos(water.yaw));
      uniforms.wakePower.value=water.blend*(1-water.depth)*(.26+.74*Math.min(1,water.speed/2.5));
      uniforms.impact.value=water.entry;
    }
    if(cycle){
      const c=cycle.now;
      uniforms.lightDir.value.set(Math.cos(c.angle),c.elevation,-.15).multiplyScalar(c.night?-1:1);
      uniforms.sunLevel.value=.09+c.daylight*.91;
    }
    if(cove)uniforms.waterTime.value=water.time;
    else uniforms.waterTime.value+=Math.min(.1,dt)*(kind==='stream'?1.55:1);
    uniforms.chop.value=T.MathUtils.damp(uniforms.chop.value,rain?1.7:surge?1.32:1,2,dt);
  });
  const waves=useMemo(()=> (s:Parameters<T.MeshStandardMaterial['onBeforeCompile']>[0])=>{
    Object.assign(s.uniforms,uniforms);
    const wake=pool?`
      uniform vec2 swimmerXZ,headingXZ;
      uniform float wakePower,impact;
      float ripple(vec2 pos,float t){
        vec2 v=pos-swimmerXZ;
        float behind=-dot(v,headingXZ);
        float width=abs(dot(v,vec2(-headingXZ.y,headingXZ.x)));
        float r=length(v);
        float crest=width-.32-.39*behind;
        float trail=smoothstep(-.45,.55,behind)*exp(-3.8*abs(crest)-.48*max(behind,0.));
        float ring=r-(1.-impact)*2.8;
        return wakePower*(.125*trail*cos(crest*10.+sin(t*6.))+.058*sin(r*9.-t*7.)*exp(-1.2*r))
          +.16*impact*cos(ring*9.)*exp(-4.*abs(ring));
      }\n`:'';
    s.vertexShader=wake+(pool?'uniform float waterTime;':'')+'varying vec3 waterPos;\n'+s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nwaterPos=(modelMatrix*vec4(transformed,1.)).xyz;'+
      (pool?'transformed.z+=ripple(waterPos.xz,waterTime);':''));
    if(cove){
      s.vertexShader='attribute float shoreWeight; varying vec2 swellSlope; varying float bankWeight;\n'+s.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vec2 localSlope=vec2(0.);
        ${swellVertex}
        swellSlope=mat2(modelMatrix[0].xz,-modelMatrix[1].xz)*localSlope;
        bankWeight=shoreWeight;
      `);
      s.fragmentShader='varying vec2 swellSlope; varying float bankWeight;\n'+s.fragmentShader;
    }
    s.fragmentShader=wake+s.fragmentShader;
    s.fragmentShader='varying vec3 waterPos; uniform vec3 lightDir; uniform float sunLevel,waterTime,chop,scaleWave;\n'+s.fragmentShader
      .replace('#include <normal_fragment_maps>',`
        vec2 q=waterPos.xz*scaleWave;
        vec3 eyeDir=normalize(cameraPosition-waterPos);
        float detail=1.-smoothstep(15.,110.,length(cameraPosition-waterPos));
        float a=dot(q,vec2(1.7,.9))-waterTime*1.72;
        float b=dot(q,vec2(-.6,3.4))+waterTime*2.03+.45*sin(a);
        vec2 gradient=vec2(.065,.034)*cos(a)+vec2(-.018,.072)*cos(b);
        gradient+=detail*(vec2(.048,-.028)*sin(dot(q,vec2(6.,-3.5))+waterTime*3.2+sin(b))+
          vec2(.012,.04)*sin(dot(q,vec2(4.,13.))+waterTime*4.6+cos(a)));
        ${cove?'gradient=gradient*(.2+.33*bankWeight)+swellSlope;':''}
        ${pool?`
        float crest=ripple(waterPos.xz,waterTime);
        gradient+=(vec2(ripple(waterPos.xz+vec2(.03,0.),waterTime),ripple(waterPos.xz+vec2(0.,.03),waterTime))-crest)/.03;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.78,.96,.94),smoothstep(.023,.094,crest));
        `:''}
        vec3 surfaceNormal=normalize(vec3(-gradient.x*chop,1.,-gradient.y*chop));
        ${pool?'if(!gl_FrontFacing)surfaceNormal=-surfaceNormal;':''}
        normal=normalize(mat3(viewMatrix)*surfaceNormal);
        float grazing=pow(1.-clamp(dot(eyeDir,surfaceNormal),0.,1.),3.);
        float glint=pow(max(0.,dot(reflect(-eyeDir,surfaceNormal),normalize(lightDir))),92.);
        vec3 skyTint=mix(vec3(.42,.68,.81),vec3(.13,.26,.34),clamp(chop-1.,0.,1.));
        totalEmissiveRadiance+=skyTint*sunLevel*(.055+.52*grazing)+mix(vec3(.4,.6,1.),vec3(1.,.83,.48),sunLevel)*glint*2.4/chop;
        diffuseColor.rgb*=.92+.12*sin(a)+.08*cos(b);
      `);
    if(pool)s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
      if(!gl_FrontFacing){
        outgoingLight=mix(vec3(.028,.23,.26),vec3(.23,.62,.59),.48+.21*sin(a)+.18*cos(b));
        diffuseColor.a=.89;
      }
      #include <opaque_fragment>
    `);
    if(lake)cut(s);
    if(view){
      Object.assign(s.uniforms,view.uniforms);
      s.fragmentShader=opticalInputs+s.fragmentShader.replace('#include <dithering_fragment>',
        '#include <dithering_fragment>\n'+opticalMix);
    }
  },[uniforms,pool,view,lake,cut,cove]);
  return <meshStandardMaterial onBeforeCompile={waves} customProgramCacheKey={()=>view?'refractedCove3':pool?'poolWake1':lake?'inletLake':'lakeWave1'} forceSinglePass={pool} side={pool?T.DoubleSide:T.FrontSide}
    color={rain||surge?'#22505c':lake?'#116379':kind==='cove'?'#268385':'#24695d'}
    roughness={rain?.32:.21} metalness={.12} transparent={!lake} opacity={lake?1:pool?.73:.88}/>;
}
