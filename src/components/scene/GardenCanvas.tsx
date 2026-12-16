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
import { useGardenStore } from '@/lib/store/useGardenStore';

export function GardenCanvas() {
  const quality = useGardenStore((s) => s.quality);
  const collectedSeedIds = useRef<Set<string>>(new Set());

  const shadowMapSize = quality === 'ultra' ? 2048 : quality === 'high' ? 1024 : 512;

  return (
    <Canvas
      shadows={quality !== 'balanced'}
      dpr={quality === 'ultra' ? [1, 2] : [1, 1.5]}
      camera={{ fov: 56, near: 0.25, far: 1800, position: [-226, 6, -28] }}
      gl={{
        antialias: true,
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.05,
        powerPreference: 'high-performance',
      }}
      className="h-full w-full"
    >
      {/* Equatorial Sky & Atmospheric Fog */}
      <Sky
        distance={4500}
        sunPosition={[160, 110, 80]}
        inclination={0.48}
        azimuth={0.22}
        turbidity={4.2}
        rayleigh={1.1}
      />
      <fogExp2 attach="fog" args={['#c8e6da', 0.0011]} />

      {/* Warm Equatorial Sunlight + Forest Fill */}
      <hemisphereLight args={['#d8f3ff', '#2d4a26', 0.72]} />
      <directionalLight
        position={[180, 190, 95]}
        intensity={2.4}
        color="#fff6e3"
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
      <TerrainAndShore />
      <BotanicalFoliage />
      <RunnerEntities collectedSeedIds={collectedSeedIds} />
      <ExplorerCharacter collectedSeedIds={collectedSeedIds} />
      <InteractiveMarkers />

      {/* Selective Bloom & Soft Vignette */}
      {quality !== 'balanced' && (
        <EffectComposer>
          <Bloom
            intensity={0.35}
            luminanceThreshold={0.85}
            luminanceSmoothing={0.25}
          />
          <Vignette eskil={false} offset={0.22} darkness={0.38} />
        </EffectComposer>
      )}
    </Canvas>
  );
}
