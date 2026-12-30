import { BufferAttribute, BufferGeometry, Matrix4, MeshStandardMaterial, Vector3 } from 'three';

// Centres in the unscaled Blender export, converted from Z-up into glTF Y-up.
// Keep the iris coordinates attached to the globe while its normal rotates.
export function prepareRangerEyes(geometry: BufferGeometry, transform: Matrix4, material: MeshStandardMaterial) {
  const position = geometry.getAttribute('position');
  const iris = new BufferAttribute(new Float32Array(position.count * 3), 3);
  const centres = new BufferAttribute(new Float32Array(position.count * 3), 3);
  const centre = new Vector3();
  const radial = new Vector3();
  for (let i=0; i<position.count; i++) {
    centre.set(Math.sign(position.getX(i))*.021, .365, .065);
    radial.fromBufferAttribute(position,i).sub(centre).normalize();
    iris.setXYZ(i,radial.x,radial.y,radial.z);
    centre.applyMatrix4(transform);
    centres.setXYZ(i,centre.x,centre.y,centre.z);
  }
  geometry.setAttribute('eyeCentre',centres);
  geometry.setAttribute('irisAxis',iris);

  material.roughness = .245;
  material.metalness = 0;
  material.customProgramCacheKey = () => 'ranger-cornea-v1';
  material.onBeforeCompile = shader => {
    const varying = 'varying vec3 vIris; varying float vEyeHeight;\n';
    // glTF exports position-only gaze morphs. Derive the true sphere
    // normal after the gaze change and before Three applies head skinning.
    shader.vertexShader = varying + 'attribute vec3 irisAxis; attribute vec3 eyeCentre;\n' +
      shader.vertexShader
        .replace('#include <begin_vertex>', '')
        .replace('#include <morphtarget_vertex>', '')
        .replace('#include <beginnormal_vertex>', `
          #include <begin_vertex>
          #include <morphtarget_vertex>
          #include <beginnormal_vertex>
          objectNormal = normalize(transformed - eyeCentre);
          vEyeHeight = objectNormal.y;
          vIris = irisAxis;
        `);
    shader.fragmentShader = varying + shader.fragmentShader
      .replace('#include <color_fragment>', `
        #include <color_fragment>
        vec3 axis = normalize(vIris);
        float r = length(axis.xy);
        float theta = atan(axis.y,axis.x + 0.00001);
        float blur = clamp(fwidth(r)*0.55,0.009,0.095);
        // Suppress narrow iris striations as the character recedes.
        float fibres = sin(41.0*theta + 1.4*sin(9.0*theta) + 7.0*r)
                     + 0.52*cos(73.0*theta - 14.0*r);
        float detail = 1.0-smoothstep(0.015,0.11,blur);
        vec3 brown = mix(vec3(.178,.073,.020),vec3(.056,.018,.007),smoothstep(.19,.38,r));
        brown *= 1.0 + .23*detail*fibres;
        brown *= 1.0 - .64*smoothstep(.355,.414,r);
        brown = mix(vec3(.004,.002,.001),brown,smoothstep(.179-blur,.179+blur,r));
        vec3 white = mix(vec3(.44,.384,.329),vec3(.31,.192,.151),smoothstep(.51,.93,r));
        float iris = (1.0-smoothstep(.424-blur,.424+blur,r))*step(.0,axis.z);
        float lidShade = 1.0-.44*smoothstep(.025,.31,vEyeHeight);
        diffuseColor.rgb = mix(white,brown,iris)*lidShade;
      `)
      .replace('#include <opaque_fragment>', `
        // Reflect the scene hemisphere in the tear film. Retain Three's
        // direct GGX highlights and shadowing without a second eye shell.
        #if NUM_HEMI_LIGHTS > 0
          vec3 reflectedRay = reflect(-normalize(vViewPosition),normal);
          float sky = smoothstep(.36,.79,dot(reflectedRay,hemisphereLights[0].direction));
          // A bright opening in the sky follows the dominant light, even
          // in the soft shadow under the hat. Fade it out at a distance.
          float opening = 0.0;
          #if NUM_DIR_LIGHTS > 0
            vec3 key = directionalLights[0].direction;
            float strength = min(1.0,length(directionalLights[0].color));
            opening = strength*pow(max(0.0,dot(reflectedRay,key)),86.0)*detail;
          #endif
          outgoingLight += (.021*sky+.34*opening)*hemisphereLights[0].skyColor;
        #endif
        #include <opaque_fragment>
      `);
  };
  material.needsUpdate = true;
}
