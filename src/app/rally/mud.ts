import * as T from 'three';
import type { Track } from './race';

export function pools(mat: T.MeshStandardMaterial, t: Track) {
  const wet = { value: 0 },
    clock = { value: 0 };
  mat.userData.soil = { wet, clock };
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
    // Modulate the baked tile over much longer distances. Keep basin coordinates
    // independent so the visible standing water follows the tyre simulation.
    float clay=texture2D(map,vec2(.27+.38*vMapUv.x,vMapUv.y*.219)).r;
    float sweep=.5+.5*sin(vMapUv.y*1.73+vMapUv.x*5.2);
    diffuseColor.rgb*=clamp(.85+.37*clay+.08*(sweep-.5),.82,1.16);
    // Fine aggregate follows the road, fading into the grassy shoulders.
    vec3 grit=texture2D(bumpMap,vBumpMapUv).rgb;
    float gravelMix=(1.-smoothstep(.36,.46,abs(vMapUv.x-.5)))*(.48+.24*sweep);
    diffuseColor.rgb*=mix(vec3(1.),clamp(grit*vec3(2.3,6.1,16.),.34,1.95),gravelMix);
    float cell=mod(floor(u),7.);
    float x=(vMapUv.x-.5)*12.6-(mod(cell*5.+4.,7.)-3.);
    float y=(fract(u)-.5)*19.;
    vec2 q=vec2(x,y)/vec2(1.4+mod(cell,3.)*.45,3.+mod(cell,4.)*.6);
    float basin=1.-dot(q,q)+.14*sin(4.*x+y)+.09*cos(3.*y-2.*x);
    float fill=basin+soilWet-1.25 + .18*(texture2D(map,vMapUv).r-.5);
    float pool=smoothstep(-.035,.035,fill)*smoothstep(.25,.48,soilWet);
    float silt=soilWet*smoothstep(-.55,.04,fill);
    diffuseColor.rgb*=1.-.58*silt;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.094,.053,.028),pool);
    `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
    roughnessFactor=mix(roughnessFactor,.58+.37*grit.r,gravelMix*soilWet);
 roughnessFactor=mix(roughnessFactor,.095,pool);`,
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

// Object-space flecks stay attached through wheel spin, body roll and suspension motion.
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
