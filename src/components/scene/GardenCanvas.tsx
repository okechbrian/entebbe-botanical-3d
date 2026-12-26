'use client';

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas } from '@react-three/fiber';
import { Sky } from '@react-three/drei';
import { EffectComposer, Bloom, Vignette } from '@react-three/postprocessing';
import { GardenSky } from './GardenSky';
import type { Cycle } from '@/lib/adventure/cycle';
import { CycleContext } from './CycleContext';
import { DawnLight } from './DawnLight';
import { TerrainAndShore } from './TerrainAndShore';
import { ParkLandmarks } from './ParkLandmarks';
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
  const dpr: [number, number] = children
    ? [1, 1.25]
    : quality === 'ultra'
      ? [1, 1.75]
      : quality === 'high'
        ? [1, 1.25]
        : [1, 1];
  const isRain = weather === 'rain';

  return (
    <Canvas
      shadows={children?'soft':isUltra}
      dpr={dpr}
      camera={{
        fov: children ? 64 : 56,
        near: children ? 0.05 : 0.25,
        far: 1600,
        position: [-226, 6, -28],
      }}
      gl={{
        antialias: quality !== 'balanced',
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: isRain ? 0.88 : atm.isNight ? 1.12 : timeOfDay === 'sunset' ? 1.1 : 1.05,
        powerPreference: 'high-performance',
      }}
      className="h-full w-full"
    >
      {/* Equatorial Sky & Atmospheric Fog */}
      <CycleContext.Provider value={cycle}>
      {cycle?<GardenSky cycle={cycle}/>:<Sky
        distance={4500}
        sunPosition={atm.sunPosition}
        turbidity={isRain ? 12 : atm.turbidity}
        rayleigh={isRain ? 0.6 : atm.rayleigh}
      />}
      <fogExp2
        attach="fog"
        args={
          children
            ? ['#c2d9cf', 0.008]
            : [isRain ? '#697b7a' : atm.fogColor, isRain ? atm.fogDensity + 0.0014 : atm.fogDensity]
        }
      />

      {/* Equatorial Sunlight + Forest Fill */}
      {cycle ? <DawnLight cycle={cycle}/> : <>
      <hemisphereLight
        args={[isRain ? '#94a3b8' : atm.hemiSky, atm.hemiGround, isRain ? 0.65 : atm.hemiIntensity]}
      />
      <directionalLight
        position={atm.lightPosition}
        intensity={isRain ? atm.sunIntensity * 0.45 : atm.sunIntensity}
        color={isRain ? '#cbd5e1' : atm.sunColor}
        castShadow={isUltra}
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-near={10}
        shadow-camera-far={900}
        shadow-camera-left={-380}
        shadow-camera-right={420}
        shadow-camera-top={420}
        shadow-camera-bottom={-420}
        shadow-bias={-0.0005}
      />
      </>}

      {/* Adaptive FPS Governor & On-Demand Postcard Snapshot */}
      <FPSGovernor />

      {/* World Layers */}
      <TerrainAndShore adventure={Boolean(children)} shower={cycle?.now.weather==='Rain'}/>
      <ParkLandmarks />
      <FloodHazards3D />
      <RouteGuidanceRibbon />
      <BotanicalFoliage adventure={Boolean(children)} />
      <WeatherAndShoreEffects />
      <RunnerEntities collectedSeedIds={collectedSeedIds} />
      {children ?? <ExplorerCharacter collectedSeedIds={collectedSeedIds} />}
      <group visible={!solo}><RemotePlayers /></group>
      <InteractiveMarkers />

      {/* Multi-Pass Bloom & Vignette strictly on Ultra preset for 60 FPS mobile/laptop speed */}
      {!children && isUltra && (
        <EffectComposer>
          <Bloom
            intensity={timeOfDay === 'sunset' ? 0.5 : 0.32}
            luminanceThreshold={0.82}
            luminanceSmoothing={0.25}
          />
          <Vignette eskil={false} offset={0.22} darkness={0.35} />
        </EffectComposer>
      )}
      </CycleContext.Provider>
    </Canvas>
  );
}
