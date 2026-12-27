import * as T from 'three';
import type { Track } from './race';

/**
 * High Pass-inspired multi-layered red-earth rally road shader:
 * - Compacted dark dual tyre tracks with realistic smoother specular sheen
 * - Fine micro-aggregate gravel normal/roughness modulation
 * - Subtle transverse ruts & surface cracks
 * - Soft feathered shoulder transition blending red laterite organically into the grass verge
 * - Dynamic rain basins & animated wind-rippled puddles
 */
export function pools(mat: T.MeshStandardMaterial, t: Track) {
  const wet = { value: 0 },
    clock = { value: 0 };
  mat.userData.soil = { wet, clock };
  mat.envMapIntensity = 1.75;
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { soilWet: wet, soilTime: clock });
    s.fragmentShader =
      'uniform float soilWet,soilTime;\n' +
      s.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
    #include <map_fragment>
    float u=(vMapUv.y*14.0-${t.loop ? '0.0' : '1.0'})*${(Math.round(t.length / 19) / (t.road.length - 1)).toFixed(9)};
    float edgeDist=abs(vMapUv.x-0.5);
    // Multi-scale anti-tiling geological clay & mineral breakup
    float clay=texture2D(map,vec2(.23+.42*vMapUv.x,vMapUv.y*.173)).r;
    float macroPatch=texture2D(map,vec2(.61-.31*vMapUv.x,vMapUv.y*.057)).g;
    float sweep=.5+.5*sin(vMapUv.y*1.73+vMapUv.x*5.2);
    diffuseColor.rgb*=clamp(.84+.24*clay+.14*macroPatch+.06*(sweep-.5),.80,1.18);

    // Compacted twin wheel-track grooves (polished darker ironstone clay) + lighter center gravel crown
    float trackL=exp(-pow((vMapUv.x-0.34)/0.074,2.0));
    float trackR=exp(-pow((vMapUv.x-0.66)/0.074,2.0));
    float wheelRut=clamp(trackL+trackR,0.0,1.0);
    float centerCrown=exp(-pow((vMapUv.x-0.5)/0.09,2.0));
    diffuseColor.rgb*=1.0-0.17*wheelRut+0.06*centerCrown*(1.0-soilWet*0.6);

    // High-frequency crushed-stone micro-aggregate detail (multi-scale UV prevents repetition)
    vec3 gritNear=texture2D(bumpMap,vBumpMapUv*1.35).rgb;
    vec3 gritMid=texture2D(bumpMap,vBumpMapUv*0.37+vec2(0.41,0.19)).rgb;
    float stoneChip=clamp((gritNear.r-0.52)*2.6+(gritMid.g-0.5)*1.4,-0.32,0.44);
    float gravelZone=(1.0-smoothstep(0.36,0.48,edgeDist))*(1.0-0.45*wheelRut);
    diffuseColor.rgb*=1.0+stoneChip*0.36*gravelZone;

    // Seamless organic noise-feathered shoulder transition matching deep tropical turf
    float edgeNoise=0.038*(clay-0.5)+0.024*(macroPatch-0.5)+0.018*sin(vMapUv.y*19.0+vMapUv.x*9.0);
    float shoulderBlend=smoothstep(0.355+edgeNoise,0.492+edgeNoise,edgeDist);
    vec3 vergeTone=vec3(0.19,0.27,0.105)*(0.78+0.42*clay);
    diffuseColor.rgb=mix(diffuseColor.rgb,vergeTone,shoulderBlend*0.97);

    // Dynamic standing rain basins & rich wet-terracotta silt
    float cell=mod(floor(u),7.);
    float x=(vMapUv.x-.5)*12.6-(mod(cell*5.+4.,7.)-3.);
    float y=(fract(u)-.5)*19.;
    vec2 q=vec2(x,y)/vec2(1.4+mod(cell,3.)*.45,3.+mod(cell,4.)*.6);
    float basin=1.-dot(q,q)+.14*sin(4.*x+y)+.09*cos(3.*y-2.*x);
    float fill=basin+soilWet-1.25 + .18*(texture2D(map,vMapUv).r-.5);
    float pool=smoothstep(-.035,.035,fill)*smoothstep(.25,.48,soilWet)*(1.0-shoulderBlend);
    float silt=soilWet*smoothstep(-.55,.04,fill);
    diffuseColor.rgb*=1.-.30*silt;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.25,.14,.085),pool*0.86);
    `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
    // Compacted wheel tracks gleam smoother than loose gravel crown & shoulder; wet road & puddles reflect sky IBL
    roughnessFactor=mix(roughnessFactor,0.46-0.22*soilWet,wheelRut*0.72);
    roughnessFactor=mix(roughnessFactor,0.32+0.26*gritNear.r,soilWet*0.74);
    roughnessFactor=mix(roughnessFactor,0.95,shoulderBlend);
    roughnessFactor=mix(roughnessFactor,.075,pool);`,
        )
        .replace(
          '#include <metalnessmap_fragment>',
          `#include <metalnessmap_fragment>
    metalnessFactor=mix(metalnessFactor,0.16,pool+soilWet*0.22);`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
    vec3 flatRoad=normal;
    #include <normal_fragment_maps>
    vec2 wave=vec2(sin(x*19.+y*23.+soilTime*5.),cos(y*38.-soilTime*6.+x*7.));
    normal=mix(normal,normalize(flatRoad+mat3(viewMatrix)*vec3(wave.x,0.,wave.y)*.013),pool);
    `,
        );
  };
}

// Object-space mud/laterite spray flecks stay attached through wheel spin, body roll, and suspension motion.
export function coat(materials: Iterable<T.MeshStandardMaterial>) {
  const mud = { value: 0 };
  for (const mat of materials) {
    if (mat.emissive.getHex() !== 0) continue;
    mat.onBeforeCompile = (s) => {
      s.uniforms.dirtLoad = mud;
      s.vertexShader =
        'varying vec3 shell;\n' +
        s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nshell=position;');
      s.fragmentShader =
        `varying vec3 shell;
 uniform float dirtLoad;
 float flecks(vec3 p){
 vec3 a=fract(floor(p)*vec3(.1031,.1030,.0973));
 a+=dot(a,a.yzx+33.33);
 return fract((a.x+a.y)*a.z);
 }
 ` +
        s.fragmentShader
          .replace(
            '#include <map_fragment>',
            `#include <map_fragment>
 vec3 f=shell*vec3(1.,1.8,1.);
 float grain=flecks(f*110.);
 float spots=.38*grain+.34*flecks(f*39.)+.28*flecks(f*13.);
 float dirtHeight=max(0.,shell.y)+.36*spots+.11*sin(shell.z*8.);
 float coverage=smoothstep(.0,.16,dirtLoad)*smoothstep(dirtHeight-.09,dirtHeight+.09,
 dirtLoad*.86+.22*abs(shell.x)+.24*abs(shell.z)*spots);
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.135,.046,.017)*(.42+grain),coverage);
 `,
          )
          .replace(
            '#include <roughnessmap_fragment>',
            '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.83,coverage);',
          )
          .replace(
            '#include <metalnessmap_fragment>',
            '#include <metalnessmap_fragment>\nmetalnessFactor*=1.-coverage;',
          )
          .replace(
            '#include <lights_physical_fragment>',
            '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat*=1.-coverage;\n#endif',
          );
    };
  }
  return mud;
}
