'use client';
import { floorMap } from '@/lib/geometry/forestFloor';

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { compactDisplay } from '@/lib/character/compactDisplay';
import { Canvas } from '@react-three/fiber';
import { Sky } from '@react-three/drei';
import { EffectComposer, Bloom, Vignette } from '@react-three/postprocessing';
import { GardenSky } from './GardenSky';
import type { Cycle } from '@/lib/adventure/cycle';
import { CycleContext } from './CycleContext';
import { TrailSun, GardenReflections } from './GardenLight';
import { DawnLight } from './DawnLight';
import { swimmer } from '@/lib/character/immersion';
import { SwimContext, DiveControl } from './SwimContext';
import { SwimCrossing } from './SwimCrossing';
import { TerrainAndShore } from './TerrainAndShore';
import { ParkLandmarks } from './ParkLandmarks';
import { UgandanWildlife3D } from './UgandanWildlife3D';
import { FloodHazards3D } from './FloodHazards3D';
import { BotanicalFoliage } from './BotanicalFoliage';
import { ExplorerCharacter } from './ExplorerCharacter';
import { RunnerEntities } from './RunnerEntities';
import { InteractiveMarkers } from './InteractiveMarkers';
import { WeatherAndShoreEffects } from './WeatherAndShoreEffects';
import { RouteGuidanceRibbon } from './RouteGuidanceRibbon';
import { RemotePlayers } from './RemotePlayers';
import { FPSGovernor } from './FPSGovernor';
import { useGardenStore } from '@/lib/store/useGardenStore';
import { computeEntebbeAtmosphere } from '@/lib/weather/entebbeSolar';

export function GardenCanvas({ children, cycle=null, solo=false }: { solo?:boolean; children?: React.ReactNode; cycle?:Cycle|null }) {
  // Set MSAA when the context is created. Switching it later requires
  // rebuilding WebGL and re-uploading the entire garden.
  const [floor]=useState(floorMap);
  useEffect(()=>()=>floor.dispose(),[floor]);
  const [water]=useState(swimmer);
  const log=useRef<HTMLOutputElement>(null);
  const dive=useRef<HTMLButtonElement>(null);
  const [compact] = useState(compactDisplay);
  const runner=useGardenStore(s=>s.mode==='runner');
  const live = useGardenStore(s=>s.mode==='tour' && s.gpsMode==='live');
  const quality = useGardenStore((s) => s.quality);
  // Adventure uses its own clock; the guided tour retains Entebbe time.
  const timeOfDay = useGardenStore((s) => children ? 'morning' : s.timeOfDay);
  const weather = useGardenStore((s) => s.weather);
  const [clockTick, setClockTick] = useState(0);
  const collectedSeedIds = useRef<Set<string>>(new Set());

  // Refresh real Entebbe equatorial sun arc every 60 seconds when in Live EAT mode
  useEffect(() => {
    if (timeOfDay !== 'live_entebbe') return;
    const id = window.setInterval(() => setClockTick((c) => c + 1), 60_000);
    return () => window.clearInterval(id);
  }, [timeOfDay]);

  void clockTick;
  const atm = computeEntebbeAtmosphere(timeOfDay, new Date());
  const isUltra = quality === 'ultra';
  const maxDpr = compact || quality === 'balanced' ? 1 : isUltra && !children ? 1.75 : 1.25;
  const isRain = weather === 'rain';

  return (
    <><output hidden ref={log} aria-live="polite" style={runner?{right:12,top:'25%',left:'auto',translate:'none',transform:'none'}:undefined} className="pointer-events-none fixed left-1/2 top-[25%] z-30 -translate-x-1/2 whitespace-nowrap rounded-full bg-teal-950/90 px-3 py-1 text-xs font-semibold text-amber-100"/>
    <button type="button" ref={dive} hidden className="fixed right-3 top-[36%] z-40 rounded-full border border-cyan-100/60 bg-teal-950/90 px-4 py-3 text-sm font-bold text-white shadow-lg" onPointerDown={e=>e.stopPropagation()}>↓ Dive · U</button>
    <Canvas
      shadows={quality !== 'balanced' ? 'soft' : false}
      dpr={[1, maxDpr]}
      camera={{
        fov: children ? 64 : 56,
        near: children ? 0.05 : 0.25,
        far: 1600,
        position: [-226, 6, -28],
      }}
      gl={{
        antialias: !compact && quality !== 'balanced',
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: isRain ? 0.88 : atm.isNight ? 1.12 : timeOfDay === 'sunset' ? 1.1 : 1.05,
        powerPreference: 'high-performance',
      }}
      className="h-full w-full"
    >
      {/* Equatorial Sky & Atmospheric Fog */}
      <SwimContext.Provider value={water}>
      {!live && <DiveControl button={dive} log={log}/>}
      <CycleContext.Provider value={cycle}>
      {cycle ? (
        <GardenSky cycle={cycle} />
      ) : (
        <>
          <Sky
            distance={4500}
            sunPosition={atm.sunPosition}
            turbidity={isRain ? 10 : atm.turbidity}
            rayleigh={isRain ? 0.45 : atm.rayleigh}
          />
          {isRain && (
            <mesh renderOrder={-50}>
              <sphereGeometry args={[1250, 32, 16]} />
              <shaderMaterial
                side={THREE.BackSide}
                transparent
                depthWrite={false}
                uniforms={{ uNight: { value: atm.isNight ? 1 : 0 } }}
                vertexShader={`varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`}
                fragmentShader={`varying vec3 vDir; uniform float uNight;
                  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
                  float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
                  void main(){
                    float h = max(0.0, vDir.y);
                    vec2 uv = vDir.xz / (h + 0.22) * 2.2;
                    float n = noise(uv) * 0.6 + noise(uv * 2.4) * 0.28 + noise(uv * 5.2) * 0.12;
                    vec3 dark = mix(vec3(0.24, 0.30, 0.36), vec3(0.04, 0.06, 0.09), uNight);
                    vec3 light = mix(vec3(0.52, 0.59, 0.65), vec3(0.09, 0.12, 0.17), uNight);
                    vec3 col = mix(dark, light, smoothstep(0.25, 0.82, n));
                    float alpha = smoothstep(-0.02, 0.14, vDir.y) * 0.92;
                    gl_FragColor = vec4(col, alpha);
                  }`}
              />
            </mesh>
          )}
        </>
      )}
      <fogExp2
        attach="fog"
        args={
          children
            ? ['#c2d9cf', 0.008]
            : [
                isRain ? (atm.isNight ? '#0e1724' : '#6e8091') : atm.fogColor,
                isRain ? atm.fogDensity + 0.0018 : atm.fogDensity,
              ]
        }
      />

      <GardenReflections cycle={cycle} night={atm.isNight} sunset={timeOfDay === 'sunset'} rain={isRain} />
      {/* Equatorial Sunlight + Forest Fill */}
      {cycle ? <DawnLight cycle={cycle}/> : <>
      <hemisphereLight
        args={[isRain ? '#8da1b5' : atm.hemiSky, atm.isNight ? atm.hemiGround : isRain ? '#626f69' : '#978361',
          atm.isNight ? atm.hemiIntensity : isRain ? 1.26 : atm.hemiIntensity * 1.42]}
      />
      <TrailSun
        offset={atm.lightPosition}
        intensity={isRain ? atm.sunIntensity * 0.38 : atm.sunIntensity}
        color={isRain ? '#c8d7e6' : atm.sunColor}
        size={isUltra ? 2048 : quality === 'high' ? 1024 : 0}
      />
      </>}

      {/* Adaptive FPS Governor & On-Demand Postcard Snapshot */}
      <FPSGovernor />

      {/* World Layers */}
      <TerrainAndShore floor={floor} adventure={Boolean(children)} shower={isRain || cycle?.now.weather==='Rain'}/>
      {!live && <SwimCrossing />}
      <ParkLandmarks />
      <FloodHazards3D />
      <RouteGuidanceRibbon />
      <BotanicalFoliage floor={floor} adventure={Boolean(children)} />
      <UgandanWildlife3D sun={atm.lightPosition} isNight={atm.isNight} isRain={isRain} />
      <WeatherAndShoreEffects />
      <RunnerEntities collectedSeedIds={collectedSeedIds} />
      {children ?? <ExplorerCharacter collectedSeedIds={collectedSeedIds} />}
      <group visible={!solo}><RemotePlayers /></group>
      <InteractiveMarkers />

      {/* Luminous Backlit Mist Bloom & Vignette on High and Ultra desktop presets */}
      {!compact && !children && quality !== 'balanced' && (
        <EffectComposer>
          <Bloom
            intensity={timeOfDay === 'sunset' ? 0.56 : 0.42}
            luminanceThreshold={0.76}
            luminanceSmoothing={0.28}
          />
          <Vignette eskil={false} offset={0.22} darkness={0.32} />
        </EffectComposer>
      )}
      </CycleContext.Provider>
      </SwimContext.Provider>
    </Canvas></>
  );
}
