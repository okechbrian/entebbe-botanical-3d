import { CycleContext } from './CycleContext';
import { useContext, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as T from 'three';
import { useGardenStore } from '@/lib/store/useGardenStore';

// Crossed waves in world metres: no change to the terrain, collision surface
// or lake gauge. The two short wavelengths fade out towards the horizon.
export function WaterSurface({kind}:{kind:'lake'|'stream'|'pool'}){
  const cycle=useContext(CycleContext);
  const lake=kind==='lake';
  const measuredRain=useGardenStore(s=>s.weather==='rain');
  const rain=cycle?cycle.now.weather==='Rain':measuredRain;
  const surge=useGardenStore(s=>s.hydrology.lakeSurgeCm>=45);
  const uniforms=useMemo(()=>({
    lightDir:{value:new T.Vector3(36,34,-12)},sunLevel:{value:1},waterTime:{value:0},chop:{value:1},scaleWave:{value:lake?1:kind==='stream'?2.6:3.4}
  }),[lake,kind]);
  useFrame((_,dt)=>{
    if(cycle){
      const c=cycle.now;
      uniforms.lightDir.value.set(Math.cos(c.angle),c.elevation,-.15).multiplyScalar(c.night?-1:1);
      uniforms.sunLevel.value=.09+c.daylight*.91;
    }
    uniforms.waterTime.value+=Math.min(.1,dt)*(kind==='stream'?1.55:1);
    uniforms.chop.value=T.MathUtils.damp(uniforms.chop.value,rain?1.7:surge?1.32:1,2,dt);
  });
  const waves=useMemo(()=> (s:Parameters<T.MeshStandardMaterial['onBeforeCompile']>[0])=>{
    Object.assign(s.uniforms,uniforms);
    s.vertexShader='varying vec3 waterPos;\n'+s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nwaterPos=(modelMatrix*vec4(transformed,1.)).xyz;');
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
        vec3 surfaceNormal=normalize(vec3(-gradient.x*chop,1.,-gradient.y*chop));
        normal=normalize(mat3(viewMatrix)*surfaceNormal);
        float grazing=pow(1.-clamp(dot(eyeDir,surfaceNormal),0.,1.),3.);
        float glint=pow(max(0.,dot(reflect(-eyeDir,surfaceNormal),normalize(lightDir))),92.);
        vec3 skyTint=mix(vec3(.42,.68,.81),vec3(.13,.26,.34),clamp(chop-1.,0.,1.));
        totalEmissiveRadiance+=skyTint*sunLevel*(.055+.52*grazing)+mix(vec3(.4,.6,1.),vec3(1.,.83,.48),sunLevel)*glint*2.4/chop;
        diffuseColor.rgb*=.92+.12*sin(a)+.08*cos(b);
      `);
  },[uniforms]);
  return <meshStandardMaterial onBeforeCompile={waves}
    color={rain||surge?'#22505c':lake?'#116379':kind==='pool'?'#268385':'#24695d'}
    roughness={rain?.32:.21} metalness={.12} transparent={!lake} opacity={lake?1:.88}/>;
}
