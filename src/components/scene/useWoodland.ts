import { useEffect, useMemo } from 'react';
import { useGLTF, useTexture } from '@react-three/drei';
import * as T from 'three';
import { applyWindSwayShader } from '@/lib/geometry/botanicalGeometries';

// These baked shapes are shared by the story clearing and the mapped park.
// Use a private copy of the spray texture for glTF's top-left UV convention.
export function useWoodland() {
  const { nodes } = useGLTF('/models/woodland.glb', false, false);
  const photograph = useTexture('/rally/fig.webp');
  const woodland = useMemo(() => {
    const map = photograph.clone();
    map.flipY = false;
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 2;
    map.needsUpdate = true;
    const canopy = new T.MeshStandardMaterial({
      map, side: T.DoubleSide, alphaTest: .48, roughness: .85,
    });
    applyWindSwayShader(canopy, .25);
    return {
      trunk: (nodes.Hardwood as T.Mesh).geometry,
      crown: (nodes.Crown as T.Mesh).geometry,
      canopy,
    };
  }, [nodes, photograph]);
  useEffect(() => () => {
    woodland.canopy.map?.dispose();
    woodland.canopy.dispose();
  }, [woodland]);
  return woodland;
}
