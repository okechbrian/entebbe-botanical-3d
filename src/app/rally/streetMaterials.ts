import * as T from 'three';
import { reliefEnd } from './relief';

// Same world-space red earth on the road lip and the adjoining shoulder.
export const shoulderSoil = `
  float kilEdge(vec2 p) {
    return smoothstep(${reliefEnd}.0,${reliefEnd + 20}.0,p.y)*
      (1.-smoothstep(0.,12.,p.y))*
      (1.-smoothstep(26.,60.,abs(p.x-.43*p.y-.22*min(0.,p.y+245.))));
  }
  float clayPatch(float erosion, float red, float amount) {
    return amount*smoothstep(.035,.19,erosion+red*.23);
  }
`;

// These maps are only requested for Free Drive. Keep the normal map linear.
export const districtMaps = [
  '/rally/asphalt_02_diff_1k.jpg',
  '/rally/asphalt_02_nor_gl_1k.jpg',
  '/rally/corrugated_iron_04_diff_1k.jpg',
  '/rally/plastered_wall_diff_1k.jpg',
];

// A road segment carries a signed transverse coordinate, independent from
// its world-aligned surface texture. Wheel wear thus follows each bend.
export function asphaltSurface(map: T.Texture, normal: T.Texture, soil: T.Texture) {
  normal.colorSpace = T.NoColorSpace;
  const mat = new T.MeshStandardMaterial({
    map,
    normalMap: normal,
    normalScale: new T.Vector2(0.36, 0.36),
    roughness: 0.86,
    envMapIntensity: 0.88,
  });
  const wet = { value: 0 };
  mat.userData.wet = wet;
  const drops = { value: new T.Vector2() };
  mat.userData.drops = drops;
  mat.onBeforeCompile = (s) => {
    s.uniforms.roadWet = wet;
    s.uniforms.edgeSoil = { value: soil };
    s.uniforms.drops = drops;
    s.vertexShader =
      'attribute float acrossRoad; varying float laneCoord;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n laneCoord=acrossRoad;',
      );
    s.fragmentShader =
      shoulderSoil + 'varying float laneCoord; uniform float roadWet; uniform vec2 drops; uniform sampler2D edgeSoil;\n' +
      s.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
      #include <map_fragment>
      vec2 p=vMapUv;
      float patina=texture2D(map,mat2(.31,-.21,.21,.31)*p).r;
      float fleck=clamp(diffuseColor.g*5.+patina*3.,0.,1.);
      float edge=smoothstep(.64,.99,abs(laneCoord)+.21*(fleck-.78));
      float grit=texture2D(map, p*2.71).r;
      edge=clamp(edge*(.72+grit*2.)+.18*smoothstep(.81,1.,abs(laneCoord)),0.,1.);
      float tracks=1.-smoothstep(.04,.20,abs(abs(abs(laneCoord)-.5)-.205)+(patina-.1)*.33);
      float basins=texture2D(map,p*.64+vec2(.47,.12)).g;
      float damp=smoothstep(.055,.126,patina*.64+basins*.56-.022*tracks);
      float pool=smoothstep(.57,.97,damp*roadWet)*(1.-edge);
      float film=roadWet*mix(.32,1.,damp);
      diffuseColor.rgb*=vec3(.91,.93,1.02)*(.81+1.75*patina-.15*tracks);
      // Match the shoulder's world UVs. Vary the encroachment with both
      // fine aggregate and broad patches of washed-in laterite.
      vec3 soilColor=texture2D(edgeSoil,p*(4.3/6.)).rgb*vec3(.366,.462,.445);
      float wash=smoothstep(.62,.98,abs(laneCoord)+clamp((basins-.11)*.95+(grit-.09)*.46,-.09,.18));
      edge=max(edge*.38,max(wash,smoothstep(.94,1.,abs(laneCoord))));
      vec2 metres=p*4.3;
      float localSoil=kilEdge(metres);
      float erosion=texture2D(edgeSoil,metres*.086).r;
      float clay=clayPatch(erosion,soilColor.r,localSoil);
      float ragged=clamp((grit-.08)*.55+(basins-.09)*.64,-.07,.095);
      float fringe=smoothstep(.74,.99,abs(laneCoord)+ragged+clay*.135);
      edge=mix(edge,max(fringe,smoothstep(.96,1.,abs(laneCoord))),localSoil);
      soilColor=mix(soilColor,soilColor*vec3(1.4,.71,.44),clay);
      diffuseColor.rgb=mix(diffuseColor.rgb,soilColor,edge);
      diffuseColor.rgb*=1.-film*.49;
      `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
      #include <normal_fragment_maps>
      normal=normalize(mix(normal,nonPerturbedNormal,max(pool*.83,edge*.7)));
      // Scatter expanding rings in world-aligned cells, fading before the edge.
      if(drops.y>.01 && pool>.02 && length(vViewPosition)<23.){
        vec2 cell=p*8.;
        vec3 seed=fract(vec3(floor(cell).xyx)*vec3(.1031,.1030,.0973));
        seed+=dot(seed,seed.yzx+33.33);
        vec3 rnd=fract((seed.xxy+seed.yzz)*seed.zyx);
        vec2 delta=fract(cell)-.5-(rnd.xy-.5)*.42;
        float age=fract(drops.x*(1.5+rnd.x)+rnd.z);
        float radius=length(delta);
        float wave=(radius-.26*age)*78.;
        float ring=sin(wave)*exp(-.22*wave*wave)*(1.-age);
        vec2 slope=delta/max(radius,.01)*ring*pool*drops.y*.14;
        normal=normalize(normal+mat3(viewMatrix)*vec3(slope.x,0.,slope.y)
          *(1.-smoothstep(7.,23.,length(vViewPosition))));
      }
      `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
      #include <roughnessmap_fragment>
      roughnessFactor=clamp(roughnessFactor+.08*edge-.09*tracks-.24*film-.21*pool,.105,.98);
      `,
        );
  };
  return mat;
}

// Grounding for props beyond the moving directional shadow camera. No
// canvas allocation or framebuffer pass per object.
export function falloff() {
  const data = new Uint8Array(64 * 64 * 4);
  for (let i = 0; i < 4096; i++) {
    const r = Math.hypot((i % 64) - 31.5, Math.floor(i / 64) - 31.5) / 31.5;
    data.set([255, 255, 255, Math.round(255 * (1 - T.MathUtils.smoothstep(r, 0.21, 1)))], 4 * i);
  }
  const tex = new T.DataTexture(data, 64, 64);
  tex.magFilter = tex.minFilter = T.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

export function masonry(map: T.Texture, brick = false) {
  const mat = new T.MeshStandardMaterial({
    map,
    roughness: 0.94,
    name: brick ? 'fired-brick' : 'weathered-render',
  });
  mat.customProgramCacheKey = () => mat.name;
  if (brick) mat.defines = { ...mat.defines, FIRED_BRICK: 1 };
  mat.onBeforeCompile = (s) => {
    s.vertexShader =
      'varying vec3 plasterPosition;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n vec3 size=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz)); plasterPosition=position*size; plasterPosition.y+=.5*size.y;',
      );
    s.fragmentShader =
      'varying vec3 plasterPosition;\n' +
      s.fragmentShader.replace(
        '#include <map_fragment>',
        `
      vec2 p=vec2(plasterPosition.x+plasterPosition.z,plasterPosition.y);
      vec3 grain=texture2D(map,p*.31).rgb;
      vec3 stain=texture2D(map,p*vec2(.62,.094)).rgb;
      float streak=smoothstep(.23,.62,stain.g+.19*grain.r);
      diffuseColor.rgb*=mix(vec3(.60,.54,.47),vec3(1.04),streak);
      diffuseColor.rgb*=clamp(grain*vec3(2.2,2.45,2.7),.36,1.38);
      #ifdef FIRED_BRICK
        vec2 unit=p*vec2(3.3,8.6);
        unit.x+=mod(floor(unit.y),2.)*.5;
        vec2 cell=floor(unit);
        vec2 edge=abs(fract(unit)-.5);
        vec2 aa=max(fwidth(unit),vec2(.002));
        vec2 face=1.-smoothstep(vec2(.478,.448)-aa*.55,vec2(.478,.448)+aa*.55,edge);
        float shade=fract(52.982*fract(dot(cell,vec2(.06711,.005837))));
        float joint=(1.-face.x*face.y)*(1.-smoothstep(.35,1.7,aa.y));
        vec3 clay=diffuseColor.rgb*mix(vec3(.64,.54,.47),vec3(1.4,1.19,.93),shade);
        diffuseColor.rgb=mix(clay,vec3(.19,.15,.103)*(.47+grain.g),joint);
      #endif
      float dust=1.-smoothstep(.01,.45,plasterPosition.y+.21*grain.r);
      float bleached=smoothstep(.37,.73,grain.r*.65+.65*stain.g);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.48,.39,.29),bleached*.17);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.22,.088,.031),.63*dust);
      diffuseColor.rgb*=.70+.30*smoothstep(.0,.29,plasterPosition.y);
      `,
      );
  };
  return mat;
}
