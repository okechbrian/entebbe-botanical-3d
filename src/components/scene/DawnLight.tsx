import { createSunTracker } from './GardenLight';
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as T from 'three';
import type { Cycle } from '@/lib/adventure/cycle';
import { habitatMix } from '@/lib/adventure/atmosphere';
import { useGardenStore } from '@/lib/store/useGardenStore';

// A compact moving shadow frustum preserves leaf and limb detail over the
// entire peninsula. Snap its centre to limit shimmer as the camera follows.
export function DawnLight({cycle}:{cycle:Cycle}){
  const sun=useRef<T.DirectionalLight>(null),fill=useRef<T.HemisphereLight>(null);
  const lantern=useRef<T.PointLight>(null);
  const target=useMemo(()=>new T.Object3D(),[]);
  const color=useMemo(()=>new T.Color(),[]);
  const track=useMemo(createSunTracker,[]);
  const offset=useMemo(()=>new T.Vector3(),[]);
  const quality=useGardenStore(s=>s.quality);
  const size=quality==='ultra'?2048:quality==='high'?1024:512;
  useFrame(({scene,camera},delta)=>{
    const {currentZoneId}=useGardenStore.getState();
    const c=cycle.now;
    const env=habitatMix(currentZoneId,Infinity,Infinity,false);
    const night=1-c.daylight;
    lantern.current!.position.copy(camera.position);
    lantern.current!.intensity=night*15;
    const key=sun.current!,sky=fill.current!;
    const t=1-Math.exp(-Math.min(.1,delta)*1.4);
    sky.intensity+=(env.fill*(1-.54*night-.15*c.rain)-sky.intensity)*t;
    sky.color.lerp(color.set(c.night?'#94baff':c.rain>.2?'#bed2ee':env.sky),t);
    sky.groundColor.lerp(color.set(c.night?'#394764':c.rain>.2?'#646f63':
      currentZoneId==='rainforest'?'#828661':'#aa8966'),t);
    key.color.lerp(color.set(c.night?'#a3caff':c.clouds>.6?'#edf3ff':c.twilight>.18?'#ffad65':'#ffe5bb'),t);
    key.intensity+=(env.sun*(.33+.67*c.daylight)*(1-.35*c.clouds-.28*c.rain)-key.intensity)*t;
    if(scene.fog instanceof T.FogExp2){
      const density=env.density+.004*c.rain+.018*c.mist;
      scene.fog.density+=(density-scene.fog.density)*t;
      scene.fog.color.lerp(color.set(c.night?'#192948':c.rain>.2?'#9aadb4':c.twilight>.2?'#edb58b':env.mist),t);
    }
    const sign=c.night?-1:1;
    offset.set(sign*Math.cos(c.angle)*46,16+Math.abs(c.elevation)*38,-sign*10);
    track(key,camera,offset,key.castShadow?size:0);
  });
  return <>
    <primitive object={target}/>
    <pointLight ref={lantern} distance={14} decay={1.3} color="#ffe1ae" intensity={0}/>
    <hemisphereLight ref={fill} args={['#ffefdb','#9b8864',1.6]}/>
    <directionalLight color="#dcf3ff" position={[-6,7,5]} intensity={.31}/>
    <directionalLight key={size} ref={sun} target={target} castShadow={quality !== 'balanced'}
      position={[36,34,-12]} color="#ffe1aa" intensity={2.5}
      shadow-mapSize-width={size} shadow-mapSize-height={size}
      shadow-camera-left={-21} shadow-camera-right={21}
      shadow-camera-bottom={-21} shadow-camera-top={21}
      shadow-camera-near={1} shadow-camera-far={108}
      shadow-normalBias={.034} shadow-bias={-.00028} shadow-radius={2}/>
  </>;
}
