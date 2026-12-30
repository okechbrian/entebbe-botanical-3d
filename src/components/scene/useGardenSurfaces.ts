import { useTexture } from '@react-three/drei';
import { useLayoutEffect } from 'react';
import * as T from 'three';

// Shared by the trail, clearing and grove. Keep the source maps at unit
// repeat so each mesh can provide its own physical UV scale.
export function useGardenSurfaces() {
  const [soil, grit, grass, bark] = useTexture([
    '/rally/laterite.webp', '/rally/gravel.webp', '/rally/verge.webp', '/rally/bark.webp',
  ]);
  useLayoutEffect(() => {
    for (const texture of [soil, grit, grass, bark]) {
      if (texture.wrapS === T.RepeatWrapping && texture.anisotropy === 4) continue;
      texture.wrapS = texture.wrapT = T.RepeatWrapping;
      texture.anisotropy = 4;
      texture.colorSpace = texture === grit ? T.NoColorSpace : T.SRGBColorSpace;
      texture.needsUpdate = true;
    }
  }, [soil, grit, grass, bark]);
  return { soil, grit, grass, bark };
}
