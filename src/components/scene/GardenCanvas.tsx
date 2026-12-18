'use client';

import { useRef } from 'react';
import * as THREE from 'three';
import { Canvas } from '@react-three/fiber';
import { Sky } from '@react-three/drei';
import { EffectComposer, Bloom, Vignette } from '@react-three/postprocessing';
import { TerrainAndShore } from './TerrainAndShore';
import { BotanicalFoliage } from './BotanicalFoliage';
import { ExplorerCharacter } from './ExplorerCharacter';
import { RunnerEntities } from './RunnerEntities';
import { InteractiveMarkers } from './InteractiveMarkers';
import { WeatherAndShoreEffects } from './WeatherAndShoreEffects';
import { RouteGuidanceRibbon } from './RouteGuidanceRibbon';
import { useGardenStore, type TimeOfDay } from '@/lib/store/useGardenStore';

const ATMOSPHERE: Record<
  TimeOfDay,
  {
    sunPosition: [number, number, number];
    lightPosition: [number, number, number];
    sunColor: string;
    sunIntensity: number;
    hemiSky: string;
    hemiGround: string;
    hemiIntensity: number;
    fogColor: string;
    fogDensity: number;
    turbidity: number;
    rayleigh: number;
  }
> = {
  morning: {
    sunPosition: [260, 48, 35],
    lightPosition: [220, 95, 45],
    sunColor: '#ffe0b5',
    sunIntensity: 1.95,
    hemiSky: '#fde7d2',
    hemiGround: '#244024',
    hemiIntensity: 0.78,
    fogColor: '#d9e3da',
    fogDensity: 0.0018,
    turbidity: 6.5,
    rayleigh: 1.7,
  },
  noon: {
    sunPosition: [160, 125, 70],
    lightPosition: [180, 190, 95],
    sunColor: '#fff6e3',
    sunIntensity: 2.4,
    hemiSky: '#d8f3ff',
    hemiGround: '#2d4a26',
    hemiIntensity: 0.75,
    fogColor: '#c8e6da',
    fogDensity: 0.0011,
    turbidity: 4.0,
    rayleigh: 1.05,
  },
  sunset: {
    sunPosition: [290, 18, -80],
    lightPosition: [240, 42, -65],
    sunColor: '#ff8a47',
    sunIntensity: 1.85,
    hemiSky: '#fca572',
    hemiGround: '#1c2920',
    hemiIntensity: 0.58,
    fogColor: '#5c4b51',
    fogDensity: 0.0016,
    turbidity: 9.5,
    rayleigh: 2.8,
  },
};

export function GardenCanvas({ children }: { children?: React.ReactNode }) {
  const quality = useGardenStore((s) => s.quality);
  const timeOfDay = useGardenStore((s) => s.timeOfDay);
  const weather = useGardenStore((s) => s.weather);
  const collectedSeedIds = useRef<Set<string>>(new Set());

  const shadowMapSize = quality === 'ultra' ? 2048 : quality === 'high' ? 1024 : 512;
  const atm = ATMOSPHERE[timeOfDay];
  const isRain = weather === 'rain';

  return (
    <Canvas
      shadows={!children && quality !== 'balanced'}
      dpr={children ? [1, 1.25] : quality === 'ultra' ? [1, 2] : [1, 1.5]}
      camera={{ fov: children ? 64 : 56, near: children ? 0.05 : 0.25, far: 1800, position: [-226, 6, -28] }}
      gl={{
        antialias: true,
        preserveDrawingBuffer: true,
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: isRain ? 0.88 : timeOfDay === 'sunset' ? 1.1 : 1.05,
        powerPreference: 'high-performance',
      }}
      className="h-full w-full"
    >
      {/* Dynamic Equatorial Sky & Atmospheric Fog */}
      <Sky
        distance={4500}
        sunPosition={atm.sunPosition}
        turbidity={isRain ? 12 : atm.turbidity}
        rayleigh={isRain ? 0.6 : atm.rayleigh}
      />
      <fogExp2
        attach="fog"
        args={children ? ['#a6c4a0', 0.047] : [isRain ? '#697b7a' : atm.fogColor, isRain ? atm.fogDensity + 0.0014 : atm.fogDensity]}
      />

      {/* Dynamic Equatorial Sunlight + Forest Fill */}
      <hemisphereLight
        args={[isRain ? '#94a3b8' : atm.hemiSky, atm.hemiGround, isRain ? 0.62 : atm.hemiIntensity]}
      />
      <directionalLight
        position={atm.lightPosition}
        intensity={isRain ? atm.sunIntensity * 0.45 : atm.sunIntensity}
        color={isRain ? '#cbd5e1' : atm.sunColor}
        castShadow={quality !== 'balanced'}
        shadow-mapSize-width={shadowMapSize}
        shadow-mapSize-height={shadowMapSize}
        shadow-camera-near={10}
        shadow-camera-far={900}
        shadow-camera-left={-380}
        shadow-camera-right={420}
        shadow-camera-top={420}
        shadow-camera-bottom={-420}
        shadow-bias={-0.0005}
      />

      {/* World Layers */}
      {children ?? <>
      <TerrainAndShore />
      <RouteGuidanceRibbon />
      <BotanicalFoliage />
      <WeatherAndShoreEffects />
      <RunnerEntities collectedSeedIds={collectedSeedIds} />
      <ExplorerCharacter collectedSeedIds={collectedSeedIds} />
      <InteractiveMarkers />
      </>}

      {/* Selective Bloom & Soft Vignette */}
      {!children && quality !== 'balanced' && (
        <EffectComposer>
          <Bloom
            intensity={timeOfDay === 'sunset' ? 0.55 : 0.35}
            luminanceThreshold={0.82}
            luminanceSmoothing={0.25}
          />
          <Vignette eskil={false} offset={0.22} darkness={0.38} />
        </EffectComposer>
      )}
    </Canvas>
  );
}
