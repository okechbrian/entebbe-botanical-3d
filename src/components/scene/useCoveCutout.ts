import { useMemo } from 'react';
import type { MeshStandardMaterial } from 'three';
import { lane, bank } from '@/lib/character/crossing';
import { useGardenStore } from '@/lib/store/useGardenStore';

// Replace the same footprint on the DEM, trails and the wide lake plane.
// Keep source geometry intact so GPS mode can render the surveyed landscape.
export function useCoveCutout(){
  const live=useGardenStore(s=>s.mode==='tour' && s.gpsMode==='live');
  const enabled=useMemo(()=>({value:true}),[]);
  enabled.value=!live;
  return (shader:Parameters<MeshStandardMaterial['onBeforeCompile']>[0])=>{
    shader.uniforms.showCove=enabled;
    shader.vertexShader='varying vec2 shoreXZ;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec2 deltaShore=(modelMatrix*vec4(transformed,1.)).xz-vec2(${lane.x},${lane.z}.0);
      shoreXZ=mat2(${Math.cos(lane.yaw)},${Math.sin(lane.yaw)},${-Math.sin(lane.yaw)},${Math.cos(lane.yaw)})*deltaShore;
    `);
    shader.fragmentShader='uniform bool showCove; varying vec2 shoreXZ;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>',`
      #include <clipping_planes_fragment>
      if(showCove && shoreXZ.x>${bank.left}.0 && shoreXZ.x<${bank.right}.0 && abs(shoreXZ.y)<${bank.end}.0)discard;
    `);
  };
}
