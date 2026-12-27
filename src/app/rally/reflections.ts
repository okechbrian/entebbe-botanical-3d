import * as T from 'three';

// Capture the surroundings in linear space. Only the player's clear coat and
// glazing need a sharp local reflection. Broad highlights still use the sky.
export function vehicleReflections(body: T.Group, size = 128) {
  const target = new T.WebGLCubeRenderTarget(size, {
    minFilter: T.LinearFilter,
    generateMipmaps: false,
  });
  const camera = new T.CubeCamera(0.25, 165, target);
  for (const mesh of body.children) {
    if (!(mesh instanceof T.Mesh)) continue;
    const mat = mesh.material as T.MeshPhysicalMaterial;
    if (mat.name !== 'Glass' && mat.name !== 'Onyx' && mat.name !== 'Paint' && mat.name !== 'Stripe')
      continue;
    const base = mat.onBeforeCompile;
    mat.customProgramCacheKey = () => 'car-local-coat-v1';
    mat.envMapIntensity = mat.name === 'Onyx' ? 1.3 : 1;
    mat.onBeforeCompile = (shader, gl) => {
      base.call(mat, shader, gl);
      shader.uniforms.localGarden = { value: target.texture };
      shader.fragmentShader =
        'uniform samplerCube localGarden;\n' +
        shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
        vec3 reflected=inverseTransformDirection(reflect(-geometryViewDir,normal),viewMatrix);
        vec3 surroundings=textureCube(localGarden,reflected).rgb;
        float grazing=pow(1.-saturate(dot(normal,geometryViewDir)),3.);
        outgoingLight+=surroundings*(.041+.29*grazing)*material.clearcoat;
        #include <opaque_fragment>`,
        );
    };
  }
  let last = -Infinity,
    face = 0;
  const origin = new T.Vector3();
  function update(gl: T.WebGLRenderer, scene: T.Scene, car: T.Group, time: number, interval = 0) {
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
