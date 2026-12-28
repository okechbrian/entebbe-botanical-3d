import * as T from 'three';

// Capture the surroundings in linear space. Only the player's clear coat and
// glazing need a sharp local reflection. Broad highlights still use the sky.
export function vehicleReflections(body: T.Group, size = 128, pavilion = false) {
  const target = new T.WebGLCubeRenderTarget(size, {
    minFilter: T.LinearFilter,
    generateMipmaps: false,
  });
  const camera = new T.CubeCamera(0.25, 165, target);
  const bayMatrix = { value: new T.Matrix4() };
  const skyLight = { value: new T.Vector3() };
  for (const mesh of body.children) {
    if (!(mesh instanceof T.Mesh)) continue;
    const mat = mesh.material as T.MeshPhysicalMaterial;
    if (mat.name !== 'Glass' && mat.name !== 'Onyx' && mat.name !== 'Paint' && mat.name !== 'Stripe')
      continue;
    const base = mat.onBeforeCompile;
    mat.customProgramCacheKey = () => pavilion ? 'car-bay-v3' : 'car-road-v3';
    mat.envMapIntensity = mat.name === 'Onyx' ? 1.3 : 1;
    mat.onBeforeCompile = (shader, gl) => {
      base.call(mat, shader, gl);
      shader.uniforms.localGarden = { value: target.texture };
      shader.uniforms.worldToBay = bayMatrix;
      shader.uniforms.horizonLight = skyLight;
      shader.fragmentShader =
        (pavilion ? '#define SERVICE_BAY\n' : '') +
        'uniform samplerCube localGarden; uniform mat4 worldToBay; uniform vec3 horizonLight;\n' +
        shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
        #ifdef USE_CLEARCOAT
        // Reflect at the outer lacquer, independent of the metallic grain underneath.
        vec3 reflected=inverseTransformDirection(reflect(-geometryViewDir,clearcoatNormal),viewMatrix);
        vec3 surroundings=textureCube(localGarden,reflected).rgb;
        float grazing=pow(1.-saturate(dot(clearcoatNormal,geometryViewDir)),5.);
        float polish=1.-smoothstep(.06,.42,material.clearcoatRoughness);
        #ifdef SERVICE_BAY
          // Intersect the reflected view ray with the three pavilion diffusers.
          // Preserve their width at oblique angles even on a low-res cube map.
          vec3 wp=cameraPosition-vViewPosition*mat3(viewMatrix);
          vec3 pBay=(worldToBay*vec4(wp,1.)).xyz;
          vec3 ray=mat3(worldToBay)*reflected;
          vec2 hit=pBay.xz+ray.xz*((3.245-pBay.y)/max(.01,ray.y));
          float dx=min(abs(hit.x),abs(abs(hit.x)-1.45));
          float spread=.042+.35*material.clearcoatRoughness;
          float band=1.-smoothstep(.075-spread,.075+spread,dx);
          float ends=1.-smoothstep(2.48,2.73,abs(hit.y+.1));
          surroundings+=vec3(2.8,2.6,2.36)*band*ends*step(.01,ray.y);
        #else
          // Broad sky reflection along the shoulder, fading under cloud or at night.
          float horizon=1.-smoothstep(.0,.43,abs(reflected.y-.16));
          surroundings+=horizonLight*horizon*smoothstep(-.06,.09,reflected.y);
        #endif
        float localWeight=(.083+.52*grazing)*material.clearcoat*polish;
        outgoingLight=mix(outgoingLight,surroundings,localWeight);
        #endif
        #include <opaque_fragment>`,
        );
    };
  }
  let last = -Infinity,
    face = 0;
  const origin = new T.Vector3();
  function update(gl: T.WebGLRenderer, scene: T.Scene, car: T.Group, time: number, interval = 0,
    daylight = 1, twilight = 0, clouds = 0) {
    if (pavilion) {
      car.updateWorldMatrix(true, false);
      bayMatrix.value.copy(car.matrixWorld).invert();
    } else {
      skyLight.value.set(.46+.72*twilight,.62-.08*twilight,.86-.58*twilight)
        .multiplyScalar(daylight*(1-.78*clouds));
    }
    const first = !Number.isFinite(last);
    if (!first && time - last < Math.max(interval, size < 128 ? 0.16 : 0.09)) return;
    if (!first && time - last < 0.65 && origin.distanceToSquared(car.position) < 0.05) return;
    const previous = gl.getRenderTarget(),
      oldFace = gl.getActiveCubeFace(),
      level = gl.getActiveMipmapLevel();
    const shadows = gl.shadowMap.autoUpdate;
    // Keep the headlight objects in the light list to reuse scene shaders.
    const hidden = car.children.filter((o) => o.visible && !(o instanceof T.Light));

    camera.position.copy(car.position);
    camera.position.y += 1.28;
    try {
      for (const o of hidden) o.visible = false;
      gl.shadowMap.autoUpdate = false;
      if (first || origin.distanceToSquared(car.position) > 625) {
        camera.update(gl, scene);
      } else {
        camera.updateMatrixWorld();
        gl.setRenderTarget(target, face);
        gl.render(scene, camera.children[face] as T.PerspectiveCamera);
        face = (face + 1) % 6;
      }
      origin.copy(car.position);
      last = time;
    } finally {
      gl.setRenderTarget(previous, oldFace, level);
      gl.shadowMap.autoUpdate = shadows;
      for (const o of hidden) o.visible = true;
    }
  }
  return { update, dispose: () => target.dispose() };
}
