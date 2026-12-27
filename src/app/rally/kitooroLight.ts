import * as T from 'three';
import { reliefEnd } from './relief';

// Approximate the two legs of Kiwafu Road. Fade across the side streets
// and at the end of the sample so driving out of the district is seamless.
export function districtLight(x: number, z: number) {
  const offset = x - 0.43 * z - 0.22 * Math.min(0, z + 245);
  return (1 - T.MathUtils.smoothstep(Math.abs(offset), 32, 75)) *
    T.MathUtils.smoothstep(z, reliefEnd, reliefEnd + 32) *
    (1 - T.MathUtils.smoothstep(z, 8, 45));
}

// Stabilize the shadow map on its own texel grid. Snapping in world X/Z
// would still slide the shadow across walls when the sun is low.
export function shadowAnchor() {
  const right = new T.Vector3(), up = new T.Vector3();
  return (focus: T.Vector3, direction: T.Vector3, sun: T.DirectionalLight) => {
    const camera = sun.shadow.camera;
    const step = (camera.right - camera.left) / sun.shadow.mapSize.x;
    right.set(direction.z, 0, -direction.x);
    if (right.lengthSq() < 1e-8) return;
    right.normalize();
    up.crossVectors(direction, right).normalize();
    for (const axis of [right, up]) {
      const distance = focus.dot(axis);
      focus.addScaledVector(axis, Math.round(distance / step) * step - distance);
    }
  };
}

type Finish = 'render' | 'roof' | 'glass' | 'trim' | 'ground';

// Keep the existing brick, rain and texture shaders. Position the larger
// stains in metres so neighbouring instances don't repeat the same marks.
export function districtFinish(
  material: T.MeshStandardMaterial | T.MeshLambertMaterial,
  kind: Finish, grain: T.Texture, wet: { value: number },
) {
  const previous = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + ':kitooro:' + kind;
  material.onBeforeCompile = function (shader, renderer) {
    previous.call(this, shader, renderer);
    shader.uniforms.kitooroGrain = { value: grain };
    shader.uniforms.kitooroWet = wet;
    const varying = 'varying vec3 districtPos; varying float districtWeight;\n';
    shader.vertexShader = varying + shader.vertexShader.replace('#include <project_vertex>', `
      vec4 districtLocal=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        districtLocal=instanceMatrix*districtLocal;
      #endif
      districtPos=(modelMatrix*districtLocal).xyz;
      float station=districtPos.z;
      float crossStreet=districtPos.x-.43*station-.22*min(0.,station+245.);
      districtWeight=(1.-smoothstep(32.,75.,abs(crossStreet)))*
        smoothstep(${reliefEnd}.0,${reliefEnd + 32}.0,station)*(1.-smoothstep(8.,45.,station));
      #include <project_vertex>`);
    // The ground plane spans the entire town with only two vertices across.
    const ground = kind === 'ground';
    const detail = {
      render: `
        vec2 wallUV=vec2(districtPos.x+.83*districtPos.z,districtPos.y);
        float runoff=texture2D(kitooroGrain,wallUV*vec2(.53,.073)).g;
        float wash=smoothstep(.19,.56,runoff*.7+mineral*.3);
        diffuseColor.rgb*=mix(vec3(1.),mix(vec3(.63,.56,.49),vec3(1.12,1.09,1.04),wash),localWeight);
        diffuseColor.rgb*=1.-localWeight*kitooroWet*(.08+.12*(1.-wash));
      `,
      roof: `
        float oxide=1.-smoothstep(.18,.38,mineral);
        diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.94,.55,.32),oxide*localWeight*.67);
      `,
      trim: `
        diffuseColor.rgb*=1.+localWeight*(clamp(mineral*1.15,.13,.78)-.47);
      `,
      glass: `
        float skyBand=smoothstep(.04,.96,vUv.y);
        diffuseColor.rgb*=mix(vec3(1.),mix(vec3(.34,.29,.22),vec3(1.12,1.34,1.5),skyBand),localWeight);
      `,
      ground: `
        float soil=1.-smoothstep(.14,.41,mineral);
        diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.27,.83,.67)+vec3(.036,.012,.004),soil*localWeight);
        diffuseColor.rgb*=1.-localWeight*kitooroWet*.27;
      `,
    }[kind];
    shader.fragmentShader = varying + 'uniform sampler2D kitooroGrain; uniform float kitooroWet;\n' +
      shader.fragmentShader.replace('#include <color_fragment>', `
        #include <color_fragment>
        float localWeight=districtWeight;
        ${ground ? `float station=districtPos.z;
          localWeight=(1.-smoothstep(32.,75.,abs(districtPos.x-.43*station-.22*min(0.,station+245.))))*
            smoothstep(${reliefEnd}.0,${reliefEnd + 32}.0,station)*(1.-smoothstep(8.,45.,station));` : ''}
        float mineral=texture2D(kitooroGrain,districtPos.xz*.129+districtPos.y*vec2(.064,.24)).g;
        ${detail}
      `);
    if (!ground) shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>', `
      #include <roughnessmap_fragment>
      roughnessFactor=clamp(roughnessFactor+localWeight*((mineral-.36)*.29-kitooroWet*${kind === 'glass' ? '.04' : '.12'}),.09,1.);
    `);
  };
}
