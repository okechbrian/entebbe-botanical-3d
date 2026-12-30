import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as T from 'three';
import type { Cycle } from '@/lib/adventure/cycle';

export function GardenReflections({ cycle, night, sunset, rain }: {
  cycle: Cycle | null; night: boolean; sunset: boolean; rain: boolean;
}) {
  const world = useThree(state => state.scene);
  useEffect(() => {
    const previous = world.environment;
    const intensity = world.environmentIntensity;
    let active = true;
    const sky = new T.TextureLoader().load(
      sunset || night ? '/rally/sky/evening.webp' : '/rally/sky/noon.webp',
      texture => {
        if (!active) return;
        texture.colorSpace = T.SRGBColorSpace;
        texture.mapping = T.EquirectangularReflectionMapping;
        world.environment = texture;
      });
    return () => {
      active = false;
      if (world.environment === sky) world.environment = previous;
      world.environmentIntensity = intensity;
      sky.dispose();
    };
  }, [world, sunset, night]);
  useFrame(() => {
    const light = cycle?.now.daylight ?? (night ? 0 : 1);
    world.environmentIntensity = (.05 + .32 * light) * (1 - .4 * (cycle?.now.rain ?? Number(rain)));
  });
  return null;
}

// Snap in the light's image plane. A world-axis round moves the shadow
// by a fractional texel on each step and makes foliage crawl during runs.
export function createSunTracker() {
  const right = new T.Vector3(), up = new T.Vector3(), direction = new T.Vector3();
  return (sun: T.DirectionalLight, camera: T.Camera, offset: T.Vector3, size: number) => {
    const center = sun.target.position.copy(camera.position);
    if (size) {
      const frustum = sun.shadow.camera;
      const texel = (frustum.right - frustum.left) / size;
      direction.copy(offset).normalize();
      right.crossVectors(sun.up, direction).normalize();
      up.crossVectors(direction, right);
      const x = center.dot(right), y = center.dot(up);
      center.addScaledVector(right, Math.round(x / texel) * texel - x);
      center.addScaledVector(up, Math.round(y / texel) * texel - y);
    }
    sun.position.copy(center).add(offset);
  };
}

export function TrailSun({ offset, intensity, color, size }: {
  offset: [number, number, number]; intensity: number; color: string; size: number;
}) {
  const sun = useRef<T.DirectionalLight>(null);
  const target = useMemo(() => new T.Object3D(), []);
  const track = useMemo(createSunTracker, []);
  const direction = useMemo(() => new T.Vector3(), []);
  useFrame(({ camera }) => {
    track(sun.current!, camera, direction.fromArray(offset).setLength(65), size);
  });
  return <>
    <primitive object={target} />
    <directionalLight ref={sun} target={target} color={color} intensity={intensity}
      castShadow={size > 0} shadow-mapSize-width={size || 512} shadow-mapSize-height={size || 512}
      shadow-camera-near={1} shadow-camera-far={140}
      shadow-camera-left={-24} shadow-camera-right={24}
      shadow-camera-top={24} shadow-camera-bottom={-24}
      shadow-normalBias={.035} shadow-bias={-.00028} />
  </>;
}

export function FootShadow() {
  const mask = useMemo(() => {
    const pixels = new Uint8Array(64 * 64 * 4);
    for (let i = 0; i < 64 * 64; i++) {
      const r = Math.hypot(i % 64 - 31.5, Math.floor(i / 64) - 31.5) / 32;
      pixels[4 * i + 1] = 255 * Math.max(0, 1 - r * r) ** 3;
    }
    const texture = new T.DataTexture(pixels, 64, 64);
    texture.magFilter = T.LinearFilter;
    texture.needsUpdate = true;
    return texture;
  }, []);
  useEffect(() => () => mask.dispose(), [mask]);
  return <meshBasicMaterial alphaMap={mask} color="#100e08" transparent opacity={.48} depthWrite={false} />;
}
