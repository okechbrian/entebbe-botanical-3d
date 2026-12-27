import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as T from 'three';
import type { Cycle } from '@/lib/adventure/cycle';

// A camera-centred sky keeps the sun, moon and clouds at infinity on long walks.
export function GardenSky({cycle}:{cycle:Cycle}){
  const dome=useRef<T.Mesh>(null);
  const initial=useMemo(()=>({
    sun:{value:new T.Vector3()},clockTime:{value:0},clouds:{value:0},
    day:{value:0},twilight:{value:0},rain:{value:0}
  }),[]);
  useFrame(({camera})=>{
    const uniforms=(dome.current!.material as T.ShaderMaterial).uniforms;
    const c=cycle.now;
    dome.current!.position.copy(camera.position);
    uniforms.sun.value.set(Math.cos(c.angle),c.elevation,-.15).normalize();
    uniforms.clockTime.value=c.seconds;
    uniforms.clouds.value=c.clouds;
    uniforms.day.value=c.daylight;
    uniforms.twilight.value=c.twilight;
    uniforms.rain.value=c.rain;
  });
  return <mesh ref={dome} renderOrder={-100}>
    <sphereGeometry args={[1000,48,24]}/>
    <shaderMaterial uniforms={initial} side={T.BackSide} depthWrite={false}
      vertexShader={`
        varying vec3 ray;
        void main(){
          ray=position;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`}
      fragmentShader={`
        varying vec3 ray;
        uniform vec3 sun;
        uniform float day,twilight,rain,clouds,clockTime;
        float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
        float noise(vec2 p){
          vec2 f=fract(p), i=floor(p);
          f=f*f*(3.-2.*f);
          return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
                     mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
        }
        void main(){
          vec3 d=normalize(ray);
          float up=max(0.,d.y);
          vec3 horizon=mix(vec3(.028,.052,.115),vec3(.76,.88,.98),day);
          horizon=mix(horizon,vec3(1.18,.44,.18),twilight*.85*(1.-rain*.65));
          vec3 top=mix(vec3(.003,.006,.032),vec3(.075,.34,.82),day);
          vec3 c=mix(horizon,top,smoothstep(0.,.76,up));
          vec2 star=d.xz/(1.+up)*360.;
          float speck=smoothstep(.994,1.,hash(floor(star)))*(1.-smoothstep(.04,.3,length(fract(star)-.5)));
          c+=vec3(speck*(1.-day)*(1.-clouds*.85)*smoothstep(.02,.22,up));
          float alignment=dot(d,sun);
          c+=vec3(1.,.64,.32)*(pow(max(0.,alignment),32.)*.7+smoothstep(.9993,.9996,alignment)*3.8)*(1.-rain*.88);
          c+=vec3(.69,.83,1.)*(pow(max(0.,-alignment),80.)*.29+smoothstep(.9991,.9994,-alignment)*1.8)*(1.-clouds*.8);
          vec2 p=d.xz/(up+.15)*2.3+clockTime*vec2(.022,.006);
          float base=noise(p)*.58+noise(p*2.3)*.28+noise(p*5.1)*.14;
          float billow=noise(p*3.1-clockTime*vec2(.015,0.));
          float cloud=smoothstep(.52-clouds*.4,.82-clouds*.34,base);
          vec3 cloudDark=mix(vec3(.04,.06,.10),vec3(.24,.29,.35),day);
          vec3 cloudLight=mix(vec3(.09,.12,.18),mix(vec3(.88,.91,.95),vec3(.52,.58,.64),rain),day);
          vec3 cloudCol=mix(cloudDark,cloudLight,smoothstep(.25,.78,billow*.6+base*.4));
          c=mix(c,cloudCol,cloud*smoothstep(-.02,.12,d.y)*.96);
          gl_FragColor=vec4(c,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`}/>
  </mesh>;
}
