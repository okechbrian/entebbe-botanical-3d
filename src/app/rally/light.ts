import * as T from 'three';

// Fast procedural sky & tree-line environment map (used as immediate fallback & in Node tests).
export function diffuseSky() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const gradient = ctx.createLinearGradient(0, 0, 0, 512);
  for (const [at, color] of [
    [0, '#446b94'],
    [0.33, '#8fb2ce'],
    [0.485, '#e7ece2'],
    [0.52, '#867861'],
    [1, '#2b2520'],
  ] as const)
    gradient.addColorStop(at, color);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 110; i++) {
    const x = i * 9.5,
      h = 38 + 26 * Math.sin(i * 9) + 17 * Math.sin(i * 0.4);
    ctx.fillStyle = '#141e28';
    ctx.fillRect(x, 256 - h, 3, 55 + h);
    ctx.beginPath();
    ctx.ellipse(x, 256 - h, 13, 19, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const env = new T.CanvasTexture(c);
  env.colorSpace = T.SRGBColorSpace;
  env.mapping = T.EquirectangularReflectionMapping;
  return { env };
}

/**
 * Prefilter real Poly Haven CC0 photographic equirectangular sky textures through PMREMGenerator
 * so car clearcoat, glass, chrome, and wet road surfaces reflect genuine photographic sky IBL.
 */
export function photographicIBL(
  renderer: T.WebGLRenderer,
  noonTex: T.Texture,
  eveningTex: T.Texture,
) {
  noonTex.mapping = T.EquirectangularReflectionMapping;
  noonTex.colorSpace = T.SRGBColorSpace;
  eveningTex.mapping = T.EquirectangularReflectionMapping;
  eveningTex.colorSpace = T.SRGBColorSpace;

  const pmrem = new T.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const noonRT = pmrem.fromEquirectangular(noonTex);
  const eveningRT = pmrem.fromEquirectangular(eveningTex);
  pmrem.dispose();

  return {
    noonEnv: noonRT.texture,
    eveningEnv: eveningRT.texture,
    dispose: () => {
      noonRT.dispose();
      eveningRT.dispose();
    },
  };
}

export function softDisc() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d')!,
    g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'white');
  g.addColorStop(0.52, '#ffffffc0');
  g.addColorStop(1, '#ffffff00');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new T.CanvasTexture(c);
}
